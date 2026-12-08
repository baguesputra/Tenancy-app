<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\Loo;
use App\Models\LooSection;
use App\Models\Unit;
use App\Services\BranchScopeService;
use App\Services\LooPreHandoverService;
use App\Services\LooProgressService;
use App\Services\LooSectionService;
use App\Services\LooStateService;
use App\Services\PostFitoutPdfService;
use App\Services\PreHandoverPdfService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Inertia\Inertia;

class LooFitoutController extends Controller
{
    public function __construct(
        private BranchScopeService $branchScope,
        private LooStateService $state,
        private LooSectionService $sections,
        private LooProgressService $progress,
        private LooPreHandoverService $preHandover,
        private PreHandoverPdfService $pdfService,
        private PostFitoutPdfService $postFitoutPdf,
    ) {}

    public function index(Request $request)
    {
        $query = Loo::with(['branch:id,name,code', 'tenant:id,name', 'unit:id,unit_code', 'sections:id,loo_id,section_key,is_submitted,data'])
            ->when($request->search, function ($q, $search) {
                $q->where(function ($sub) use ($search) {
                    $sub->where('loo_number', 'like', "%{$search}%")
                        ->orWhere('prospective_tenant_name', 'like', "%{$search}%")
                        ->orWhereHas('tenant', fn ($t) => $t->where('name', 'like', "%{$search}%"));
                });
            })
            ->when($request->branch_id, fn ($q, $b) => $q->where('branch_id', $b))
            ->when($request->status, fn ($q, $s) => $q->where('status', $s))
            ->when($request->checklist_stage, function ($q, $stage) {
                if ($stage === 'pre_fitout') {
                    $q->where('status', 'sebelum_fitout');
                } elseif ($stage === 'post_fitout') {
                    $q->whereIn('status', ['setelah_fitout', 'completed']);
                } elseif ($stage === 'pre_handover') {
                    $q->whereIn('status', ['pengukuran_ulang', 'penyesuaian_harga']);
                }
            });

        $this->branchScope->apply($query, $request->user());

        $summary = [
            'total' => (clone $query)->count(),
            'fitout_active' => (clone $query)->whereIn('status', ['pengukuran_ulang', 'penyesuaian_harga', 'sebelum_fitout', 'setelah_fitout'])->count(),
            'waiting_gm' => (clone $query)->where('status', 'setelah_fitout')->count(),
            'completed' => (clone $query)->where('status', 'completed')->count(),
        ];

        $paginator = $query->latest()->paginate(15)->withQueryString();
        $unitCodeMap = $this->unitCodeMapFor($paginator->getCollection());

        $loos = $paginator->through(function (Loo $loo) use ($unitCodeMap) {
            $sections = $loo->sections->keyBy('section_key');
            $pre = $sections->get('fitout_checklist_pre');
            $post = $sections->get('fitout_checklist_post');
            $preHandover = $sections->get('pre_handover');

            $gmApprovedPost = ! empty($post?->data['checklist']['footer']['gm_approved']);

            return [
                'id' => $loo->id,
                'loo_number' => $loo->loo_number,
                'tenant_name' => ($loo->tenant ? $loo->tenant->name : null) ?? $loo->prospective_tenant_name ?? '—',
                'branch' => $loo->branch ? ['id' => $loo->branch->id, 'name' => $loo->branch->name, 'code' => $loo->branch->code] : null,
                'unit_code' => implode(', ', $this->unitCodes($loo, $unitCodeMap)) ?: '—',
                'status' => $loo->status,
                'current_stage' => $loo->current_stage,
                'checklist_pre' => [
                    'exists' => (bool) $pre,
                    'is_submitted' => (bool) $pre?->is_submitted,
                    'unlocked' => $this->progress->isSectionUnlocked($loo, 'fitout_checklist_pre'),
                ],
                'checklist_post' => [
                    'exists' => (bool) $post,
                    'is_submitted' => (bool) $post?->is_submitted,
                    'gm_approved' => $gmApprovedPost,
                    'unlocked' => $this->progress->isSectionUnlocked($loo, 'fitout_checklist_post'),
                ],
                'pre_handover' => [
                    'exists' => (bool) $preHandover,
                    'is_submitted' => (bool) $preHandover?->is_submitted,
                    'unlocked' => $this->progress->isSectionUnlocked($loo, 'pre_handover'),
                ],
                'created_at' => $loo->created_at?->format('d/m/Y'),
            ];
        });

        $branches = Branch::orderBy('name')->get(['id', 'name', 'code']);

        return Inertia::render('Loos/Fitout/Index', [
            'loos' => $loos,
            'summary' => $summary,
            'branches' => $branches,
            'filters' => $request->only(['search', 'branch_id', 'status', 'checklist_stage']),
        ]);
    }

    public function show(Loo $loo, Request $request)
    {
        $this->authorizeAccess($loo, $request);
        $loo->load(['branch', 'tenant', 'unit', 'sections.filler', 'history.user', 'priceAdjustmentConfirmer', 'psmContract.addendums']);

        $preSection = $loo->sections()->where('section_key', 'fitout_checklist_pre')->first();
        $postSection = $loo->sections()->where('section_key', 'fitout_checklist_post')->first();
        $preHandoverSection = $loo->sections()->where('section_key', 'pre_handover')->first();

        $preConfig = config('loo_sections.fitout_checklist_pre');
        $postConfig = config('loo_sections.fitout_checklist_post');
        $preHandoverConfig = config('loo_sections.pre_handover');

        // Semua pemegang `loos.view` bisa melihat; mengisi dibatasi per
        // departemen + gate pipeline (fase terkunci tidak bisa diisi).
        $terminal = in_array($loo->status, ['completed', 'cancelled'], true);
        $editableDepartments = $this->sections->editableFitoutDepartments($request->user());

        $canEditDepartments = ! $terminal && $editableDepartments !== [];
        $preUnlocked = $this->progress->isSectionUnlocked($loo, 'fitout_checklist_pre');
        $postUnlocked = $this->progress->isSectionUnlocked($loo, 'fitout_checklist_post');
        $preHandoverUnlocked = $this->progress->isSectionUnlocked($loo, 'pre_handover');
        $gmBlockedByPriceAdjustment = $this->progress->needsPriceAdjustment($loo);

        return Inertia::render('Loos/FitoutChecklist', [
            'loo' => $loo,
            'preSection' => $preSection,
            'postSection' => $postSection,
            'preHandoverSection' => $preHandoverSection,
            'preConfig' => $preConfig,
            'postConfig' => $postConfig,
            'preHandoverConfig' => $preHandoverConfig,
            'progress' => $this->progress->progress($loo),
            'priceAdjustment' => $this->progress->priceAdjustmentSummary($loo, $request->user()),
            'preHandoverDefaults' => $this->preHandover->buildDefaults($loo),
            'preHandoverContext' => $this->preHandover->buildContext($loo),
            'unitCodes' => $this->unitCodes($loo),
            'preUnlocked' => $preUnlocked,
            'postUnlocked' => $postUnlocked,
            'preHandoverUnlocked' => $preHandoverUnlocked,
            'canEditPre' => $canEditDepartments && $preUnlocked,
            'canEditPost' => $canEditDepartments && $postUnlocked,
            'canEditPreHandover' => ! $terminal && ! (bool) $preHandoverSection?->is_submitted && $preHandoverUnlocked && $request->user()->can('loos.tenant_mgmt_edit'),
            'editableDepartments' => $editableDepartments,
            'canGmAcknowledge' => ! $terminal && $postUnlocked && $request->user()->can('loos.fitout_approve'),
            'gmBlockedByPriceAdjustment' => $gmBlockedByPriceAdjustment,
            'postDocReadiness' => $this->postFitoutPdf->readiness($postSection?->data ?? [], $postConfig ?? []),
            'psmSummary' => $loo->psmContract?->toPublicSummary(),
            'canManagePsm' => $request->user()->can('psm.manage'),
        ]);
    }

    public function exportPostFitoutDoc(Loo $loo, Request $request)
    {
        $this->authorizeAccess($loo, $request);

        $config = config('loo_sections.fitout_checklist_post');
        abort_unless($config, 404);

        $section = $loo->sections()->where('section_key', 'fitout_checklist_post')->first();
        $data = $section?->data ?? [];
        $readiness = $this->postFitoutPdf->readiness($data, $config);

        if (! $readiness['all_departments_filled']) {
            $missing = implode(', ', $readiness['incomplete_departments']);
            abort(422, "Lengkapi seluruh item checklist semua divisi terlebih dahulu ({$missing}) sebelum mengunduh dokumen Setelah Fit Out.");
        }

        if (! $readiness['has_photos']) {
            abort(422, 'Unggah dan simpan minimal 1 foto dokumentasi Setelah Fit Out sebelum mengunduh dokumen.');
        }

        $pdf = $this->postFitoutPdf->buildPdf($loo, $data, $config);
        $safeNo = Str::slug($loo->loo_number ?: "loo-{$loo->id}");
        $filename = "Checklist-Setelah-Fitout-{$safeNo}.pdf";
        $disposition = $request->boolean('download') ? 'attachment' : 'inline';

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "{$disposition}; filename=\"{$filename}\"",
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function exportMeasurementDoc(Loo $loo, Request $request)
    {
        return $this->exportPreHandoverDoc($loo, $request, 'measurement');
    }

    public function exportHandoverDoc(Loo $loo, Request $request)
    {
        return $this->exportPreHandoverDoc($loo, $request, 'handover');
    }

    private function exportPreHandoverDoc(Loo $loo, Request $request, string $kind)
    {
        $this->authorizeAccess($loo, $request);

        $section = $loo->sections()->where('section_key', 'pre_handover')->first();
        abort_unless($section?->is_submitted, 422, 'Submit form Pengukuran Ulang terlebih dahulu sebelum membuka dokumen Berita Acara.');

        $loo->loadMissing(['branch', 'tenant', 'unit', 'sections']);
        $defaults = $this->preHandover->buildDefaults($loo);
        $saved = $section->data ?? [];

        $merged = $defaults;
        foreach ($saved as $key => $val) {
            if ($val !== null && $val !== '') {
                $merged[$key] = $val;
            }
        }
        $merged['room_photos'] = is_array($saved['room_photos'] ?? null) ? $saved['room_photos'] : [];

        $pdf = $kind === 'measurement'
            ? $this->pdfService->buildMeasurementPdf($loo, $merged)
            : $this->pdfService->buildHandoverPdf($loo, $merged);

        $safeNo = Str::slug($loo->loo_number ?: "loo-{$loo->id}");
        $prefix = $kind === 'measurement' ? 'BA-Pengukuran-Ruang' : 'BA-Serah-Terima-Ruang';
        $filename = "{$prefix}-{$safeNo}.pdf";
        $disposition = $request->boolean('download') ? 'attachment' : 'inline';

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "{$disposition}; filename=\"{$filename}\"",
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function signoffDepartment(Loo $loo, string $sectionKey, Request $request)
    {
        abort_unless(in_array($sectionKey, LooSectionService::FITOUT_CHECKLIST_KEYS, true), 404);
        $this->authorizeAccess($loo, $request);
        abort_if(in_array($loo->status, LooProgressService::TERMINAL, true), 422, 'LOO sudah selesai atau dibatalkan.');
        abort_unless($this->progress->isSectionUnlocked($loo, $sectionKey), 422, 'Checklist ini masih terkunci.');

        $validated = $request->validate([
            'department' => ['required', 'string'],
            'action' => ['required', 'in:sign,revoke'],
            'items' => ['nullable', 'array'],
            'tenant_name' => ['nullable', 'string', 'max:255'],
            'footer_date' => ['nullable', 'date'],
        ]);

        $config = config("loo_sections.{$sectionKey}");
        abort_unless($config, 404);

        $checklistField = collect($config['fields'] ?? [])->firstWhere('type', 'checklist_table');
        $departments = collect($checklistField['departments'] ?? [])->keyBy('key');

        $current = $loo->sections()->where('section_key', $sectionKey)->first();
        $data = $current?->data ?? [];

        if ($sectionKey === 'fitout_checklist_post' && ! empty($data['checklist']['footer']['gm_approved'])) {
            abort(422, 'Checklist sudah disetujui Deputy GM sehingga pengesahan tidak dapat diubah.');
        }

        $user = $request->user();
        $user->loadMissing('position:id,name');
        $editableDepts = $this->sections->editableFitoutDepartments($user);

        $deptKey = $validated['department'];
        $action = $validated['action'];

        // Pengesahan Pihak Penyewa pada Checklist Setelah Fitout (dicatat oleh Tenancy/Admin)
        if ($deptKey === 'tenant') {
            abort_unless($sectionKey === 'fitout_checklist_post', 422, 'Pengesahan penyewa hanya berlaku pada Checklist Setelah Fitout.');
            abort_unless(in_array('tenancy', $editableDepts, true), 403, 'Hanya tim Tenancy atau Admin yang berwenang mencatat pengesahan Pihak Penyewa.');

            $footer = is_array($data['checklist']['footer'] ?? null) ? $data['checklist']['footer'] : [];

            if ($action === 'sign') {
                abort_if(! empty($footer['tenant_signed']), 422, 'Pengesahan Pihak Penyewa sudah tercatat.');

                $tenantName = trim((string) ($validated['tenant_name'] ?? ($footer['tenant_name'] ?? '')));
                abort_if($tenantName === '', 422, 'Isi nama Pihak Penyewa sebelum mencatat pengesahan.');

                $nowUtc = now();
                $nowWita = $nowUtc->copy()->timezone('Asia/Makassar');
                $code = $this->makeVerificationCode($loo->id, $sectionKey, 'TNT', $user->id, $nowUtc->toIso8601String());

                $data['checklist']['footer'] = array_merge($footer, [
                    'date' => ! empty($validated['footer_date']) ? $validated['footer_date'] : ($footer['date'] ?? $nowWita->format('Y-m-d')),
                    'tenant_name' => $tenantName,
                    'tenant_signed' => true,
                    'tenant_signed_at' => $nowUtc->toIso8601String(),
                    'tenant_recorded_by' => $user->id,
                    'tenant_recorded_by_name' => $user->name,
                    'tenant_verification_code' => $code,
                ]);

                DB::transaction(function () use ($loo, $sectionKey, $config, $data, $user, $current, $tenantName, $code) {
                    $this->persistChecklistData($loo, $sectionKey, $config['label'], $data, $user, $current);
                    $this->state->log($loo, $user, 'fitout_signed_off', [], [
                        'section_key' => $sectionKey,
                        'department' => 'tenant',
                        'department_label' => 'Pihak Penyewa',
                        'tenant_name' => $tenantName,
                        'verification_code' => $code,
                    ]);
                    $this->state->syncStatus($loo, $user);
                });

                return back()->with('success', "Pengesahan Pihak Penyewa berhasil dicatat secara digital ({$code}).");
            }

            $data['checklist']['footer'] = array_merge($footer, [
                'tenant_signed' => false,
                'tenant_signed_at' => null,
                'tenant_recorded_by' => null,
                'tenant_recorded_by_name' => null,
                'tenant_verification_code' => null,
            ]);

            DB::transaction(function () use ($loo, $sectionKey, $config, $data, $user, $current) {
                $this->persistChecklistData($loo, $sectionKey, $config['label'], $data, $user, $current);
                $this->state->log($loo, $user, 'fitout_signoff_revoked', [], [
                    'section_key' => $sectionKey,
                    'department' => 'tenant',
                    'department_label' => 'Pihak Penyewa',
                ]);
            });

            return back()->with('success', 'Pengesahan Pihak Penyewa dibatalkan.');
        }

        // Pengesahan digital per departemen
        abort_unless($departments->has($deptKey), 422, 'Departemen tidak valid untuk checklist ini.');
        $deptConfig = $departments->get($deptKey);
        abort_unless(in_array($deptKey, $editableDepts, true), 403, 'Tidak berwenang mengesahkan bagian '.$deptConfig['label'].'.');

        // Simpan item terbaru departemen secara atomik agar isian belum tersimpan tidak hilang saat klik Sahkan.
        if (array_key_exists('items', $validated) && is_array($validated['items'])) {
            $sanitizedItems = [];
            foreach (array_keys($deptConfig['items'] ?? []) as $itemKey) {
                $posted = $validated['items'][$itemKey] ?? [];
                $status = $posted['status'] ?? null;
                $sanitizedItems[$itemKey] = [
                    'status' => in_array($status, ['Ok', 'Tidak'], true) ? $status : null,
                    'keterangan' => isset($posted['keterangan']) && $posted['keterangan'] !== '' ? (string) $posted['keterangan'] : null,
                ];
            }
            $data['checklist'][$deptKey]['items'] = $sanitizedItems;
        }

        if ($action === 'sign') {
            abort_if(! empty($data['checklist'][$deptKey]['signoff']['signed']), 422, "Bagian {$deptConfig['label']} sudah disahkan.");

            $items = $data['checklist'][$deptKey]['items'] ?? [];
            $itemKeys = array_keys($deptConfig['items'] ?? []);
            $totalCount = count($itemKeys);
            $filledCount = collect($itemKeys)
                ->filter(fn ($k) => in_array($items[$k]['status'] ?? null, ['Ok', 'Tidak'], true))
                ->count();

            abort_if(
                $totalCount > 0 && $filledCount < $totalCount,
                422,
                "Lengkapi seluruh item checklist {$deptConfig['label']} ({$filledCount}/{$totalCount} terisi) sebelum mengesahkan."
            );

            $nowUtc = now();
            $nowWita = $nowUtc->copy()->timezone('Asia/Makassar');
            $daysId = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
            $shortMap = [
                'legal' => 'LGL',
                'finance' => 'FIN',
                'tenancy' => 'TNC',
                'engineering' => 'ENG',
                'kontraktor' => 'KTR',
            ];
            $short = $shortMap[$deptKey] ?? strtoupper(substr($deptKey, 0, 3));
            $code = $this->makeVerificationCode($loo->id, $sectionKey, $short, $user->id, $nowUtc->toIso8601String());

            $data['checklist'][$deptKey]['signoff'] = [
                'signed' => true,
                'signed_by' => $user->id,
                'name' => $user->name,
                'position' => $user->position?->name ?: $deptConfig['label'],
                'day' => $daysId[$nowWita->dayOfWeek],
                'date' => $nowWita->format('Y-m-d'),
                'signed_at' => $nowUtc->toIso8601String(),
                'verification_code' => $code,
            ];

            DB::transaction(function () use ($loo, $sectionKey, $config, $data, $user, $current, $deptKey, $deptConfig, $code) {
                $this->persistChecklistData($loo, $sectionKey, $config['label'], $data, $user, $current);
                $this->state->log($loo, $user, 'fitout_signed_off', [], [
                    'section_key' => $sectionKey,
                    'department' => $deptKey,
                    'department_label' => $deptConfig['label'],
                    'verification_code' => $code,
                ]);
                $this->state->syncStatus($loo, $user);
            });

            return back()->with('success', "Bagian {$deptConfig['label']} berhasil disahkan secara digital ({$code}).");
        }

        $data['checklist'][$deptKey]['signoff'] = [
            'signed' => false,
            'signed_by' => null,
            'name' => null,
            'position' => null,
            'day' => null,
            'date' => null,
            'signed_at' => null,
            'verification_code' => null,
        ];

        DB::transaction(function () use ($loo, $sectionKey, $config, $data, $user, $current, $deptKey, $deptConfig) {
            $this->persistChecklistData($loo, $sectionKey, $config['label'], $data, $user, $current);
            $this->state->log($loo, $user, 'fitout_signoff_revoked', [], [
                'section_key' => $sectionKey,
                'department' => $deptKey,
                'department_label' => $deptConfig['label'],
            ]);
        });

        return back()->with('success', "Pengesahan bagian {$deptConfig['label']} dibatalkan.");
    }

    public function acknowledgeGm(Loo $loo, Request $request)
    {
        $this->authorizeAccess($loo, $request);
        abort_unless($request->user()->can('loos.fitout_approve'), 403, 'Hanya Deputy GM yang bisa approve.');
        abort_unless($this->progress->isSectionUnlocked($loo, 'fitout_checklist_post'), 422, 'Checklist Setelah Fitout belum dapat di-approve.');
        abort_if(
            $this->progress->needsPriceAdjustment($loo),
            422,
            'Penyesuaian harga oleh Accounting harus dikonfirmasi terlebih dahulu sebelum persetujuan akhir Deputy GM.'
        );

        $sectionKey = 'fitout_checklist_post';
        $config = config("loo_sections.{$sectionKey}");
        abort_unless($config, 404);

        $current = $loo->sections()->where('section_key', $sectionKey)->first();
        abort_unless($current?->is_submitted, 422, 'Checklist Setelah Fitout harus disubmit dulu sebelum di-approve.');

        $user = $request->user();
        $user->loadMissing('position:id,name');
        $signedAt = now()->toIso8601String();
        $code = $this->makeVerificationCode($loo->id, $sectionKey, 'DGM', $user->id, $signedAt);

        $data = $current->data ?? [];
        $data['checklist']['footer']['gm_name'] = $user->name;
        $data['checklist']['footer']['gm_position'] = $user->position?->name ?: 'Deputy General Manager';
        $data['checklist']['footer']['gm_approved'] = true;
        $data['checklist']['footer']['gm_approved_at'] = $signedAt;
        $data['checklist']['footer']['gm_approved_by'] = $user->id;
        $data['checklist']['footer']['gm_verification_code'] = $code;

        $this->state->fillSection(
            $loo,
            $sectionKey,
            $config['label'],
            $data,
            $user,
            true
        );

        return back()->with('success', "Checklist Fitout berhasil disetujui secara digital oleh Deputy GM ({$code}).");
    }

    private function persistChecklistData(Loo $loo, string $sectionKey, string $label, array $data, $user, ?LooSection $current): LooSection
    {
        return LooSection::updateOrCreate(
            ['loo_id' => $loo->id, 'section_key' => $sectionKey],
            [
                'section_label' => $label,
                'data' => $data,
                'filled_by' => $user->id,
                'filled_at' => now(),
                'is_submitted' => (bool) ($current?->is_submitted ?? false),
                'submitted_at' => $current?->submitted_at,
            ]
        );
    }

    private function makeVerificationCode(int $looId, string $sectionKey, string $deptCode, int $userId, string $timestamp): string
    {
        $hash = strtoupper(substr(hash('sha256', "{$looId}|{$sectionKey}|{$deptCode}|{$userId}|{$timestamp}|".config('app.key')), 0, 6));

        return "SIG-{$looId}-{$deptCode}-{$hash}";
    }

    /**
     * @return array<int, int>
     */
    private function extractUnitIds(Loo $loo): array
    {
        return $this->preHandover->extractUnitIds($loo);
    }

    /**
     * @return array<int, string>
     */
    private function unitCodeMapFor(iterable $loos): array
    {
        $allIds = [];
        foreach ($loos as $loo) {
            foreach ($this->extractUnitIds($loo) as $id) {
                $allIds[$id] = true;
            }
        }

        if ($allIds === []) {
            return [];
        }

        return Unit::whereIn('id', array_keys($allIds))
            ->orderBy('unit_number')
            ->pluck('unit_code', 'id')
            ->all();
    }

    /**
     * Kode unit gabungan dari section tenant; fallback unit primary.
     *
     * @return array<int, string>
     */
    private function unitCodes(Loo $loo, ?array $unitCodeMap = null): array
    {
        $ids = $this->extractUnitIds($loo);

        if ($unitCodeMap !== null) {
            $codes = [];
            foreach ($unitCodeMap as $id => $code) {
                if (in_array((int) $id, $ids, true)) {
                    $codes[] = $code;
                }
            }

            if ($codes !== []) {
                return $codes;
            }
        } else {
            $codes = $ids === []
                ? collect()
                : Unit::whereIn('id', $ids)->orderBy('unit_number')->pluck('unit_code');

            if ($codes->isNotEmpty()) {
                return $codes->all();
            }
        }

        return $loo->unit?->unit_code ? [$loo->unit->unit_code] : [];
    }

    private function authorizeAccess(Loo $loo, Request $request): void
    {
        $user = $request->user();
        abort_unless($loo->branch_id === $user->branch_id || $user->canViewAllBranches(), 403);
    }
}

<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\Loo;
use App\Models\Unit;
use App\Services\BranchScopeService;
use App\Services\LooProgressService;
use App\Services\LooSectionService;
use App\Services\LooStateService;
use App\Services\PreHandoverWordService;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Inertia\Inertia;

class LooFitoutController extends Controller
{
    public function __construct(
        private BranchScopeService $branchScope,
        private LooStateService $state,
        private LooSectionService $sections,
        private LooProgressService $progress,
        private PreHandoverWordService $wordService,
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
        $loo->load(['branch', 'tenant', 'unit', 'sections.filler', 'history.user', 'priceAdjustmentConfirmer']);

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
            'preHandoverDefaults' => $this->buildPreHandoverDefaults($loo),
            'unitCodes' => $this->unitCodes($loo),
            'canEditPre' => $canEditDepartments && $preUnlocked,
            'canEditPost' => $canEditDepartments && $postUnlocked,
            'canEditPreHandover' => ! $terminal && $preHandoverUnlocked && $request->user()->can('loos.tenant_mgmt_edit'),
            'editableDepartments' => $editableDepartments,
            'canGmAcknowledge' => ! $terminal && $postUnlocked && $request->user()->can('loos.fitout_approve'),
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
        abort_unless($section?->is_submitted, 422, 'Submit form Pengukuran Ulang terlebih dahulu sebelum mengunduh dokumen.');

        $loo->loadMissing(['branch', 'tenant', 'unit', 'sections']);
        $defaults = $this->buildPreHandoverDefaults($loo);
        $saved = $section->data ?? [];

        $merged = $defaults;
        foreach ($saved as $key => $val) {
            if ($val !== null && $val !== '') {
                $merged[$key] = $val;
            }
        }
        $merged['room_photos'] = is_array($saved['room_photos'] ?? null) ? $saved['room_photos'] : [];

        $path = $kind === 'measurement'
            ? $this->wordService->generateMeasurementDoc($loo, $merged)
            : $this->wordService->generateHandoverDoc($loo, $merged);

        $safeNo = Str::slug($loo->loo_number ?: "loo-{$loo->id}");
        $prefix = $kind === 'measurement' ? 'BA-Pengukuran-Ruang' : 'BA-Serah-Terima-Ruang';

        return response()->download($path, "{$prefix}-{$safeNo}.docx", [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        ])->deleteFileAfterSend(true);
    }

    private function buildPreHandoverDefaults(Loo $loo): array
    {
        $loo->loadMissing(['branch', 'tenant', 'unit', 'sections']);

        $branchCode = strtoupper((string) ($loo->branch?->code ?? ''));
        $branchDefaults = config("loo.ba_defaults.{$branchCode}", []);
        $mgmt = $loo->sections->firstWhere('section_key', 'manajemen_tenant')?->data ?? [];

        $unitIds = $this->extractUnitIds($loo);
        $units = $unitIds === []
            ? collect()
            : Unit::whereIn('id', $unitIds)->orderBy('unit_number')->get(['id', 'unit_code', 'floor', 'block', 'unit_number']);

        if ($units->isEmpty() && $loo->unit) {
            $units = collect([$loo->unit]);
        }

        $firstUnit = $units->first();
        $unitFloor = (string) ($firstUnit?->floor ?? '');
        $unitBlock = $units->pluck('block')->filter()->unique()->implode(', ');
        $unitNumber = $units->pluck('unit_number')->filter()->unique()->implode(', ');

        if ($units->count() === 1 && $firstUnit) {
            $floorLabel = is_numeric($unitFloor) ? "Lantai {$unitFloor}" : $unitFloor;
            $blockLabel = $unitBlock !== '' ? (Str::startsWith(strtolower($unitBlock), 'blok') ? $unitBlock : "Blok {$unitBlock}") : '';
            $numberLabel = $unitNumber !== '' ? "No. {$unitNumber}" : '';
            $unitLocation = collect([$floorLabel, $blockLabel, $numberLabel])->filter()->implode(' ');
        } else {
            $unitLocation = $units->pluck('unit_code')->filter()->implode(', ');
        }

        $initialArea = $this->progress->initialAreaSqm($loo);
        $today = now()->timezone('Asia/Makassar')->toDateString();

        return [
            'ba_measurement_number' => '',
            'measurement_date' => $today,
            'first_party_name' => $branchDefaults['first_party_name'] ?? '',
            'first_party_position' => $branchDefaults['first_party_position'] ?? 'Deputy General Manager',
            'first_party_address' => $branchDefaults['first_party_address'] ?? '',
            'first_party_phone' => $branchDefaults['first_party_phone'] ?? '',
            'second_party_name' => (string) ($mgmt['contact_person_name'] ?? ''),
            'second_party_store_name' => (string) ($mgmt['brand_name'] ?? $loo->tenant?->name ?? $loo->prospective_tenant_name ?? ''),
            'second_party_position' => 'Penanggung Jawab',
            'second_party_phone' => (string) ($mgmt['contact_person_phone'] ?? ''),
            'unit_location' => $unitLocation,
            'measured_area_sqm' => $initialArea !== null ? (string) $initialArea : '',
            'ba_handover_number' => '',
            'handover_city' => $branchDefaults['handover_city'] ?? ($loo->branch?->name ?? ''),
            'handover_signed_date' => $today,
            'unit_floor' => $unitFloor,
            'unit_block' => $unitBlock,
            'unit_number' => $unitNumber,
            'condition_ceiling' => '',
            'condition_floor' => '',
            'condition_wall' => '',
            'condition_door' => '',
            'electric_meter' => '',
            'electric_kwh' => '',
            'electric_switch' => '',
            'electric_mcb' => '',
            'mech_ducting' => '',
            'mech_sprinkler' => '',
            'mech_smoke_detector' => '',
            'condition_shopfront' => '',
            'keys_condition' => '',
            'documentation_note' => '',
        ];
    }

    public function acknowledgeGm(Loo $loo, Request $request)
    {
        $this->authorizeAccess($loo, $request);
        abort_unless($request->user()->can('loos.fitout_approve'), 403, 'Hanya Deputy GM yang bisa approve.');
        abort_unless($this->progress->isSectionUnlocked($loo, 'fitout_checklist_post'), 422, 'Checklist Setelah Fitout belum dapat di-approve.');

        $sectionKey = 'fitout_checklist_post';
        $config = config("loo_sections.{$sectionKey}");
        abort_unless($config, 404);

        $current = $loo->sections()->where('section_key', $sectionKey)->first();
        abort_unless($current?->is_submitted, 422, 'Checklist Setelah Fitout harus disubmit dulu sebelum di-approve.');

        $data = $current->data ?? [];
        $data['checklist']['footer']['gm_name'] = $request->user()->name;
        $data['checklist']['footer']['gm_approved'] = true;
        $data['checklist']['footer']['gm_approved_at'] = now()->toIso8601String();
        $data['checklist']['footer']['gm_approved_by'] = $request->user()->id;

        $this->state->fillSection(
            $loo,
            $sectionKey,
            $config['label'],
            $data,
            $request->user(),
            true
        );

        return back()->with('success', 'Checklist Fitout berhasil disetujui Deputy GM.');
    }

    /**
     * @return array<int, int>
     */
    private function extractUnitIds(Loo $loo): array
    {
        $section = $loo->sections->firstWhere('section_key', 'manajemen_tenant');
        $data = $section?->data ?? [];
        $ids = LooSectionService::decodeList($data['unit_ids'] ?? ($data['unit_id'] ?? []));

        if ($ids === [] && $loo->unit_id) {
            $ids = [$loo->unit_id];
        }

        return array_values(array_unique(array_map('intval', $ids)));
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

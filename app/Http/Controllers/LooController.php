<?php

namespace App\Http\Controllers;

use App\Exports\LoosExport;
use App\Models\Branch;
use App\Models\Loo;
use App\Models\LooAttachment;
use App\Models\ProductCategory;
use App\Models\Tenant;
use App\Models\TenantCategory;
use App\Models\Unit;
use App\Models\UnitGroup;
use App\Models\User;
use App\Services\BranchScopeService;
use App\Services\LooBaNumberService;
use App\Services\LooPreHandoverService;
use App\Services\LooProgressService;
use App\Services\LooSectionService;
use App\Services\LooStateService;
use App\Services\NotificationService;
use App\Services\PsmService;
use App\Services\UnitPackageService;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Maatwebsite\Excel\Facades\Excel;

class LooController extends Controller
{
    public function __construct(
        private BranchScopeService $branchScope,
        private LooStateService $state,
        private LooSectionService $sections,
        private LooProgressService $progress,
        private LooPreHandoverService $preHandover,
        private LooBaNumberService $baNumbers,
        private NotificationService $notifications,
        private UnitPackageService $packages,
        private PsmService $psmService,
    ) {}

    private const STATUSES = [
        'draft' => 'Draft',
        'pengisian_divisi' => 'Pengisian Divisi',
        'pengukuran_ulang' => 'Pengukuran Ulang',
        'penyesuaian_harga' => 'Penyesuaian Harga',
        'sebelum_fitout' => 'Sebelum Fitout',
        'setelah_fitout' => 'Setelah Fitout',
        'completed' => 'Completed',
        'cancelled' => 'Cancelled',
    ];

    private const STAGES = [
        'marketing' => 'Pengisian Divisi',
        'pre_handover' => 'Pengukuran Ulang',
        'accounting' => 'Penyesuaian Harga',
        'ba_handover' => 'Sebelum Fitout',
        'fitout' => 'Setelah Fitout',
        'completed' => 'Completed',
    ];

    private const FILE_LABELS = [
        'cover_file' => 'Cover LOO',
        'isi_file' => 'Isi LOO',
    ];

    // Role ini hanya boleh membuka file Cover LOO.
    private const COVER_ONLY_ROLES = ['tenancy_staff', 'tenant_mgmt'];

    public function index(Request $request)
    {
        $query = $this->filteredQuery($request)
            ->with([
                'branch:id,name,code',
                'tenant:id,name',
                'tenantCategory:id,name',
                'unit:id,unit_code',
                'marketing:id,name',
                'sections:id,loo_id,section_key,is_submitted,data,filled_at,submitted_at',
            ]);

        $summary = (clone $query)
            ->selectRaw('count(*) as total')
            ->selectRaw('sum(status = "draft") as draft')
            ->selectRaw('sum(status = "pengisian_divisi") as pengisian_divisi')
            ->selectRaw('sum(status = "pengukuran_ulang") as pengukuran_ulang')
            ->selectRaw('sum(status = "penyesuaian_harga") as penyesuaian_harga')
            ->selectRaw('sum(status = "sebelum_fitout") as sebelum_fitout')
            ->selectRaw('sum(status = "setelah_fitout") as setelah_fitout')
            ->selectRaw('sum(status = "completed") as completed')
            ->selectRaw('sum(status = "cancelled") as cancelled')
            ->first()
            ->only(array_keys(self::STATUSES));

        $paginator = $query->paginate(15)->withQueryString();
        $unitCodeMap = $this->unitCodeMapFor($paginator->getCollection());
        $divisionKeys = config('loo.pipeline.pengisian_divisi.sections', ['legalitas', 'biaya_termin', 'manajemen_tenant']);

        $loos = $paginator->through(function (Loo $loo) use ($unitCodeMap, $divisionKeys) {
            $loo->status_detail = $this->progress->summaryLine($loo);
            $loo->unit_codes = $this->resolveUnitCodes($loo, $unitCodeMap);

            $sectionMap = $loo->sections->keyBy('section_key');
            $done = collect($divisionKeys)->filter(fn ($key) => (bool) $sectionMap->get($key)?->is_submitted)->count();
            $loo->division_progress = [
                'done' => $done,
                'total' => count($divisionKeys),
            ];

            return $loo;
        });

        return Inertia::render('Loos/Index', [
            'loos' => $loos,
            'summary' => $summary,
            'filters' => $request->only(['search', 'status', 'current_stage']),
            'statusOptions' => $this->options(self::STATUSES),
            'stageOptions' => $this->options(self::STAGES),
        ]);
    }

    /**
     * @return array<int, string>
     */
    private function unitCodeMapFor(iterable $loos): array
    {
        $allIds = [];
        foreach ($loos as $loo) {
            foreach ($this->preHandover->extractUnitIds($loo) as $id) {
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
     * @return array<int, string>
     */
    private function resolveUnitCodes(Loo $loo, array $unitCodeMap): array
    {
        $ids = $this->preHandover->extractUnitIds($loo);
        $codes = [];

        foreach ($unitCodeMap as $id => $code) {
            if (in_array((int) $id, $ids, true)) {
                $codes[] = $code;
            }
        }

        if ($codes !== []) {
            return $codes;
        }

        return $loo->unit?->unit_code ? [$loo->unit->unit_code] : [];
    }

    public function export(Request $request)
    {
        $user = $request->user();
        $hideFinancial = $user->hasAnyRole(self::COVER_ONLY_ROLES)
            || ($this->isTenantRole($user) && ! $user->can('loos.accounting_edit'));

        return Excel::download(
            new LoosExport($this->filteredQuery($request), $hideFinancial),
            'rekap-loo-'.now()->format('Y-m-d').'.xlsx'
        );
    }

    private function filteredQuery(Request $request): Builder
    {
        $query = Loo::query()
            ->when($request->search, fn ($q) => $q->where(fn ($w) => $w
                ->where('loo_number', 'like', "%{$request->search}%")
                ->orWhere('prospective_tenant_name', 'like', "%{$request->search}%")))
            ->when($request->status, fn ($q) => $q->where('status', $request->status))
            ->when($request->current_stage, fn ($q) => $q->where('current_stage', $request->current_stage))
            ->latest();

        $this->branchScope->apply($query, $request->user());

        return $query;
    }

    public function create(Request $request)
    {
        return Inertia::render('Loos/Create', [
            'branches' => Branch::orderBy('name')->get(['id', 'name', 'code']),
            'tenants' => $this->activeTenants($request->user()),
        ]);
    }

    public function store(Request $request)
    {
        $data = $this->validated($request);
        $branch = Branch::findOrFail($data['branch_id']);

        $loo = Loo::create([
            ...$data,
            ...$this->storeFiles($request, []),
            'marketing_id' => $request->user()->id,
            'loo_number' => Loo::generateLooNumber($branch->code, now()->year),
            'status' => 'draft',
            'current_stage' => 'marketing',
        ]);

        $this->storeAttachments($request, $loo);
        $this->state->log($loo, $request->user(), 'created');
        $this->notifyLooViewers($loo, $request->user());

        return redirect()->route('loos.show', $loo->id)->with('success', 'LOO berhasil dibuat.');
    }

    public function show(Loo $loo, Request $request)
    {
        $this->authorizeAccess($loo, $request);
        $loo->load(['branch', 'tenant.tenantCategory', 'tenantCategory', 'marketing', 'unit', 'sections.filler', 'history.user', 'priceAdjustmentConfirmer', 'psmContract.addendums']);

        $tenantSection = $loo->sections->firstWhere('section_key', 'manajemen_tenant');
        $unitIds = $this->unitIdsFor($loo, $tenantSection);

        // Data lama menyimpan list sebagai string JSON; normalkan supaya form
        // langsung menerima array.
        if ($tenantSection) {
            $data = $tenantSection->data ?? [];
            $data['unit_ids'] = $unitIds;
            $data['unit_group_id'] = $data['unit_group_id'] ?? null;
            $data['product_categories'] = LooSectionService::decodeList($data['product_categories'] ?? []);
            $tenantSection->data = $data;
        }

        $units = Unit::whereIn('id', $unitIds)
            ->with(['activeTenancy.tenant'])
            ->orderBy('unit_number')
            ->get(['id', 'unit_code']);

        $looTenantId = $loo->tenant_id ? (int) $loo->tenant_id : null;
        $tenantPackages = $looTenantId
            ? $this->packages->packagesForTenants([$looTenantId], $loo->branch_id)
            : [];
        $package = $looTenantId ? ($tenantPackages[$looTenantId] ?? []) : [];

        $unitGroupId = $tenantSection?->data['unit_group_id'] ?? null;
        $unitGroupName = $unitGroupId ? UnitGroup::find($unitGroupId)?->name : null;

        $selectedCatId = $tenantSection?->data['tenant_category_id'] ?? null;
        $tenantCategoryName = $selectedCatId
            ? TenantCategory::whereKey($selectedCatId)->value('name')
            : ($loo->tenantCategory?->name ?? $loo->tenant?->tenantCategory?->name);

        $unitGroups = UnitGroup::where('branch_id', $loo->branch_id)
            ->where('is_active', true)
            ->with(['units' => fn ($q) => $q->orderBy('unit_number')])
            ->orderBy('name')
            ->get()
            ->map(fn (UnitGroup $group) => [
                'id' => $group->id,
                'name' => $group->name,
                'unit_ids' => $group->units->pluck('id')->map(fn ($id) => (int) $id)->values()->all(),
                'units_label' => $group->units->pluck('unit_code')->implode(', '),
            ])
            ->values();

        return Inertia::render('Loos/Show', [
            'loo' => $loo,
            'sectionConfigs' => config('loo_sections'),
            'canEditSections' => $this->editableSectionKeys($loo, $request->user()),
            'visibleSectionKeys' => $this->visibleSectionKeys($loo, $request->user()),
            'readOnlySections' => $this->readOnlySections($loo, $request->user()),
            'canEditLoo' => $request->user()->can('loos.edit'),
            'canCancel' => $this->canCancel($loo, $request->user()),
            'files' => $this->accessibleFiles($loo, $request->user()),
            'attachments' => $request->user()->hasAnyRole(self::COVER_ONLY_ROLES)
                ? []
                : $this->attachmentRows($loo),
            'progress' => $this->progress->progress($loo),
            'priceAdjustment' => $this->progress->priceAdjustmentSummary($loo, $request->user()),
            'unitCodes' => $units->pluck('unit_code')->all(),
            'unitGroupName' => $unitGroupName,
            'tenantCategoryName' => $tenantCategoryName,
            'options' => [
                'productCategories' => ProductCategory::orderBy('name')->get(['id', 'name']),
                'tenantCategories' => TenantCategory::orderBy('name')->get(['id', 'name']),
                'units' => $units->map(function (Unit $unit) use ($looTenantId, $package) {
                    $tenantId = $unit->activeTenancy?->tenant_id
                        ? (int) $unit->activeTenancy->tenant_id
                        : null;

                    return [
                        'id' => $unit->id,
                        'name' => $unit->unit_code,
                        'tenant_id' => $tenantId,
                        'tenant_name' => $unit->activeTenancy?->tenant?->name,
                        'package' => $looTenantId && $tenantId === $looTenantId ? $package : [],
                    ];
                })->values(),
                'unitGroups' => $unitGroups,
            ],
            'psm' => $this->psmService->serializeForUser($loo->psmContract, $request->user()),
            'psmPrefill' => (! $loo->psmContract && $request->user()->can('psm.manage') && $loo->status !== 'cancelled')
                ? $this->psmService->buildPrefillFromLoo($loo)
                : null,
            'psmPermissions' => [
                'canView' => $request->user()->can('psm.view'),
                'canViewDocuments' => $request->user()->can('psm.view_documents') || $request->user()->can('psm.manage'),
                'canManage' => $request->user()->can('psm.manage'),
            ],
            'psmMeta' => $request->user()->can('psm.manage')
                ? [
                    'statuses' => config('psm.statuses'),
                    'addendum_statuses' => config('psm.addendum_statuses'),
                    'change_types' => config('psm.change_types'),
                    'termination_reasons' => config('psm.termination_reasons'),
                    'transfer_types' => config('psm.transfer_types'),
                ]
                : null,
        ]);
    }

    /**
     * Servis file LOO ter-auth (storage private). Cover terbuka untuk semua
     * pemilik loos.view; file lain hanya untuk role di luar COVER_ONLY_ROLES.
     */
    public function file(Request $request, Loo $loo, string $key)
    {
        $this->authorizeAccess($loo, $request);

        $column = $this->fileColumns()[$key] ?? null;
        abort_unless($column, 404);

        $coverOnly = $key !== 'cover_file'
            && $request->user()->hasAnyRole(self::COVER_ONLY_ROLES);
        abort_if($coverOnly, 403, 'Anda hanya dapat membuka file Cover LOO.');

        $path = $loo->{$column};
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        $mime = match (strtolower(Str::afterLast($path, '.'))) {
            'pdf' => 'application/pdf',
            'jpg', 'jpeg' => 'image/jpeg',
            'png' => 'image/png',
            default => 'application/octet-stream',
        };

        return response(Storage::disk('local')->get($path), 200, [
            'Content-Type' => $mime,
            'Content-Disposition' => 'inline; filename="'.basename($path).'"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * Servis dokumen pendukung (disk private). Role COVER_ONLY_ROLES tidak
     * berhak membukanya — sama seperti file LOO selain Cover.
     */
    public function sectionFile(Request $request, Loo $loo)
    {
        $this->authorizeAccess($loo, $request);

        $sectionKey = (string) $request->route('section');
        abort_unless(array_key_exists($sectionKey, config('loo_sections')), 404);

        $path = (string) $request->query('path');
        $section = $loo->sections()->where('section_key', $sectionKey)->firstOrFail();
        abort_unless(
            Str::startsWith($path, "loos/{$loo->id}/sections/")
                && ! Str::contains($path, ['..', '\\'])
                && $this->containsStoredSectionFile($section->data ?? [], $path)
                && $this->hasSectionFilePermission($request, $sectionKey, $path, $section->data ?? []),
            404
        );
        abort_unless(Storage::disk('public')->exists($path), 404);

        return response()->file(Storage::disk('public')->path($path), [
            'Content-Disposition' => 'inline; filename="'.basename($path).'"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function hasSectionFilePermission(Request $request, string $sectionKey, string $path, array $sectionData): bool
    {
        if (in_array($sectionKey, [...LooSectionService::FITOUT_CHECKLIST_KEYS, 'pre_handover'], true)) {
            return true;
        }

        $user = $request->user();

        if ($user->can(config("loo_sections.{$sectionKey}.permission"))) {
            return true;
        }

        if ($this->isTenantRole($user)) {
            $readonlyFields = config("loo.tenant_view.readonly_sections.{$sectionKey}", []);

            foreach ($readonlyFields as $field) {
                if (! array_key_exists($field, $sectionData)) {
                    continue;
                }
                if ($sectionData[$field] === $path
                    || (is_array($sectionData[$field]) && $this->containsStoredSectionFile($sectionData[$field], $path))) {
                    return true;
                }
            }
        }

        return false;
    }

    private function containsStoredSectionFile(array $data, string $path): bool
    {
        foreach ($data as $value) {
            if ($value === $path) {
                return true;
            }
            if (is_array($value) && $this->containsStoredSectionFile($value, $path)) {
                return true;
            }
        }

        return false;
    }

    public function attachmentFile(Request $request, Loo $loo, LooAttachment $attachment)
    {
        $this->authorizeAccess($loo, $request);

        abort_unless($attachment->loo_id === $loo->id, 404);
        abort_if(
            $request->user()->hasAnyRole(self::COVER_ONLY_ROLES),
            403,
            'Anda tidak berhak membuka dokumen pendukung.'
        );
        abort_unless(Storage::disk('local')->exists($attachment->path), 404);

        $mime = $attachment->mime ?: 'application/octet-stream';

        return response(Storage::disk('local')->get($attachment->path), 200, [
            'Content-Type' => $mime,
            'Content-Disposition' => 'inline; filename="'.$attachment->original_name.'"',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    /**
     * Pencarian unit untuk dropdown form section (server-side, maks 50 baris).
     */
    public function units(Request $request, Loo $loo)
    {
        $this->authorizeAccess($loo, $request);

        $search = trim((string) $request->query('search'));

        $units = Unit::where('branch_id', $loo->branch_id)
            ->where('usage_type', 'tenant')
            ->where('is_active', true)
            ->whereDoesntHave('group')
            ->with(['activeTenancy.tenant'])
            ->when($search !== '', fn ($q) => $q->where(fn ($w) => $w
                ->where('unit_code', 'like', "%{$search}%")
                ->orWhere('floor', 'like', "%{$search}%")
                ->orWhere('block', 'like', "%{$search}%")
                ->orWhere('unit_number', 'like', "%{$search}%")))
            ->orderBy('floor')
            ->orderBy('block')
            ->orderBy('unit_number')
            ->limit(50)
            ->get(['id', 'unit_code']);

        $looTenantId = $loo->tenant_id ? (int) $loo->tenant_id : null;

        $tenantPackages = $looTenantId
            ? $this->packages->packagesForTenants([$looTenantId], $loo->branch_id)
            : [];
        $package = $looTenantId ? ($tenantPackages[$looTenantId] ?? []) : [];

        return response()->json($units->map(function (Unit $unit) use ($looTenantId, $package) {
            $tenantId = $unit->activeTenancy?->tenant_id
                ? (int) $unit->activeTenancy->tenant_id
                : null;

            return [
                'id' => $unit->id,
                'name' => $unit->unit_code,
                'tenant_id' => $tenantId,
                'tenant_name' => $unit->activeTenancy?->tenant?->name,
                'package' => $looTenantId && $tenantId === $looTenantId ? $package : [],
            ];
        })->values());
    }

    public function edit(Loo $loo, Request $request)
    {
        $this->authorizeAccess($loo, $request);
        abort_unless($this->headerEditable($loo), 422, 'LOO yang sudah masuk tahap pengukuran ulang tidak bisa diubah.');

        return Inertia::render('Loos/Create', [
            'loo' => $loo,
            'branches' => Branch::orderBy('name')->get(['id', 'name', 'code']),
            'tenants' => Tenant::where('branch_id', $loo->branch_id)->where('is_active', true)->get(['id', 'name']),
            'attachments' => $this->attachmentRows($loo),
        ]);
    }

    public function update(Request $request, Loo $loo)
    {
        $this->authorizeAccess($loo, $request);
        abort_unless($this->headerEditable($loo), 422, 'LOO yang sudah masuk tahap pengukuran ulang tidak bisa diubah.');

        $loo->update([
            ...$this->validated($request),
            ...$this->storeFiles($request, $loo->only(array_keys($this->fileColumns()))),
        ]);

        $this->syncAttachments($request, $loo);

        return back()->with('success', 'LOO berhasil diperbarui.');
    }

    public function section(Request $request, Loo $loo, string $key)
    {
        $this->authorizeAccess($loo, $request);

        abort_unless(! in_array($loo->status, ['completed', 'cancelled'], true), 422, 'LOO sudah selesai atau dibatalkan.');

        $config = config("loo_sections.{$key}");
        abort_unless($config, 404);

        // Gate pipeline: fase terkunci tidak bisa diisi sampai fase sebelumnya selesai.
        abort_unless(
            $this->progress->isSectionUnlocked($loo, $key),
            422,
            'Section ini masih terkunci. Selesaikan tahap sebelumnya dulu.'
        );

        $current = $loo->sections()->where('section_key', $key)->first();

        // Nama field duplikat (string di $_POST + file di $_FILES): file harus menang.
        // `$request->all()` menaruh $_POST paling akhir di array_replace_recursive,
        // sehingga upload bisa terbaca sebagai string "{}" dan gagal rule `file`.
        $request->replace(array_replace_recursive($request->all(), $request->allFiles()));

        // Checklist toko: semua bisa lihat, isi dibatasi per departemen.
        $editableDepts = in_array($key, LooSectionService::FITOUT_CHECKLIST_KEYS, true)
            ? $this->sections->editableFitoutDepartments($request->user())
            : null;

        if ($editableDepts !== null) {
            abort_unless($editableDepts !== [], 403, 'Tidak berwenang mengisi checklist ini.');
            $this->sections->assertFitoutDepartmentsAllowed($request->all(), $config, $current?->data ?? [], $editableDepts);
        } else {
            abort_unless($request->user()->can($config['permission']), 403, 'Tidak berwenang mengisi section ini.');
        }

        if ($key === 'pre_handover' && $current?->is_submitted) {
            abort(422, 'Form Pengukuran Ulang sudah disubmit dan bersifat final sehingga tidak dapat diubah kembali.');
        }

        if ($key === 'legalitas' && $current?->is_submitted) {
            abort(422, 'Section Legalitas sudah disubmit dan bersifat final sehingga tidak dapat diubah kembali.');
        }

        if ($key === 'biaya_termin' && $request->boolean('submit') && $this->progress->needsPriceAdjustment($loo)) {
            abort(422, 'LOO sedang menunggu konfirmasi Penyesuaian Harga. Gunakan tombol Simpan & Konfirmasi Penyesuaian Harga.');
        }

        $this->sections->validateUploads($request, $config, $current?->data ?? []);
        $this->sections->assertDependencies($config, $request->all(), $current?->data ?? []);

        if ($key === 'biaya_termin') {
            $request->validate([
                'outdoor_area_sqm_loo' => 'nullable|numeric|min:0',
                'outdoor_rent_per_sqm' => 'nullable|numeric|min:0',
                'outdoor_monthly_rent' => 'nullable|numeric|min:0',
                'outdoor_service_charge' => 'nullable|numeric|min:0',
                'outdoor_promotion_fund' => 'nullable|numeric|min:0',
                'internet_deposit' => 'nullable|numeric|min:0',
                'internet_installation_fee' => 'nullable|numeric|min:0',
                'phone_deposit' => 'nullable|numeric|min:0',
                'phone_installation_fee' => 'nullable|numeric|min:0',
                'revenue_sharing_pct' => 'nullable|numeric|min:0|max:100',
            ]);
        }

        if ($key === 'manajemen_tenant') {
            $request->validate([
                'tenant_category_id' => 'nullable|exists:tenant_categories,id',
                'unit_group_id' => 'nullable|exists:unit_groups,id',
            ]);

            $unitIds = $this->validatedUnitIds($request, $loo);

            // Anggota grup otomatis menjadi unit_ids yang tersimpan.
            $request->merge(['unit_ids' => $unitIds]);

            $loo->update([
                'unit_id' => $unitIds[0] ?? null,
                'tenant_category_id' => $request->input('tenant_category_id') ?: null,
            ]);
        }

        $data = $this->sections->collect($request->all(), $config, $loo, $current?->data ?? []);

        if ($key === 'biaya_termin') {
            $data = $this->normalizeOptionalDepositFees($data);
        }

        if ($editableDepts !== null) {
            $data = $this->sections->mergeFitoutDepartments($data, $current?->data ?? [], $editableDepts, $config);
        }

        if ($key === 'pre_handover') {
            $data = $this->baNumbers->ensureNumbers($loo, $data, $current?->data ?? []);
        }

        // Wajib isi hanya digerbang saat submit; draft harus bebas supaya field
        // ber-`depends_on` bisa dilengkapi bertahap.
        if ($request->boolean('submit')) {
            $this->sections->assertRequired($config, $data);
        }

        $beforeStatus = $loo->status;
        $previousMeasured = $key === 'pre_handover' ? $this->progress->measuredAreaSqm($loo) : null;

        $section = $this->state->fillSection(
            $loo,
            $key,
            $config['label'],
            $data,
            $request->user(),
            $request->boolean('submit'),
        );

        $loo->refresh();
        $loo->unsetRelation('sections');
        $newMeasured = $key === 'pre_handover' ? $this->progress->measuredAreaSqm($loo) : null;
        $areaRevised = $previousMeasured !== null && $newMeasured !== null && abs($previousMeasured - $newMeasured) >= 0.005;

        if ($key === 'pre_handover'
            && $request->boolean('submit')
            && $loo->status === 'penyesuaian_harga'
            && ($beforeStatus !== 'penyesuaian_harga' || $areaRevised)) {
            $this->notifyAccountingPriceAdjustment($loo, $request->user(), $beforeStatus === 'penyesuaian_harga');
        }

        return back()->with('success', $section->is_submitted
            ? "Section {$config['label']} disubmit."
            : "Section {$config['label']} disimpan.");
    }

    public function confirmPriceAdjustment(Request $request, Loo $loo)
    {
        $this->authorizeAccess($loo, $request);

        abort_unless(
            $request->user()->can('loos.accounting_edit'),
            403,
            'Hanya tim Accounting yang berwenang mengonfirmasi penyesuaian harga.'
        );
        abort_unless(! in_array($loo->status, LooProgressService::TERMINAL, true), 422, 'LOO sudah selesai atau dibatalkan.');
        abort_unless($this->progress->needsPriceAdjustment($loo), 422, 'LOO ini tidak memerlukan penyesuaian harga.');

        $request->validate([
            'monthly_rent' => 'nullable|numeric|min:0',
            'service_charge' => 'nullable|numeric|min:0',
            'promotion_fund' => 'nullable|numeric|min:0',
            'outdoor_area_sqm_loo' => 'nullable|numeric|min:0',
            'outdoor_rent_per_sqm' => 'nullable|numeric|min:0',
            'outdoor_monthly_rent' => 'nullable|numeric|min:0',
            'outdoor_service_charge' => 'nullable|numeric|min:0',
            'outdoor_promotion_fund' => 'nullable|numeric|min:0',
            'security_deposit' => 'nullable|numeric|min:0',
            'internet_deposit' => 'nullable|numeric|min:0',
            'internet_installation_fee' => 'nullable|numeric|min:0',
            'phone_deposit' => 'nullable|numeric|min:0',
            'phone_installation_fee' => 'nullable|numeric|min:0',
            'fitout_dp_pct' => 'nullable|numeric|min:0|max:100',
            'fitout_dp_amount' => 'nullable|numeric|min:0',
            'rent_per_sqm' => 'nullable|numeric|min:0',
            'revenue_sharing_pct' => 'nullable|numeric|min:0|max:100',
            'price_adjustment_notes' => 'nullable|string|max:1000',
        ]);

        $acctConfig = config('loo_sections.biaya_termin');
        $currentAcct = $loo->sections()->where('section_key', 'biaya_termin')->first();
        $acctData = $this->normalizeOptionalDepositFees(
            $this->sections->collect($request->all(), $acctConfig, $loo, $currentAcct?->data ?? [])
        );
        $notes = trim((string) $request->input('price_adjustment_notes', '')) ?: null;

        $updated = $this->state->confirmPriceAdjustment($loo, $acctData, $request->user(), $notes);
        $this->notifyTenantMgmtChecklistUnlocked($updated, $request->user());
        $this->notifyLegalPriceAdjustment($updated, $request->user());

        return back()->with('success', 'Penyesuaian harga berhasil dikonfirmasi dan luas final telah diperbarui.');
    }

    public function transition(Request $request, Loo $loo)
    {
        $this->authorizeAccess($loo, $request);

        $data = $request->validate([
            'status' => 'required|in:cancelled',
            'cancel_reason' => 'required|string|max:1000',
        ]);

        abort_unless($this->canCancel($loo, $request->user()), 403, 'Hanya pembuat LOO atau admin yang bisa membatalkan.');

        $this->state->transition($loo, $data['status'], $request->user(), array_filter([
            'cancel_reason' => $data['cancel_reason'] ?? null,
        ]));

        return back()->with('success', 'Status LOO berhasil diperbarui.');
    }

    public function destroy(Loo $loo, Request $request)
    {
        $this->authorizeAccess($loo, $request);
        abort_unless($this->headerEditable($loo), 422, 'Hanya LOO yang masih tahap pengisian divisi yang bisa dihapus.');

        $loo->load(['attachments', 'psmContract']);

        if ($loo->psmContract) {
            abort_if(
                $loo->psmContract->status === 'signed' || $loo->psmContract->addendums()->where('status', 'signed')->exists(),
                422,
                'LOO yang sudah memiliki PSM atau Adendum berstatus Ditandatangani tidak dapat dihapus.'
            );
            Storage::disk('local')->deleteDirectory("psm/{$loo->psmContract->id}");
            $loo->psmContract->delete();
        }

        foreach ($this->fileColumns() as $column) {
            if ($loo->{$column}) {
                Storage::disk('local')->delete($loo->{$column});
            }
        }

        foreach ($loo->attachments as $attachment) {
            if ($attachment->path) {
                Storage::disk('local')->delete($attachment->path);
            }
        }

        Storage::disk('local')->deleteDirectory("loos/{$loo->id}");
        Storage::disk('public')->deleteDirectory("loos/{$loo->id}");

        $loo->delete();

        return redirect()->route('loos.index')->with('success', 'LOO berhasil dihapus.');
    }

    private function notifyAccountingPriceAdjustment(Loo $loo, User $actor, bool $isRevision = false): void
    {
        $tenantName = $loo->tenant?->name ?? $loo->prospective_tenant_name ?? 'Calon tenant';
        $summary = $this->progress->priceAdjustmentSummary($loo);
        $ctx = $this->preHandover->buildContext($loo);

        $unitLabel = $summary['unit_location']
            ?: ($ctx['tenant_division']['formatted_location'] ?: ($loo->unit?->unit_code ?? ''));
        $unitPart = $unitLabel !== '' ? " ({$unitLabel})" : '';

        if ($summary['initial_area'] !== null && $summary['measured_area'] !== null) {
            $diff = $summary['diff'];
            $diffStr = $diff !== null ? ($diff > 0 ? "+{$diff}" : (string) $diff).' m²' : '';
            $areaInfo = "luas berubah dari {$summary['initial_area']} m² menjadi {$summary['measured_area']} m²"
                .($diffStr !== '' ? " ({$diffStr})" : '');
        } elseif ($summary['measured_area'] !== null) {
            $areaInfo = "luas hasil pengukuran ulang {$summary['measured_area']} m² (luas awal Accounting belum diisi)";
        } else {
            $areaInfo = 'mengalami perubahan luas pada Pengukuran Ulang';
        }

        $title = ($isRevision ? 'Pembaruan Luas LOO: ' : 'Penyesuaian Harga LOO: ').$loo->loo_number;
        $message = "{$tenantName}{$unitPart} — {$areaInfo}. Mohon lakukan penghitungan ulang biaya.";

        $this->notifyUsersWithPermission(
            $loo,
            $actor,
            'loos.accounting_edit',
            $title,
            $message,
            "/loos/{$loo->id}?tab=biaya_termin",
        );
    }

    private function notifyTenantMgmtChecklistUnlocked(Loo $loo, User $actor): void
    {
        $tenantName = $loo->tenant?->name ?? $loo->prospective_tenant_name ?? 'Calon tenant';
        $areaText = $loo->price_adjustment_confirmed_area !== null
            ? " (luas final {$loo->price_adjustment_confirmed_area} m²)"
            : '';

        $this->notifyUsersWithPermission(
            $loo,
            $actor,
            'loos.tenant_mgmt_edit',
            'Penyesuaian Harga Selesai: '.$loo->loo_number,
            "{$tenantName} sudah disesuaikan oleh Accounting{$areaText} — penyesuaian harga selesai dan siap menuju tahap akhir Fitout.",
            "/loos/{$loo->id}/fitout",
        );
    }

    private function notifyLegalPriceAdjustment(Loo $loo, User $actor): void
    {
        $loo->loadMissing('psmContract');
        $psm = $loo->psmContract;

        $tenantName = $loo->tenant?->name ?? $loo->prospective_tenant_name ?? 'Calon tenant';
        $areaText = $loo->price_adjustment_confirmed_area !== null
            ? " menjadi {$loo->price_adjustment_confirmed_area} m²"
            : '';

        if ($psm && $psm->status === 'signed') {
            $title = 'Evaluasi Adendum PSM (Penyesuaian Luas): '.$loo->loo_number;
            $message = "{$tenantName} selesai penyesuaian harga{$areaText}. PSM Induk ({$psm->psm_number}) sudah ditandatangani — mohon evaluasi penerbitan Adendum Penyesuaian Luas/Harga.";
            $url = "/psm-contracts/{$psm->id}";
        } elseif ($psm && ! in_array($psm->status, ['expired', 'terminated', 'cancelled'], true)) {
            $title = 'Perbarui Draft PSM (Penyesuaian Luas): '.$loo->loo_number;
            $message = "{$tenantName} selesai penyesuaian harga{$areaText}. Karena PSM ({$psm->psm_number}) masih berstatus {$psm->statusLabel()}, cukup perbarui Draft PSM (belum perlu Adendum).";
            $url = "/loos/{$loo->id}?tab=legalitas";
        } else {
            $title = 'Pembaruan Luas LOO untuk PSM: '.$loo->loo_number;
            $message = "{$tenantName} selesai penyesuaian harga{$areaText}. Data luas & biaya terbaru siap digunakan saat penyusunan Draft PSM.";
            $url = "/loos/{$loo->id}?tab=legalitas";
        }

        $this->notifyUsersWithPermission(
            $loo,
            $actor,
            'psm.manage',
            $title,
            $message,
            $url,
        );
    }

    private function notifyUsersWithPermission(Loo $loo, User $actor, string $permission, string $title, string $message, string $url): void
    {
        $allBranchRoles = ['manager', 'admin', 'super_admin'];

        $recipients = User::query()
            ->where('id', '!=', $actor->id)
            ->where('is_active', true)
            ->where(fn ($q) => $q
                ->whereHas('roles', fn ($r) => $r->whereHas('permissions', fn ($p) => $p->where('name', $permission)))
                ->orWhereHas('permissions', fn ($p) => $p->where('name', $permission))
                ->orWhereHas('roles', fn ($r) => $r->where('name', 'super_admin')))
            ->where(fn ($q) => $q
                ->where('branch_id', $loo->branch_id)
                ->orWhereHas('roles', fn ($r) => $r->whereIn('name', $allBranchRoles)))
            ->get();

        foreach ($recipients as $user) {
            $this->notifications->notify($user, $title, $message, $url);
        }
    }

    private function notifyLooViewers(Loo $loo, User $creator): void
    {
        $allBranchRoles = ['manager', 'admin', 'super_admin'];

        $recipients = User::query()
            ->where('id', '!=', $creator->id)
            ->where('is_active', true)
            ->where(fn ($q) => $q
                ->whereHas('roles', fn ($r) => $r->whereHas('permissions', fn ($p) => $p->where('name', 'loos.view')))
                ->orWhereHas('permissions', fn ($p) => $p->where('name', 'loos.view'))
                ->orWhereHas('roles', fn ($r) => $r->where('name', 'super_admin')))
            ->where(fn ($q) => $q
                ->where('branch_id', $loo->branch_id)
                ->orWhereHas('roles', fn ($r) => $r->whereIn('name', $allBranchRoles)))
            ->get();

        foreach ($recipients as $user) {
            $this->notifications->notify(
                $user,
                'LOO Baru: '.$loo->loo_number,
                ($loo->prospective_tenant_name ?: 'Calon tenant').' — menunggu ditindaklanjuti divisi Anda.',
                "/loos/{$loo->id}",
            );
        }
    }

    private function validated(Request $request): array
    {
        $data = $request->validate([
            'branch_id' => 'required|exists:branches,id',
            'tenant_id' => 'nullable|exists:tenants,id',
            'tenant_category_id' => 'nullable|exists:tenant_categories,id',
            'prospective_tenant_name' => 'nullable|string|max:255',
            'loo_received_date' => 'nullable|date',
            'cover_file' => 'nullable|file|mimes:pdf|max:10240',
            'isi_file' => 'nullable|file|mimes:pdf|max:10240',
            'attachments' => 'nullable|array',
            'attachments.*.id' => 'nullable|integer',
            'attachments.*.description' => 'nullable|string|max:255',
            'attachments.*.file' => 'nullable|file|mimes:pdf,jpg,jpeg,png|max:10240',
            'removed_attachments' => 'nullable|array',
            'removed_attachments.*' => 'integer',
        ], [
            'branch_id.required' => 'Cabang wajib dipilih.',
            'cover_file.mimes' => 'Cover LOO harus berupa PDF.',
            'cover_file.max' => 'Cover LOO maksimal 10 MB.',
            'isi_file.mimes' => 'Isi LOO harus berupa PDF.',
            'isi_file.max' => 'Isi LOO maksimal 10 MB.',
            'attachments.*.file.mimes' => 'Dokumen pendukung harus berupa PDF, JPG, atau PNG.',
            'attachments.*.file.max' => 'Setiap dokumen pendukung maksimal 10 MB.',
            'attachments.*.description.max' => 'Keterangan dokumen maksimal 255 karakter.',
        ], [
            'branch_id' => 'cabang',
            'tenant_id' => 'tenant',
            'prospective_tenant_name' => 'nama tenant baru',
            'loo_received_date' => 'tanggal terima LOO',
            'attachments.*.file' => 'dokumen pendukung',
            'attachments.*.description' => 'keterangan dokumen',
            'removed_attachments' => 'daftar dokumen yang dihapus',
        ]);

        $this->assertBranchOwnsTenant($request, $data);

        return collect($data)
            ->except([...array_keys($this->fileColumns()), 'attachments', 'removed_attachments'])
            ->all();
    }

    /**
     * Guard trust boundary: tenant_id harus cabang yang sama, kecuali user lintas cabang.
     */
    private function assertBranchOwnsTenant(Request $request, array $data): void
    {
        if (empty($data['tenant_id'])) {
            return;
        }

        $tenant = Tenant::find($data['tenant_id']);

        if (! $tenant || $request->user()->canViewAllBranches()) {
            return;
        }

        $mismatch = $tenant->branch_id !== $request->user()->branch_id
            || (int) $data['branch_id'] !== $tenant->branch_id;

        if ($mismatch) {
            throw ValidationException::withMessages([
                'tenant_id' => 'Tenant tidak berada di cabang yang dipilih.',
            ]);
        }
    }

    private function fileColumns(): array
    {
        return [
            'cover_file' => 'cover_file_path',
            'isi_file' => 'isi_file_path',
        ];
    }

    /**
     * Dokumen pendukung: banyak file per LOO, masing-masing boleh punya
     * keterangan bebas. Disimpan di disk private seperti file LOO utama.
     */
    private function storeAttachments(Request $request, Loo $loo): void
    {
        foreach ($request->file('attachments', []) as $index => $row) {
            if (! isset($row['file'])) {
                continue;
            }

            $file = $row['file'];
            $path = $file->store("loos/{$loo->id}/attachments", 'local');

            $loo->attachments()->create([
                'path' => $path,
                'original_name' => $file->getClientOriginalName(),
                'mime' => $file->getClientMimeType(),
                'size' => $file->getSize(),
                'description' => $request->input("attachments.{$index}.description") ?: null,
                'uploaded_by' => $request->user()->id,
            ]);
        }
    }

    /** Hapus yang ditandai, perbarui keterangan, lalu simpan file baru. */
    private function syncAttachments(Request $request, Loo $loo): void
    {
        $removed = $request->input('removed_attachments', []);

        if ($removed !== []) {
            $loo->attachments()->whereIn('id', $removed)->get()->each(function (LooAttachment $attachment) {
                Storage::disk('local')->delete($attachment->path);
                $attachment->delete();
            });
        }

        foreach ($request->input('attachments', []) as $index => $row) {
            $id = $row['id'] ?? null;

            if (! $id) {
                continue;
            }

            $loo->attachments()
                ->whereKey($id)
                ->update(['description' => $request->input("attachments.{$index}.description") ?: null]);
        }

        $this->storeAttachments($request, $loo);
    }

    /** Baris attachment untuk halaman Show/Edit (tanpa path mentah). */
    private function attachmentRows(Loo $loo): array
    {
        return $loo->attachments()
            ->with('uploader:id,name')
            ->get()
            ->map(fn (LooAttachment $attachment) => [
                'id' => $attachment->id,
                'label' => $attachment->description ?: $attachment->original_name,
                'original_name' => $attachment->original_name,
                'description' => $attachment->description,
                'size' => $attachment->size,
                'type' => $attachment->mime === 'application/pdf' ? 'pdf' : 'image',
                'uploader' => $attachment->uploader?->name,
                'created_at' => $attachment->created_at?->toDateString(),
                'url' => "/loos/{$loo->id}/attachments/{$attachment->id}",
            ])
            ->all();
    }

    private function storeFiles(Request $request, array $current): array
    {
        $paths = [];

        foreach ($this->fileColumns() as $input => $column) {
            if (! $request->hasFile($input)) {
                continue;
            }

            if ($current[$column] ?? null) {
                Storage::disk('local')->delete($current[$column]);
            }

            $dir = str_replace('_file', '', $input);
            $paths[$column] = $request->file($input)->store("loos/{$dir}", 'local');
        }

        return $paths;
    }

    private function accessibleFiles(Loo $loo, User $user): array
    {
        $coverOnly = $user->hasAnyRole(self::COVER_ONLY_ROLES);

        return collect($this->fileColumns())
            ->map(function ($column, $key) use ($loo) {
                $path = $loo->{$column};

                return [
                    'key' => $key,
                    'label' => self::FILE_LABELS[$key],
                    'type' => $path && Str::endsWith(strtolower($path), '.pdf') ? 'pdf' : 'image',
                    // Path relatif: URL absolut dari route() mengikuti APP_URL
                    // (port salah saat dev) dan bikin preview blank.
                    'url' => $path ? "/loos/{$loo->id}/files/{$key}" : null,
                ];
            })
            ->filter(fn ($file) => $file['url'] && (! $coverOnly || $file['key'] === 'cover_file'))
            ->values()
            ->all();
    }

    private function editableSectionKeys(Loo $loo, User $user): array
    {
        if (in_array($loo->status, ['completed', 'cancelled'], true)) {
            return [];
        }

        // Terkunci oleh progres: hanya section fase aktif + fase sebelumnya
        // (yang belum selesai tetap bisa dilengkapi) yang bisa diisi.
        $unlocked = $this->progress->unlockedSectionKeys($loo);

        return collect(config('loo_sections'))
            ->filter(fn ($cfg, $key) => in_array($key, $unlocked, true) && $user->can($cfg['permission']))
            ->keys()
            ->values()
            ->all();
    }

    /**
     * Semua tab divisi selalu terlihat semua role (Legal, Accounting,
     * Tenant Mgmt) agar progress pengisian terpantau. Role divisi tenant
     * (tenancy_staff/tenant_mgmt) tidak mengisi Legal/Accounting, jadi tab
     * Accounting yang bukan wewenangnya disembunyikan; tab Legal tetap tampil
     * read-only (lihat `readOnlySections`).
     */
    private function visibleSectionKeys(Loo $loo, User $user): array
    {
        $all = ['legalitas', 'biaya_termin', 'manajemen_tenant'];

        if (! $this->isTenantRole($user)) {
            return $all;
        }

        return array_values(array_filter(
            $all,
            fn ($key) => ! in_array($key, config('loo.tenant_view.hidden_sections'), true)
                || $user->can(config("loo_sections.{$key}.permission"))
        ));
    }

    /**
     * Section yang tak boleh diisi tapi boleh DILIHAT sebagian field-nya oleh
     * role tertentu (mis. role tenant melihat data badan hukum di Legal tanpa
     * bisa mengubahnya). Bentuk: `[section_key => [nama field, ...]]`.
     */
    private function readOnlySections(Loo $loo, User $user): array
    {
        if (! $this->isTenantRole($user)) {
            return [];
        }

        return collect(config('loo.tenant_view.readonly_sections'))
            ->reject(fn ($fields, $key) => $user->can(config("loo_sections.{$key}.permission")))
            ->all();
    }

    private function isTenantRole(User $user): bool
    {
        return $user->hasAnyRole(config('loo.tenant_view.roles'));
    }

    /** Header LOO (data umum/file) hanya bisa diubah sebelum pengukuran ulang. */
    private function headerEditable(Loo $loo): bool
    {
        return in_array($loo->status, ['draft', 'pengisian_divisi'], true);
    }

    private function canCancel(Loo $loo, User $user): bool
    {
        return $loo->marketing_id === $user->id || $user->hasAnyRole(['admin', 'super_admin']);
    }

    private function options(array $map): array
    {
        return collect($map)->map(fn ($label, $value) => ['value' => $value, 'label' => $label])->values()->all();
    }

    private function activeTenants(User $user)
    {
        return Tenant::where('is_active', true)
            ->when(! $user->canViewAllBranches(), fn ($q) => $q->where('branch_id', $user->branch_id))
            ->orderBy('name')
            ->get(['id', 'name']);
    }

    /**
     * Unit terpilih dari section tenant; fallback `loos.unit_id` untuk data lama.
     *
     * @return array<int, int>
     */
    private function unitIdsFor(Loo $loo, mixed $section = null): array
    {
        $data = $section?->data ?? [];
        $ids = LooSectionService::decodeList($data['unit_ids'] ?? ($data['unit_id'] ?? []));

        if ($ids === [] && $loo->unit_id) {
            $ids = [$loo->unit_id];
        }

        return array_values(array_unique(array_map('intval', $ids)));
    }

    /**
     * `unit_group_id` menang: anggota grup menjadi unit terpilih (override input).
     * Tanpa grup: `unit_ids` (multi) atau `unit_id` (payload lama). Semua harus
     * milik cabang LOO; id pertama menjadi `loos.unit_id` (unit primary).
     *
     * @return array<int, int>
     */
    private function validatedUnitIds(Request $request, Loo $loo): array
    {
        $groupId = $request->input('unit_group_id');

        if ($groupId) {
            $group = UnitGroup::where('id', $groupId)
                ->where('branch_id', $loo->branch_id)
                ->first();

            abort_unless($group, 422, 'Area gabungan tidak berada di cabang LOO ini.');

            $ids = $group->units()
                ->orderBy('unit_number')
                ->pluck('units.id')
                ->map(fn ($id) => (int) $id)
                ->all();

            abort_if($ids === [], 422, 'Area gabungan belum punya unit anggota.');

            return $ids;
        }

        $raw = $request->input('unit_ids', $request->input('unit_id'));
        $ids = array_values(array_unique(array_map('intval', LooSectionService::decodeList($raw))));

        if ($ids === []) {
            return [];
        }

        $valid = Unit::whereIn('id', $ids)
            ->where('branch_id', $loo->branch_id)
            ->pluck('id')
            ->map(fn ($id) => (int) $id)
            ->all();

        abort_unless(count($valid) === count($ids), 422, 'Ada unit yang tidak berada di cabang LOO ini.');

        // Auto-paket: unit tenant yang sama selalu dipilih utuh. Hanya berlaku
        // bila tenant LOO memang tenant yang menempati unit tersebut.
        $ids = $this->packages->expandForTenant(
            $ids,
            $loo->tenant_id ? (int) $loo->tenant_id : null,
            $loo->branch_id,
        );

        // Unit milik area gabungan tidak boleh disewa sebagian.
        $partial = UnitGroup::whereHas('units', fn ($q) => $q->whereIn('units.id', $ids))
            ->with('units:id')
            ->get()
            ->contains(function (UnitGroup $group) use ($ids) {
                $members = $group->units->pluck('id')->map(fn ($id) => (int) $id)->sort()->values()->all();
                $selected = collect($ids)->sort()->values()->all();

                return $members !== $selected;
            });

        abort_if($partial, 422, 'Unit yang tergabung dalam area gabungan harus dipilih seluruhnya.');

        return $ids;
    }

    /**
     * Hapus biaya pemasangan jika deposit opsional terkait kosong / <= 0
     * agar tidak menyisakan angka pemasangan yatim pada data LOO.
     */
    private function normalizeOptionalDepositFees(array $data): array
    {
        if ((float) ($data['internet_deposit'] ?? 0) <= 0) {
            $data['internet_installation_fee'] = null;
        }
        if ((float) ($data['phone_deposit'] ?? 0) <= 0) {
            $data['phone_installation_fee'] = null;
        }

        return $data;
    }

    private function authorizeAccess(Loo $loo, Request $request): void
    {
        $user = $request->user();
        abort_unless($loo->branch_id === $user->branch_id || $user->canViewAllBranches(), 403);
    }
}

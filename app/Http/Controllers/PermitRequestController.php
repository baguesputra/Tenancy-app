<?php

namespace App\Http\Controllers;

use App\Exports\PermitRequestsExport;
use App\Http\Requests\RevisePermitRequestRequest;
use App\Http\Requests\StorePermitRequestRequest;
use App\Models\PermitRequest;
use App\Models\ScannableCode;
use App\Models\StaticDocument;
use App\Models\Tenant;
use App\Models\TenantCategory;
use App\Models\User;
use App\Services\DepartmentResolver;
use App\Services\PermitRequestService;
use App\Services\PermitRequestVisibilityService;
use App\Services\PermitScanWindowService;
use App\Services\QrCodeService;
use App\Services\TenantScopeService;
use App\Support\PermitActivityQuery;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Maatwebsite\Excel\Facades\Excel;
use Spatie\Permission\Models\Role;

class PermitRequestController extends Controller
{
    public function __construct(
        private PermitRequestService $service,
        private TenantScopeService $tenantScope,
        private PermitRequestVisibilityService $visibility,
        private DepartmentResolver $departments,
        private QrCodeService $qrCode,
    ) {}

    private const PRIVILEGED_ROLES = ['manager', 'admin', 'super_admin'];

    private function authorizeTenantBranch(User $user, Tenant $tenant): void
    {
        abort_if(
            $user->branch_id && ! $user->canViewAllBranches() && (int) $tenant->branch_id !== (int) $user->branch_id,
            403,
            'Tenant bukan milik cabang Anda.'
        );
    }

    private function isPameranForm(PermitRequest $permit): bool
    {
        return in_array('pameran', $permit->activity_types ?? [], true);
    }

    private function isKegiatanForm(PermitRequest $permit): bool
    {
        return ! empty(array_intersect(
            ['event', 'meeting_internal', 'stock_opname', 'training'],
            $permit->activity_types ?? []
        ));
    }

    private function isParkirForm(PermitRequest $permit): bool
    {
        return in_array('langganan_parkir', $permit->activity_types ?? [], true);
    }

    private function isCustomerForm(PermitRequest $permit): bool
    {
        return in_array('customer_form', $permit->activity_types ?? [], true);
    }

    private function canManageForm(User $user, PermitRequest $permit): bool
    {
        if ($this->isCustomerForm($permit)) {
            return strtolower($user->department?->name ?? '') === 'tenancy'
                && $user->hasAnyRole(['tenancy_staff', ...self::PRIVILEGED_ROLES]);
        }

        if ($user->hasAnyRole(self::PRIVILEGED_ROLES)) {
            return true;
        }

        if ($this->isPameranForm($permit)) {
            return $user->hasRole('marketing');
        }

        return $user->hasRole('tenancy_staff');
    }

    private const ACTIVITY_TYPES = [
        ['value' => 'kerja', 'label' => 'Kerja'],
        ['value' => 'lembur', 'label' => 'Lembur'],
        ['value' => 'masuk_barang', 'label' => 'Masuk Barang'],
        ['value' => 'keluar_barang', 'label' => 'Keluar Barang'],
        ['value' => 'masuk_alat', 'label' => 'Masuk Alat Kerja/Properti'],
        ['value' => 'keluar_alat', 'label' => 'Keluar Alat Kerja/Properti'],
        ['value' => 'fit_out', 'label' => 'Fit Out'],
        ['value' => 'pull_out', 'label' => 'Pull Out'],
        ['value' => 'renovasi', 'label' => 'Renovasi'],
        ['value' => 'pameran', 'label' => 'Pameran / Open Counter', 'code' => 'E&P'],
        ['value' => 'event', 'label' => 'Event', 'code' => 'EVT'],
        ['value' => 'meeting_internal', 'label' => 'Meeting Internal', 'code' => 'MTG'],
        ['value' => 'stock_opname', 'label' => 'Stock Opname', 'code' => 'STO'],
        ['value' => 'training', 'label' => 'Training', 'code' => 'TRN'],
        ['value' => 'langganan_parkir', 'label' => 'Langganan Parkir', 'code' => 'PRK'],
        ['value' => 'customer_form', 'label' => 'Customer Isi Form', 'code' => 'CST'],
    ];

    private const KEGIATAN_TYPES = ['event', 'meeting_internal', 'stock_opname', 'training'];

    /**
     * Flag otoritas approval berdasarkan departemen, jabatan, dan role user login.
     * Dipakai bersama di index (`my_turn` & filter `?my_turn=1`) dan detail `show()`.
     */
    private function userApprovalFlags(User $user): array
    {
        $user->loadMissing(['department:id,name', 'position:id,name']);
        $deptName = strtolower($user->department?->name ?? '');
        $posName = strtolower($user->position?->name ?? '');
        $isManager = $user->hasRole('manager');

        return [
            'is_manager' => $isManager,
            'can_approve_marketing' => $deptName === 'marketing' && $posName === 'manager' && $isManager,
            'can_approve_tenant_manager' => $deptName === 'tenancy' && $isManager,
        ];
    }

    /**
     * Saring query permohonan yang langkah pending aktifnya (order terkecil)
     * memang menjadi giliran user yang sedang login.
     */
    private function applyMyTurnFilter(Builder $query, User $user, array $flags): Builder
    {
        if (! $flags['is_manager'] && ! $user->department_id) {
            return $query->whereRaw('1 = 0');
        }

        $currentApproval = fn ($q) => $q
            ->where('approvals.status', 'pending')
            ->whereNotExists(fn ($previous) => $previous
                ->selectRaw('1')
                ->from('approvals as previous_approvals')
                ->whereColumn('previous_approvals.approvable_id', 'approvals.approvable_id')
                ->where('previous_approvals.approvable_type', PermitRequest::class)
                ->where('previous_approvals.status', 'pending')
                ->whereColumn('previous_approvals.order', '<', 'approvals.order'));

        $now = now();
        $today = $now->toDateString();
        $nowTime = $now->format('H:i:s');

        return $query->where('status', 'pending')
            ->where(function (Builder $dateQuery) use ($today, $nowTime) {
                $dateQuery->whereNull('work_end_date')
                    ->orWhereDate('work_end_date', '>', $today)
                    ->orWhere(function (Builder $sameDay) use ($today, $nowTime) {
                        $sameDay->whereDate('work_end_date', $today)
                            ->where(fn (Builder $timeQuery) => $timeQuery->whereNull('work_end_time')->orWhereTime('work_end_time', '>=', $nowTime));
                    });
            })
            ->where(function ($outer) use ($currentApproval, $user, $flags) {
            if ($flags['is_manager']) {
                $outer->where(function ($branch) use ($currentApproval, $user) {
                    $branch->where('permit_requests.branch_id', $user->branch_id)
                        ->whereHas('approvals', fn ($approval) => $currentApproval($approval)->where('step_key', 'branch_manager'));
                });
            }

            if ($user->department_id) {
                $outer->orWhere(fn ($department) => $department->whereHas('approvals', function ($approval) use ($currentApproval, $user, $flags) {
                    $currentApproval($approval)->where('department_id', $user->department_id);

                    $excluded = ['branch_manager'];
                    if (! $flags['can_approve_marketing']) {
                        $excluded[] = 'marketing';
                    }
                    if (! $flags['can_approve_tenant_manager']) {
                        $excluded[] = 'tenant_manager';
                    }

                    $approval->whereNotIn('step_key', $excluded);
                }));
            }
        });
    }

    private function isStepMyTurn($currentStep, PermitRequest $permit, User $user, array $flags): bool
    {
        if (! $currentStep || $permit->status !== 'pending' || $permit->is_expired) {
            return false;
        }

        if ($currentStep->step_key === 'branch_manager') {
            return $flags['is_manager'] && (int) $permit->branch_id === (int) $user->branch_id;
        }

        if (! $user->department_id || (int) $currentStep->department_id !== (int) $user->department_id) {
            return false;
        }

        if ($currentStep->step_key === 'marketing') {
            return $flags['can_approve_marketing'];
        }

        if ($currentStep->step_key === 'tenant_manager') {
            return $flags['can_approve_tenant_manager'];
        }

        return true;
    }

    public function index(Request $request)
    {
        $user = $request->user();
        $this->service->expireOverdue($user->canViewAllBranches() ? null : $user->branch_id);
        $flags = $this->userApprovalFlags($user);
        $isMarketing = $this->visibility->isMarketingLocked($user);
        $hiddenCategories = $this->visibility->hiddenCategories($user);
        $base = $this->filteredBaseQuery($request, $user);

        $filtered = (clone $base)
            ->when($request->status, fn ($q) => $q->where('status', $request->status))
            ->when($request->boolean('my_turn'), fn ($q) => $this->applyMyTurnFilter($q, $user, $flags));
        $summaryQuery = $this->applyCategory(clone $base, $isMarketing ? 'pameran' : $request->category);
        $total = (clone $base)->count();
        $filteredTotal = (clone $summaryQuery)->count();
        $statusCounts = (clone $summaryQuery)->reorder()->toBase()
            ->selectRaw('status, count(*) as aggregate')
            ->groupBy('status')
            ->pluck('aggregate', 'status');

        $myTurnCount = $this->applyMyTurnFilter(clone $summaryQuery, $user, $flags)->count();

        if ($isMarketing) {
            $summary = [
                'total' => $total,
                'filtered_total' => $filteredTotal,
                'counts' => ['pameran' => $total],
                'status' => [
                    'pending' => (int) ($statusCounts['pending'] ?? 0),
                    'completed' => (int) ($statusCounts['completed'] ?? 0),
                    'rejected' => (int) ($statusCounts['rejected'] ?? 0),
                    'cancelled' => (int) ($statusCounts['cancelled'] ?? 0),
                    'expired' => (int) ($statusCounts['expired'] ?? 0),
                    'closed' => (int) ($statusCounts['closed'] ?? 0),
                ],
                'my_turn' => $myTurnCount,
            ];
        } else {
            $agg = (clone $base)->reorder()
                ->selectRaw($this->categoryCountSql())
                ->first();

            $summary = [
                'total' => (int) ($agg->total ?? 0),
                'filtered_total' => $filteredTotal,
                'counts' => [
                    'kerja' => (int) ($agg->tenant ?? 0) + (int) ($agg->vendor ?? 0),
                    'kegiatan' => (int) ($agg->kegiatan ?? 0),
                    'pameran' => (int) ($agg->pameran ?? 0),
                    'parkir' => (int) ($agg->parkir ?? 0),
                    'customer' => (int) ($agg->customer ?? 0),
                    'tenant' => (int) ($agg->tenant ?? 0),
                    'vendor' => (int) ($agg->vendor ?? 0),
                ],
                'status' => [
                    'pending' => (int) ($statusCounts['pending'] ?? 0),
                    'completed' => (int) ($statusCounts['completed'] ?? 0),
                    'rejected' => (int) ($statusCounts['rejected'] ?? 0),
                    'cancelled' => (int) ($statusCounts['cancelled'] ?? 0),
                    'expired' => (int) ($statusCounts['expired'] ?? 0),
                    'closed' => (int) ($statusCounts['closed'] ?? 0),
                ],
                'my_turn' => $myTurnCount,
            ];
        }

        $permits = $this->applyCategory($filtered, $isMarketing ? 'pameran' : $request->category)->paginate(15)->withQueryString();

        $marketingIds = Role::where('name', 'marketing')->first()?->users()->pluck('users.id')->all() ?? [];

        $permits->getCollection()->transform(function (PermitRequest $permit) use ($user, $flags, $marketingIds) {
            $currentStep = $permit->approvals->firstWhere('status', 'pending');

            $permit->current_step_label = $currentStep?->label;
            $permit->is_my_turn = $this->isStepMyTurn($currentStep, $permit, $user, $flags);
            $permit->is_expired = $permit->is_expired;
            $permit->is_expired_at_security = $permit->isExpiredAtSecurity();
            $permit->extension_number = (int) ($permit->extension_number ?? 0);
            $permit->step_progress = $permit->approvals->map(fn ($a) => [
                'status' => $a->status,
                'label' => $a->label,
            ]);
            $permit->category = $this->categoryOf($permit);
            $permit->activity_labels = collect($permit->activity_types ?? [])
                ->map(fn ($v) => collect(self::ACTIVITY_TYPES)->firstWhere('value', $v)['label'] ?? $v)
                ->values();
            $permit->source = $permit->submission_source
                ? 'public'
                : (in_array($permit->requested_by_id, $marketingIds) ? 'marketing' : 'staff');

            return $permit;
        });

        return Inertia::render('PermitRequests/Index', [
            'permits' => $permits,
            'filters' => array_merge(
                $request->only(['status', 'category', 'activity_type', 'search', 'date_from', 'date_to', 'my_turn']),
                $isMarketing ? ['category' => 'pameran'] : []
            ),
            'activityTypes' => collect(self::ACTIVITY_TYPES)
                ->reject(fn ($type) => $type['value'] === 'pameran' && ! $this->visibility->canViewPameran($user))
                ->values()
                ->all(),
            'summary' => $summary,
            'categoryLocked' => $isMarketing ? 'pameran' : null,
            'hiddenCategories' => $hiddenCategories,
        ]);
    }

    public function export(Request $request)
    {
        $user = $request->user();
        $isMarketing = $this->visibility->isMarketingLocked($user);
        $query = $this->filteredBaseQuery($request, $user)
            ->when($request->status, fn ($q) => $q->where('status', $request->status));
        $query = $this->applyCategory($query, $isMarketing ? 'pameran' : $request->category);

        $activityLabels = collect(self::ACTIVITY_TYPES)->pluck('label', 'value')->all();
        $categoryLabels = [
            'pameran' => 'Pameran / Open Counter',
            'kegiatan' => 'Kegiatan Internal',
            'parkir' => 'Parkir Berlangganan',
            'customer' => 'Customer Isi Form',
            'tenant' => 'Tenant',
            'vendor' => 'Vendor Rekanan',
        ];

        return Excel::download(
            new PermitRequestsExport($query, $activityLabels, $categoryLabels),
            'rekap-surat-izin-'.now()->format('Y-m-d').'.xlsx'
        );
    }

    private function filteredBaseQuery(Request $request, User $user): Builder
    {
        $isMarketing = $this->visibility->isMarketingLocked($user);
        $hiddenCategories = $this->visibility->hiddenCategories($user);

        if ($isMarketing) {
            $request->merge(['category' => 'pameran', 'activity_type' => 'pameran']);
        }

        if ($request->filled('category') && in_array($request->category, $hiddenCategories, true)) {
            $request->merge(['category' => null]);
        }

        if ($request->filled('activity_type') && $request->activity_type === 'pameran' && ! $this->visibility->canViewPameran($user)) {
            $request->merge(['activity_type' => null]);
        }

        $base = PermitRequest::with(['approvals' => fn ($q) => $q->orderBy('order'), 'requestedBy'])
            ->when($request->activity_type, fn ($q) => PermitActivityQuery::contains($q, $request->activity_type))
            ->when($request->search, fn ($q) => $q->where(fn ($w) => $w
                ->where('permit_number', 'like', "%{$request->search}%")
                ->orWhere('store_name_snapshot', 'like', "%{$request->search}%")))
            ->when($request->filled('date_from'), fn ($q) => $q->whereDate('request_date', '>=', $request->date_from))
            ->when($request->filled('date_to'), fn ($q) => $q->whereDate('request_date', '<=', $request->date_to))
            ->latest();

        $this->visibility->applyView($base, $user);

        return $base;
    }

    private function applyCategory($query, ?string $category)
    {
        return PermitActivityQuery::category($query, $category);
    }

    /**
     * Satu scan untuk enam kartu kategori. MySQL memakai kolom generated;
     * SQLite memakai json_each supaya "event" tidak ikut "prevent".
     */
    private function categoryCountSql(): string
    {
        if (PermitActivityQuery::usesGeneratedColumn()) {
            return "
                count(*) as total,
                sum(activity_category = 'pameran') as pameran,
                sum(activity_category = 'kegiatan') as kegiatan,
                sum(activity_category = 'parkir') as parkir,
                sum(activity_category = 'customer') as customer,
                sum(activity_category = 'tenant') as tenant,
                sum(activity_category = 'vendor') as vendor
            ";
        }

        $has = fn (string $type) => "exists (select 1 from json_each(permit_requests.activity_types) where value = '{$type}')";
        $pameran = $has('pameran');
        $kegiatan = $has('event').' or '.$has('meeting_internal').' or '.$has('stock_opname').' or '.$has('training');
        $special = collect(['pameran', 'event', 'meeting_internal', 'stock_opname', 'training', 'langganan_parkir', 'customer_form'])
            ->map(fn ($type) => 'not '.$has($type))
            ->implode(' and ');

        return "
            count(*) as total,
            sum({$pameran}) as pameran,
            sum(not {$pameran} and ({$kegiatan})) as kegiatan,
            sum({$has('langganan_parkir')}) as parkir,
            sum({$has('customer_form')}) as customer,
            sum(tenant_id is not null and {$special}) as tenant,
            sum(tenant_id is null and {$special}) as vendor
        ";
    }

    private function categoryOf(PermitRequest $permit): string
    {
        if (in_array('pameran', $permit->activity_types ?? [])) {
            return 'pameran';
        }
        if ($this->isParkirForm($permit)) {
            return 'parkir';
        }
        if ($this->isCustomerForm($permit)) {
            return 'customer';
        }
        if (! empty(array_intersect(self::KEGIATAN_TYPES, $permit->activity_types ?? []))) {
            return 'kegiatan';
        }
        if ($permit->tenant_id) {
            return 'tenant';
        }

        return 'vendor';
    }

    public function create(Request $request)
    {
        $user = $request->user();
        $isMarketing = $this->visibility->isMarketingLocked($user);
        $canCreatePameran = $this->visibility->canCreatePameran($user);
        $rawMode = $request->query('mode', 'kerja');
        if ($rawMode === 'umum') {
            $rawMode = 'kerja'; // alias lama
        }
        $allowedModes = ['kerja', 'kegiatan', 'parkir', 'customer'];
        if ($canCreatePameran) {
            $allowedModes[] = 'pameran';
        }
        $mode = $isMarketing ? 'pameran' : (in_array($rawMode, $allowedModes, true) ? $rawMode : 'kerja');
        $isExhibition = $mode === 'pameran';

        $branchScoped = $user->branch_id && ! $user->canViewAllBranches();
        $mapTenant = fn (Tenant $t) => [
            'id' => $t->id,
            'name' => $t->name,
            'floor' => $t->activeTenancy?->unit?->floor,
            'block' => $t->activeTenancy?->unit?->block,
            'unit_number' => $t->activeTenancy?->unit?->unit_number,
        ];

        if ($isMarketing) {
            $tenants = Tenant::where('is_active', true)
                ->when($branchScoped, fn ($q) => $q->where('branch_id', $user->branch_id))
                ->whereHas('activeTenancy')
                ->whereHas('tenantCategory', fn ($c) => $c->where('name', 'Open Counter'))
                ->with([
                    'activeTenancy:id,tenant_id,unit_id',
                    'activeTenancy.unit:id,floor,block,unit_number',
                ])
                ->orderBy('name')
                ->get(['id', 'name'])
                ->map($mapTenant)
                ->values();

            $tenantPools = null;
        } else {
            $viewable = $this->tenantScope->viewableCategoryIds($user);
            $openCounterCategoryId = $canCreatePameran
                ? TenantCategory::where('name', 'Open Counter')->value('id')
                : null;

            $allowedCategoryIds = $viewable;
            if ($viewable !== null && $openCounterCategoryId) {
                $allowedCategoryIds = $viewable->concat([$openCounterCategoryId])->unique()->values();
            }

            $allTenants = Tenant::where('is_active', true)
                ->when($branchScoped, fn ($q) => $q->where('branch_id', $user->branch_id))
                ->when($allowedCategoryIds !== null, fn ($q) => $q->whereIn('tenant_category_id', $allowedCategoryIds))
                ->with([
                    'activeTenancy:id,tenant_id,unit_id',
                    'activeTenancy.unit:id,floor,block,unit_number',
                ])
                ->orderBy('name')
                ->get(['id', 'name', 'tenant_category_id']);

            $inViewable = fn (Tenant $t) => $viewable === null || $viewable->contains($t->tenant_category_id);

            $activeTenants = $allTenants
                ->filter(fn (Tenant $t) => $t->activeTenancy !== null && $inViewable($t))
                ->map($mapTenant)
                ->values();

            $extraCustomerTenants = $allTenants
                ->filter(fn (Tenant $t) => $t->activeTenancy === null && $inViewable($t))
                ->map($mapTenant)
                ->values();

            $customerTenants = $allTenants
                ->filter($inViewable)
                ->map($mapTenant)
                ->values();

            $pameranTenants = ($canCreatePameran && $openCounterCategoryId)
                ? $allTenants
                    ->filter(fn (Tenant $t) => $t->activeTenancy !== null && (int) $t->tenant_category_id === (int) $openCounterCategoryId)
                    ->map($mapTenant)
                    ->values()
                : collect();

            $tenants = match ($mode) {
                'pameran' => $pameranTenants,
                'customer' => $customerTenants,
                default => $activeTenants,
            };

            $tenantPools = match ($mode) {
                'pameran' => [
                    'active' => $activeTenants,
                    'extraCustomer' => $extraCustomerTenants,
                    'inactiveCustomerIds' => [],
                    'pameran' => null,
                ],
                'customer' => [
                    'active' => null,
                    'extraCustomer' => [],
                    'inactiveCustomerIds' => $extraCustomerTenants->pluck('id')->all(),
                    'pameran' => $canCreatePameran ? $pameranTenants : [],
                ],
                default => [
                    'active' => null,
                    'extraCustomer' => $extraCustomerTenants,
                    'inactiveCustomerIds' => [],
                    'pameran' => $canCreatePameran ? $pameranTenants : [],
                ],
            };
        }

        return Inertia::render('PermitRequests/Create', [
            'tenants' => $tenants,
            'tenantPools' => $tenantPools,
            'departments' => $this->departments->optionsForUser($user),
            'isMarketingLocked' => $isExhibition,
            'formMode' => $mode,
            'canChooseMode' => ! $isMarketing,
            'canCreatePameran' => $canCreatePameran,
        ]);
    }

    public function store(StorePermitRequestRequest $request)
    {
        $user = $request->user();
        $isMarketing = $this->visibility->isMarketingLocked($user);
        $isExhibition = $isMarketing || $request->input('form_mode') === 'pameran';
        abort_if($isExhibition && ! $this->visibility->canCreatePameran($user), 403);
        $isKegiatan = ! $isExhibition && $request->input('form_mode') === 'kegiatan';
        $isParkir = ! $isExhibition && ! $isKegiatan && $request->input('form_mode') === 'parkir';
        $isCustomerForm = ! $isExhibition && ! $isKegiatan && ! $isParkir && $request->input('form_mode') === 'customer';

        if ($isExhibition) {
            $tenant = Tenant::with('tenantCategory')->find($request->tenant_id);
            abort_unless($tenant && $tenant->tenantCategory?->name === 'Open Counter', 403, 'Mode pameran hanya bisa mengajukan untuk tenant Open Counter.');
            $this->authorizeTenantBranch($user, $tenant);
        } elseif ($isKegiatan || $isParkir) {
            $request->merge(['tenant_id' => $request->tenant_id ?: null]);
            $tenant = Tenant::find($request->tenant_id);
            abort_unless($tenant, 403, 'Mode ini wajib memilih tenant terdaftar.');
            $this->authorizeTenantBranch($user, $tenant);
            $viewable = $this->tenantScope->viewableCategoryIds($request->user());
            abort_if($viewable !== null && ! $viewable->contains((int) $tenant->tenant_category_id), 403, 'Tidak boleh mengajukan untuk tenant kategori ini.');
        } elseif ($isCustomerForm) {
            $request->merge([
                'tenant_id' => $request->input('tenant_id') ?: null,
                'pic_name' => $request->input('customer_pic_name'),
                'request_date' => $request->input('customer_request_date'),
            ]);
            if ($request->tenant_id) {
                $tenant = Tenant::find($request->tenant_id);
                abort_if(! $tenant, 403, 'Tenant tidak ditemukan.');
                $this->authorizeTenantBranch($user, $tenant);
                $viewable = $this->tenantScope->viewableCategoryIds($user);
                abort_if($viewable !== null && ! $viewable->contains((int) $tenant->tenant_category_id), 403, 'Tidak boleh mengajukan untuk tenant kategori ini.');
            }
        } else {
            $request->merge(['tenant_id' => $request->tenant_id ?: null]);
            if ($request->tenant_id) {
                $tenant = Tenant::find($request->tenant_id);
                abort_if(! $tenant, 403, 'Tenant tidak ditemukan.');
                $this->authorizeTenantBranch($user, $tenant);
                $viewable = $this->tenantScope->viewableCategoryIds($request->user());
                abort_if($viewable !== null && ! $viewable->contains((int) $tenant->tenant_category_id), 403, 'Tidak boleh mengajukan untuk tenant kategori ini.');
            }
        }

        $validated = $request->validated();
        if ($isExhibition) {
            $validated['activity_types'] = ['pameran'];
        } elseif ($isKegiatan) {
            $validated['activity_types'] = [$validated['kegiatan_type']];
            unset($validated['kegiatan_type']);
        } elseif ($isParkir) {
            $validated['activity_types'] = ['langganan_parkir'];
        } elseif ($isCustomerForm) {
            $validated['activity_types'] = ['customer_form'];
            $validated['request_date'] = $validated['customer_request_date'];
            $validated['pic_name'] = $validated['customer_pic_name'];
            $validated['pic_phone'] = $validated['customer_pic_phone'];
            if (! $request->filled('tenant_id')) {
                $validated['store_name_snapshot'] = $validated['customer_company_name'];
            }
        }

        $permit = $this->service->create($validated, $user);

        return redirect()->route('permit-requests.show', $permit->id)
            ->with('success', $isCustomerForm
                ? 'Form Data Customer berhasil diajukan kepada Tenancy.'
                : 'Surat izin berhasil diajukan atas nama tenant.');
    }

    public function show(PermitRequest $permitRequest, Request $request)
    {
        $user = $request->user();
        abort_unless($this->visibility->canView($user, $permitRequest), 403);

        $this->service->expireOverdue($permitRequest->branch_id);
        $permitRequest->refresh();

        $permitRequest->load([
            'tenant', 'requestedBy', 'workers', 'goods', 'ktpPhotos',
            'accompanyingDepartments', 'approvals.department', 'approvals.approvedBy',
            'revisions.revisedBy', 'parentPermit:id,permit_number,extension_number',
            'childExtensions:id,parent_permit_id,permit_number,status,extension_number',
            'closedBy:id,name',
        ]);
        $permitRequest->revisions->each(fn ($revision) => $revision->revised_by_name = $revision->revisedBy?->name ?? '—');
        $flags = $this->userApprovalFlags($user);
        $permitRequest->currentUserDepartmentId = $user->department_id;
        $permitRequest->can_approve_marketing = $flags['can_approve_marketing'];
        $permitRequest->can_approve_tenant_manager = $flags['can_approve_tenant_manager'];
        $permitRequest->can_approve_branch_manager = $flags['is_manager']
            && $permitRequest->branch_id === $user->branch_id;

        $requestedBy = $permitRequest->requestedBy;
        $permitRequest->requested_by_label = match ($permitRequest->submission_source) {
            'public_invite' => 'Tenant via QR Undangan',
            'public_counter' => 'Tenant via QR Konter',
            default => $requestedBy instanceof User
                ? $requestedBy->name
                : ($permitRequest->tenant?->name ?? $permitRequest->store_name_snapshot ?? '—'),
        };

        $isExpired = $permitRequest->is_expired;
        $isExpiredAtSecurity = $permitRequest->isExpiredAtSecurity();
        $canManage = $this->canManageForm($user, $permitRequest);

        $canExtend = $user->can('permits.create')
            && $canManage
            && $permitRequest->isExtendableType()
            && $permitRequest->childExtensions->isEmpty()
            && ($permitRequest->status === 'completed' || $permitRequest->isAwaitingSecurityOnly());

        $canClose = $user->can('permits.create')
            && $canManage
            && $permitRequest->isAwaitingSecurityOnly();

        $chain = $permitRequest->extensionChain()->map(fn (PermitRequest $item) => [
            'id' => $item->id,
            'permit_number' => $item->permit_number,
            'status' => $item->status,
            'extension_number' => (int) ($item->extension_number ?? 0),
            'work_start_date' => $item->work_start_date?->toDateString(),
            'work_end_date' => $item->work_end_date?->toDateString(),
            'extension_note' => $item->extension_note,
            'is_current' => (string) $item->id === (string) $permitRequest->id,
        ])->values();

        $nextExtension = $permitRequest->childExtensions->first();

        return Inertia::render('PermitRequests/Show', [
            'permit' => $permitRequest,
            'is_expired' => $isExpired,
            'is_expired_at_security' => $isExpiredAtSecurity,
            'can_revise' => $user->can('permits.revise')
                && ! $isExpired
                && ($this->isCustomerForm($permitRequest)
                    ? in_array($permitRequest->status, ['pending', 'completed'], true)
                    : $permitRequest->status === 'pending' && ! $this->isParkirForm($permitRequest))
                && $canManage,
            'can_cancel' => $permitRequest->status === 'pending'
                && ! $isExpired
                && (string) $permitRequest->requested_by_id === (string) $user->id
                && ($permitRequest->requested_by_type ?? null) === User::class
                && $canManage,
            'can_extend' => $canExtend,
            'can_close' => $canClose,
            'extend_defaults' => $canExtend ? $this->service->defaultExtensionDates($permitRequest) : null,
            'extension_chain' => $chain,
            'next_extension' => $nextExtension ? [
                'id' => $nextExtension->id,
                'permit_number' => $nextExtension->permit_number,
            ] : null,
            'share' => $this->publicShare($permitRequest),
            'doc_files' => [
                'peraturan-fitout' => $this->staticDocFormat($permitRequest, 'peraturan-fitout'),
                'tata-tertib-lembur' => $this->staticDocFormat($permitRequest, 'tata-tertib-lembur'),
                'penitipan-barang' => $this->staticDocFormat($permitRequest, 'penitipan-barang'),
            ],
        ]);
    }

    /**
     * Ekstensi file upload divisi tenant (null = pakai PDF bawaan).
     * Untuk badge format di menu Dokumen.
     */
    private function staticDocFormat(PermitRequest $permit, string $key): ?string
    {
        $doc = StaticDocument::forPermit($key, $permit->branch_id);
        if (! $doc) {
            return null;
        }

        $ext = strtoupper(pathinfo($doc->original_name, PATHINFO_EXTENSION));

        return $ext !== '' ? $ext : 'FILE';
    }

    /**
     * QR + link publik surat izin untuk dibagikan ke tenant (tanpa login).
     * Hanya aktif setelah selesai / disetujui BS — sama dengan aturan tampil QR.
     */
    private function publicShare(PermitRequest $permitRequest): ?array
    {
        $permitRequest->loadMissing(['tenant', 'approvals' => fn ($q) => $q->orderBy('order')]);

        $isInactive = in_array($permitRequest->status, ['rejected', 'cancelled', 'expired', 'closed'], true);
        $bsStep = $permitRequest->approvals->firstWhere('step_key', 'bs');
        $showQr = ! $isInactive && ! $permitRequest->is_expired
            && ($permitRequest->status === 'completed'
                || ($bsStep && $bsStep->status === 'approved'));

        if (! $showQr || ! $permitRequest->scan_url) {
            return null;
        }

        return [
            'url' => $permitRequest->scan_url,
            'qr' => $this->qrCode->forTenant($permitRequest->scan_url, $permitRequest->tenant, 440),
            'scan_window' => $permitRequest->isScanWindowLimited()
                ? app(PermitScanWindowService::class)->summary()
                : null,
        ];
    }

    /** Unduh kartu QR label (PDF) untuk dicetak dan diberikan ke tenant. */
    public function qrLabel(PermitRequest $permitRequest, Request $request, PermitScanWindowService $scanWindow)
    {
        $user = $request->user();
        abort_unless($this->visibility->canView($user, $permitRequest), 403);

        $permitRequest->load(['tenant', 'scannableCode', 'approvals' => fn ($q) => $q->orderBy('order')]);

        $isInactive = in_array($permitRequest->status, ['rejected', 'cancelled', 'expired', 'closed'], true);
        $bsStep = $permitRequest->approvals->firstWhere('step_key', 'bs');
        $showQr = ! $isInactive && ! $permitRequest->is_expired
            && ($permitRequest->status === 'completed'
                || ($bsStep && $bsStep->status === 'approved'));
        abort_unless($showQr, 403, 'QR belum tersedia atau surat izin sudah kedaluwarsa/ditutup.');

        if (! $permitRequest->scannableCode) {
            $permitRequest->setRelation('scannableCode', ScannableCode::create([
                'token' => (string) Str::uuid(),
                'scannable_type' => PermitRequest::class,
                'scannable_id' => $permitRequest->id,
            ]));
        }

        $time = ($permitRequest->work_start_time?->format('H:i') ?? '').($permitRequest->work_end_time ? '–'.$permitRequest->work_end_time->format('H:i') : '');
        $logoData = null;
        if ($permitRequest->tenant?->logo_path && Storage::disk('public')->exists($permitRequest->tenant->logo_path)) {
            $mime = match (strtolower(pathinfo($permitRequest->tenant->logo_path, PATHINFO_EXTENSION))) {
                'png' => 'image/png',
                'webp' => 'image/webp',
                default => 'image/jpeg',
            };
            $logoData = 'data:'.$mime.';base64,'.base64_encode(Storage::disk('public')->get($permitRequest->tenant->logo_path));
        }

        $pdf = Pdf::loadView('pdf.permit-qr-label', [
            'permit' => $permitRequest,
            'schedule' => ($permitRequest->work_start_date?->translatedFormat('d M Y') ?? '—').($permitRequest->work_end_date && $permitRequest->work_end_date->ne($permitRequest->work_start_date) ? ' s/d '.$permitRequest->work_end_date->translatedFormat('d M Y') : ''),
            'time' => $time !== '' ? str_replace(':', '.', $time).' WITA' : '—',
            'expiresLabel' => $permitRequest->expires_at?->translatedFormat('d M Y, H:i').' WITA',
            'isGoods' => $permitRequest->is_goods_permit,
            'logoData' => $logoData,
            'qrDataUri' => $permitRequest->scanUrl
                ? $this->qrCode->forTenant($permitRequest->scanUrl, $permitRequest->tenant, 440)
                : null,
            'scanWindowSummary' => $permitRequest->isScanWindowLimited() ? $scanWindow->summary() : null,
        ])->setPaper('a6');

        $safeNumber = str_replace(['/', '\\'], '-', $permitRequest->permit_number);

        return $this->pdfResponse($pdf, "QR-{$safeNumber}.pdf", $request->boolean('preview'));
    }

    public function pdf(PermitRequest $permitRequest, Request $request)
    {
        $user = $request->user();
        abort_unless($this->visibility->canView($user, $permitRequest), 403);

        $preview = $request->boolean('preview');
        $permitRequest->load(['tenant', 'requestedBy', 'workers', 'goods', 'ktpPhotos', 'accompanyingDepartments', 'approvals.department', 'approvals.approvedBy']);

        if ($this->isParkirForm($permitRequest)) {
            return $this->parkirPdf($permitRequest, $preview);
        }

        if ($this->isCustomerForm($permitRequest)) {
            return $this->customerFormPdf($permitRequest, $preview);
        }

        // Sertifikat tempel satu halaman khusus surat ijin kegiatan (gaya cetakan foto).
        if ($this->isKegiatanForm($permitRequest)) {
            return $this->kegiatanPdf($permitRequest, $preview);
        }

        $requestedBy = $permitRequest->requestedBy;
        $requestedByLabel = $requestedBy instanceof User
            ? $requestedBy->name
            : ($permitRequest->tenant?->name ?? $permitRequest->store_name_snapshot ?? '—');

        $activityLabels = collect($permitRequest->activity_types ?? [])
            ->map(fn ($v) => collect(self::ACTIVITY_TYPES)->firstWhere('value', $v)['label'] ?? $v)
            ->values();

        $location = collect([$permitRequest->floor_snapshot, $permitRequest->block_snapshot, $permitRequest->unit_number_snapshot])
            ->filter()->join(' / ') ?: '—';

        $time = ($permitRequest->work_start_time?->format('H:i') ?? '').($permitRequest->work_end_time ? '–'.$permitRequest->work_end_time->format('H:i') : '');
        $schedule = ($permitRequest->work_start_date?->locale('id')->translatedFormat('d F Y') ?? '—').($permitRequest->work_end_date && $permitRequest->work_end_date->ne($permitRequest->work_start_date) ? ' s/d '.$permitRequest->work_end_date->locale('id')->translatedFormat('d F Y') : '');

        $goodsPhotos = [];
        foreach ($permitRequest->goods as $good) {
            $goodsPhotos[$good->id] = $this->photoDataUri($good->photo_path);
        }

        $statusLabels = [
            'pending' => 'Menunggu Persetujuan',
            'completed' => 'Selesai',
            'approved' => 'Disetujui',
            'rejected' => 'Ditolak',
            'cancelled' => 'Dibatalkan',
            'expired' => 'Kedaluwarsa',
            'closed' => 'Ditutup',
        ];

        $approvals = $permitRequest->approvals;
        $tenancyStep = $approvals->firstWhere('step_key', 'tenancy') ?? $approvals->first();
        $bsStep = $approvals->firstWhere('step_key', 'bs');
        $securityStep = $approvals->firstWhere('step_key', 'security');
        $isKegiatanPdf = $this->isKegiatanForm($permitRequest);
        $managerStep = $approvals->firstWhere('step_key', 'tenant_manager');
        $kegiatanNameLabel = match ($permitRequest->activity_types[0] ?? null) {
            'event' => 'Nama Event',
            'meeting_internal' => 'Nama Meeting',
            'stock_opname' => 'Nama Stock Opname',
            'training' => 'Nama Training',
            default => 'Nama Kegiatan',
        };

        if (! $permitRequest->scannableCode) {
            $permitRequest->setRelation('scannableCode', ScannableCode::create([
                'token' => (string) Str::uuid(),
                'scannable_type' => PermitRequest::class,
                'scannable_id' => $permitRequest->id,
            ]));
        }

        $logoPath = public_path('images/logo.png');
        $logoData = is_file($logoPath)
            ? 'data:image/png;base64,'.base64_encode((string) file_get_contents($logoPath))
            : null;

        $hariTgl = ($permitRequest->request_date ?? $permitRequest->work_start_date ?? now())
            ->locale('id')->translatedFormat('l, d F Y');

        $types = $permitRequest->activity_types ?? [];
        $isKerja = in_array('kerja', $types);
        $isLembur = in_array('lembur', $types);
        $isBarang = (bool) array_intersect(['masuk_barang', 'keluar_barang'], $types);
        $isAlat = (bool) array_intersect(['masuk_alat', 'keluar_alat'], $types);
        $isBukaTutup = (bool) array_intersect(['buka_tutup', 'buka_operasional', 'tutup_operasional'], $types);
        $isFitout = (bool) array_intersect(['fit_out', 'pull_out', 'renovasi'], $types);

        $startDate = $permitRequest->work_start_date?->locale('id')->translatedFormat('d F Y') ?: '—';
        $endDate = $permitRequest->work_end_date?->locale('id')->translatedFormat('d F Y') ?: $startDate;
        $startTime = $permitRequest->work_start_time ? $permitRequest->work_start_time->format('H.i').' WITA' : '—';
        $endTime = $permitRequest->work_end_time ? $permitRequest->work_end_time->format('H.i').' WITA' : '—';

        $goodsRows = [];
        foreach ($permitRequest->goods as $g) {
            $qty = trim(($g->quantity_note ?? '').' '.($g->unit ?? ''));
            $goodsRows[] = $g->description.($qty !== '' ? " ({$qty})" : '');
        }

        $tenantPhone = $permitRequest->tenant?->company_phone ?: $permitRequest->tenant?->pic_phone ?: ($permitRequest->pic_phone ?: '—');

        $pdf = Pdf::loadView('pdf.permit-letter', [
            'permit' => $permitRequest,
            'requestedByLabel' => $requestedByLabel,
            'activityLabels' => $activityLabels,
            'location' => $location,
            'schedule' => $schedule,
            'time' => $time !== '' ? str_replace(':', '.', $time).' WITA' : '—',
            'requestDate' => $permitRequest->request_date?->locale('id')->translatedFormat('d F Y') ?? '—',
            'goodsPhotos' => $goodsPhotos,
            'statusLabel' => $statusLabels[$permitRequest->status] ?? $permitRequest->status,
            'printedAt' => now()->locale('id')->translatedFormat('d F Y, H:i').' WITA',
            'leftSigner' => ['role' => $tenancyStep?->label ?? 'Tenancy', 'approval' => $tenancyStep],
            'rightSigner' => $isKegiatanPdf
                ? ['role' => $managerStep?->label ?? 'Manager Tenant', 'approval' => $managerStep]
                : ['role' => $bsStep?->label ?? 'Building Service', 'approval' => $bsStep],
            'isKegiatan' => $isKegiatanPdf,
            'kegiatanNameLabel' => $kegiatanNameLabel,
            'securityStep' => $securityStep,
            'tenancyStep' => $tenancyStep,
            'bsStep' => $bsStep,
            'managerStep' => $managerStep,
            'workersPresent' => $permitRequest->workers->isNotEmpty()
                ? $permitRequest->workers->where('is_present', true)->count()
                : $permitRequest->ktpPhotos->count(),
            'workersTotal' => $permitRequest->workers->isNotEmpty()
                ? $permitRequest->workers->count()
                : ($permitRequest->worker_count ?? 0),
            'goodsVerified' => $permitRequest->goods->where('is_verified', true)->count(),
            'goodsTotal' => $permitRequest->goods->count(),
            'scanUrl' => $permitRequest->scanUrl,
            'logoData' => $logoData,
            'hariTgl' => $hariTgl,
            'isKerja' => $isKerja,
            'isLembur' => $isLembur,
            'isBarang' => $isBarang,
            'isAlat' => $isAlat,
            'isBukaTutup' => $isBukaTutup,
            'isFitout' => $isFitout,
            'startDate' => $startDate,
            'endDate' => $endDate,
            'startTime' => $startTime,
            'endTime' => $endTime,
            'goodsRows' => $goodsRows,
            'tenantPhone' => $tenantPhone,
            'workers' => $permitRequest->workers,
        ])->setPaper('a4');

        $safeNumber = str_replace(['/', '\\'], '-', $permitRequest->permit_number);

        return $this->pdfResponse($pdf, "Surat-Izin-{$safeNumber}.pdf", $preview);
    }

    private function pdfResponse($pdf, string $filename, bool $preview)
    {
        if ($preview) {
            return $pdf->stream($filename)
                ->header('Cache-Control', 'private, no-store, no-cache, must-revalidate');
        }

        return $pdf->download($filename);
    }

    /**
     * Sertifikat tempel satu halaman untuk surat ijin kegiatan (gaya cetakan foto).
     * Penandatangan = approver Tenancy (pengeluar dokumen).
     */
    private function kegiatanPdf(PermitRequest $permitRequest, bool $preview = false)
    {
        $permitRequest->loadMissing(['tenant', 'branch', 'approvals.approvedBy.position']);

        $kind = $permitRequest->activity_types[0] ?? 'event';
        $kindWord = match ($kind) {
            'meeting_internal' => 'MEETING',
            'stock_opname' => 'STOCK OPNAME',
            'training' => 'TRAINING',
            default => 'EVENT',
        };

        $start = $permitRequest->work_start_date;
        $end = $permitRequest->work_end_date;
        $tanggalStr = ($start && $end && ! $start->eq($end))
            ? strtoupper($start->locale('id')->translatedFormat('d').' s/d '.$end->locale('id')->translatedFormat('d F Y'))
            : strtoupper(($start ?? $end)?->locale('id')->translatedFormat('d F Y') ?? '—');

        $fmtJam = fn ($t) => $t ? str_replace(':', '.', $t->format('H:i')).' WITA' : null;
        $jamParts = array_values(array_filter([
            $fmtJam($permitRequest->work_start_time),
            $fmtJam($permitRequest->work_end_time),
        ]));
        $jamStr = $jamParts !== [] ? implode(' s/d ', $jamParts) : '—';

        $tenancyStep = $permitRequest->approvals->firstWhere('step_key', 'tenancy');
        $signer = $tenancyStep?->approvedBy;
        $signerName = $signer?->name ? strtoupper($signer->name) : '( Menunggu )';
        $signerRole = $signer?->position?->name ? strtoupper($signer->position->name) : 'TENANCY DEPARTMENT';

        $logoPath = public_path('images/logo.png');
        $logoData = is_file($logoPath)
            ? 'data:image/png;base64,'.base64_encode((string) file_get_contents($logoPath))
            : null;

        $pdf = Pdf::loadView('pdf.permit-kegiatan', [
            'permit' => $permitRequest,
            'title' => "IZIN {$kindWord} TENANT",
            'tanggalStr' => $tanggalStr,
            'jamStr' => $jamStr,
            'kota' => strtoupper($permitRequest->branch?->name ?? 'Banjarmasin'),
            'requestDate' => strtoupper($permitRequest->request_date?->locale('id')->translatedFormat('d F Y') ?? '—'),
            'signerName' => $signerName,
            'signerRole' => $signerRole,
            'logoData' => $logoData,
            'printedAt' => now()->locale('id')->translatedFormat('d F Y, H:i').' WITA',
        ])->setPaper('a4');

        $safeNumber = str_replace(['/', '\\'], '-', $permitRequest->permit_number);

        return $this->pdfResponse($pdf, "Izin-Kegiatan-{$safeNumber}.pdf", $preview);
    }

    /** Form pengantar langganan parkir, compact satu halaman A4. */
    private function parkirPdf(PermitRequest $permitRequest, bool $preview = false)
    {
        $permitRequest->loadMissing(['tenant', 'branch']);

        $date = $permitRequest->request_date ?? now();

        $logoPath = public_path('images/logo.png');
        $logoData = is_file($logoPath)
            ? 'data:image/png;base64,'.base64_encode((string) file_get_contents($logoPath))
            : null;

        $pdf = Pdf::loadView('pdf.permit-langganan-parkir', [
            'permit' => $permitRequest,
            'tenantName' => $permitRequest->tenant?->name ?? $permitRequest->store_name_snapshot,
            'lantai' => $permitRequest->floor_snapshot ?: '—',
            'blok' => $permitRequest->block_snapshot ?: '—',
            'nomor' => $permitRequest->unit_number_snapshot ?: '—',
            'tanggal' => $date->locale('id')->translatedFormat('d'),
            'bulan' => $date->locale('id')->translatedFormat('F'),
            'tahun' => $date->locale('id')->translatedFormat('Y'),
            'vehicleTypeLabel' => $permitRequest->vehicle_type === 'motor' ? 'MOTOR (R2)' : 'MOBIL (R4)',
            'logoData' => $logoData,
            'printedAt' => now('Asia/Makassar')->locale('id')->translatedFormat('d F Y, H:i').' WITA',
        ])->setPaper('a4');

        $safeNumber = str_replace(['/', '\\'], '-', $permitRequest->permit_number);

        return $this->pdfResponse($pdf, "Form-Langganan-Parkir-{$safeNumber}.pdf", $preview);
    }

    private function customerFormPdf(PermitRequest $permitRequest, bool $preview = false)
    {
        $permitRequest->loadMissing(['tenant', 'branch', 'approvals.department', 'approvals.approvedBy']);
        $data = $permitRequest->customer_form_data ?? [];
        $logoPath = public_path('images/logo.png');
        $logoData = is_file($logoPath)
            ? 'data:image/png;base64,'.base64_encode((string) file_get_contents($logoPath))
            : null;
        $date = $data['customer_request_date'] ?? $permitRequest->request_date?->format('Y-m-d');
        $tenancyApproval = $permitRequest->approvals->firstWhere('step_key', 'tenancy');

        $pdf = Pdf::loadView('pdf.permit-customer-form', [
            'permit' => $permitRequest,
            'data' => $data,
            'logoData' => $logoData,
            'requestDate' => $date ? Carbon::parse($date)->locale('id')->translatedFormat('d F Y') : '—',
            'tenancyApproval' => $tenancyApproval,
            'printedAt' => now('Asia/Makassar')->locale('id')->translatedFormat('d F Y, H:i').' WITA',
        ])->setPaper('a4');

        $safeNumber = str_replace(['/', '\\'], '-', $permitRequest->permit_number);

        return $this->pdfResponse($pdf, "Form-Data-Customer-{$safeNumber}.pdf", $preview);
    }

    /** Ijin kerja fitout untuk dilekatkan di depan unit — tanpa nomor & QR sesuai template. */
    public function fitoutTempel(PermitRequest $permitRequest, Request $request)
    {
        $jenis = $this->guardFitoutDownload($permitRequest, $request);
        $permitRequest->loadMissing(['tenant', 'branch', 'workers']);

        $upper = fn (?string $v) => strtoupper($v ?? '—');

        $start = $permitRequest->work_start_date;
        $end = $permitRequest->work_end_date;
        $fmtTgl = fn ($d) => strtoupper($d->locale('id')->translatedFormat('d F Y'));
        $tanggalKerja = ($start && $end && ! $start->eq($end))
            ? $fmtTgl($start).' – '.$fmtTgl($end)
            : ((($start ?? $end) ? $fmtTgl($start ?? $end) : '—'));

        $fmtJam = fn ($t) => $t ? str_replace(':', '.', $t->format('H:i')) : null;
        $jamParts = array_values(array_filter([
            $fmtJam($permitRequest->work_start_time),
            $fmtJam($permitRequest->work_end_time),
        ]));
        $jamKerja = $jamParts !== [] ? implode(' – ', $jamParts).' WITA' : '24 JAM';

        $pekerjaan = $jenis === 'pull_out' ? 'PULL OUT' : 'FIT OUT';

        $workerCount = $permitRequest->worker_count ?? $permitRequest->workers->count();

        $pdf = Pdf::loadView('pdf.permit-fitout-tempel', [
            'permit' => $permitRequest,
            'lantai' => $upper($permitRequest->floor_snapshot),
            'blok' => $upper($permitRequest->block_snapshot),
            'nomor' => $upper($permitRequest->unit_number_snapshot),
            'namaTenant' => $upper($permitRequest->tenant->name ?? $permitRequest->store_name_snapshot),
            'penanggungJawab' => $upper($permitRequest->pic_name),
            'pekerjaan' => $pekerjaan,
            'jenis' => $jenis,
            'tanggalKerja' => $tanggalKerja,
            'jamKerja' => $jamKerja,
            'jumlahPekerja' => $workerCount ? '±'.$workerCount.' Orang' : '—',
            'kota' => $permitRequest->branch?->name ?? 'Banjarmasin',
            'tanggalSurat' => $permitRequest->request_date?->locale('id')->translatedFormat('d F Y')
                ?? now()->locale('id')->translatedFormat('d F Y'),
            'kopData' => $this->fitoutImageDataUri('fitout-kop.jpeg'),
            'guideData' => $this->fitoutImageDataUri('fitout-guide.jpeg'),
        ])->setPaper('a4');

        $safeNumber = str_replace(['/', '\\'], '-', $permitRequest->permit_number);
        $jenisLabel = $jenis === 'pull_out' ? 'Pullout' : 'Fitout';

        return $this->pdfResponse($pdf, "Ijin-Tempel-{$jenisLabel}-{$safeNumber}.pdf", $request->boolean('preview'));
    }

    /** Peraturan Pekerja Fit Out — file upload (branch → semua branch) atau Blade bawaan. */
    public function peraturanFitout(PermitRequest $permitRequest, Request $request)
    {
        $jenis = $this->guardFitoutDownload($permitRequest, $request);
        $preview = $request->boolean('preview');

        if ($doc = StaticDocument::forPermit('peraturan-fitout', $permitRequest->branch_id)) {
            return $doc->downloadResponse($preview);
        }

        $pdf = Pdf::loadView('pdf.permit-peraturan-fitout', [
            'permit' => $permitRequest,
            'jenis' => $jenis,
            'jenisLabel' => $jenis === 'pull_out' ? 'Pull Out' : 'Fit Out',
            'kopData' => $this->fitoutImageDataUri('fitout-kop.jpeg'),
            'guideData' => $this->fitoutImageDataUri('fitout-guide.jpeg'),
        ])->setPaper('a4');

        $safeNumber = str_replace(['/', '\\'], '-', $permitRequest->permit_number);
        $jenisLabel = $jenis === 'pull_out' ? 'Pullout' : 'Fitout';

        return $this->pdfResponse($pdf, "Peraturan-{$jenisLabel}-{$safeNumber}.pdf", $preview);
    }

    /** Tata Tertib Pekerja Lembur — file upload (branch → semua branch) atau Blade bawaan. */
    public function tataTertibLembur(PermitRequest $permitRequest, Request $request)
    {
        $user = $request->user();
        abort_unless($this->visibility->canView($user, $permitRequest), 403);
        abort_unless(in_array('lembur', $permitRequest->activity_types ?? [], true), 403, 'Tata tertib lembur hanya untuk izin lembur.');

        $preview = $request->boolean('preview');

        if ($doc = StaticDocument::forPermit('tata-tertib-lembur', $permitRequest->branch_id)) {
            return $doc->downloadResponse($preview);
        }

        $permitRequest->loadMissing('branch');

        $pdf = Pdf::loadView('pdf.permit-tata-tertib-lembur', [
            'permit' => $permitRequest,
            'kota' => $permitRequest->branch?->name ?? 'Banjarmasin',
            'tanggalSurat' => $permitRequest->request_date?->locale('id')->translatedFormat('d F Y')
                ?? now()->locale('id')->translatedFormat('d F Y'),
            'kopData' => $this->fitoutImageDataUri('fitout-kop.jpeg'),
            'guideData' => $this->fitoutImageDataUri('fitout-guide.jpeg'),
        ])->setPaper('a4');

        $safeNumber = str_replace(['/', '\\'], '-', $permitRequest->permit_number);

        return $this->pdfResponse($pdf, "Tata-Tertib-Lembur-{$safeNumber}.pdf", $preview);
    }

    /** Kode Fit Out — kartu kontraktor/unit, penanggung jawab dari PIC surat ijin. */
    public function kodeFitout(PermitRequest $permitRequest, Request $request)
    {
        $jenis = $this->guardFitoutDownload($permitRequest, $request);
        $permitRequest->loadMissing(['tenant', 'branch']);

        $upper = fn (?string $v) => strtoupper($v ?? '—');

        $start = $permitRequest->work_start_date;
        $end = $permitRequest->work_end_date;
        $fmtTgl = fn ($d) => $d->locale('id')->translatedFormat('d F Y');
        $tanggalFitout = ($start && $end && ! $start->eq($end))
            ? $fmtTgl($start).' – '.$fmtTgl($end)
            : ((($start ?? $end) ? $fmtTgl($start ?? $end) : '—'));

        $unit = collect([$permitRequest->floor_snapshot, $permitRequest->block_snapshot, $permitRequest->unit_number_snapshot])
            ->filter()->join(' / ') ?: '—';
        $workerCount = $permitRequest->worker_count ?? 0;

        $pdf = Pdf::loadView('pdf.permit-kode-fitout', [
            'permit' => $permitRequest,
            'jenis' => $jenis,
            'jenisUpper' => $jenis === 'pull_out' ? 'PULL OUT' : 'FIT OUT',
            'namaTenant' => $upper($permitRequest->tenant->name ?? $permitRequest->store_name_snapshot),
            'unit' => $upper($unit),
            'penanggungJawab' => $upper($permitRequest->pic_name),
            'jumlahPekerja' => $workerCount ? '+/- '.$workerCount.' ORANG' : '—',
            'telepon' => $permitRequest->pic_phone ?: '—',
            'tanggalFitout' => $tanggalFitout,
            'kopData' => $this->fitoutImageDataUri('fitout-kop.jpeg'),
            'guideData' => $this->fitoutImageDataUri('fitout-guide.jpeg'),
        ])->setPaper('a4');

        $safeNumber = str_replace(['/', '\\'], '-', $permitRequest->permit_number);
        $jenisLabel = $jenis === 'pull_out' ? 'Pullout' : 'Fitout';

        return $this->pdfResponse($pdf, "Kode-{$jenisLabel}-{$safeNumber}.pdf", $request->boolean('preview'));
    }

    /** Penitipan barang — file upload (branch → semua branch) atau Blade bawaan. */
    public function penitipanBarang(PermitRequest $permitRequest, Request $request)
    {
        $user = $request->user();
        abort_unless($this->visibility->canView($user, $permitRequest), 403);
        abort_unless(! empty(array_intersect(['masuk_barang', 'fit_out', 'pull_out'], $permitRequest->activity_types ?? [])), 403, 'Penitipan barang hanya untuk izin masuk barang / fit out / pull out.');

        $jenis = array_intersect(['fit_out', 'pull_out'], $permitRequest->activity_types ?? [])
            ? $this->resolveDocVariant($permitRequest, $request)
            : null;
        $preview = $request->boolean('preview');

        if ($doc = StaticDocument::forPermit('penitipan-barang', $permitRequest->branch_id)) {
            return $doc->downloadResponse($preview);
        }

        $permitRequest->loadMissing(['tenant', 'branch', 'goods']);

        $start = $permitRequest->work_start_date;
        $end = $permitRequest->work_end_date;
        $fmtTgl = fn ($d) => $d->locale('id')->translatedFormat('d F Y');
        $periode = ($start && $end && ! $start->eq($end))
            ? $fmtTgl($start).' – '.$fmtTgl($end)
            : ((($start ?? $end) ? $fmtTgl($start ?? $end) : '—'));

        $jenisLabel = match ($jenis) {
            'pull_out' => 'Pull Out',
            'fit_out' => 'Fit Out',
            default => 'Masuk Barang',
        };
        $kegiatanText = match ($jenis) {
            'pull_out' => 'pull out',
            'fit_out' => 'fit out',
            default => 'loading barang',
        };
        $aksesRaw = trim((string) ($permitRequest->access_route ?? ''));
        $akses = $aksesRaw !== '' ? $aksesRaw : 'Loading Dock';

        $barangList = $permitRequest->goods
            ->map(function ($g) {
                $desc = trim((string) ($g->description ?? ''));
                if ($desc === '') {
                    return null;
                }
                $qty = trim(implode(' ', array_filter([
                    $g->quantity_note ? trim((string) $g->quantity_note) : null,
                    $g->unit ? trim((string) $g->unit) : null,
                ])));

                return $qty !== '' ? "{$desc} ({$qty})" : $desc;
            })
            ->filter()
            ->values()
            ->all();

        if ($barangList === []) {
            $barangList = match ($jenis) {
                'pull_out' => ['Material Pull Out', 'Furniture / Meuble'],
                'fit_out' => ['Material Fit Out', 'Furniture / Meuble'],
                default => ['Barang & Material Tenant', 'Perlengkapan / Furniture'],
            };
        }

        $pdf = Pdf::loadView('pdf.permit-penitipan-barang', [
            'permit' => $permitRequest,
            'jenis' => $jenis,
            'jenisLabel' => $jenisLabel,
            'kegiatanText' => $kegiatanText,
            'akses' => $akses,
            'barangList' => $barangList,
            'nama' => $permitRequest->contractor_pic ?: $permitRequest->pic_name ?: '—',
            'namaTenant' => $permitRequest->tenant?->name ?? $permitRequest->store_name_snapshot ?? '—',
            'unit' => collect([$permitRequest->floor_snapshot, $permitRequest->block_snapshot, $permitRequest->unit_number_snapshot])
                ->filter()->join(' / ') ?: '—',
            'telepon' => $permitRequest->contractor_phone ?: $permitRequest->pic_phone ?: '—',
            'periode' => $periode,
            'kota' => $permitRequest->branch?->name ?? 'Banjarmasin',
            'tanggalSurat' => $permitRequest->request_date?->locale('id')->translatedFormat('d F Y')
                ?? now()->locale('id')->translatedFormat('d F Y'),
            'kopData' => $this->fitoutImageDataUri('fitout-kop.jpeg'),
            'guideData' => $this->fitoutImageDataUri('fitout-guide.jpeg'),
        ])->setPaper('a4');

        $safeNumber = str_replace(['/', '\\'], '-', $permitRequest->permit_number);

        return $this->pdfResponse($pdf, "Penitipan-Barang-{$safeNumber}.pdf", $preview);
    }

    private function photoDataUri(?string $path): ?string
    {
        if (! $path || ! Storage::disk('public')->exists($path)) {
            return null;
        }

        $mime = match (strtolower(pathinfo($path, PATHINFO_EXTENSION))) {
            'png' => 'image/png',
            'webp' => 'image/webp',
            'gif' => 'image/gif',
            default => 'image/jpeg',
        };

        return 'data:'.$mime.';base64,'.base64_encode(Storage::disk('public')->get($path));
    }

    private function hasFitoutDocs(PermitRequest $permit): bool
    {
        return ! empty(array_intersect(['fit_out', 'pull_out'], $permit->activity_types ?? []));
    }

    private function resolveDocVariant(PermitRequest $permit, Request $request): string
    {
        $activities = $permit->activity_types ?? [];
        $jenis = $request->query('jenis');

        if (! in_array($jenis, ['fit_out', 'pull_out'], true)) {
            $jenis = in_array('pull_out', $activities, true) && ! in_array('fit_out', $activities, true)
                ? 'pull_out'
                : 'fit_out';
        }

        abort_unless(in_array($jenis, $activities, true), 403, 'Dokumen hanya untuk izin Fit Out / Pull Out.');

        return $jenis;
    }

    private function fitoutImageDataUri(string $filename): ?string
    {
        $path = public_path('images/'.$filename);

        return is_file($path)
            ? 'data:image/jpeg;base64,'.base64_encode((string) file_get_contents($path))
            : null;
    }

    private function fitoutBaseData(PermitRequest $permit): array
    {
        $permit->loadMissing(['tenant', 'branch']);

        $unit = collect([$permit->floor_snapshot, $permit->block_snapshot, $permit->unit_number_snapshot])
            ->filter()->join(' / ') ?: '—';

        return [
            'permit' => $permit,
            'namaTenant' => $permit->tenant->name ?? $permit->store_name_snapshot ?? '—',
            'unit' => $unit,
            'kota' => $permit->branch?->name ?? 'Banjarmasin',
            'tanggalSurat' => $permit->request_date?->locale('id')->translatedFormat('d F Y')
                ?? now()->locale('id')->translatedFormat('d F Y'),
            'printedAt' => now()->locale('id')->translatedFormat('d F Y, H:i').' WITA',
            'kopData' => $this->fitoutImageDataUri('fitout-kop.jpeg'),
            'guideData' => $this->fitoutImageDataUri('fitout-guide.jpeg'),
        ];
    }

    private function guardFitoutDownload(PermitRequest $permit, Request $request): string
    {
        $user = $request->user();
        abort_unless($this->visibility->canView($user, $permit), 403);
        abort_unless($this->hasFitoutDocs($permit), 403, 'Surat pernyataan hanya untuk izin Fit Out / Pull Out.');

        return $this->resolveDocVariant($permit, $request);
    }

    /** Surat Pernyataan Tenant — ?source=surat (PIC surat ijin) atau master (PIC utama master tenant). */
    public function pernyataanTenant(PermitRequest $permitRequest, Request $request)
    {
        $jenis = $this->guardFitoutDownload($permitRequest, $request);

        $source = $request->query('source', 'surat');
        abort_unless(in_array($source, ['surat', 'master'], true), 422, 'Sumber tidak valid.');

        $base = $this->fitoutBaseData($permitRequest);

        if ($source === 'master') {
            abort_unless($permitRequest->tenant, 422, 'Tenant tidak ditemukan untuk sumber master.');
            $nama = $permitRequest->tenant->pic_name ?: '—';
            $jabatan = $permitRequest->tenant->pic_position ?: 'Penanggung Jawab';
            $telepon = $permitRequest->tenant->pic_phone ?: '—';
            $sumberLabel = 'PIC Utama Master Tenant';
        } else {
            $nama = $permitRequest->pic_name ?: '—';
            $jabatan = 'Penanggung Jawab';
            $telepon = $permitRequest->pic_phone ?: '—';
            $sumberLabel = 'Penanggung Jawab Surat Izin';
        }

        $pdf = Pdf::loadView('pdf.permit-pernyataan-tenant', [
            ...$base,
            'jenis' => $jenis,
            'jenisLabel' => $jenis === 'pull_out' ? 'Pull Out' : 'Fit Out',
            'nama' => $nama,
            'jabatan' => $jabatan,
            'telepon' => $telepon,
            'sumberLabel' => $sumberLabel,
        ])->setPaper('a4');

        $safeNumber = str_replace(['/', '\\'], '-', $permitRequest->permit_number);

        return $this->pdfResponse($pdf, "Pernyataan-Tenant-{$safeNumber}.pdf", $request->boolean('preview'));
    }

    /** Surat Pernyataan Kontraktor — data vendor/kontraktor di surat ijin itu. */
    public function pernyataanKontraktor(PermitRequest $permitRequest, Request $request)
    {
        $jenis = $this->guardFitoutDownload($permitRequest, $request);
        abort_unless($permitRequest->contractor_pic, 422, 'Lengkapi data kontraktor di surat izin dulu.');

        $base = $this->fitoutBaseData($permitRequest);

        $pdf = Pdf::loadView('pdf.permit-pernyataan-kontraktor', [
            ...$base,
            'jenis' => $jenis,
            'jenisLabel' => $jenis === 'pull_out' ? 'Pull Out' : 'Fit Out',
            'nama' => $permitRequest->contractor_pic ?: '—',
            'jabatan' => 'Penanggung Jawab',
            'telepon' => $permitRequest->contractor_phone ?: '—',
        ])->setPaper('a4');

        $safeNumber = str_replace(['/', '\\'], '-', $permitRequest->permit_number);

        return $this->pdfResponse($pdf, "Pernyataan-Kontraktor-{$safeNumber}.pdf", $request->boolean('preview'));
    }

    public function revise(PermitRequest $permitRequest, RevisePermitRequestRequest $request)
    {
        abort_unless($permitRequest->status === 'pending' || ($this->isCustomerForm($permitRequest) && $permitRequest->status === 'completed'), 422, 'Permohonan ini belum bisa direvisi.');
        abort_if($this->isParkirForm($permitRequest), 422, 'Form langganan parkir tidak mendukung revisi.');
        abort_unless($this->visibility->canView($request->user(), $permitRequest), 403);
        abort_unless($this->canManageForm($request->user(), $permitRequest), 403,
            $this->isPameranForm($permitRequest) ? 'Revisi form pameran hanya oleh marketing.' : ($this->isCustomerForm($permitRequest) ? 'Revisi form Customer Isi Form hanya oleh Tenancy.' : ($this->isKegiatanForm($permitRequest) ? 'Revisi form kegiatan hanya oleh tenancy_staff.' : 'Revisi form tenant hanya oleh tenancy_staff.')));

        $validated = $request->validated();

        $this->service->revise($permitRequest, $validated, $request->user());

        return back()->with('success', $this->isCustomerForm($permitRequest)
            ? 'Revisi tersimpan. Menunggu persetujuan ulang Tenancy.'
            : 'Revisi diajukan. Menunggu approval ulang BS.');
    }

    public function cancel(PermitRequest $permitRequest, Request $request)
    {
        if ((string) $permitRequest->requested_by_id !== (string) $request->user()->id
            || ($permitRequest->requested_by_type ?? null) !== User::class) {
            abort(403, 'Hanya pembuat yang bisa membatalkan.');
        }
        abort_unless($this->visibility->canView($request->user(), $permitRequest), 403);
        abort_unless($this->canManageForm($request->user(), $permitRequest), 403,
            $this->isPameranForm($permitRequest) ? 'Pembatalan form pameran hanya oleh marketing.' : ($this->isKegiatanForm($permitRequest) ? 'Pembatalan form kegiatan hanya oleh tenancy_staff.' : 'Pembatalan form tenant hanya oleh tenancy_staff.'));

        $this->service->cancel($permitRequest);

        return redirect()->route('permit-requests.index')->with('success', 'Surat izin dibatalkan.');
    }

    public function extend(PermitRequest $permitRequest, Request $request)
    {
        abort_unless($this->visibility->canView($request->user(), $permitRequest), 403);
        abort_unless($this->canManageForm($request->user(), $permitRequest), 403, 'Anda tidak berwenang memperpanjang surat izin jenis ini.');

        $validated = $request->validate([
            'work_start_date' => 'required|date',
            'work_end_date' => 'required|date|after_or_equal:work_start_date',
            'work_start_time' => 'nullable|date_format:H:i',
            'work_end_time' => 'nullable|date_format:H:i',
            'extension_note' => 'required|string|min:5|max:1000',
        ], [
            'work_end_date.after_or_equal' => 'Tanggal selesai tidak boleh sebelum tanggal mulai.',
            'extension_note.required' => 'Keterangan perpanjangan wajib diisi.',
            'extension_note.min' => 'Keterangan perpanjangan minimal 5 karakter.',
        ]);

        $child = $this->service->extend($permitRequest, $validated, $request->user());

        return redirect()->route('permit-requests.show', $child->id)
            ->with('success', "Perpanjangan surat izin berhasil diterbitkan ({$child->permit_number}).");
    }

    public function close(PermitRequest $permitRequest, Request $request)
    {
        abort_unless($this->visibility->canView($request->user(), $permitRequest), 403);
        abort_unless($this->canManageForm($request->user(), $permitRequest), 403, 'Anda tidak berwenang menutup surat izin jenis ini.');

        $validated = $request->validate([
            'reason' => 'required|string|min:5|max:500',
        ], [
            'reason.required' => 'Alasan penutupan surat izin wajib diisi.',
            'reason.min' => 'Alasan penutupan minimal 5 karakter.',
        ]);

        $this->service->close($permitRequest, $request->user(), $validated['reason']);

        return back()->with('success', 'Surat izin berhasil ditutup.');
    }
}

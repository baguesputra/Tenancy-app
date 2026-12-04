<?php

namespace App\Http\Controllers;

use App\Models\Approval;
use App\Models\Branch;
use App\Models\Inspection;
use App\Models\InspectionFinding;
use App\Models\InspectionSession;
use App\Models\Loo;
use App\Models\PermitRequest;
use App\Models\Tenancy;
use App\Models\Tenant;
use App\Models\Unit;
use App\Models\User;
use App\Services\DashboardCalendarService;
use App\Services\PermitRequestService;
use App\Services\PermitRequestVisibilityService;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;

class DashboardController extends Controller
{
    /** Status LOO yang masih berjalan di pipeline — dipakai kartu dashboard. */
    private const LOO_IN_PROGRESS = [
        'draft', 'pengisian_divisi', 'pengukuran_ulang',
        'penyesuaian_harga', 'sebelum_fitout', 'setelah_fitout',
    ];

    public function __construct(
        private PermitRequestVisibilityService $permitVisibility,
        private DashboardCalendarService $calendarService,
        private PermitRequestService $permitService,
    ) {}

    public function index(Request $request)
    {
        $user = $request->user();
        $canSwitchBranch = $user->canViewAllBranches();

        $branches = $canSwitchBranch
            ? Branch::orderBy('name')->get(['id', 'name', 'code'])
            : collect();

        $activeBranchId = $canSwitchBranch && $request->filled('branch_id')
            ? $branches->firstWhere('id', (int) $request->input('branch_id'))?->id
            : null;

        $effectiveBranchId = ! $canSwitchBranch ? ($user->branch_id ? (int) $user->branch_id : null) : $activeBranchId;
        $branchScoped = $effectiveBranchId !== null;
        $canViewSidak = $user->can('sidak.view');
        $canViewLoo = $user->can('loos.view');

        // Memoisasi per-request agar lazy props `stats`, `actionNeeded`, & `actionCounts`
        // memanggil `buildActionQueue` paling banyak 1x saat full load, dan 0x saat partial calendar.
        $overdueSynced = false;
        $syncOverdue = function () use (&$overdueSynced, $effectiveBranchId) {
            if (! $overdueSynced) {
                $overdueSynced = true;
                $this->permitService->expireOverdue($effectiveBranchId);
            }
        };

        $actionQueueCache = null;
        $getActionQueue = function () use (&$actionQueueCache, $user, $branchScoped, $effectiveBranchId, $syncOverdue) {
            $syncOverdue();

            return $actionQueueCache ??= $this->buildActionQueue($user, $branchScoped, $effectiveBranchId);
        };

        $getStats = function () use ($user, $branchScoped, $effectiveBranchId, $canViewSidak, $getActionQueue, $syncOverdue) {
            $syncOverdue();
            $statsKey = implode('.', [
                'dashboard.stats.v2',
                $branchScoped ? 'b'.$effectiveBranchId : 'all',
                $canViewSidak ? 'sidak' : 'nosidak',
                $this->permitVisibility->cacheKey($user),
            ]);

            $cached = Cache::remember($statsKey, 60, function () use ($branchScoped, $effectiveBranchId, $canViewSidak, $user) {
                $totalTenants = Tenant::where('is_active', true)
                    ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId))
                    ->count();

                // Okupansi sewa hanya menghitung unit yang memang disewakan;
                // unit internal/fasilitas tidak masuk pembagi.
                $totalUnits = Unit::where('is_active', true)
                    ->where('usage_type', 'tenant')
                    ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId))
                    ->count();

                $occupiedUnits = Unit::query()
                    ->where('units.is_active', true)
                    ->where('units.usage_type', 'tenant')
                    ->when($branchScoped, fn ($q) => $q->where('units.branch_id', $effectiveBranchId))
                    ->where(fn ($q) => $q
                        ->whereExists(fn ($t) => $t->selectRaw('1')->from('tenancies')
                            ->whereColumn('tenancies.unit_id', 'units.id')
                            ->where('tenancies.status', 'active'))
                        ->orWhereExists(fn ($t) => $t->selectRaw('1')->from('tenancies')
                            ->join('unit_group_unit', 'unit_group_unit.unit_group_id', '=', 'tenancies.unit_group_id')
                            ->whereColumn('unit_group_unit.unit_id', 'units.id')
                            ->where('tenancies.status', 'active')))
                    ->count();

                $pendingPermits = $this->permitVisibility->applyView(
                    PermitRequest::where('status', 'pending')
                        ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId)),
                    $user
                )->count();

                $activeSessions = InspectionSession::where('status', 'in_progress')
                    ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId))
                    ->count();

                $looBase = fn () => Loo::when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId));
                $totalLoos = $looBase()->count();
                $pendingLoos = $looBase()->whereIn('status', self::LOO_IN_PROGRESS)->count();

                // Kontrak aktif yang akan berakhir dalam <= 30 hari ke depan (terpisah dari filter bulan kalender).
                $todayStr = now()->toDateString();
                $warnEndStr = now()->addDays(30)->toDateString();
                $expiringContracts = Tenancy::where('status', 'active')
                    ->whereBetween('end_date', [$todayStr, $warnEndStr])
                    ->when($branchScoped, fn ($q) => $q->whereHas('unit', fn ($u) => $u->where('branch_id', $effectiveBranchId)))
                    ->count();

                $openCapas = 0;
                $submittedCapas = 0;
                if ($canViewSidak) {
                    $openCapas = InspectionFinding::whereIn('status', ['open', 'submitted', 'rejected'])
                        ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId))
                        ->count();
                    $submittedCapas = InspectionFinding::where('status', 'submitted')
                        ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId))
                        ->count();
                }

                return compact(
                    'totalTenants',
                    'totalUnits',
                    'occupiedUnits',
                    'pendingPermits',
                    'activeSessions',
                    'totalLoos',
                    'pendingLoos',
                    'expiringContracts',
                    'openCapas',
                    'submittedCapas',
                );
            });

            $queue = $getActionQueue();

            return [
                'total_tenants' => $cached['totalTenants'],
                'occupied_units' => $cached['occupiedUnits'],
                'vacant_units' => $cached['totalUnits'] - $cached['occupiedUnits'],
                'pending_permits' => $cached['pendingPermits'],
                'active_sessions' => $cached['activeSessions'],
                'total_loos' => $cached['totalLoos'],
                'pending_loos' => $cached['pendingLoos'],
                'expiring_contracts' => $cached['expiringContracts'],
                'open_capas' => $cached['openCapas'],
                'submitted_capas' => $cached['submittedCapas'],
                'action_needed_total' => $queue['total'],
                'overdue_permits' => $queue['overduePermits'],
            ];
        };

        $getBranchBreakdown = function () use ($canSwitchBranch, $activeBranchId, $branches, $user, $canViewSidak, $canViewLoo) {
            if (! ($canSwitchBranch && $activeBranchId === null && $branches->count() > 1)) {
                return [];
            }

            $key = implode('.', [
                'dashboard.branch_breakdown.v2',
                $canViewSidak ? 'sidak' : 'nosidak',
                $canViewLoo ? 'loo' : 'noloo',
                $this->permitVisibility->cacheKey($user),
                md5($branches->pluck('id')->implode(',')),
            ]);

            return Cache::remember($key, 60, fn () => $this->buildBranchBreakdown($branches, $user, $canViewSidak, $canViewLoo));
        };

        $getRecentActivity = fn () => $this->buildRecentActivity($user, $branchScoped, $effectiveBranchId);

        return Inertia::render('Dashboard', [
            'stats' => $getStats,
            'branches' => $branches->map(fn ($b) => ['id' => $b->id, 'name' => $b->name, 'code' => $b->code])->values(),
            'activeBranchId' => $activeBranchId,
            'branchBreakdown' => $getBranchBreakdown,
            'actionNeeded' => fn () => $getActionQueue()['items'],
            'actionCounts' => fn () => $getActionQueue()['counts'],
            'recentActivity' => $getRecentActivity,
            'calendar' => fn () => $this->calendarService->forRequest($request),
        ]);
    }

    /** Aktivitas terbaru lintas modul — hanya memuat sumber yang menjadi hak akses user. */
    private function buildRecentActivity(User $user, bool $branchScoped, ?int $effectiveBranchId)
    {
        $items = collect();

        if ($user->can('permits.view')) {
            $recentPermits = $this->permitVisibility->applyView(
                PermitRequest::select(['id', 'permit_number', 'store_name_snapshot', 'status', 'created_at'])
                    ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId)),
                $user
            )->latest()->take(5)->get()
                ->map(fn ($p) => [
                    'type' => 'permit',
                    'subject' => $p->store_name_snapshot ?: 'Tenant',
                    'doc_number' => $p->permit_number,
                    'title' => "Surat Izin {$p->permit_number} — {$p->store_name_snapshot}",
                    'status' => $p->status,
                    'time' => $p->created_at,
                    'url' => "/permit-requests/{$p->id}",
                ]);

            $items = $items->concat($recentPermits);
        }

        if ($user->can('sidak.view')) {
            $recentInspections = Inspection::select(['id', 'tenant_id', 'status', 'created_at'])->with('tenant:id,name')
                ->whereHas('session', fn ($q) => $branchScoped ? $q->where('branch_id', $effectiveBranchId) : $q)
                ->latest()->take(5)->get()
                ->map(fn ($i) => [
                    'type' => 'inspection',
                    'subject' => 'Sidak '.($i->tenant?->name ?? 'Tenant'),
                    'doc_number' => null,
                    'title' => 'Sidak '.($i->tenant?->name ?? 'Tenant'),
                    'status' => $i->status,
                    'time' => $i->created_at,
                    'url' => "/inspections/{$i->id}",
                ]);

            $items = $items->concat($recentInspections);
        }

        if ($user->can('tenancies.view')) {
            $recentTenancies = Tenancy::select(['id', 'tenant_id', 'contract_number', 'status', 'created_at'])->with('tenant:id,name')
                ->whereHas('unit', fn ($q) => $branchScoped ? $q->where('branch_id', $effectiveBranchId) : $q)
                ->latest()->take(5)->get()
                ->map(fn ($t) => [
                    'type' => 'tenancy',
                    'subject' => $t->tenant?->name ?? 'Tenant',
                    'doc_number' => $t->contract_number,
                    'title' => 'Kontrak '.($t->tenant?->name ?? 'Tenant'),
                    'status' => $t->status,
                    'time' => $t->created_at,
                    'url' => $t->tenant?->name ? '/tenancies?search='.urlencode($t->tenant->name) : '/tenancies',
                ]);

            $items = $items->concat($recentTenancies);
        }

        if ($user->can('loos.view')) {
            $recentLoos = Loo::select(['id', 'loo_number', 'prospective_tenant_name', 'status', 'created_at'])
                ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId))
                ->latest()->take(5)->get()
                ->map(fn ($l) => [
                    'type' => 'loo',
                    'subject' => $l->prospective_tenant_name ?? 'Tenant prospektif',
                    'doc_number' => $l->loo_number,
                    'title' => "LOO {$l->loo_number} — ".($l->prospective_tenant_name ?? 'Tenant prospektif'),
                    'status' => $l->status,
                    'time' => $l->created_at,
                    'url' => match ($l->status) {
                        'penyesuaian_harga' => "/loos/{$l->id}?tab=biaya_termin",
                        'pengukuran_ulang' => "/loos/{$l->id}/fitout?step=pre_handover",
                        'setelah_fitout' => "/loos/{$l->id}/fitout",
                        default => "/loos/{$l->id}",
                    },
                ]);

            $items = $items->concat($recentLoos);
        }

        return $items
            ->sortByDesc('time')
            ->take(12)
            ->values();
    }

    /** Ringkasan okupansi, antrean izin, CAPA terbuka, & LOO aktif per cabang. */
    private function buildBranchBreakdown($branches, User $user, bool $canViewSidak, bool $canViewLoo): array
    {
        $totalByBranch = Unit::where('is_active', true)
            ->where('usage_type', 'tenant')
            ->select('branch_id', DB::raw('COUNT(*) as total'))
            ->groupBy('branch_id')
            ->pluck('total', 'branch_id');

        $occupiedByBranch = Unit::query()
            ->where('units.is_active', true)
            ->where('units.usage_type', 'tenant')
            ->where(fn ($q) => $q
                ->whereExists(fn ($t) => $t->selectRaw('1')->from('tenancies')
                    ->whereColumn('tenancies.unit_id', 'units.id')
                    ->where('tenancies.status', 'active'))
                ->orWhereExists(fn ($t) => $t->selectRaw('1')->from('tenancies')
                    ->join('unit_group_unit', 'unit_group_unit.unit_group_id', '=', 'tenancies.unit_group_id')
                    ->whereColumn('unit_group_unit.unit_id', 'units.id')
                    ->where('tenancies.status', 'active')))
            ->select('units.branch_id', DB::raw('COUNT(*) as occupied'))
            ->groupBy('units.branch_id')
            ->pluck('occupied', 'branch_id');

        $pendingByBranch = $this->permitVisibility->applyView(
            PermitRequest::where('status', 'pending'),
            $user
        )->select('branch_id', DB::raw('COUNT(*) as total'))
            ->groupBy('branch_id')
            ->pluck('total', 'branch_id');

        $capasByBranch = $canViewSidak
            ? InspectionFinding::whereIn('status', ['open', 'submitted', 'rejected'])
                ->select('branch_id', DB::raw('COUNT(*) as total'))
                ->groupBy('branch_id')
                ->pluck('total', 'branch_id')
            : collect();

        $loosByBranch = $canViewLoo
            ? Loo::whereIn('status', self::LOO_IN_PROGRESS)
                ->select('branch_id', DB::raw('COUNT(*) as total'))
                ->groupBy('branch_id')
                ->pluck('total', 'branch_id')
            : collect();

        return $branches->map(function ($b) use ($totalByBranch, $occupiedByBranch, $pendingByBranch, $capasByBranch, $loosByBranch) {
            $total = (int) ($totalByBranch[$b->id] ?? 0);
            $occupied = (int) ($occupiedByBranch[$b->id] ?? 0);
            $pct = $total > 0 ? (int) round(($occupied / $total) * 100) : 0;

            return [
                'id' => $b->id,
                'name' => $b->name,
                'code' => $b->code,
                'total_units' => $total,
                'occupied_units' => $occupied,
                'occupancy_pct' => $pct,
                'pending_permits' => (int) ($pendingByBranch[$b->id] ?? 0),
                'open_capas' => (int) ($capasByBranch[$b->id] ?? 0),
                'pending_loos' => (int) ($loosByBranch[$b->id] ?? 0),
            ];
        })->values()->all();
    }

    /** Gabungkan antrean izin kerja (disinkronkan dg aturan giliran), CAPA sidak, & LOO butuh aksi. */
    private function buildActionQueue(User $user, bool $branchScoped, ?int $effectiveBranchId): array
    {
        $user->loadMissing(['department:id,name', 'position:id,name']);
        $deptName = strtolower($user->department?->name ?? '');
        $posName = strtolower($user->position?->name ?? '');
        $isManager = $user->hasRole('manager');
        $canApproveMarketing = $deptName === 'marketing' && $posName === 'manager' && $isManager;
        $canApproveTenantManager = $deptName === 'tenancy' && $isManager;

        $permitItems = collect();

        if ($user->department_id || $isManager) {
            $pendingApprovals = Approval::where('status', 'pending')
                ->where('approvable_type', PermitRequest::class)
                ->where(function ($q) use ($user, $isManager) {
                    if ($user->department_id) {
                        $q->where('department_id', $user->department_id);
                    }
                    if ($isManager) {
                        $q->orWhere('step_key', 'branch_manager');
                    }
                })
                ->get();

            $permitIds = $pendingApprovals->pluck('approvable_id')->unique()->values();

            $validPermits = $this->permitVisibility->applyView(
                PermitRequest::whereIn('id', $permitIds)
                    ->whereNotIn('status', ['rejected', 'cancelled', 'expired', 'closed'])
                    ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId)),
                $user
            )->get()->keyBy('id');

            $candidateApprovals = $pendingApprovals->filter(function (Approval $a) use (
                $validPermits,
                $user,
                $branchScoped,
                $effectiveBranchId,
                $isManager,
                $canApproveMarketing,
                $canApproveTenantManager,
            ) {
                $permit = $validPermits->get($a->approvable_id);
                if (! $permit || $permit->is_expired) {
                    return false;
                }

                if ($a->step_key === 'branch_manager') {
                    if (! $isManager || (int) $user->branch_id !== (int) $permit->branch_id) {
                        return false;
                    }

                    return ! $branchScoped || $effectiveBranchId === (int) $permit->branch_id;
                }

                if (! $user->department_id || (int) $a->department_id !== (int) $user->department_id) {
                    return false;
                }

                if ($a->step_key === 'marketing' && ! $canApproveMarketing) {
                    return false;
                }

                if ($a->step_key === 'tenant_manager' && ! $canApproveTenantManager) {
                    return false;
                }

                return true;
            });

            $allRelatedApprovals = Approval::whereIn('approvable_id', $candidateApprovals->pluck('approvable_id')->unique()->values())
                ->where('approvable_type', PermitRequest::class)
                ->get(['approvable_id', 'order', 'status'])
                ->groupBy('approvable_id');

            $permitItems = $candidateApprovals->filter(function (Approval $approval) use ($allRelatedApprovals) {
                $siblings = $allRelatedApprovals->get($approval->approvable_id, collect());

                return ! $siblings->contains(fn ($s) => $s->order < $approval->order && $s->status !== 'approved');
            })->map(function (Approval $a) use ($validPermits) {
                $permit = $validPermits->get($a->approvable_id);

                return [
                    'kind' => 'permit',
                    'id' => $permit->id,
                    'permit_number' => $permit->permit_number,
                    'store_name' => $permit->store_name_snapshot,
                    'activity_types' => $permit->activity_types ?? [],
                    'step_label' => $a->label,
                    'requested_at' => $permit->created_at,
                    'url' => "/permit-requests/{$permit->id}",
                ];
            })->sortBy('requested_at')->values();
        }

        $overdueThreshold = now()->subHours(24);
        $overduePermits = $permitItems->filter(
            fn ($item) => $item['requested_at'] && Carbon::parse($item['requested_at'])->lte($overdueThreshold)
        )->count();

        $capaTotal = 0;
        $capaItems = collect();
        if ($user->can('sidak.manage') || $user->can('sidak.view')) {
            $todayStr = now()->toDateString();
            $capaBase = InspectionFinding::query()
                ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId))
                ->where(function ($q) use ($todayStr) {
                    $q->where('status', 'submitted')
                        ->orWhere(fn ($w) => $w->whereIn('status', ['open', 'rejected'])
                            ->whereNotNull('due_date')
                            ->where('due_date', '<=', $todayStr));
                });

            $capaTotal = (clone $capaBase)->count();
            $capaItems = (clone $capaBase)
                ->with('tenant:id,name')
                ->orderByRaw("CASE WHEN status = 'submitted' THEN 0 ELSE 1 END")
                ->orderBy('due_date')
                ->take(3)
                ->get()
                ->map(fn (InspectionFinding $f) => [
                    'kind' => 'capa',
                    'id' => "capa-{$f->id}",
                    'permit_number' => $f->item_label ?: 'Temuan CAPA',
                    'store_name' => $f->tenant?->name ?? 'Tenant',
                    'activity_types' => [],
                    'step_label' => $f->status === 'submitted'
                        ? 'Menunggu verifikasi CAPA'
                        : 'CAPA melewati batas waktu',
                    'overdue' => $f->status !== 'submitted',
                    'requested_at' => $f->resolved_at ?? $f->due_date,
                    'url' => "/inspections/{$f->inspection_id}",
                ]);
        }

        $looTotal = 0;
        $looItems = collect();
        $looStatuses = [];
        if ($user->hasRole('gm_approval') || $user->can('loos.fitout_approve')) {
            $looStatuses[] = 'setelah_fitout';
        }
        if ($user->can('loos.accounting_edit')) {
            $looStatuses[] = 'penyesuaian_harga';
        }
        if ($user->can('loos.tenant_mgmt_edit')) {
            $looStatuses[] = 'pengukuran_ulang';
        }
        $looStatuses = array_values(array_unique($looStatuses));

        if ($looStatuses !== [] && $user->can('loos.view')) {
            $looBase = Loo::query()
                ->whereIn('status', $looStatuses)
                ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId));

            $looTotal = (clone $looBase)->count();
            $looStatusLabels = [
                'setelah_fitout' => 'Siap persetujuan akhir GM',
                'penyesuaian_harga' => 'Menunggu penyesuaian harga',
                'pengukuran_ulang' => 'Menunggu pengukuran ulang',
            ];
            $looItems = (clone $looBase)
                ->with('tenant:id,name')
                ->orderBy('updated_at')
                ->take(3)
                ->get()
                ->map(fn (Loo $l) => [
                    'kind' => 'loo',
                    'id' => "loo-{$l->id}",
                    'permit_number' => $l->loo_number,
                    'store_name' => $l->tenant?->name ?? $l->prospective_tenant_name ?? 'Tenant prospektif',
                    'activity_types' => [],
                    'step_label' => $looStatusLabels[$l->status] ?? $l->status,
                    'requested_at' => $l->updated_at,
                    'url' => match ($l->status) {
                        'penyesuaian_harga' => "/loos/{$l->id}?tab=biaya_termin",
                        'pengukuran_ulang' => "/loos/{$l->id}/fitout?step=pre_handover",
                        'setelah_fitout' => "/loos/{$l->id}/fitout",
                        default => "/loos/{$l->id}",
                    },
                ]);
        }

        $total = $permitItems->count() + $capaTotal + $looTotal;
        $items = $permitItems->take(6)
            ->concat($capaItems)
            ->concat($looItems)
            ->take(10)
            ->values();

        return [
            'items' => $items,
            'total' => $total,
            'overduePermits' => $overduePermits,
            'counts' => [
                'permit' => $permitItems->count(),
                'capa' => $capaTotal,
                'loo' => $looTotal,
            ],
        ];
    }
}

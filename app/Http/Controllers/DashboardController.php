<?php

namespace App\Http\Controllers;

use App\Models\Approval;
use App\Models\Inspection;
use App\Models\InspectionSession;
use App\Models\Loo;
use App\Models\PermitRequest;
use App\Models\Tenancy;
use App\Models\Tenant;
use App\Models\Unit;
use App\Services\BranchScopeService;
use App\Services\DashboardCalendarService;
use App\Services\PermitRequestVisibilityService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Inertia\Inertia;

class DashboardController extends Controller
{
    /** Status LOO yang masih berjalan di pipeline — dipakai kartu dashboard. */
    private const LOO_IN_PROGRESS = [
        'draft', 'pengisian_divisi', 'pengukuran_ulang',
        'penyesuaian_harga', 'sebelum_fitout', 'setelah_fitout',
    ];

    public function __construct(
        private BranchScopeService $branchScope,
        private PermitRequestVisibilityService $permitVisibility,
        private DashboardCalendarService $calendarService,
    ) {}

    public function index(Request $request)
    {
        $user = $request->user();
        $branchScoped = ! $user->canViewAllBranches();

        $statsKey = 'dashboard.stats.'.($branchScoped ? 'b'.$user->branch_id : 'all').'.'.$this->permitVisibility->cacheKey($user);
        $cached = Cache::remember($statsKey, 60, function () use ($branchScoped, $user) {
            $totalTenants = Tenant::where('is_active', true)
                ->when($branchScoped, fn ($q) => $q->where('branch_id', $user->branch_id))->count();
            // Okupansi sewa hanya menghitung unit yang memang disewakan;
            // unit internal/fasilitas tidak masuk pembagi.
            $totalUnits = Unit::where('is_active', true)
                ->where('usage_type', 'tenant')
                ->when($branchScoped, fn ($q) => $q->where('branch_id', $user->branch_id))->count();
            $occupiedUnits = Unit::query()
                ->where('units.is_active', true)
                ->where('units.usage_type', 'tenant')
                ->when($branchScoped, fn ($q) => $q->where('units.branch_id', $user->branch_id))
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
                PermitRequest::where('status', 'pending'),
                $user
            )->count();
            $activeSessions = InspectionSession::where('status', 'in_progress')
                ->when($branchScoped, fn ($q) => $q->where('branch_id', $user->branch_id))->count();
            $looBase = fn () => Loo::when($branchScoped, fn ($q) => $q->where('branch_id', $user->branch_id));
            $totalLoos = $looBase()->count();
            $pendingLoos = $looBase()->whereIn('status', self::LOO_IN_PROGRESS)->count();

            return compact('totalTenants', 'totalUnits', 'occupiedUnits', 'pendingPermits', 'activeSessions', 'totalLoos', 'pendingLoos');
        });
        ['totalTenants' => $totalTenants, 'totalUnits' => $totalUnits, 'occupiedUnits' => $occupiedUnits, 'pendingPermits' => $pendingPermits, 'activeSessions' => $activeSessions, 'totalLoos' => $totalLoos, 'pendingLoos' => $pendingLoos] = $cached;

        $actionNeeded = collect();
        $isManager = $user->hasRole('manager');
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

            $permitIds = $pendingApprovals->pluck('approvable_id');

            $permitsQuery = $this->permitVisibility->applyView(
                PermitRequest::whereIn('id', $permitIds)
                    ->whereNotIn('status', ['rejected', 'cancelled']),
                $user
            );
            $validPermits = $permitsQuery->get()->keyBy('id');

            $candidateApprovals = $pendingApprovals->filter(function (Approval $a) use ($validPermits, $user, $branchScoped) {
                $permit = $validPermits->get($a->approvable_id);
                if (! $permit) {
                    return false;
                }
                if ($a->step_key === 'branch_manager' && $branchScoped && (int) $user->branch_id !== (int) $permit->branch_id) {
                    return false;
                }

                return true;
            });

            $allRelatedApprovals = Approval::whereIn('approvable_id', $permitIds)
                ->where('approvable_type', PermitRequest::class)
                ->get()
                ->groupBy('approvable_id');

            $actionNeeded = $candidateApprovals->filter(function (Approval $approval) use ($allRelatedApprovals) {
                $siblings = $allRelatedApprovals->get($approval->approvable_id, collect());
                $hasPendingEarlier = $siblings->contains(fn ($s) => $s->order < $approval->order && $s->status !== 'approved'
                );

                return ! $hasPendingEarlier;
            })->map(function (Approval $a) use ($validPermits) {
                $permit = $validPermits->get($a->approvable_id);

                return [
                    'id' => $permit->id,
                    'permit_number' => $permit->permit_number,
                    'store_name' => $permit->store_name_snapshot,
                    'activity_types' => $permit->activity_types ?? [],
                    'step_label' => $a->label,
                    'requested_at' => $permit->created_at,
                ];
            })->sortBy('requested_at')->take(6)->values();
        }

        // Aktivitas terbaru — gabungan 3 sumber
        $recentPermits = $this->permitVisibility->applyView(
            PermitRequest::select(['id', 'permit_number', 'store_name_snapshot', 'status', 'created_at']),
            $user
        )->latest()->take(5)->get()
            ->map(fn ($p) => [
                'type' => 'permit',
                'title' => "Surat Izin {$p->permit_number} — {$p->store_name_snapshot}",
                'status' => $p->status,
                'time' => $p->created_at,
                'url' => "/permit-requests/{$p->id}",
            ]);

        $recentInspections = Inspection::select(['id', 'tenant_id', 'status', 'created_at'])->with('tenant:id,name')
            ->whereHas('session', fn ($q) => $branchScoped ? $q->where('branch_id', $user->branch_id) : $q)
            ->latest()->take(5)->get()
            ->map(fn ($i) => [
                'type' => 'inspection',
                'title' => "Sidak {$i->tenant->name}",
                'status' => $i->status,
                'time' => $i->created_at,
                'url' => "/inspections/{$i->id}",
            ]);

        $recentTenancies = Tenancy::select(['id', 'tenant_id', 'status', 'created_at'])->with('tenant:id,name')
            ->whereHas('unit', fn ($q) => $branchScoped ? $q->where('branch_id', $user->branch_id) : $q)
            ->latest()->take(5)->get()
            ->map(fn ($t) => [
                'type' => 'tenancy',
                'title' => "Kontrak {$t->tenant->name}",
                'status' => $t->status,
                'time' => $t->created_at,
                'url' => '/tenancies',
            ]);

        $recentLoos = Loo::select(['id', 'loo_number', 'prospective_tenant_name', 'status', 'created_at'])
            ->when($branchScoped, fn ($q) => $q->where('branch_id', $user->branch_id))
            ->latest()->take(5)->get()
            ->map(fn ($l) => [
                'type' => 'loo',
                'title' => "LOO {$l->loo_number} — ".($l->prospective_tenant_name ?? 'Tenant prospektif'),
                'status' => $l->status,
                'time' => $l->created_at,
                'url' => "/loos/{$l->id}",
            ]);

        $recentActivity = $recentPermits
            ->concat($recentInspections)
            ->concat($recentTenancies)
            ->concat($recentLoos)
            ->sortByDesc('time')
            ->take(12)
            ->values();

        return Inertia::render('Dashboard', [
            'stats' => [
                'total_tenants' => $totalTenants,
                'occupied_units' => $occupiedUnits,
                'vacant_units' => $totalUnits - $occupiedUnits,
                'pending_permits' => $pendingPermits,
                'active_sessions' => $activeSessions,
                'total_loos' => $totalLoos,
                'pending_loos' => $pendingLoos,
            ],
            'actionNeeded' => $actionNeeded,
            'recentActivity' => $recentActivity,
            'calendar' => $this->calendarService->forRequest($request),
        ]);
    }
}

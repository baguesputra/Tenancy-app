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

        [
            'totalTenants' => $totalTenants,
            'totalUnits' => $totalUnits,
            'occupiedUnits' => $occupiedUnits,
            'pendingPermits' => $pendingPermits,
            'activeSessions' => $activeSessions,
            'totalLoos' => $totalLoos,
            'pendingLoos' => $pendingLoos,
            'expiringContracts' => $expiringContracts,
            'openCapas' => $openCapas,
            'submittedCapas' => $submittedCapas,
        ] = $cached;

        $branchBreakdown = [];
        if ($canSwitchBranch && $activeBranchId === null && $branches->count() > 1) {
            $branchBreakdown = $this->buildBranchBreakdown($branches, $user);
        }

        // Antrean aksi terpadu (Surat Izin + CAPA Sidak + LOO) + hitungan total riil.
        ['items' => $actionNeeded, 'total' => $actionNeededTotal, 'overduePermits' => $overduePermits] = $this->buildActionQueue(
            $user,
            $branchScoped,
            $effectiveBranchId,
        );

        // Aktivitas terbaru — gabungan 4 sumber operasional.
        $recentPermits = $this->permitVisibility->applyView(
            PermitRequest::select(['id', 'permit_number', 'store_name_snapshot', 'status', 'created_at'])
                ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId)),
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
            ->whereHas('session', fn ($q) => $branchScoped ? $q->where('branch_id', $effectiveBranchId) : $q)
            ->latest()->take(5)->get()
            ->map(fn ($i) => [
                'type' => 'inspection',
                'title' => 'Sidak '.($i->tenant?->name ?? 'Tenant'),
                'status' => $i->status,
                'time' => $i->created_at,
                'url' => "/inspections/{$i->id}",
            ]);

        $recentTenancies = Tenancy::select(['id', 'tenant_id', 'status', 'created_at'])->with('tenant:id,name')
            ->whereHas('unit', fn ($q) => $branchScoped ? $q->where('branch_id', $effectiveBranchId) : $q)
            ->latest()->take(5)->get()
            ->map(fn ($t) => [
                'type' => 'tenancy',
                'title' => 'Kontrak '.($t->tenant?->name ?? 'Tenant'),
                'status' => $t->status,
                'time' => $t->created_at,
                'url' => $t->tenant?->name ? '/tenancies?search='.urlencode($t->tenant->name) : '/tenancies',
            ]);

        $recentLoos = Loo::select(['id', 'loo_number', 'prospective_tenant_name', 'status', 'created_at'])
            ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId))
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
                'expiring_contracts' => $expiringContracts,
                'open_capas' => $openCapas,
                'submitted_capas' => $submittedCapas,
                'action_needed_total' => $actionNeededTotal,
                'overdue_permits' => $overduePermits,
            ],
            'branches' => $branches->map(fn ($b) => ['id' => $b->id, 'name' => $b->name, 'code' => $b->code])->values(),
            'activeBranchId' => $activeBranchId,
            'branchBreakdown' => $branchBreakdown,
            'actionNeeded' => $actionNeeded,
            'recentActivity' => $recentActivity,
            'calendar' => $this->calendarService->forRequest($request),
        ]);
    }

    /** Ringkasan okupansi & antrean izin per cabang untuk tampilan lintas cabang. */
    private function buildBranchBreakdown($branches, User $user): array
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

        return $branches->map(function ($b) use ($totalByBranch, $occupiedByBranch, $pendingByBranch) {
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
            ];
        })->values()->all();
    }

    /** Gabungkan antrean izin kerja, verifikasi/tenggat CAPA sidak, dan LOO butuh aksi. */
    private function buildActionQueue(User $user, bool $branchScoped, ?int $effectiveBranchId): array
    {
        $permitItems = collect();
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

            $permitIds = $pendingApprovals->pluck('approvable_id')->unique()->values();

            $validPermits = $this->permitVisibility->applyView(
                PermitRequest::whereIn('id', $permitIds)
                    ->whereNotIn('status', ['rejected', 'cancelled'])
                    ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId)),
                $user
            )->get()->keyBy('id');

            $candidateApprovals = $pendingApprovals->filter(function (Approval $a) use ($validPermits, $user, $branchScoped, $effectiveBranchId) {
                $permit = $validPermits->get($a->approvable_id);
                if (! $permit) {
                    return false;
                }
                if ($a->step_key === 'branch_manager' && $branchScoped && $effectiveBranchId !== (int) $permit->branch_id) {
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
                    'requested_at' => $f->resolved_at ?? $f->due_date,
                    'url' => "/inspections/{$f->inspection_id}",
                ]);
        }

        $looTotal = 0;
        $looItems = collect();
        $looStatuses = [];
        if ($user->hasRole('gm_approval')) {
            $looStatuses[] = 'setelah_fitout';
        }
        if ($user->can('loos.biaya_termin_edit')) {
            $looStatuses[] = 'penyesuaian_harga';
        }
        if ($user->can('loos.pre_handover_edit')) {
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
                    'url' => "/loos/{$l->id}",
                ]);
        }

        $total = $permitItems->count() + $capaTotal + $looTotal;
        $items = $permitItems->take(6)
            ->concat($capaItems)
            ->concat($looItems)
            ->take(8)
            ->values();

        return [
            'items' => $items,
            'total' => $total,
            'overduePermits' => $overduePermits,
        ];
    }
}

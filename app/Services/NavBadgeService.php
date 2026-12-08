<?php

namespace App\Services;

use App\Models\Approval;
use App\Models\InspectionFinding;
use App\Models\InspectionSession;
use App\Models\Loo;
use App\Models\PermitRequest;
use App\Models\PsmContract;
use App\Models\User;
use Illuminate\Support\Facades\Cache;

class NavBadgeService
{
    private const LOO_IN_PROGRESS = [
        'draft',
        'pengisian_divisi',
        'pengukuran_ulang',
        'penyesuaian_harga',
        'sebelum_fitout',
        'setelah_fitout',
    ];

    public function __construct(
        private BranchScopeService $branchScope,
        private PermitRequestVisibilityService $permitVisibility,
    ) {}

    /**
     * Ringkasan indikator antrean operasional di sidebar untuk user login.
     * Di-cache singkat (30 detik) agar tidak membebani navigasi tiap request.
     *
     * @return array{permits: int, loos: int, fitout: int, psm: int, sidak_active: int, sidak_capa: int}
     */
    public function forUser(User $user): array
    {
        $key = 'nav.badges.u'.$user->id.'.b'.($user->branch_id ?? 'all').'.'.$this->permitVisibility->cacheKey($user);

        return Cache::remember($key, 30, function () use ($user) {
            return [
                'permits' => $this->countPermits($user),
                'loos' => $this->countLoos($user),
                'fitout' => $this->countFitout($user),
                'psm' => $this->countPendingPsm($user),
                'sidak_active' => $this->countActiveSidak($user),
                'sidak_capa' => $this->countOpenCapa($user),
            ];
        });
    }

    private function countPermits(User $user): int
    {
        if (! $user->can('permits.view')) {
            return 0;
        }

        $isManager = $user->hasRole('manager');

        if ($user->can('permits.approve') && ($user->department_id || $isManager) && ! $user->hasAnyRole(['super_admin', 'admin'])) {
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

            if ($pendingApprovals->isEmpty()) {
                return 0;
            }

            $permitIds = $pendingApprovals->pluck('approvable_id')->unique()->values();
            $validPermits = $this->permitVisibility->applyView(
                PermitRequest::whereIn('id', $permitIds)
                    ->whereNotIn('status', ['rejected', 'cancelled', 'expired', 'closed']),
                $user
            )->get(['id', 'branch_id', 'work_end_date', 'work_end_time'])->keyBy('id');

            $branchScoped = ! $user->canViewAllBranches();
            $candidateApprovals = $pendingApprovals->filter(function (Approval $approval) use ($validPermits, $user, $branchScoped) {
                $permit = $validPermits->get($approval->approvable_id);
                if (! $permit || $permit->is_expired) {
                    return false;
                }
                if ($approval->step_key === 'branch_manager' && $branchScoped && (int) $user->branch_id !== (int) $permit->branch_id) {
                    return false;
                }

                return true;
            });

            if ($candidateApprovals->isEmpty()) {
                return 0;
            }

            $allRelatedApprovals = Approval::whereIn('approvable_id', $candidateApprovals->pluck('approvable_id')->unique()->values())
                ->where('approvable_type', PermitRequest::class)
                ->get(['approvable_id', 'order', 'status'])
                ->groupBy('approvable_id');

            return $candidateApprovals->filter(function (Approval $approval) use ($allRelatedApprovals) {
                $siblings = $allRelatedApprovals->get($approval->approvable_id, collect());

                return ! $siblings->contains(fn ($s) => $s->order < $approval->order && $s->status !== 'approved');
            })->count();
        }

        return $this->permitVisibility->applyView(
            PermitRequest::where('status', 'pending'),
            $user
        )->get(['id', 'work_end_date', 'work_end_time'])
            ->reject(fn (PermitRequest $permit) => $permit->is_expired)
            ->count();
    }

    private function countLoos(User $user): int
    {
        if (! $user->can('loos.view')) {
            return 0;
        }

        return $this->branchScope
            ->apply(Loo::whereIn('status', self::LOO_IN_PROGRESS), $user)
            ->count();
    }

    private function countFitout(User $user): int
    {
        if (! $user->can('loos.view')) {
            return 0;
        }

        $statuses = $user->hasRole('gm_approval')
            ? ['setelah_fitout']
            : ['sebelum_fitout', 'setelah_fitout'];

        return $this->branchScope
            ->apply(Loo::whereIn('status', $statuses), $user)
            ->count();
    }

    private function countPendingPsm(User $user): int
    {
        if (! $user->can('psm.view') && ! $user->can('psm.manage')) {
            return 0;
        }

        return $this->branchScope
            ->apply(PsmContract::whereIn('status', ['draft', 'review', 'ready_to_sign']), $user)
            ->count();
    }

    private function countActiveSidak(User $user): int
    {
        if (! $user->can('sidak.view')) {
            return 0;
        }

        return $this->branchScope
            ->apply(InspectionSession::where('status', 'in_progress'), $user)
            ->count();
    }

    private function countOpenCapa(User $user): int
    {
        if (! $user->can('sidak.view')) {
            return 0;
        }

        return $this->branchScope
            ->apply(InspectionFinding::whereIn('status', ['open', 'submitted']), $user)
            ->count();
    }
}

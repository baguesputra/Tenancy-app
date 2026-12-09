<?php

namespace App\Services\Reports;

use App\Models\PermitRequest;
use App\Services\PermitRequestVisibilityService;

class PermitActivityReportService
{
    private const CATEGORY_LABELS = [
        'fit_out' => 'Fit Out',
        'pull_out' => 'Pull Out',
        'kerja' => 'Izin Kerja',
        'barang' => 'Keluar / Masuk Barang',
        'pameran' => 'Pameran / Booth',
        'kegiatan' => 'Kegiatan / Event',
        'parkir' => 'Langganan Parkir',
        'customer_form' => 'Customer Form',
    ];

    private const STATUS_LABELS = [
        'pending' => 'Antre Persetujuan',
        'approved' => 'Disetujui',
        'completed' => 'Selesai',
        'rejected' => 'Ditolak',
        'expired' => 'Kedaluwarsa',
        'closed' => 'Ditutup',
        'cancelled' => 'Dibatalkan',
    ];

    public function __construct(
        private PermitRequestVisibilityService $visibility,
    ) {}

    public function build(ReportContext $ctx): array
    {
        $fromDate = $ctx->from->toDateString();
        $toDate = $ctx->to->toDateString();
        $fromUtc = $ctx->from->copy()->utc();
        $toUtc = $ctx->to->copy()->utc();

        $query = PermitRequest::query();
        $this->visibility->applyView($query, $ctx->user);

        if ($ctx->branchId) {
            $query->where('branch_id', $ctx->branchId);
        }

        $query->where(function ($q) use ($fromDate, $toDate, $fromUtc, $toUtc) {
            $q->whereBetween('request_date', [$fromDate, $toDate])
                ->orWhere(function ($qq) use ($fromUtc, $toUtc) {
                    $qq->whereNull('request_date')
                        ->whereBetween('created_at', [$fromUtc, $toUtc]);
                });
        });

        $permits = $query->with([
            'branch:id,name',
            'tenant:id,name',
            'approvals:id,approvable_type,approvable_id,step_key,label,order,status,approved_at',
            'workers:id,permit_request_id,is_present,mismatch_note',
            'goods:id,permit_request_id,is_verified,mismatch_note',
        ])->get();

        $categoryStats = [];
        foreach (self::CATEGORY_LABELS as $k => $lbl) {
            $categoryStats[$k] = ['key' => $k, 'label' => $lbl, 'count' => 0];
        }
        $statusStats = [];
        foreach (self::STATUS_LABELS as $k => $lbl) {
            $statusStats[$k] = ['key' => $k, 'label' => $lbl, 'count' => 0];
        }

        $slaBuckets = [];
        $contractorStats = [];
        $auditRows = [];

        $completedCount = 0;
        $pendingCount = 0;
        $rejectedCount = 0;
        $expiredCount = 0;
        $flaggedCount = 0;
        $extendedCount = 0;
        $publicQrCount = 0;
        $totalApprovalHours = [];

        $totalWorkers = 0;
        $presentWorkers = 0;
        $workerMismatches = 0;
        $totalGoods = 0;
        $verifiedGoods = 0;
        $goodsMismatches = 0;

        foreach ($permits as $permit) {
            $catKey = $this->resolveCategory($permit);
            $categoryStats[$catKey]['count'] = ($categoryStats[$catKey]['count'] ?? 0) + 1;

            $stKey = $permit->status ?: 'pending';
            if (! isset($statusStats[$stKey])) {
                $statusStats[$stKey] = ['key' => $stKey, 'label' => ucfirst($stKey), 'count' => 0];
            }
            $statusStats[$stKey]['count']++;

            if (in_array($stKey, ['completed', 'approved', 'closed'], true)) {
                $completedCount++;
            } elseif ($stKey === 'pending') {
                $pendingCount++;
            } elseif ($stKey === 'rejected') {
                $rejectedCount++;
            } elseif ($stKey === 'expired') {
                $expiredCount++;
            }

            if ($permit->is_flagged) $flaggedCount++;
            if (($permit->extension_number ?? 0) >= 1) $extendedCount++;
            if ($permit->submission_source === 'public_qr') $publicQrCount++;

            // SLA Approval berantai dari created_at -> step 1 -> step N
            $prevTime = $permit->created_at;
            foreach ($permit->approvals->sortBy('order') as $app) {
                $stepKey = $app->step_key ?: 'other';
                if (! isset($slaBuckets[$stepKey])) {
                    $slaBuckets[$stepKey] = [
                        'step_key' => $stepKey,
                        'label' => $app->label ?: ucfirst($stepKey),
                        'approved_count' => 0,
                        'pending_count' => 0,
                        'hours' => [],
                    ];
                }
                if ($app->status === 'approved' && $app->approved_at && $prevTime) {
                    $hrs = max(0, $prevTime->diffInMinutes($app->approved_at) / 60);
                    $slaBuckets[$stepKey]['approved_count']++;
                    $slaBuckets[$stepKey]['hours'][] = $hrs;
                    $totalApprovalHours[] = $hrs;
                    $prevTime = $app->approved_at;
                } elseif ($app->status === 'pending') {
                    $slaBuckets[$stepKey]['pending_count']++;
                }
            }

            // Audit pekerja & barang
            $permitMismatchCount = 0;
            foreach ($permit->workers as $w) {
                $totalWorkers++;
                if ($w->is_present) $presentWorkers++;
                if (! empty(trim((string) ($w->mismatch_note ?? '')))) {
                    $workerMismatches++;
                    $permitMismatchCount++;
                }
            }
            foreach ($permit->goods as $g) {
                $totalGoods++;
                if ($g->is_verified) $verifiedGoods++;
                if (! empty(trim((string) ($g->mismatch_note ?? '')))) {
                    $goodsMismatches++;
                    $permitMismatchCount++;
                }
            }

            if ($permit->is_external && ! empty(trim((string) ($permit->contractor_company ?? '')))) {
                $cName = trim((string) $permit->contractor_company);
                if (! isset($contractorStats[$cName])) {
                    $contractorStats[$cName] = ['company' => $cName, 'total_permits' => 0, 'flagged_count' => 0, 'mismatch_count' => 0];
                }
                $contractorStats[$cName]['total_permits']++;
                if ($permit->is_flagged) $contractorStats[$cName]['flagged_count']++;
                $contractorStats[$cName]['mismatch_count'] += $permitMismatchCount;
            }

            if ($permit->is_flagged || $stKey === 'expired' || ($permit->extension_number ?? 0) >= 1 || $permitMismatchCount > 0) {
                $auditRows[] = [
                    'id' => $permit->id,
                    'permit_number' => $permit->permit_number,
                    'store_name' => $permit->store_name_snapshot ?: ($permit->tenant?->name ?? '—'),
                    'branch_name' => $permit->branch?->name ?? '—',
                    'category_label' => self::CATEGORY_LABELS[$catKey] ?? $catKey,
                    'status' => $stKey,
                    'status_label' => self::STATUS_LABELS[$stKey] ?? $stKey,
                    'request_date' => $permit->request_date?->toDateString() ?? $permit->created_at?->toDateString(),
                    'is_flagged' => (bool) $permit->is_flagged,
                    'extension_number' => (int) ($permit->extension_number ?? 0),
                    'mismatch_count' => $permitMismatchCount,
                ];
            }
        }

        $totalPermits = $permits->count();
        $byCategory = array_values(array_map(fn (array $c) => [
            'key' => $c['key'],
            'label' => $c['label'],
            'count' => $c['count'],
            'share_pct' => $totalPermits > 0 ? round(($c['count'] / $totalPermits) * 100, 1) : 0.0,
        ], array_filter($categoryStats, fn (array $c) => $c['count'] > 0)));
        usort($byCategory, fn (array $a, array $b) => $b['count'] <=> $a['count']);

        $byStatus = array_values(array_filter($statusStats, fn (array $s) => $s['count'] > 0));

        $approvalSla = array_values(array_map(function (array $s) {
            $hrs = $s['hours'];

            return [
                'step_key' => $s['step_key'],
                'label' => $s['label'],
                'approved_count' => $s['approved_count'],
                'pending_count' => $s['pending_count'],
                'avg_hours' => count($hrs) > 0 ? round(array_sum($hrs) / count($hrs), 1) : 0.0,
                'max_hours' => count($hrs) > 0 ? round(max($hrs), 1) : 0.0,
            ];
        }, $slaBuckets));
        usort($approvalSla, fn (array $a, array $b) => $b['avg_hours'] <=> $a['avg_hours']);

        $topContractors = array_values($contractorStats);
        usort($topContractors, fn (array $a, array $b) => $b['total_permits'] <=> $a['total_permits']);

        usort($auditRows, fn (array $a, array $b) => strcmp((string) $b['request_date'], (string) $a['request_date']));

        return [
            'kpi' => [
                'total_permits' => $totalPermits,
                'completed_count' => $completedCount,
                'pending_count' => $pendingCount,
                'rejected_count' => $rejectedCount,
                'expired_count' => $expiredCount,
                'flagged_count' => $flaggedCount,
                'extended_count' => $extendedCount,
                'public_qr_pct' => $totalPermits > 0 ? round(($publicQrCount / $totalPermits) * 100, 1) : 0.0,
                'avg_approval_hours' => count($totalApprovalHours) > 0 ? round(array_sum($totalApprovalHours) / count($totalApprovalHours), 1) : 0.0,
                'mismatch_count' => $workerMismatches + $goodsMismatches,
            ],
            'by_category' => $byCategory,
            'by_status' => $byStatus,
            'approval_sla' => $approvalSla,
            'top_contractors' => array_slice($topContractors, 0, 10),
            'security_audit' => [
                'total_workers' => $totalWorkers,
                'present_workers' => $presentWorkers,
                'worker_mismatches' => $workerMismatches,
                'total_goods' => $totalGoods,
                'verified_goods' => $verifiedGoods,
                'goods_mismatches' => $goodsMismatches,
            ],
            'audit_rows' => array_slice($auditRows, 0, 30),
        ];
    }

    private function resolveCategory(PermitRequest $permit): string
    {
        $types = $permit->activity_types ?? [];

        if (in_array('customer_form', $types, true)) return 'customer_form';
        if (in_array('pameran', $types, true)) return 'pameran';
        if (in_array('langganan_parkir', $types, true)) return 'parkir';
        if (! empty(array_intersect(['event', 'meeting_internal', 'stock_opname', 'training'], $types))) return 'kegiatan';
        if (in_array('fit_out', $types, true)) return 'fit_out';
        if (in_array('pull_out', $types, true)) return 'pull_out';
        if (! empty(array_intersect(['masuk_keluar_barang', 'masuk_barang', 'keluar_barang'], $types))) return 'barang';

        return 'kerja';
    }
}

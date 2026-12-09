<?php

namespace App\Services\Reports;

use App\Models\Tenancy;
use Illuminate\Support\Carbon;

class CommercialLeaseReportService
{
    public function build(ReportContext $ctx): array
    {
        $tenancies = Tenancy::query()
            ->where('status', 'active')
            ->when($ctx->branchId, fn ($q) => $q->whereHas('unit', fn ($u) => $u->where('branch_id', $ctx->branchId)))
            ->with([
                'unit:id,branch_id,unit_code,floor,size',
                'unit.branch:id,name',
                'unitGroup:id,name',
                'tenant:id,name,loo_id,tenant_category_id,product_category_id',
                'tenant.tenantCategory:id,name',
                'tenant.productCategory:id,name',
                'tenant.psmContracts:id,tenant_id,status,psm_number',
            ])
            ->get();

        $today = now()->timezone('Asia/Makassar')->startOfDay();

        $buckets = [
            'overdue' => ['key' => 'overdue', 'label' => 'Lewat Jatuh Tempo', 'count' => 0, 'area_sqm' => 0.0, 'monthly_rent' => 0.0, 'tone' => 'danger'],
            '0_30' => ['key' => '0_30', 'label' => '0 – 30 Hari', 'count' => 0, 'area_sqm' => 0.0, 'monthly_rent' => 0.0, 'tone' => 'danger'],
            '31_90' => ['key' => '31_90', 'label' => '31 – 90 Hari', 'count' => 0, 'area_sqm' => 0.0, 'monthly_rent' => 0.0, 'tone' => 'warning'],
            '91_180' => ['key' => '91_180', 'label' => '91 – 180 Hari', 'count' => 0, 'area_sqm' => 0.0, 'monthly_rent' => 0.0, 'tone' => 'info'],
            '181_365' => ['key' => '181_365', 'label' => '6 – 12 Bulan', 'count' => 0, 'area_sqm' => 0.0, 'monthly_rent' => 0.0, 'tone' => 'neutral'],
            'over_365' => ['key' => 'over_365', 'label' => '> 12 Bulan / Tanpa Batas', 'count' => 0, 'area_sqm' => 0.0, 'monthly_rent' => 0.0, 'tone' => 'neutral'],
        ];

        $byCategory = [];
        $byFloor = [];
        $rows = [];

        $totalMonthlyRent = 0.0;
        $totalServiceCharge = 0.0;
        $totalDeposit = 0.0;
        $totalSqm = 0.0;
        $revShareCount = 0;
        $withoutSignedPsmCount = 0;
        $expiring90Count = 0;
        $expiring90Rent = 0.0;

        foreach ($tenancies as $t) {
            $rawRent = (float) ($t->rent_value ?? 0);
            $isAnnual = strtolower((string) $t->rent_period) === 'tahunan';
            $monthlyRent = $isAnnual ? round($rawRent / 12, 2) : $rawRent;
            $sc = (float) ($t->service_charge ?? 0);
            $deposit = (float) ($t->deposit_value ?? 0);
            $area = (float) ($t->total_area_sqm ?: $t->unit?->size ?: 0);

            $totalMonthlyRent += $monthlyRent;
            $totalServiceCharge += $sc;
            $totalDeposit += $deposit;
            $totalSqm += $area;

            if ($t->revenue_sharing) {
                $revShareCount++;
            }

            $signedPsm = $t->tenant?->psmContracts?->firstWhere('status', 'signed');
            if (! $signedPsm) {
                $withoutSignedPsmCount++;
            }

            $daysRemaining = $t->end_date
                ? (int) $today->diffInDays(Carbon::parse($t->end_date->toDateString(), 'Asia/Makassar')->startOfDay(), false)
                : null;

            $bucketKey = match (true) {
                $daysRemaining === null => 'over_365',
                $daysRemaining < 0 => 'overdue',
                $daysRemaining <= 30 => '0_30',
                $daysRemaining <= 90 => '31_90',
                $daysRemaining <= 180 => '91_180',
                $daysRemaining <= 365 => '181_365',
                default => 'over_365',
            };

            $buckets[$bucketKey]['count']++;
            $buckets[$bucketKey]['area_sqm'] += $area;
            $buckets[$bucketKey]['monthly_rent'] += $monthlyRent;

            if ($daysRemaining !== null && $daysRemaining >= 0 && $daysRemaining <= 90) {
                $expiring90Count++;
                $expiring90Rent += $monthlyRent;
            }

            $catName = $t->tenant?->tenantCategory?->name ?? 'Lainnya';
            if (! isset($byCategory[$catName])) {
                $byCategory[$catName] = ['label' => $catName, 'count' => 0, 'area_sqm' => 0.0, 'monthly_rent' => 0.0, 'service_charge' => 0.0];
            }
            $byCategory[$catName]['count']++;
            $byCategory[$catName]['area_sqm'] += $area;
            $byCategory[$catName]['monthly_rent'] += $monthlyRent;
            $byCategory[$catName]['service_charge'] += $sc;

            $floorName = $t->unit?->floor ? "Lt. {$t->unit->floor}" : 'Tanpa Lantai';
            if (! isset($byFloor[$floorName])) {
                $byFloor[$floorName] = ['label' => $floorName, 'count' => 0, 'area_sqm' => 0.0, 'monthly_rent' => 0.0];
            }
            $byFloor[$floorName]['count']++;
            $byFloor[$floorName]['area_sqm'] += $area;
            $byFloor[$floorName]['monthly_rent'] += $monthlyRent;

            $rows[] = [
                'id' => $t->id,
                'tenant_id' => $t->tenant_id,
                'tenant_name' => $t->tenant?->name ?? '—',
                'category_name' => $catName,
                'branch_name' => $t->unit?->branch?->name ?? '—',
                'unit_code' => $t->unitGroup?->name ?: ($t->unit?->unit_code ?? '—'),
                'floor' => $t->unit?->floor ?: '—',
                'contract_number' => $t->contract_number ?: '—',
                'has_signed_psm' => $signedPsm !== null,
                'psm_number' => $signedPsm?->psm_number,
                'area_sqm' => round($area, 2),
                'start_date' => $t->start_date?->toDateString(),
                'end_date' => $t->end_date?->toDateString(),
                'days_remaining' => $daysRemaining,
                'monthly_rent' => round($monthlyRent, 2),
                'rent_per_sqm' => $area > 0 ? round($monthlyRent / $area, 0) : 0,
                'service_charge' => round($sc, 2),
                'deposit_value' => round($deposit, 2),
                'revenue_sharing' => (bool) $t->revenue_sharing,
                'percentage_rent_rate' => $t->percentage_rent_rate ? (float) $t->percentage_rent_rate : null,
            ];
        }

        usort($rows, function (array $a, array $b) {
            if ($a['days_remaining'] === null && $b['days_remaining'] === null) {
                return $b['monthly_rent'] <=> $a['monthly_rent'];
            }
            if ($a['days_remaining'] === null) return 1;
            if ($b['days_remaining'] === null) return -1;

            return $a['days_remaining'] <=> $b['days_remaining'];
        });

        $categoryRows = array_map(fn (array $r) => [
            'label' => $r['label'],
            'count' => $r['count'],
            'area_sqm' => round($r['area_sqm'], 2),
            'monthly_rent' => round($r['monthly_rent'], 2),
            'service_charge' => round($r['service_charge'], 2),
            'avg_per_sqm' => $r['area_sqm'] > 0 ? round($r['monthly_rent'] / $r['area_sqm'], 0) : 0,
            'share_pct' => $totalMonthlyRent > 0 ? round(($r['monthly_rent'] / $totalMonthlyRent) * 100, 1) : 0.0,
        ], array_values($byCategory));
        usort($categoryRows, fn (array $a, array $b) => $b['monthly_rent'] <=> $a['monthly_rent']);

        $floorRows = array_map(fn (array $r) => [
            'label' => $r['label'],
            'count' => $r['count'],
            'area_sqm' => round($r['area_sqm'], 2),
            'monthly_rent' => round($r['monthly_rent'], 2),
            'avg_per_sqm' => $r['area_sqm'] > 0 ? round($r['monthly_rent'] / $r['area_sqm'], 0) : 0,
            'share_pct' => $totalMonthlyRent > 0 ? round(($r['monthly_rent'] / $totalMonthlyRent) * 100, 1) : 0.0,
        ], array_values($byFloor));
        usort($floorRows, fn (array $a, array $b) => $b['monthly_rent'] <=> $a['monthly_rent']);

        $expiryBuckets = array_map(fn (array $b) => [
            'key' => $b['key'],
            'label' => $b['label'],
            'count' => $b['count'],
            'area_sqm' => round($b['area_sqm'], 2),
            'monthly_rent' => round($b['monthly_rent'], 2),
            'rent_share_pct' => $totalMonthlyRent > 0 ? round(($b['monthly_rent'] / $totalMonthlyRent) * 100, 1) : 0.0,
            'tone' => $b['tone'],
        ], array_values($buckets));

        return [
            'kpi' => [
                'active_contracts' => count($rows),
                'total_monthly_rent' => round($totalMonthlyRent, 2),
                'total_service_charge' => round($totalServiceCharge, 2),
                'total_deposit' => round($totalDeposit, 2),
                'total_leased_sqm' => round($totalSqm, 2),
                'avg_rent_per_sqm' => $totalSqm > 0 ? round($totalMonthlyRent / $totalSqm, 0) : 0,
                'revenue_sharing_count' => $revShareCount,
                'without_signed_psm_count' => $withoutSignedPsmCount,
                'expiring_90d_count' => $expiring90Count,
                'expiring_90d_rent' => round($expiring90Rent, 2),
            ],
            'expiry_buckets' => $expiryBuckets,
            'by_category' => $categoryRows,
            'by_floor' => $floorRows,
            'rows' => $rows,
        ];
    }
}

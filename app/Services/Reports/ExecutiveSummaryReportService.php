<?php

namespace App\Services\Reports;

use App\Models\Branch;

class ExecutiveSummaryReportService
{
    public function __construct(
        private OccupancyReportService $occupancy,
        private CommercialLeaseReportService $commercial,
        private LeasingPipelineReportService $leasing,
        private LegalComplianceReportService $legal,
        private InspectionCapaReportService $sidak,
        private PermitActivityReportService $permits,
    ) {}

    public function build(ReportContext $ctx, bool $includeBranchComparison = true): array
    {
        $sections = [];
        $redFlags = [];

        if ($ctx->canAccessTab('occupancy')) {
            $occ = $this->occupancy->build($ctx);
            $sections['occupancy'] = $occ['kpi'];
            if (($occ['kpi']['nla_occupancy_pct'] ?? 100) < 70 && ($occ['kpi']['leasable_units'] ?? 0) > 0) {
                $redFlags[] = [
                    'severity' => 'warning',
                    'title' => "Okupansi NLA di bawah 70% ({$occ['kpi']['nla_occupancy_pct']}%)",
                    'detail' => "{$occ['kpi']['vacant_units']} unit kosong seluas {$occ['kpi']['vacant_nla_sqm']} m² siap dipasarkan.",
                    'tab' => 'occupancy',
                ];
            }
        }

        if ($ctx->canAccessTab('commercial')) {
            $com = $this->commercial->build($ctx);
            $sections['commercial'] = $com['kpi'];

            $bucket030 = collect($com['expiry_buckets'])->firstWhere('key', '0_30');
            $bucketOverdue = collect($com['expiry_buckets'])->firstWhere('key', 'overdue');
            $exp30Count = ($bucket030['count'] ?? 0) + ($bucketOverdue['count'] ?? 0);
            $exp30Rent = ($bucket030['monthly_rent'] ?? 0) + ($bucketOverdue['monthly_rent'] ?? 0);

            if ($exp30Count > 0) {
                $rentLabel = 'Rp '.number_format((float) $exp30Rent, 0, ',', '.');
                $redFlags[] = [
                    'severity' => 'critical',
                    'title' => "{$exp30Count} kontrak aktif lewat / berakhir ≤ 30 hari",
                    'detail' => "Nilai komitmen sewa terdampak: {$rentLabel}/bln.",
                    'tab' => 'commercial',
                ];
            }
        }

        if ($ctx->canAccessTab('leasing')) {
            $lea = $this->leasing->build($ctx);
            $sections['leasing'] = $lea['kpi'];
            if (($lea['kpi']['stuck_over_14d'] ?? 0) > 0) {
                $redFlags[] = [
                    'severity' => 'warning',
                    'title' => "{$lea['kpi']['stuck_over_14d']} LOO tertahan > 14 hari di tahap aktif",
                    'detail' => 'Periksa bottleneck divisi agar serah terima unit tidak tertunda.',
                    'tab' => 'leasing',
                ];
            }
        }

        if ($ctx->canAccessTab('legal')) {
            $leg = $this->legal->build($ctx);
            $sections['legal'] = $leg['kpi'];
            if (($leg['kpi']['active_tenants_without_signed_psm'] ?? 0) > 0) {
                $redFlags[] = [
                    'severity' => 'critical',
                    'title' => "{$leg['kpi']['active_tenants_without_signed_psm']} tenant aktif belum memiliki PSM ditandatangani",
                    'detail' => 'Risiko kepatuhan hukum — segera tuntaskan proses tanda tangan PSM.',
                    'tab' => 'legal',
                ];
            }
            if (($leg['kpi']['signed_without_file'] ?? 0) > 0) {
                $redFlags[] = [
                    'severity' => 'warning',
                    'title' => "{$leg['kpi']['signed_without_file']} PSM signed belum ada file scan TTD final",
                    'detail' => 'Lengkapi unggahan scan dokumen final untuk pengarsipan hukum.',
                    'tab' => 'legal',
                ];
            }
        }

        if ($ctx->canAccessTab('sidak')) {
            $sid = $this->sidak->build($ctx);
            $sections['sidak'] = $sid['kpi'];
            if (($sid['kpi']['overdue_capa'] ?? 0) > 0) {
                $redFlags[] = [
                    'severity' => 'critical',
                    'title' => "{$sid['kpi']['overdue_capa']} temuan CAPA melewati tenggat perbaikan",
                    'detail' => "Termasuk {$sid['kpi']['critical_open_capa']} temuan Critical yang masih terbuka.",
                    'tab' => 'sidak',
                ];
            }
        }

        if ($ctx->canAccessTab('permits')) {
            $per = $this->permits->build($ctx);
            $sections['permits'] = $per['kpi'];
            if (($per['kpi']['flagged_count'] ?? 0) > 0 || ($per['kpi']['mismatch_count'] ?? 0) > 0) {
                $redFlags[] = [
                    'severity' => 'warning',
                    'title' => "{$per['kpi']['flagged_count']} izin bermasalah & {$per['kpi']['mismatch_count']} ketidaksesuaian lapangan",
                    'detail' => 'Periksa audit pos Security dan catatan kontraktor eksternal.',
                    'tab' => 'permits',
                ];
            }
        }

        usort($redFlags, fn (array $a, array $b) => ($a['severity'] === 'critical' ? 0 : 1) <=> ($b['severity'] === 'critical' ? 0 : 1));

        $branchComparison = [];
        if ($includeBranchComparison && $ctx->user->canViewAllBranches() && $ctx->branchId === null) {
            $branches = Branch::orderBy('name')->get(['id', 'name', 'code']);
            if ($branches->count() > 1) {
                foreach ($branches as $branch) {
                    $bCtx = $ctx->forBranch($branch->id, $branch->name);
                    $row = [
                        'branch_id' => $branch->id,
                        'branch_name' => $branch->name,
                        'branch_code' => $branch->code,
                    ];
                    if ($ctx->canAccessTab('occupancy')) {
                        $occ = $this->occupancy->build($bCtx)['kpi'];
                        $row['occupied_units'] = $occ['occupied_units'];
                        $row['leasable_units'] = $occ['leasable_units'];
                        $row['unit_occupancy_pct'] = $occ['unit_occupancy_pct'];
                        $row['nla_occupancy_pct'] = $occ['nla_occupancy_pct'];
                    }
                    if ($ctx->canAccessTab('commercial')) {
                        $com = $this->commercial->build($bCtx)['kpi'];
                        $row['monthly_rent'] = $com['total_monthly_rent'];
                        $row['expiring_90d_count'] = $com['expiring_90d_count'];
                    }
                    if ($ctx->canAccessTab('leasing')) {
                        $lea = $this->leasing->build($bCtx)['kpi'];
                        $row['active_loos'] = $lea['active_pipeline'];
                    }
                    if ($ctx->canAccessTab('legal')) {
                        $leg = $this->legal->build($bCtx)['kpi'];
                        $row['missing_psm_count'] = $leg['active_tenants_without_signed_psm'];
                    }
                    if ($ctx->canAccessTab('sidak')) {
                        $sid = $this->sidak->build($bCtx)['kpi'];
                        $row['sidak_compliance_pct'] = $sid['avg_compliance_pct'];
                        $row['overdue_capa'] = $sid['overdue_capa'];
                    }
                    if ($ctx->canAccessTab('permits')) {
                        $per = $this->permits->build($bCtx)['kpi'];
                        $row['total_permits'] = $per['total_permits'];
                    }
                    $branchComparison[] = $row;
                }
            }
        }

        return [
            'sections' => $sections,
            'red_flags' => $redFlags,
            'branch_comparison' => $branchComparison,
        ];
    }
}

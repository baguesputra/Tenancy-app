<?php

namespace App\Services\Reports;

use App\Models\Inspection;
use App\Models\InspectionFinding;
use App\Models\InspectionSession;
use App\Models\Tenant;

class InspectionCapaReportService
{
    public function build(ReportContext $ctx): array
    {
        $fromUtc = $ctx->from->copy()->utc();
        $toUtc = $ctx->to->copy()->utc();

        $sessionsCount = InspectionSession::query()
            ->when($ctx->branchId, fn ($q) => $q->where('branch_id', $ctx->branchId))
            ->whereBetween('started_at', [$fromUtc, $toUtc])
            ->count();

        $inspections = Inspection::query()
            ->where('status', 'completed')
            ->whereHas('session', fn ($s) => $s
                ->when($ctx->branchId, fn ($bq) => $bq->where('branch_id', $ctx->branchId))
                ->whereBetween('started_at', [$fromUtc, $toUtc]))
            ->with([
                'session:id,branch_id,started_at,user_id',
                'session.branch:id,name',
                'tenant:id,name,product_category_id',
                'tenant.productCategory:id,name',
                'tenant.activeTenancy:id,tenant_id,unit_id',
                'tenant.activeTenancy.unit:id,unit_code,floor',
                'inspector:id,name',
                'answers.checklistItem:id,type,option_positive,option_negative',
            ])
            ->get();

        $activeTenantsCount = Tenant::query()
            ->where('is_active', true)
            ->whereHas('activeTenancy')
            ->when($ctx->branchId, fn ($q) => $q->where('branch_id', $ctx->branchId))
            ->count();

        $totalPos = 0;
        $totalNeg = 0;
        $qrCount = 0;
        $manualCount = 0;
        $inspectedTenantIds = [];
        $sectionStats = [];
        $productStats = [];
        $floorStats = [];
        $violationStats = [];
        $tenantScores = [];
        $inspectorStats = [];

        foreach ($inspections as $ins) {
            if ($ins->tenant_id) {
                $inspectedTenantIds[$ins->tenant_id] = true;
            }
            if ($ins->added_via === 'qr') {
                $qrCount++;
            } else {
                $manualCount++;
            }

            $inspectorName = $ins->inspector_name ?: ($ins->session?->creator_name ?? 'Petugas');
            if (! isset($inspectorStats[$inspectorName])) {
                $inspectorStats[$inspectorName] = ['name' => $inspectorName, 'inspections_count' => 0, 'qr_count' => 0, 'manual_count' => 0];
            }
            $inspectorStats[$inspectorName]['inspections_count']++;
            if ($ins->added_via === 'qr') {
                $inspectorStats[$inspectorName]['qr_count']++;
            } else {
                $inspectorStats[$inspectorName]['manual_count']++;
            }

            $itemMeta = [];
            foreach ($ins->checklist_snapshot['sections'] ?? [] as $section) {
                $secName = $section['name'] ?? 'Umum';
                foreach ($section['items'] ?? [] as $item) {
                    $itemMeta[(string) ($item['id'] ?? '')] = [
                        'section_name' => $secName,
                        'label' => $item['label'] ?? 'Item',
                        'type' => $item['type'] ?? null,
                        'option_positive' => $item['option_positive'] ?? null,
                        'option_negative' => $item['option_negative'] ?? null,
                    ];
                }
            }

            $insPos = 0;
            $insNeg = 0;
            $prodName = $ins->tenant?->productCategory?->name ?? 'Lainnya';
            $floorName = $ins->tenant?->activeTenancy?->unit?->floor
                ? 'Lt. '.$ins->tenant->activeTenancy->unit->floor
                : 'Tanpa Unit';

            foreach ($ins->answers as $ans) {
                if ($ans->value === null || $ans->value === '') {
                    continue;
                }
                $meta = $itemMeta[(string) $ans->checklist_item_id] ?? null;
                $type = $meta['type'] ?? $ans->checklistItem?->type;
                if ($type !== 'binary_choice') {
                    continue;
                }
                $posOpt = $meta['option_positive'] ?? $ans->checklistItem?->option_positive;
                $negOpt = $meta['option_negative'] ?? $ans->checklistItem?->option_negative;
                $secName = $meta['section_name'] ?? 'Umum';
                $itemLabel = $meta['label'] ?? 'Item';

                $isPos = $posOpt !== null && $ans->value === $posOpt;
                $isNeg = $negOpt !== null && $ans->value === $negOpt;
                if (! $isPos && ! $isNeg) {
                    continue;
                }

                if (! isset($sectionStats[$secName])) {
                    $sectionStats[$secName] = ['label' => $secName, 'positive' => 0, 'negative' => 0];
                }
                if (! isset($productStats[$prodName])) {
                    $productStats[$prodName] = ['label' => $prodName, 'positive' => 0, 'negative' => 0, 'inspections' => []];
                }
                if (! isset($floorStats[$floorName])) {
                    $floorStats[$floorName] = ['label' => $floorName, 'positive' => 0, 'negative' => 0];
                }

                $productStats[$prodName]['inspections'][$ins->id] = true;

                if ($isPos) {
                    $totalPos++;
                    $insPos++;
                    $sectionStats[$secName]['positive']++;
                    $productStats[$prodName]['positive']++;
                    $floorStats[$floorName]['positive']++;
                } else {
                    $totalNeg++;
                    $insNeg++;
                    $sectionStats[$secName]['negative']++;
                    $productStats[$prodName]['negative']++;
                    $floorStats[$floorName]['negative']++;

                    $vKey = $secName.'::'.$itemLabel;
                    if (! isset($violationStats[$vKey])) {
                        $violationStats[$vKey] = [
                            'section_name' => $secName,
                            'item_label' => $itemLabel,
                            'fail_count' => 0,
                            'tenant_ids' => [],
                        ];
                    }
                    $violationStats[$vKey]['fail_count']++;
                    if ($ins->tenant_id) {
                        $violationStats[$vKey]['tenant_ids'][$ins->tenant_id] = true;
                    }
                }
            }

            if ($ins->tenant_id) {
                $tid = $ins->tenant_id;
                if (! isset($tenantScores[$tid])) {
                    $tenantScores[$tid] = [
                        'tenant_id' => $tid,
                        'tenant_name' => $ins->tenant?->name ?? '—',
                        'unit_code' => $ins->tenant?->activeTenancy?->unit?->unit_code ?? '—',
                        'inspections_count' => 0,
                        'positive' => 0,
                        'negative' => 0,
                        'open_findings' => 0,
                        'overdue_findings' => 0,
                        'total_findings' => 0,
                    ];
                }
                $tenantScores[$tid]['inspections_count']++;
                $tenantScores[$tid]['positive'] += $insPos;
                $tenantScores[$tid]['negative'] += $insNeg;
            }
        }

        // Query CAPA (InspectionFindings)
        $allFindings = InspectionFinding::query()
            ->when($ctx->branchId, fn ($q) => $q->where('branch_id', $ctx->branchId))
            ->with(['tenant:id,name', 'tenant.activeTenancy:id,tenant_id,unit_id', 'tenant.activeTenancy.unit:id,unit_code'])
            ->get();

        $capaByStatus = ['open' => 0, 'submitted' => 0, 'verified' => 0, 'rejected' => 0];
        $capaBySeverity = ['critical' => 0, 'major' => 0, 'minor' => 0];
        $openCapa = 0;
        $overdueCapa = 0;
        $criticalOpenCapa = 0;
        $closeDaysList = [];
        $overdueRows = [];
        $today = now()->timezone('Asia/Makassar')->startOfDay();

        foreach ($allFindings as $f) {
            if (isset($capaByStatus[$f->status])) {
                $capaByStatus[$f->status]++;
            }
            if (isset($capaBySeverity[$f->severity])) {
                $capaBySeverity[$f->severity]++;
            }

            if ($f->status !== 'verified') {
                $openCapa++;
                if ($f->severity === 'critical') {
                    $criticalOpenCapa++;
                }
                if ($f->is_overdue) {
                    $overdueCapa++;
                    $overdueRows[] = [
                        'id' => $f->id,
                        'tenant_id' => $f->tenant_id,
                        'tenant_name' => $f->tenant?->name ?? '—',
                        'unit_code' => $f->tenant?->activeTenancy?->unit?->unit_code ?? '—',
                        'section_name' => $f->section_name,
                        'item_label' => $f->item_label,
                        'severity' => $f->severity,
                        'status' => $f->status,
                        'due_date' => $f->due_date?->toDateString(),
                        'overdue_days' => $f->due_date ? (int) $f->due_date->copy()->startOfDay()->diffInDays($today, false) : 0,
                    ];
                }
            } elseif ($f->created_at && $f->verified_at && $f->verified_at->between($fromUtc, $toUtc)) {
                $closeDaysList[] = max(0, $f->created_at->diffInHours($f->verified_at) / 24);
            }

            if ($f->tenant_id && ($f->created_at && $f->created_at->between($fromUtc, $toUtc) || $f->status !== 'verified')) {
                $tid = $f->tenant_id;
                if (! isset($tenantScores[$tid])) {
                    $tenantScores[$tid] = [
                        'tenant_id' => $tid,
                        'tenant_name' => $f->tenant?->name ?? '—',
                        'unit_code' => $f->tenant?->activeTenancy?->unit?->unit_code ?? '—',
                        'inspections_count' => 0,
                        'positive' => 0,
                        'negative' => 0,
                        'open_findings' => 0,
                        'overdue_findings' => 0,
                        'total_findings' => 0,
                    ];
                }
                $tenantScores[$tid]['total_findings']++;
                if ($f->status !== 'verified') {
                    $tenantScores[$tid]['open_findings']++;
                    if ($f->is_overdue) {
                        $tenantScores[$tid]['overdue_findings']++;
                    }
                }
            }
        }

        usort($overdueRows, fn (array $a, array $b) => $b['overdue_days'] <=> $a['overdue_days']);

        $formatCompliance = function (array $rows, bool $withInspections = false): array {
            $out = [];
            foreach ($rows as $r) {
                $tot = $r['positive'] + $r['negative'];
                $item = [
                    'label' => $r['label'],
                    'positive' => $r['positive'],
                    'negative' => $r['negative'],
                    'compliance_pct' => $tot > 0 ? round(($r['positive'] / $tot) * 100, 1) : 0.0,
                ];
                if ($withInspections) {
                    $item['inspections_count'] = count($r['inspections']);
                }
                $out[] = $item;
            }
            usort($out, fn (array $a, array $b) => $a['compliance_pct'] <=> $b['compliance_pct']);

            return $out;
        };

        $topViolations = array_map(fn (array $v) => [
            'section_name' => $v['section_name'],
            'item_label' => $v['item_label'],
            'fail_count' => $v['fail_count'],
            'affected_tenants' => count($v['tenant_ids']),
        ], array_values($violationStats));
        usort($topViolations, fn (array $a, array $b) => $b['fail_count'] <=> $a['fail_count']);

        $repeatOffenders = array_map(function (array $t) {
            $tot = $t['positive'] + $t['negative'];

            return [
                'tenant_id' => $t['tenant_id'],
                'tenant_name' => $t['tenant_name'],
                'unit_code' => $t['unit_code'],
                'inspections_count' => $t['inspections_count'],
                'avg_score_pct' => $tot > 0 ? round(($t['positive'] / $tot) * 100, 1) : null,
                'open_findings' => $t['open_findings'],
                'overdue_findings' => $t['overdue_findings'],
                'total_findings' => $t['total_findings'],
            ];
        }, array_values($tenantScores));
        usort($repeatOffenders, function (array $a, array $b) {
            if ($b['open_findings'] !== $a['open_findings']) {
                return $b['open_findings'] <=> $a['open_findings'];
            }
            if ($b['total_findings'] !== $a['total_findings']) {
                return $b['total_findings'] <=> $a['total_findings'];
            }

            return ($a['avg_score_pct'] ?? 100) <=> ($b['avg_score_pct'] ?? 100);
        });

        $teamActivity = array_map(fn (array $r) => [
            'name' => $r['name'],
            'inspections_count' => $r['inspections_count'],
            'qr_count' => $r['qr_count'],
            'manual_count' => $r['manual_count'],
            'qr_pct' => $r['inspections_count'] > 0 ? round(($r['qr_count'] / $r['inspections_count']) * 100, 1) : 0.0,
        ], array_values($inspectorStats));
        usort($teamActivity, fn (array $a, array $b) => $b['inspections_count'] <=> $a['inspections_count']);

        // Tren 6 bulan terakhir hingga bulan akhir filter
        $trendEnd = $ctx->to->copy()->timezone('Asia/Makassar')->endOfMonth();
        $trendStart = $trendEnd->copy()->subMonthsNoOverflow(5)->startOfMonth();
        $trendInspections = Inspection::query()
            ->where('status', 'completed')
            ->whereHas('session', fn ($s) => $s
                ->when($ctx->branchId, fn ($bq) => $bq->where('branch_id', $ctx->branchId))
                ->whereBetween('started_at', [$trendStart->copy()->utc(), $trendEnd->copy()->utc()]))
            ->with(['session:id,started_at', 'answers.checklistItem:id,type,option_positive,option_negative'])
            ->get();

        $trendBuckets = [];
        for ($i = 5; $i >= 0; $i--) {
            $m = $trendEnd->copy()->subMonthsNoOverflow($i);
            $k = $m->format('Y-m');
            $trendBuckets[$k] = ['month_key' => $k, 'label' => $m->format('M Y'), 'inspections_count' => 0, 'positive' => 0, 'negative' => 0, 'findings_count' => 0];
        }
        foreach ($trendInspections as $ti) {
            $k = $ti->session?->started_at?->timezone('Asia/Makassar')->format('Y-m');
            if (! $k || ! isset($trendBuckets[$k])) {
                continue;
            }
            $trendBuckets[$k]['inspections_count']++;
            $metaMap = [];
            foreach ($ti->checklist_snapshot['sections'] ?? [] as $section) {
                foreach ($section['items'] ?? [] as $item) {
                    $metaMap[(string) ($item['id'] ?? '')] = $item;
                }
            }
            foreach ($ti->answers as $ans) {
                if ($ans->value === null || $ans->value === '') continue;
                $m = $metaMap[(string) $ans->checklist_item_id] ?? null;
                $type = $m['type'] ?? $ans->checklistItem?->type;
                if ($type !== 'binary_choice') continue;
                $posOpt = $m['option_positive'] ?? $ans->checklistItem?->option_positive;
                $negOpt = $m['option_negative'] ?? $ans->checklistItem?->option_negative;
                if ($posOpt !== null && $ans->value === $posOpt) $trendBuckets[$k]['positive']++;
                elseif ($negOpt !== null && $ans->value === $negOpt) $trendBuckets[$k]['negative']++;
            }
        }
        foreach ($allFindings as $f) {
            if ($f->created_at && $f->created_at->between($trendStart->copy()->utc(), $trendEnd->copy()->utc())) {
                $k = $f->created_at->timezone('Asia/Makassar')->format('Y-m');
                if (isset($trendBuckets[$k])) {
                    $trendBuckets[$k]['findings_count']++;
                }
            }
        }
        $monthlyTrend = array_values(array_map(function (array $b) {
            $tot = $b['positive'] + $b['negative'];

            return [
                'month_key' => $b['month_key'],
                'label' => $b['label'],
                'inspections_count' => $b['inspections_count'],
                'compliance_pct' => $tot > 0 ? round(($b['positive'] / $tot) * 100, 1) : 0.0,
                'findings_count' => $b['findings_count'],
            ];
        }, $trendBuckets));

        $inspectedCount = count($inspectedTenantIds);
        $totalBinary = $totalPos + $totalNeg;
        $totalInspections = $inspections->count();

        return [
            'kpi' => [
                'sessions_count' => $sessionsCount,
                'inspections_completed' => $totalInspections,
                'avg_compliance_pct' => $totalBinary > 0 ? round(($totalPos / $totalBinary) * 100, 1) : 0.0,
                'tenant_coverage_pct' => $activeTenantsCount > 0 ? round((min($inspectedCount, $activeTenantsCount) / $activeTenantsCount) * 100, 1) : 0.0,
                'inspected_tenants_count' => $inspectedCount,
                'active_tenants_count' => $activeTenantsCount,
                'qr_scan_pct' => $totalInspections > 0 ? round(($qrCount / $totalInspections) * 100, 1) : 0.0,
                'open_capa' => $openCapa,
                'overdue_capa' => $overdueCapa,
                'critical_open_capa' => $criticalOpenCapa,
                'avg_capa_close_days' => count($closeDaysList) > 0 ? round(array_sum($closeDaysList) / count($closeDaysList), 1) : 0.0,
            ],
            'monthly_trend' => $monthlyTrend,
            'by_section' => $formatCompliance($sectionStats),
            'by_product_category' => $formatCompliance($productStats, true),
            'by_floor' => $formatCompliance($floorStats),
            'top_violations' => array_slice($topViolations, 0, 10),
            'repeat_offenders' => array_slice($repeatOffenders, 0, 30),
            'capa_summary' => [
                'by_status' => $capaByStatus,
                'by_severity' => $capaBySeverity,
                'overdue_count' => $overdueCapa,
                'overdue_rows' => array_slice($overdueRows, 0, 25),
            ],
            'team_activity' => $teamActivity,
        ];
    }
}

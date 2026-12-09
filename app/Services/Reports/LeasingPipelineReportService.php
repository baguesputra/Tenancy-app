<?php

namespace App\Services\Reports;

use App\Models\Loo;

class LeasingPipelineReportService
{
    private const STATUS_LABELS = [
        'draft' => 'Draft',
        'pengisian_divisi' => 'Pengisian Divisi',
        'pengukuran_ulang' => 'Pengukuran Ulang',
        'penyesuaian_harga' => 'Penyesuaian Harga',
        'sebelum_fitout' => 'Sebelum Fitout',
        'setelah_fitout' => 'Setelah Fitout',
        'completed' => 'Selesai',
        'cancelled' => 'Dibatalkan',
    ];

    public function build(ReportContext $ctx): array
    {
        $hideFinancial = $ctx->hideLooFinancial();

        $allLoos = Loo::query()
            ->when($ctx->branchId, fn ($q) => $q->where('branch_id', $ctx->branchId))
            ->with([
                'branch:id,name',
                'marketing:id,name',
                'tenant:id,name',
                'sections:id,loo_id,section_key,is_submitted,submitted_at,data',
                'history:id,loo_id,from_status,to_status,created_at',
            ])
            ->get();

        $periodLoos = $allLoos->filter(function (Loo $loo) use ($ctx) {
            return ($loo->created_at && $loo->created_at->between($ctx->from, $ctx->to))
                || ($loo->completed_at && $loo->completed_at->between($ctx->from, $ctx->to))
                || ($loo->cancelled_at && $loo->cancelled_at->between($ctx->from, $ctx->to));
        });

        $activeLoos = $allLoos->filter(fn (Loo $l) => ! in_array($l->status, ['completed', 'cancelled'], true));
        $completedInPeriod = $allLoos->filter(fn (Loo $l) => $l->status === 'completed' && $l->completed_at && $l->completed_at->between($ctx->from, $ctx->to));
        $cancelledInPeriod = $allLoos->filter(fn (Loo $l) => $l->status === 'cancelled' && $l->cancelled_at && $l->cancelled_at->between($ctx->from, $ctx->to));

        $leadDaysList = $completedInPeriod
            ->filter(fn (Loo $l) => $l->created_at && $l->completed_at)
            ->map(fn (Loo $l) => max(0, $l->created_at->diffInDays($l->completed_at)))
            ->values();
        $avgLeadDays = $leadDaysList->isNotEmpty() ? round($leadDaysList->avg(), 1) : 0.0;

        $funnelCounts = array_fill_keys(array_keys(self::STATUS_LABELS), 0);
        foreach ($periodLoos as $l) {
            $key = array_key_exists($l->status, $funnelCounts) ? $l->status : 'draft';
            $funnelCounts[$key]++;
        }
        $periodTotal = $periodLoos->count();
        $funnel = [];
        foreach (self::STATUS_LABELS as $key => $label) {
            $cnt = $funnelCounts[$key] ?? 0;
            $funnel[] = [
                'status' => $key,
                'label' => $label,
                'count' => $cnt,
                'share_pct' => $periodTotal > 0 ? round(($cnt / $periodTotal) * 100, 1) : 0.0,
            ];
        }

        // Bottleneck durasi tiap tahap status berdasarkan log transisi loo_histories
        $stageDurations = [];
        $sectionDurations = ['legalitas' => [], 'biaya_termin' => [], 'manajemen_tenant' => [], 'pre_handover' => []];
        $now = now();

        foreach ($allLoos as $loo) {
            $sortedHistory = $loo->history->sortBy('created_at')->values();
            $enteredAt = [];
            if ($loo->created_at) {
                $enteredAt['draft'] = $loo->created_at;
            }
            foreach ($sortedHistory as $h) {
                if ($h->to_status && $h->to_status !== $h->from_status) {
                    if ($h->from_status && isset($enteredAt[$h->from_status]) && $h->created_at) {
                        $days = max(0, $enteredAt[$h->from_status]->diffInHours($h->created_at) / 24);
                        $stageDurations[$h->from_status][] = $days;
                    }
                    if (! isset($enteredAt[$h->to_status]) && $h->created_at) {
                        $enteredAt[$h->to_status] = $h->created_at;
                    }
                }
            }

            if ($loo->created_at) {
                foreach ($loo->sections as $sec) {
                    if (array_key_exists($sec->section_key, $sectionDurations) && $sec->is_submitted && $sec->submitted_at) {
                        $sectionDurations[$sec->section_key][] = max(0, $loo->created_at->diffInHours($sec->submitted_at) / 24);
                    }
                }
            }
        }

        $stageLabels = [
            'draft' => 'Draft Awal',
            'pengisian_divisi' => 'Pengisian Divisi',
            'pengukuran_ulang' => 'Pengukuran Ulang',
            'penyesuaian_harga' => 'Penyesuaian Harga',
            'sebelum_fitout' => 'Sebelum Fitout',
            'setelah_fitout' => 'Setelah Fitout',
        ];
        $stageBottleneck = [];
        foreach ($stageLabels as $key => $label) {
            $samples = $stageDurations[$key] ?? [];
            $stageBottleneck[] = [
                'stage' => $key,
                'label' => $label,
                'sample_count' => count($samples),
                'avg_days' => count($samples) > 0 ? round(array_sum($samples) / count($samples), 1) : 0.0,
            ];
        }

        $sectionLabels = [
            'legalitas' => 'Divisi Legal (Legalitas)',
            'biaya_termin' => 'Accounting (Biaya & Termin)',
            'manajemen_tenant' => 'Tenancy (Manajemen Tenant)',
            'pre_handover' => 'Engineering (Pengukuran Ulang)',
        ];
        $sectionTurnaround = [];
        foreach ($sectionLabels as $secKey => $secLabel) {
            if ($hideFinancial && $secKey === 'biaya_termin') {
                continue;
            }
            $samples = $sectionDurations[$secKey] ?? [];
            $sectionTurnaround[] = [
                'section_key' => $secKey,
                'label' => $secLabel,
                'submitted_count' => count($samples),
                'avg_days' => count($samples) > 0 ? round(array_sum($samples) / count($samples), 1) : 0.0,
            ];
        }

        $pipelineMonthlyRent = 0.0;
        $stuckOver14d = 0;
        $agingActive = [];

        foreach ($activeLoos as $loo) {
            $ageDays = $loo->created_at ? (int) $loo->created_at->diffInDays($now) : 0;
            $lastChange = $loo->history
                ->filter(fn ($h) => $h->to_status === $loo->status && $h->created_at)
                ->sortByDesc('created_at')
                ->first()?->created_at ?? $loo->created_at;
            $stageDays = $lastChange ? (int) $lastChange->diffInDays($now) : $ageDays;
            if ($stageDays > 14) {
                $stuckOver14d++;
            }

            $acct = $loo->sections->firstWhere('section_key', 'biaya_termin')?->data ?? [];
            $rent = null;
            if (! $hideFinancial) {
                $indoor = is_numeric($acct['monthly_rent'] ?? null) ? (float) $acct['monthly_rent'] : 0.0;
                $outdoor = is_numeric($acct['outdoor_monthly_rent'] ?? null) ? (float) $acct['outdoor_monthly_rent'] : 0.0;
                $rent = ($indoor + $outdoor) > 0 ? round($indoor + $outdoor, 2) : null;
                $pipelineMonthlyRent += ($rent ?? 0.0);
            }

            $agingActive[] = [
                'id' => $loo->id,
                'loo_number' => $loo->loo_number,
                'tenant_name' => $loo->tenant?->name ?? $loo->prospective_tenant_name ?? '—',
                'branch_name' => $loo->branch?->name ?? '—',
                'status' => $loo->status,
                'status_label' => self::STATUS_LABELS[$loo->status] ?? $loo->status,
                'marketing_name' => $loo->marketing?->name ?? '—',
                'age_days' => $ageDays,
                'stage_days' => $stageDays,
                'monthly_rent' => $rent,
            ];
        }
        usort($agingActive, fn (array $a, array $b) => $b['stage_days'] <=> $a['stage_days']);

        $priceAdjustments = $allLoos
            ->filter(fn (Loo $l) => $l->price_adjustment_confirmed_at !== null)
            ->sortByDesc('price_adjustment_confirmed_at')
            ->map(function (Loo $l) {
                $init = (float) ($l->price_adjustment_initial_area ?? 0);
                $conf = (float) ($l->price_adjustment_confirmed_area ?? 0);
                $delta = round($conf - $init, 2);

                return [
                    'id' => $l->id,
                    'loo_number' => $l->loo_number,
                    'tenant_name' => $l->tenant?->name ?? $l->prospective_tenant_name ?? '—',
                    'branch_name' => $l->branch?->name ?? '—',
                    'initial_area' => round($init, 2),
                    'confirmed_area' => round($conf, 2),
                    'delta_sqm' => $delta,
                    'delta_pct' => $init > 0 ? round(($delta / $init) * 100, 1) : 0.0,
                    'confirmed_at' => $l->price_adjustment_confirmed_at?->toDateString(),
                ];
            })
            ->values()
            ->all();

        $byMarketingMap = [];
        foreach ($periodLoos as $l) {
            $name = $l->marketing?->name ?? 'Tidak Tercatat';
            if (! isset($byMarketingMap[$name])) {
                $byMarketingMap[$name] = ['name' => $name, 'total' => 0, 'active' => 0, 'completed' => 0, 'cancelled' => 0];
            }
            $byMarketingMap[$name]['total']++;
            if ($l->status === 'completed') {
                $byMarketingMap[$name]['completed']++;
            } elseif ($l->status === 'cancelled') {
                $byMarketingMap[$name]['cancelled']++;
            } else {
                $byMarketingMap[$name]['active']++;
            }
        }
        $byMarketing = array_map(function (array $row) {
            $closed = $row['completed'] + $row['cancelled'];
            $row['conversion_pct'] = $closed > 0 ? round(($row['completed'] / $closed) * 100, 1) : ($row['total'] > 0 ? round(($row['completed'] / $row['total']) * 100, 1) : 0.0);
            return $row;
        }, array_values($byMarketingMap));
        usort($byMarketing, fn (array $a, array $b) => $b['total'] <=> $a['total']);

        $cancelReasons = $cancelledInPeriod
            ->sortByDesc('cancelled_at')
            ->map(fn (Loo $l) => [
                'id' => $l->id,
                'loo_number' => $l->loo_number,
                'tenant_name' => $l->tenant?->name ?? $l->prospective_tenant_name ?? '—',
                'cancelled_at' => $l->cancelled_at?->toDateString(),
                'cancel_reason' => $l->cancel_reason ?: 'Tanpa keterangan alasan',
            ])
            ->values()
            ->all();

        $closedTotal = $completedInPeriod->count() + $cancelledInPeriod->count();
        $conversionRate = $closedTotal > 0 ? round(($completedInPeriod->count() / $closedTotal) * 100, 1) : ($periodTotal > 0 ? round(($completedInPeriod->count() / $periodTotal) * 100, 1) : 0.0);
        $cancellationRate = $closedTotal > 0 ? round(($cancelledInPeriod->count() / $closedTotal) * 100, 1) : 0.0;

        return [
            'kpi' => [
                'total_period' => $periodTotal,
                'active_pipeline' => $activeLoos->count(),
                'completed_period' => $completedInPeriod->count(),
                'cancelled_period' => $cancelledInPeriod->count(),
                'conversion_rate_pct' => $conversionRate,
                'cancellation_rate_pct' => $cancellationRate,
                'avg_lead_days' => $avgLeadDays,
                'stuck_over_14d' => $stuckOver14d,
                'price_adjustment_count' => count($priceAdjustments),
                'pipeline_monthly_rent' => $hideFinancial ? null : round($pipelineMonthlyRent, 2),
            ],
            'hide_financial' => $hideFinancial,
            'funnel' => $funnel,
            'stage_bottleneck' => $stageBottleneck,
            'section_turnaround' => $sectionTurnaround,
            'aging_active' => array_slice($agingActive, 0, 50),
            'price_adjustments' => array_slice($priceAdjustments, 0, 30),
            'by_marketing' => $byMarketing,
            'cancel_reasons' => array_slice($cancelReasons, 0, 25),
        ];
    }
}

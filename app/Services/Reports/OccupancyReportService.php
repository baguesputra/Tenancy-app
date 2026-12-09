<?php

namespace App\Services\Reports;

use App\Models\Tenant;
use App\Models\Unit;
use App\Models\UnitAssignment;
use App\Models\UnitGroup;

class OccupancyReportService
{
    public function build(ReportContext $ctx): array
    {
        $units = Unit::query()
            ->when($ctx->branchId, fn ($q) => $q->where('branch_id', $ctx->branchId))
            ->with([
                'branch:id,name',
                'activeTenancy:id,unit_id,tenant_id,status,end_date',
                'activeTenancy.tenant:id,name,loo_id,tenant_category_id,product_category_id',
                'activeTenancy.tenant.tenantCategory:id,name',
                'activeTenancy.tenant.productCategory:id,name',
                'group:id,name',
                'group.activeTenancy:id,unit_group_id,tenant_id,status',
                'group.activeTenancy.tenant:id,name,loo_id,tenant_category_id,product_category_id',
                'group.activeTenancy.tenant.tenantCategory:id,name',
                'group.activeTenancy.tenant.productCategory:id,name',
                'activeAssignment',
            ])
            ->get();

        $leasableUnits = 0;
        $occupiedUnits = 0;
        $vacantUnits = 0;
        $internalUnits = 0;
        $commonUnits = 0;
        $inactiveUnits = 0;
        $unmappedUnits = 0;

        $leasableNla = 0.0;
        $occupiedNla = 0.0;
        $vacantNla = 0.0;

        $floorBuckets = [];
        $productMix = [];
        $categoryMix = [];
        $activeTenantSources = [];
        $vacancies = [];

        foreach ($units as $unit) {
            $state = $unit->occupancyState();
            $size = (float) ($unit->size ?? 0);
            $floorKey = ($unit->branch_id ?? 0).'::'.($unit->floor ?: 'Tanpa Lantai');

            if (! isset($floorBuckets[$floorKey])) {
                $floorBuckets[$floorKey] = [
                    'branch_name' => $unit->branch?->name ?? '—',
                    'floor' => $unit->floor ?: '—',
                    'leasable_units' => 0,
                    'occupied_units' => 0,
                    'vacant_units' => 0,
                    'leasable_nla_sqm' => 0.0,
                    'occupied_nla_sqm' => 0.0,
                    'vacant_nla_sqm' => 0.0,
                    'internal_units' => 0,
                ];
            }

            if ($unit->is_active && empty($unit->polygon_points)) {
                $unmappedUnits++;
            }

            if ($state === 'inactive') {
                $inactiveUnits++;
                continue;
            }
            if ($state === 'internal') {
                $internalUnits++;
                $floorBuckets[$floorKey]['internal_units']++;
                continue;
            }
            if ($state === 'common') {
                $commonUnits++;
                continue;
            }

            // Unit komersial (occupied / vacant) masuk penyebut okupansi & NLA
            $leasableUnits++;
            $leasableNla += $size;
            $floorBuckets[$floorKey]['leasable_units']++;
            $floorBuckets[$floorKey]['leasable_nla_sqm'] += $size;

            if ($state === 'occupied') {
                $occupiedUnits++;
                $occupiedNla += $size;
                $floorBuckets[$floorKey]['occupied_units']++;
                $floorBuckets[$floorKey]['occupied_nla_sqm'] += $size;

                $tenant = $this->resolveOccupyingTenant($unit);
                if ($tenant) {
                    $activeTenantSources[$tenant->id] = $tenant->loo_id !== null ? 'loo' : 'legacy';

                    $prodName = $tenant->productCategory?->name ?? 'Belum Dikategorikan';
                    if (! isset($productMix[$prodName])) {
                        $productMix[$prodName] = ['label' => $prodName, 'tenant_ids' => [], 'units_count' => 0, 'nla_sqm' => 0.0];
                    }
                    $productMix[$prodName]['tenant_ids'][$tenant->id] = true;
                    $productMix[$prodName]['units_count']++;
                    $productMix[$prodName]['nla_sqm'] += $size;

                    $catName = $tenant->tenantCategory?->name ?? 'Belum Dikategorikan';
                    if (! isset($categoryMix[$catName])) {
                        $categoryMix[$catName] = ['label' => $catName, 'tenant_ids' => [], 'units_count' => 0, 'nla_sqm' => 0.0];
                    }
                    $categoryMix[$catName]['tenant_ids'][$tenant->id] = true;
                    $categoryMix[$catName]['units_count']++;
                    $categoryMix[$catName]['nla_sqm'] += $size;
                }
            } else {
                $vacantUnits++;
                $vacantNla += $size;
                $floorBuckets[$floorKey]['vacant_units']++;
                $floorBuckets[$floorKey]['vacant_nla_sqm'] += $size;

                $vacancies[] = [
                    'id' => $unit->id,
                    'unit_code' => $unit->unit_code,
                    'branch_name' => $unit->branch?->name ?? '—',
                    'floor' => $unit->floor ?: '—',
                    'block' => $unit->block ?: '—',
                    'size' => round($size, 2),
                    'has_polygon' => ! empty($unit->polygon_points),
                ];
            }
        }

        $byFloor = array_values(array_filter(array_map(function (array $row) {
            return [
                'branch_name' => $row['branch_name'],
                'floor' => $row['floor'],
                'leasable_units' => $row['leasable_units'],
                'occupied_units' => $row['occupied_units'],
                'vacant_units' => $row['vacant_units'],
                'unit_occupancy_pct' => $row['leasable_units'] > 0 ? round(($row['occupied_units'] / $row['leasable_units']) * 100, 1) : 0.0,
                'leasable_nla_sqm' => round($row['leasable_nla_sqm'], 2),
                'occupied_nla_sqm' => round($row['occupied_nla_sqm'], 2),
                'vacant_nla_sqm' => round($row['vacant_nla_sqm'], 2),
                'nla_occupancy_pct' => $row['leasable_nla_sqm'] > 0 ? round(($row['occupied_nla_sqm'] / $row['leasable_nla_sqm']) * 100, 1) : 0.0,
                'internal_units' => $row['internal_units'],
            ];
        }, $floorBuckets), fn (array $r) => $r['leasable_units'] > 0 || $r['internal_units'] > 0));

        usort($byFloor, function (array $a, array $b) {
            $branchCmp = strcmp($a['branch_name'], $b['branch_name']);
            return $branchCmp !== 0 ? $branchCmp : strnatcasecmp($a['floor'], $b['floor']);
        });

        usort($vacancies, fn (array $a, array $b) => $b['size'] <=> $a['size']);

        $formatMix = function (array $buckets) use ($occupiedNla): array {
            $rows = array_map(fn (array $b) => [
                'label' => $b['label'],
                'tenants_count' => count($b['tenant_ids']),
                'units_count' => $b['units_count'],
                'nla_sqm' => round($b['nla_sqm'], 2),
                'share_pct' => $occupiedNla > 0 ? round(($b['nla_sqm'] / $occupiedNla) * 100, 1) : 0.0,
            ], array_values($buckets));

            usort($rows, fn (array $a, array $b) => $b['nla_sqm'] <=> $a['nla_sqm']);

            return $rows;
        };

        $looCount = count(array_filter($activeTenantSources, fn (string $src) => $src === 'loo'));
        $legacyCount = count(array_filter($activeTenantSources, fn (string $src) => $src === 'legacy'));

        $assignments = UnitAssignment::query()
            ->whereNull('ended_at')
            ->when($ctx->branchId, fn ($q) => $q->whereHas('unit', fn ($u) => $u->where('branch_id', $ctx->branchId)))
            ->with(['unit:id,branch_id,unit_code,floor,size', 'unit.branch:id,name', 'department:id,name'])
            ->orderByDesc('started_at')
            ->get()
            ->map(fn (UnitAssignment $a) => [
                'id' => $a->id,
                'unit_code' => $a->unit?->unit_code ?? '—',
                'branch_name' => $a->unit?->branch?->name ?? '—',
                'floor' => $a->unit?->floor ?: '—',
                'size' => round((float) ($a->unit?->size ?? 0), 2),
                'department_name' => $a->department?->name ?? 'Internal',
                'pic_name' => $a->pic_name ?: '—',
                'pic_phone' => $a->pic_phone ?: '—',
                'started_at' => $a->started_at?->toDateString(),
                'note' => $a->note,
            ])
            ->values()
            ->all();

        return [
            'kpi' => [
                'leasable_units' => $leasableUnits,
                'occupied_units' => $occupiedUnits,
                'vacant_units' => $vacantUnits,
                'unit_occupancy_pct' => $leasableUnits > 0 ? round(($occupiedUnits / $leasableUnits) * 100, 1) : 0.0,
                'leasable_nla_sqm' => round($leasableNla, 2),
                'occupied_nla_sqm' => round($occupiedNla, 2),
                'vacant_nla_sqm' => round($vacantNla, 2),
                'nla_occupancy_pct' => $leasableNla > 0 ? round(($occupiedNla / $leasableNla) * 100, 1) : 0.0,
                'internal_units' => $internalUnits,
                'common_units' => $commonUnits,
                'inactive_units' => $inactiveUnits,
                'unmapped_units' => $unmappedUnits,
            ],
            'by_floor' => $byFloor,
            'tenant_mix_product' => $formatMix($productMix),
            'tenant_mix_category' => $formatMix($categoryMix),
            'source_mix' => [
                'loo' => $looCount,
                'legacy' => $legacyCount,
                'total' => $looCount + $legacyCount,
            ],
            'vacancies' => array_slice($vacancies, 0, 200),
            'vacancies_all' => $vacancies,
            'internal_assignments' => $assignments,
        ];
    }

    private function resolveOccupyingTenant(Unit $unit): ?Tenant
    {
        if ($unit->activeTenancy?->tenant) {
            return $unit->activeTenancy->tenant;
        }

        $group = $unit->group->first(fn (UnitGroup $g) => $g->activeTenancy !== null);

        return $group?->activeTenancy?->tenant;
    }
}

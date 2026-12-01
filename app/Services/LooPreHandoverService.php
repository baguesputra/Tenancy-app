<?php

namespace App\Services;

use App\Models\Loo;
use App\Models\Unit;
use App\Models\UnitGroup;
use Illuminate\Support\Collection;
use Illuminate\Support\Str;

/**
 * Sumber kebenaran tunggal untuk data referensi & prefill form Pengukuran Ulang
 * (dipakai oleh Checklist Fitout, Export Word, & Notifikasi).
 */
class LooPreHandoverService
{
    public function __construct(
        private LooProgressService $progress,
        private LooBaNumberService $baNumbers,
    ) {}

    /**
     * @return array<int, int>
     */
    public function extractUnitIds(Loo $loo): array
    {
        $section = $loo->sections->firstWhere('section_key', 'manajemen_tenant');
        $data = $section?->data ?? [];
        $ids = LooSectionService::decodeList($data['unit_ids'] ?? ($data['unit_id'] ?? []));

        if ($ids === [] && ! empty($data['unit_group_id'])) {
            $group = UnitGroup::find((int) $data['unit_group_id']);
            if ($group) {
                $ids = $group->units()->orderBy('unit_number')->pluck('units.id')->all();
            }
        }

        if ($ids === [] && $loo->unit_id) {
            $ids = [$loo->unit_id];
        }

        return array_values(array_unique(array_map('intval', $ids)));
    }

    /**
     * @return Collection<int, Unit>
     */
    public function resolveUnits(Loo $loo): Collection
    {
        $unitIds = $this->extractUnitIds($loo);

        $units = $unitIds === []
            ? collect()
            : Unit::whereIn('id', $unitIds)
                ->orderBy('unit_number')
                ->get(['id', 'unit_code', 'floor', 'block', 'unit_number', 'size']);

        if ($units->isEmpty() && $loo->unit) {
            $units = collect([$loo->unit]);
        }

        return $units;
    }

    /**
     * Konteks referensi non-finansial dari Divisi Tenant & Divisi Accounting.
     * Aman dikirim ke seluruh role pemilik `loos.view` (tanpa nominal Rupiah).
     */
    public function buildContext(Loo $loo): array
    {
        $loo->loadMissing(['branch', 'tenant.contacts', 'unit', 'sections']);

        $legalSection = $loo->sections->firstWhere('section_key', 'legalitas');
        $mgmtSection = $loo->sections->firstWhere('section_key', 'manajemen_tenant');
        $acctSection = $loo->sections->firstWhere('section_key', 'biaya_termin');
        $legal = $legalSection?->data ?? [];
        $mgmt = $mgmtSection?->data ?? [];

        $unitGroupId = ! empty($mgmt['unit_group_id']) ? (int) $mgmt['unit_group_id'] : null;
        $unitGroupName = $unitGroupId ? UnitGroup::find($unitGroupId)?->name : null;

        $units = $this->resolveUnits($loo);
        $meta = $this->formatUnitMeta($units, $unitGroupName);

        $contacts = $loo->tenant?->contacts ?? collect();
        $opContact = $contacts->firstWhere('type', 'operasional') ?? $contacts->first();

        $legalPicName = trim((string) ($legal['pic_legal_name'] ?? ''));
        $legalPicPhone = trim((string) ($legal['pic_legal_phone'] ?? ''));
        $mgmtPicName = trim((string) ($mgmt['contact_person_name'] ?? ''));
        $mgmtPicPhone = trim((string) ($mgmt['contact_person_phone'] ?? ''));
        $masterPicName = trim((string) ($loo->tenant?->legal_pic_name ?: ($opContact?->name ?? '')));
        $masterPicPhone = trim((string) ($loo->tenant?->legal_pic_phone ?: ($opContact?->phone ?? '')));

        $resolvedPicName = $legalPicName !== ''
            ? $legalPicName
            : ($mgmtPicName !== '' ? $mgmtPicName : $masterPicName);
        $resolvedPicPhone = $legalPicPhone !== ''
            ? $legalPicPhone
            : ($mgmtPicPhone !== '' ? $mgmtPicPhone : $masterPicPhone);

        $picSource = $legalPicName !== ''
            ? 'legal'
            : ($mgmtPicName !== '' ? 'tenant' : ($masterPicName !== '' ? 'master' : null));

        $sizedUnits = $units->filter(fn (Unit $u) => is_numeric($u->size) && (float) $u->size > 0);
        $masterTotalSize = $sizedUnits->isNotEmpty()
            ? round((float) $sizedUnits->sum(fn (Unit $u) => (float) $u->size), 2)
            : null;

        return [
            'legal_division' => [
                'submitted' => (bool) ($legalSection?->is_submitted ?? false),
                'entity_name' => (string) ($legal['entity_name'] ?? ''),
                'pic_legal_name' => $legalPicName,
                'pic_legal_phone' => $legalPicPhone,
                'pic_legal_email' => (string) ($legal['pic_legal_email'] ?? ''),
                'resolved_pic_name' => $resolvedPicName,
                'resolved_pic_phone' => $resolvedPicPhone,
                'pic_source' => $picSource,
            ],
            'tenant_division' => [
                'submitted' => (bool) ($mgmtSection?->is_submitted ?? false),
                'has_units' => $units->isNotEmpty(),
                'brand_name' => (string) ($mgmt['brand_name'] ?? $loo->tenant?->name ?? $loo->prospective_tenant_name ?? ''),
                'trade_name' => (string) ($mgmt['trade_name'] ?? $loo->tenant?->trade_name ?? ''),
                'contact_person_name' => $mgmtPicName !== '' ? $mgmtPicName : ($opContact?->name ?? ''),
                'contact_person_phone' => $mgmtPicPhone !== '' ? $mgmtPicPhone : ($opContact?->phone ?? ''),
                'unit_group_name' => $unitGroupName,
                'units' => $units->map(fn (Unit $u) => [
                    'id' => $u->id,
                    'unit_code' => $u->unit_code,
                    'floor' => $u->floor,
                    'block' => $u->block,
                    'unit_number' => $u->unit_number,
                    'size' => is_numeric($u->size) ? round((float) $u->size, 2) : null,
                ])->values()->all(),
                'master_total_size' => $masterTotalSize,
                'formatted_location' => $meta['unit_location'],
                'unit_floor' => $meta['unit_floor'],
                'unit_block' => $meta['unit_block'],
                'unit_number' => $meta['unit_number'],
            ],
            'accounting_division' => [
                'submitted' => (bool) ($acctSection?->is_submitted ?? false),
                'area_sqm_loo' => $this->progress->initialAreaSqm($loo),
            ],
            'ba_number_preview' => $this->baNumbers->formatPattern(),
        ];
    }

    public function buildDefaults(Loo $loo): array
    {
        $ctx = $this->buildContext($loo);
        $legalDiv = $ctx['legal_division'];
        $tenantDiv = $ctx['tenant_division'];
        $initialArea = $ctx['accounting_division']['area_sqm_loo'];

        $branchCode = strtoupper((string) ($loo->branch?->code ?? ''));
        $branchDefaults = config("loo.ba_defaults.{$branchCode}", []);
        $today = now()->timezone('Asia/Makassar')->toDateString();

        return [
            'ba_measurement_number' => '',
            'measurement_date' => $today,
            'first_party_name' => $branchDefaults['first_party_name'] ?? '',
            'first_party_position' => $branchDefaults['first_party_position'] ?? 'Deputy General Manager',
            'first_party_address' => $branchDefaults['first_party_address'] ?? '',
            'first_party_phone' => $branchDefaults['first_party_phone'] ?? '',
            'second_party_name' => $legalDiv['resolved_pic_name'],
            'second_party_store_name' => $tenantDiv['brand_name'],
            'second_party_position' => 'Penanggung Jawab',
            'second_party_phone' => $legalDiv['resolved_pic_phone'],
            'unit_location' => $tenantDiv['formatted_location'],
            'measured_area_sqm' => $initialArea !== null ? (string) $initialArea : '',
            'ba_handover_number' => '',
            'handover_city' => $branchDefaults['handover_city'] ?? ($loo->branch?->name ?? ''),
            'handover_signed_date' => $today,
            'unit_floor' => $tenantDiv['unit_floor'],
            'unit_block' => $tenantDiv['unit_block'],
            'unit_number' => $tenantDiv['unit_number'],
            'condition_ceiling' => '',
            'condition_floor' => '',
            'condition_wall' => '',
            'condition_door' => '',
            'electric_meter' => '',
            'electric_kwh' => '',
            'electric_switch' => '',
            'electric_mcb' => '',
            'mech_ducting' => '',
            'mech_sprinkler' => '',
            'mech_smoke_detector' => '',
            'condition_shopfront' => '',
            'keys_condition' => '',
            'documentation_note' => '',
        ];
    }

    /**
     * @param  Collection<int, Unit>  $units
     * @return array{unit_location: string, unit_floor: string, unit_block: string, unit_number: string}
     */
    private function formatUnitMeta(Collection $units, ?string $unitGroupName): array
    {
        $unitFloor = $units->pluck('floor')->filter(fn ($v) => $v !== null && $v !== '')->unique()->implode(', ');
        $unitBlock = $units->pluck('block')->filter(fn ($v) => $v !== null && $v !== '')->unique()->implode(', ');
        $unitNumber = $units->pluck('unit_number')->filter(fn ($v) => $v !== null && $v !== '')->unique()->implode(', ');

        if ($units->count() === 1 && ($firstUnit = $units->first())) {
            $floorRaw = (string) ($firstUnit->floor ?? '');
            $blockRaw = (string) ($firstUnit->block ?? '');
            $numberRaw = (string) ($firstUnit->unit_number ?? '');

            $floorLabel = $floorRaw !== '' ? (is_numeric($floorRaw) ? "Lantai {$floorRaw}" : $floorRaw) : '';
            $blockLabel = $blockRaw !== '' ? (Str::startsWith(strtolower($blockRaw), 'blok') ? $blockRaw : "Blok {$blockRaw}") : '';
            $numberLabel = $numberRaw !== '' ? "No. {$numberRaw}" : '';

            $base = collect([$floorLabel, $blockLabel, $numberLabel])->filter()->implode(' ');
            $unitLocation = $unitGroupName && $base !== ''
                ? "{$unitGroupName} ({$base})"
                : ($unitGroupName ?: $base);
        } elseif ($units->count() > 1) {
            $codes = $units->pluck('unit_code')->filter()->implode(', ');
            $uniqueFloors = $units->pluck('floor')->filter(fn ($v) => $v !== null && $v !== '')->unique()->values();

            if ($unitGroupName) {
                $unitLocation = $codes !== '' ? "{$unitGroupName} ({$codes})" : $unitGroupName;
            } elseif ($uniqueFloors->count() === 1) {
                $fl = (string) $uniqueFloors->first();
                $flLabel = is_numeric($fl) ? "Lantai {$fl}" : $fl;
                $unitLocation = $codes !== '' ? "{$flLabel} ({$codes})" : $flLabel;
            } else {
                $unitLocation = $codes;
            }
        } else {
            $unitLocation = '';
        }

        return [
            'unit_location' => $unitLocation,
            'unit_floor' => $unitFloor,
            'unit_block' => $unitBlock,
            'unit_number' => $unitNumber,
        ];
    }
}

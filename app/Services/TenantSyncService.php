<?php

namespace App\Services;

use App\Models\Loo;
use App\Models\ProductCategory;
use App\Models\Tenancy;
use App\Models\Tenant;
use App\Models\Unit;
use App\Models\UnitGroup;
use Illuminate\Support\Facades\DB;

/**
 * Saat LOO masuk status `completed`, semua section sudah terisi dan disubmit.
 * Service ini materialize hasil itu jadi Tenant + Tenancy di master data.
 *
 * Idempoten: dipanggil ulang tidak menggandakan baris (cek `loo_id` dulu).
 */
class TenantSyncService
{
    public function sync(Loo $loo): array
    {
        return DB::transaction(function () use ($loo) {
            $loo->loadMissing('psmContract');
            $sections = $this->sections($loo);
            $tenant = $this->syncTenant($loo, $sections);

            if ($loo->psmContract && ! $loo->psmContract->tenant_id) {
                $loo->psmContract->forceFill(['tenant_id' => $tenant->id])->saveQuietly();
            }

            $tenancies = $this->syncTenancies($loo, $tenant, $sections);

            return [$tenant, $tenancies[0] ?? null];
        });
    }

    private function syncTenant(Loo $loo, array $sections): Tenant
    {
        $legal = $sections['legalitas'] ?? [];
        $mgmt = $sections['manajemen_tenant'] ?? [];
        $fitout = $sections['pre_fitout'] ?? [];

        $unitIds = $this->unitIds($loo, $mgmt);
        $units = $unitIds === []
            ? collect()
            : Unit::whereIn('id', $unitIds)->orderBy('unit_number')->get(['id', 'unit_code', 'floor']);

        $primary = $loo->unit ?? $units->first();

        $existingByLoo = Tenant::where('loo_id', $loo->id)->first();
        $existingById = ! $existingByLoo && $loo->tenant_id ? Tenant::find($loo->tenant_id) : null;

        $tenantCategoryId = (! empty($mgmt['tenant_category_id']) && is_numeric($mgmt['tenant_category_id']))
            ? (int) $mgmt['tenant_category_id']
            : ($loo->tenant_category_id ?? $existingById?->tenant_category_id);

        $attributes = [
            'loo_id' => $existingById ? $existingById->loo_id : $loo->id,
            'branch_id' => $loo->branch_id,
            'name' => $mgmt['brand_name'] ?? $existingById?->name ?? $loo->prospective_tenant_name ?? 'Tenant LOO-'.$loo->loo_number,
            'trade_name' => $mgmt['trade_name'] ?? null,
            'business_category' => ! empty($mgmt['business_category']) ? trim((string) $mgmt['business_category']) : null,
            'opening_target_date' => ! empty($mgmt['opening_target_date']) ? $mgmt['opening_target_date'] : null,
            'operating_hours_start' => ! empty($mgmt['operating_hours_start']) ? substr((string) $mgmt['operating_hours_start'], 0, 5) : null,
            'operating_hours_end' => ! empty($mgmt['operating_hours_end']) ? substr((string) $mgmt['operating_hours_end'], 0, 5) : null,
            'legal_entity_name' => $legal['entity_name'] ?? null,
            'entity_type' => $legal['entity_type'] ?? null,
            'npwp_file_path' => $legal['npwp'] ?? null,
            'nib_file_path' => $legal['nib'] ?? null,
            'akta_pendirian_file_path' => $legal['akta_pendirian'] ?? null,
            'akta_pendirian_date' => ! empty($legal['tgl_akta_pendirian']) ? $legal['tgl_akta_pendirian'] : null,
            'akta_file_path' => $legal['sk_pendirian'] ?? null,
            'akta_date' => $legal['tgl_sk_pendirian'] ?? null,
            'akta_perubahan_date' => ! empty($legal['tgl_akta_terakhir']) ? $legal['tgl_akta_terakhir'] : null,
            'akta_perubahan_file_path' => $legal['akta_perubahan_terakhir'] ?? null,
            'sk_akta_perubahan_file_path' => $legal['sk_akta_perubahan'] ?? null,
            'sk_akta_perubahan_date' => ! empty($legal['tgl_sk_akta_perubahan']) ? $legal['tgl_sk_akta_perubahan'] : null,
            'power_of_attorney_file_path' => $legal['surat_kuasa'] ?? null,
            'ktp_file_path' => $legal['ktp'] ?? null,
            'ktp_badan_hukum_file_path' => $legal['ktp_badan_hukum'] ?? null,
            'legal_pic_name' => $legal['pic_legal_name'] ?? null,
            'legal_pic_phone' => $legal['pic_legal_phone'] ?? null,
            'legal_pic_email' => $legal['pic_legal_email'] ?? null,
            'legal_notes' => ! empty($legal['legal_notes']) ? $legal['legal_notes'] : null,
            'fitout_pic_name' => $fitout['contractor_pic_name'] ?? null,
            'fitout_pic_phone' => $fitout['contractor_pic_phone'] ?? null,
            'description' => $mgmt['tenant_mgmt_notes'] ?? null,
            'floor_map' => $primary?->floor,
            'location_map' => $units->isNotEmpty()
                ? $units->pluck('unit_code')->implode(', ')
                : $loo->unit?->unit_code,
            'fitout_drawing_file_path' => $fitout['design_drawing_path'] ?? null,
            'tenant_category_id' => $tenantCategoryId,
            'product_category_id' => $this->firstProductCategory($mgmt) ?? $existingById?->product_category_id ?? $this->fallbackProductCategory($loo->branch_id),
            'is_active' => true,
            'created_by' => $existingById?->created_by ?? $loo->marketing_id,
        ];

        if (! empty($mgmt['contact_person_name'])) {
            $attributes['pic_name'] = trim((string) $mgmt['contact_person_name']);
            $attributes['pic_position'] = $existingByLoo?->pic_position ?: ($existingById?->pic_position ?: 'PIC Operasional');
            $attributes['pic_phone'] = ! empty($mgmt['contact_person_phone']) ? trim((string) $mgmt['contact_person_phone']) : null;
        }

        if ($existingByLoo) {
            $existingByLoo->fill($attributes)->save();
            $this->syncContacts($existingByLoo, $mgmt);
            $tenant = $existingByLoo;
        } elseif ($existingById) {
            // Tenant lama (manual atau dari LOO sebelumnya) jangan tertimpa kolom non-null oleh LOO baru.
            $existingById->fill(array_filter($attributes, fn ($v) => $v !== null))->save();
            $this->syncContacts($existingById, $mgmt);
            $tenant = $existingById;
        } else {
            $tenant = Tenant::create($attributes);
            $this->syncContacts($tenant, $mgmt);
        }

        if (! $loo->tenant_id) {
            $loo->forceFill(['tenant_id' => $tenant->id])->saveQuietly();
        }

        return $tenant->fresh();
    }

    /**
     * @return array<int, Tenancy>
     */
    private function syncTenancies(Loo $loo, Tenant $tenant, array $sections): array
    {
        $mgmt = $sections['manajemen_tenant'] ?? [];
        $unitIds = $this->unitIds($loo, $mgmt);

        if ($unitIds === []) {
            return [];
        }

        $acct = $sections['biaya_termin'] ?? [];
        $ba = $sections['ba_handover'] ?? [];
        $preHandover = $sections['pre_handover'] ?? [];
        $postFooter = $sections['fitout_checklist_post']['checklist']['footer'] ?? [];
        if (empty($ba['handover_date'])) {
            $ba['handover_date'] = $preHandover['handover_signed_date']
                ?? $postFooter['date']
                ?? (! empty($postFooter['gm_approved_at']) ? substr((string) $postFooter['gm_approved_at'], 0, 10) : null);
        }
        $groupId = isset($mgmt['unit_group_id']) && $mgmt['unit_group_id'] !== ''
            ? (int) $mgmt['unit_group_id']
            : null;

        $group = $groupId ? UnitGroup::find($groupId) : null;

        // Area gabungan = satu kontrak, satu tenancy (unit primary grup).
        if ($group) {
            $primaryId = Unit::whereIn('id', $unitIds)
                ->orderBy('unit_number')
                ->value('id') ?? $unitIds[0];

            $tenancy = $this->syncTenancyForUnit($loo, $tenant, $primaryId, $acct, $ba, $group->id, $sections);

            // Unit lain di grup tidak boleh punya kontrak aktif lain.
            Tenancy::whereIn('unit_id', $unitIds)
                ->where('id', '!=', $tenancy->id)
                ->where('status', 'active')
                ->update(['status' => 'ended', 'end_date' => now()]);

            // Tenancy lain milik kontrak ini yang bukan tenancy grup diakhiri.
            Tenancy::where('tenant_id', $tenant->id)
                ->whereIn('contract_number', $this->contractNumbers($loo))
                ->where('id', '!=', $tenancy->id)
                ->where('status', 'active')
                ->update(['status' => 'ended', 'end_date' => now()]);

            return [$tenancy];
        }

        $tenancies = [];

        foreach ($unitIds as $unitId) {
            $tenancies[] = $this->syncTenancyForUnit($loo, $tenant, $unitId, $acct, $ba, null, $sections);
        }

        // Unit yang tidak lagi dipilih untuk kontrak ini tidak boleh tetap aktif.
        Tenancy::where('tenant_id', $tenant->id)
            ->whereIn('contract_number', $this->contractNumbers($loo))
            ->whereNotIn('unit_id', $unitIds)
            ->where('status', 'active')
            ->update(['status' => 'ended', 'end_date' => now()]);

        return $tenancies;
    }

    private function syncTenancyForUnit(
        Loo $loo,
        Tenant $tenant,
        int $unitId,
        array $acct,
        array $ba,
        ?int $unitGroupId = null,
        array $sections = [],
    ): Tenancy {
        $existing = Tenancy::where('tenant_id', $tenant->id)
            ->where('unit_id', $unitId)
            ->whereNull('end_date')
            ->first();

        $contractNumber = trim((string) ($loo->psmContract?->psm_number ?? '')) ?: $loo->loo_number;

        $indoorArea = is_numeric($acct['area_sqm_loo'] ?? null)
            ? round((float) $acct['area_sqm_loo'], 2)
            : null;
        $outdoorArea = is_numeric($acct['outdoor_area_sqm_loo'] ?? null) && (float) $acct['outdoor_area_sqm_loo'] > 0
            ? round((float) $acct['outdoor_area_sqm_loo'], 2)
            : null;
        $totalArea = $indoorArea !== null
            ? round($indoorArea + ($outdoorArea ?? 0), 2)
            : ($sections['pre_handover']['measured_area_sqm'] ?? null);

        $indoorRent = is_numeric($acct['monthly_rent'] ?? null) ? (float) $acct['monthly_rent'] : null;
        $outdoorRent = $outdoorArea !== null && is_numeric($acct['outdoor_monthly_rent'] ?? null)
            ? (float) $acct['outdoor_monthly_rent']
            : null;
        $combinedRent = ($indoorRent !== null || $outdoorRent !== null)
            ? round(($indoorRent ?? 0) + ($outdoorRent ?? 0), 2)
            : null;

        $indoorSc = is_numeric($acct['service_charge'] ?? null) ? (float) $acct['service_charge'] : null;
        $outdoorSc = $outdoorArea !== null && is_numeric($acct['outdoor_service_charge'] ?? null)
            ? (float) $acct['outdoor_service_charge']
            : null;
        $combinedSc = ($indoorSc !== null || $outdoorSc !== null)
            ? round(($indoorSc ?? 0) + ($outdoorSc ?? 0), 2)
            : null;

        $revSharePct = is_numeric($acct['revenue_sharing_pct'] ?? null) && (float) $acct['revenue_sharing_pct'] > 0
            ? round((float) $acct['revenue_sharing_pct'], 2)
            : null;

        $attributes = [
            'unit_id' => $unitId,
            'unit_group_id' => $unitGroupId,
            'tenant_id' => $tenant->id,
            'contract_number' => $contractNumber,
            'start_date' => $acct['contract_start_date'] ?? now()->toDateString(),
            'end_date' => $acct['contract_end_date'] ?? null,
            'signed_date' => $ba['handover_date'] ?? null,
            'status' => 'active',
            'rent_value' => $combinedRent,
            'service_charge' => $combinedSc,
            'total_area_sqm' => $totalArea,
            'area_sqm_indoor' => $indoorArea,
            'rent_per_sqm_indoor' => $acct['rent_per_sqm'] ?? null,
            'area_sqm_outdoor' => $outdoorArea,
            'rent_per_sqm_outdoor' => $outdoorArea !== null ? ($acct['outdoor_rent_per_sqm'] ?? null) : null,
            'revenue_sharing' => $revSharePct !== null,
            'percentage_rent_rate' => $revSharePct,
            'down_payment_percent' => $acct['fitout_dp_pct'] ?? null,
            'deposit_value' => $this->depositValue($acct),
            'sp_date' => $ba['handover_date'] ?? null,
            'sp_number' => $loo->loo_number,
        ];

        if ($existing) {
            $existing->fill($attributes)->save();
        } else {
            $existing = Tenancy::create($attributes);
        }

        // Aturan bisnis inti: 1 unit hanya boleh punya 1 tenancy aktif.
        Tenancy::where('unit_id', $unitId)
            ->where('id', '!=', $existing->id)
            ->where('status', 'active')
            ->update(['status' => 'ended', 'end_date' => now()]);

        return $existing->fresh();
    }

    /**
     * @return array<int, string>
     */
    private function contractNumbers(Loo $loo): array
    {
        return array_values(array_unique(array_filter([
            $loo->loo_number,
            $loo->psmContract?->psm_number,
        ])));
    }

    /**
     * Unit terpilih dari section tenant; fallback `loos.unit_id` untuk data lama.
     *
     * @return array<int, int>
     */
    private function unitIds(Loo $loo, array $mgmt): array
    {
        $ids = LooSectionService::decodeList($mgmt['unit_ids'] ?? ($mgmt['unit_id'] ?? []));

        if ($ids === [] && $loo->unit_id) {
            $ids = [$loo->unit_id];
        }

        return array_values(array_unique(array_map('intval', $ids)));
    }

    private function sections(Loo $loo): array
    {
        return $loo->sections()
            ->where('is_submitted', true)
            ->get()
            ->mapWithKeys(fn ($s) => [$s->section_key => $s->data ?? []])
            ->all();
    }

    private function firstProductCategory(array $mgmt): ?int
    {
        $ids = collect(LooSectionService::decodeList($mgmt['product_categories'] ?? []))
            ->filter(fn ($v) => is_numeric($v))
            ->map(fn ($v) => (int) $v)
            ->values();

        return $ids->first();
    }

    private function fallbackProductCategory(int $branchId): ?int
    {
        return ProductCategory::query()->orderBy('id')->value('id');
    }

    private function depositValue(array $acct): ?float
    {
        $indoorRent = (float) ($acct['monthly_rent'] ?? 0);
        $outdoorArea = (float) ($acct['outdoor_area_sqm_loo'] ?? 0);
        $outdoorRent = $outdoorArea > 0 ? (float) ($acct['outdoor_monthly_rent'] ?? 0) : 0.0;
        $rent = $indoorRent + $outdoorRent;
        $months = (float) ($acct['security_deposit'] ?? 0);

        return $rent > 0 && $months > 0 ? round($rent * $months, 2) : null;
    }

    private function syncContacts(Tenant $tenant, array $mgmt): void
    {
        $contact = trim(($mgmt['contact_person_name'] ?? '').' '.($mgmt['contact_person_phone'] ?? ''));

        if ($contact !== '' && ! empty($mgmt['contact_person_name'])) {
            $op = $tenant->contacts()->updateOrCreate(
                ['type' => 'operasional'],
                [
                    'name' => $mgmt['contact_person_name'],
                    'phone' => $mgmt['contact_person_phone'] ?? null,
                    'email' => $mgmt['contact_person_email'] ?? null,
                    'position' => 'PIC Operasional',
                ]
            );

            $tenant->forceFill([
                'pic_name' => $tenant->pic_name ?: $op->name,
                'pic_position' => $tenant->pic_position ?: ($op->position ?: 'PIC Operasional'),
                'pic_phone' => $tenant->pic_phone ?: $op->phone,
            ])->saveQuietly();
        }

        $emergency = $mgmt['emergency_contact_name'] ?? null;
        if ($emergency) {
            $tenant->contacts()->updateOrCreate(
                ['type' => 'darurat'],
                [
                    'name' => $emergency,
                    'phone' => $mgmt['emergency_contact_phone'] ?? null,
                    'position' => 'Kontak Darurat',
                ]
            );
        }
    }
}

<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Loo;
use App\Models\ProductCategory;
use App\Models\Tenant;
use App\Models\TenantCategory;
use App\Models\Unit;
use App\Models\UnitGroup;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Schema;
use Illuminate\Support\Facades\Storage;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;
use Tests\TestCase;

class LooTenantSyncTest extends TestCase
{
    use RefreshDatabase;

    private Branch $branch;

    private User $actor;

    private Unit $unit;

    protected function setUp(): void
    {
        parent::setUp();
        app(PermissionRegistrar::class)->forgetCachedPermissions();
        Storage::fake('public');

        $this->branch = Branch::firstOrCreate(['code' => 'TST'], ['name' => 'Cabang Test']);
        $this->unit = Unit::create([
            'branch_id' => $this->branch->id, 'floor' => 'GF',
            'unit_number' => '01', 'unit_code' => 'GF-01', 'is_active' => true,
        ]);

        foreach (['loos.view', 'loos.transition', 'tenants.view', 'tenants.edit', 'tenants.delete', 'loos.fitout_approve', 'loos.accounting_submit'] as $p) {
            Permission::firstOrCreate(['name' => $p, 'guard_name' => 'web']);
        }
        Role::firstOrCreate(['name' => 'tenant_mgmt', 'guard_name' => 'web'])
            ->syncPermissions(['loos.view', 'loos.transition', 'tenants.view', 'tenants.edit', 'tenants.delete', 'loos.fitout_approve', 'loos.accounting_submit']);

        $this->actor = User::create([
            'name' => 'Aktor', 'email' => 'aktor-'.uniqid().'@t.id',
            'employee_number' => 'A-'.uniqid(),
            'branch_id' => $this->branch->id, 'password' => bcrypt('x'),
        ]);
        $this->actor->assignRole('tenant_mgmt');
    }

    /**
     * LOO siap approve: semua fase pipeline sudah disubmit, tinggal tunggu
     * Deputy GM. Section `pre_fitout`/`ba_handover` masih diisi karena
     * TenantSyncService membacanya untuk data PIC & tanggal.
     */
    private function makeLoo(string $status = 'setelah_fitout'): Loo
    {
        $loo = Loo::create([
            'loo_number' => Loo::generateLooNumber('TST', now()->year),
            'branch_id' => $this->branch->id,
            'marketing_id' => $this->actor->id,
            'tenant_category_id' => TenantCategory::firstOrCreate(['name' => 'Tenant'])->id,
            'unit_id' => $this->unit->id,
            'prospective_tenant_name' => 'Kopi Senja',
            'status' => $status,
            'current_stage' => Loo::getStageFromStatus($status),
        ]);

        $this->fillSection($loo, 'legalitas', [
            'entity_name' => 'PT Senja Abadi',
            'entity_type' => 'PT',
            'npwp' => 'loos/1/sections/npwp.pdf',
            'nib' => 'loos/1/sections/nib.pdf',
            'akta_pendirian' => 'loos/1/sections/akta-pendirian.pdf',
            'tgl_akta_pendirian' => '2020-01-10',
            'sk_pendirian' => 'loos/1/sections/sk.pdf',
            'tgl_sk_pendirian' => '2020-01-15',
            'akta_perubahan_terakhir' => 'loos/1/sections/akta-perubahan.pdf',
            'sk_akta_perubahan' => 'loos/1/sections/sk-perubahan.pdf',
            'tgl_sk_akta_perubahan' => '2024-03-20',
            'surat_kuasa' => 'loos/1/sections/surat-kuasa.pdf',
            'ktp' => 'loos/1/sections/ktp.pdf',
            'ktp_badan_hukum' => 'loos/1/sections/ktp-badan-hukum.pdf',
            'pic_legal_name' => 'Sinta Legal',
            'pic_legal_phone' => '0812-0000-0001',
            'pic_legal_email' => 'legal@sENJA.test',
        ]);

        $this->fillSection($loo, 'biaya_termin', [
            'monthly_rent' => 45000000,
            'service_charge' => 5500000,
            'security_deposit' => 3,
            'fitout_dp_pct' => 30,
            'area_sqm_loo' => 120,
            'rent_per_sqm' => 375000,
            'contract_start_date' => '2026-10-01',
            'contract_end_date' => '2029-09-30',
        ]);

        $this->fillSection($loo, 'manajemen_tenant', [
            'brand_name' => 'Kopi Senja',
            'trade_name' => 'Senja Coffee',
            'tenant_category_id' => TenantCategory::firstOrCreate(['name' => 'Tenant'])->id,
            'product_categories' => [ProductCategory::firstOrCreate(['name' => 'F&B'])->id],
            'unit_ids' => [$this->unit->id],
            'contact_person_name' => 'Budi Customer',
            'contact_person_phone' => '0812-0000-0002',
            'contact_person_email' => 'budi@sENJA.test',
            'emergency_contact_name' => 'Dina Darurat',
            'emergency_contact_phone' => '0812-0000-0003',
        ]);

        $this->fillSection($loo, 'pre_fitout', [
            'contractor_pic_name' => 'Kontraktor Budi',
            'contractor_pic_phone' => '0812-0000-0004',
            'design_drawing_path' => null,
        ]);

        $this->fillSection($loo, 'ba_handover', [
            'handover_date' => '2026-09-28',
        ]);

        $this->fillSection($loo, 'pre_handover', [
            'ba_pengukuran_ulang_path' => 'loos/'.$loo->id.'/sections/pengukuran.pdf',
        ]);

        $this->fillSection($loo, 'fitout_checklist_pre', [
            'checklist' => [],
        ]);

        $this->fillSection($loo, 'fitout_checklist_post', [
            'checklist' => [],
        ]);

        return $loo;
    }

    private function fillSection(Loo $loo, string $key, array $data): void
    {
        $loo->sections()->create([
            'section_key' => $key,
            'section_label' => $key,
            'data' => $data,
            'is_submitted' => true,
            'submitted_at' => now(),
            'filled_by' => $this->actor->id,
            'filled_at' => now(),
        ]);
    }

    /** Selesaikan LOO: approve Deputy GM — satu-satunya pemicu `completed`. */
    private function complete(Loo $loo): void
    {
        $this->actingAs($this->actor)
            ->post("/loos/{$loo->id}/fitout/approve")
            ->assertRedirect();
    }

    public function test_completed_loo_creates_tenant_and_tenancy(): void
    {
        $loo = $this->makeLoo();
        $this->complete($loo);

        $tenant = Tenant::where('loo_id', $loo->id)->first();
        $this->assertNotNull($tenant, 'Tenant harus dibuat saat LOO completed');

        $this->assertSame('Kopi Senja', $tenant->name);
        $this->assertSame('PT Senja Abadi', $tenant->legal_entity_name);
        $this->assertSame('loos/1/sections/npwp.pdf', $tenant->npwp_file_path);
        $this->assertSame('loos/1/sections/nib.pdf', $tenant->nib_file_path);
        $this->assertSame('loos/1/sections/akta-pendirian.pdf', $tenant->akta_pendirian_file_path);
        $this->assertSame('2020-01-10', $tenant->akta_pendirian_date?->toDateString());
        $this->assertSame('loos/1/sections/sk.pdf', $tenant->akta_file_path);
        $this->assertSame('loos/1/sections/akta-perubahan.pdf', $tenant->akta_perubahan_file_path);
        $this->assertSame('loos/1/sections/sk-perubahan.pdf', $tenant->sk_akta_perubahan_file_path);
        $this->assertSame('2024-03-20', $tenant->sk_akta_perubahan_date?->toDateString());
        $this->assertSame('loos/1/sections/surat-kuasa.pdf', $tenant->power_of_attorney_file_path);
        $this->assertSame('loos/1/sections/ktp.pdf', $tenant->ktp_file_path);
        $this->assertSame('loos/1/sections/ktp-badan-hukum.pdf', $tenant->ktp_badan_hukum_file_path);
        $this->assertSame('Sinta Legal', $tenant->legal_pic_name);
        $this->assertSame('Kontraktor Budi', $tenant->fitout_pic_name);
        $this->assertSame('GF', $tenant->floor_map);
        $this->assertSame('GF-01', $tenant->location_map);
        $this->assertSame('Senja Coffee', $tenant->trade_name);
        $this->assertSame($this->branch->id, $tenant->branch_id);
        $this->assertTrue($tenant->is_active);

        $tenancy = $tenant->tenancies()->first();
        $this->assertNotNull($tenancy, 'Tenancy harus dibuat dari unit LOO');
        $this->assertSame($this->unit->id, $tenancy->unit_id);
        $this->assertSame('active', $tenancy->status);
        $this->assertSame('2026-10-01', $tenancy->start_date->toDateString());
        $this->assertSame('2029-09-30', $tenancy->end_date->toDateString());
        $this->assertEquals(45000000, $tenancy->rent_value);
        $this->assertEquals(5500000, $tenancy->service_charge);
        $this->assertEquals(120, $tenancy->total_area_sqm);
        $this->assertEquals(30, $tenancy->down_payment_percent);
        // deposit = 3 bulan x 45 juta
        $this->assertEquals(135000000, $tenancy->deposit_value);
    }

    public function test_completed_loo_tidak_buat_akun_portal(): void
    {
        $loo = $this->makeLoo();
        $this->complete($loo);

        $tenant = Tenant::where('loo_id', $loo->id)->first();
        $this->assertNotNull($tenant, 'Tenant tetap dibuat saat LOO completed');
        $this->assertFalse(Schema::hasTable('tenant_users'), 'Tabel akun portal harus sudah dihapus');
    }

    public function test_completed_loo_creates_contacts(): void
    {
        $loo = $this->makeLoo();
        $this->complete($loo);

        $tenant = Tenant::where('loo_id', $loo->id)->first();
        $types = $tenant->contacts()->pluck('type')->all();

        $this->assertContains('operasional', $types);
        $this->assertContains('darurat', $types);
    }

    public function test_sync_is_idempotent(): void
    {
        $loo = $this->makeLoo();
        $this->complete($loo);

        // Percobaan approve kedua: LOO sudah completed → ditolak, tidak menggandakan.
        $this->actingAs($this->actor)
            ->post("/loos/{$loo->id}/fitout/approve")
            ->assertStatus(422);

        $this->assertSame(1, Tenant::where('loo_id', $loo->id)->count());
        $this->assertSame(1, Tenant::where('loo_id', $loo->id)->first()->tenancies()->count());
    }

    public function test_sync_ends_previous_tenancy_on_same_unit(): void
    {
        $previous = Tenant::create([
            'name' => 'Tenant Lama', 'branch_id' => $this->branch->id,
            'tenant_category_id' => TenantCategory::firstOrCreate(['name' => 'Tenant'])->id,
            'product_category_id' => ProductCategory::firstOrCreate(['name' => 'F&B'])->id,
            'is_active' => true,
        ]);
        $old = $previous->tenancies()->create([
            'unit_id' => $this->unit->id,
            'status' => 'active',
            'start_date' => '2020-01-01',
        ]);

        $loo = $this->makeLoo();
        $this->complete($loo);

        $old->refresh();
        $this->assertSame('ended', $old->status);
    }

    public function test_sync_skipped_when_loo_not_completed(): void
    {
        // Sudah di fase setelah fitout tapi belum di-approve GM → belum completed.
        $loo = $this->makeLoo();

        $this->assertNotSame('completed', $loo->fresh()->status);
        $this->assertDatabaseCount('tenants', 0);
    }

    public function test_sync_without_unit_skips_tenancy(): void
    {
        $loo = $this->makeLoo();
        $loo->update(['unit_id' => null]);

        $section = $loo->sections()->where('section_key', 'manajemen_tenant')->first();
        $section->update(['data' => array_diff_key($section->data, ['unit_id' => true, 'unit_ids' => true])]);

        $this->complete($loo);

        $tenant = Tenant::where('loo_id', $loo->id)->first();
        $this->assertNotNull($tenant, 'Tenant tetap dibuat walau unit belum ada');
        $this->assertSame(0, $tenant->tenancies()->count());
    }

    public function test_completed_loo_creates_tenancy_for_each_selected_unit(): void
    {
        $second = Unit::create([
            'branch_id' => $this->branch->id, 'floor' => 'GF',
            'unit_number' => '02', 'unit_code' => 'GF-02', 'is_active' => true,
        ]);

        $loo = $this->makeLoo();
        $section = $loo->sections()->where('section_key', 'manajemen_tenant')->first();
        $section->update(['data' => [...$section->data, 'unit_ids' => [$this->unit->id, $second->id]]]);

        $this->complete($loo);

        $tenant = Tenant::where('loo_id', $loo->id)->first();
        $this->assertSame(
            [$this->unit->id, $second->id],
            $tenant->tenancies()->orderBy('unit_id')->pluck('unit_id')->all()
        );
        $this->assertSame(2, $tenant->tenancies()->where('status', 'active')->count());
        $this->assertSame('GF-01, GF-02', $tenant->location_map);
    }

    public function test_completed_loo_with_unit_group_creates_one_tenancy(): void
    {
        $second = Unit::create([
            'branch_id' => $this->branch->id, 'floor' => 'GF',
            'unit_number' => '02', 'unit_code' => 'GF-02', 'is_active' => true,
        ]);

        $group = UnitGroup::create([
            'branch_id' => $this->branch->id,
            'name' => 'Area Kopi Senja',
        ]);
        $group->units()->sync([
            $this->unit->id => ['is_primary' => true],
            $second->id => ['is_primary' => false],
        ]);

        $loo = $this->makeLoo();
        $section = $loo->sections()->where('section_key', 'manajemen_tenant')->first();
        $section->update(['data' => [
            ...$section->data,
            'unit_group_id' => $group->id,
            'unit_ids' => [$this->unit->id, $second->id],
        ]]);

        $this->complete($loo);

        $tenant = Tenant::where('loo_id', $loo->id)->first();
        $this->assertNotNull($tenant);

        $tenancies = $tenant->tenancies()->get();
        $this->assertCount(1, $tenancies, 'Area gabungan = satu tenancy untuk satu kontrak');
        $this->assertSame($group->id, $tenancies->first()->unit_group_id);
        $this->assertSame($this->unit->id, $tenancies->first()->unit_id, 'unit_id memakai unit primary grup');
        $this->assertSame(1, $tenant->tenancies()->where('status', 'active')->count());
    }

    public function test_sync_ends_previous_tenancy_on_each_selected_unit(): void
    {
        $second = Unit::create([
            'branch_id' => $this->branch->id, 'floor' => 'GF',
            'unit_number' => '02', 'unit_code' => 'GF-02', 'is_active' => true,
        ]);

        $previous = Tenant::create([
            'name' => 'Tenant Lama', 'branch_id' => $this->branch->id,
            'tenant_category_id' => TenantCategory::firstOrCreate(['name' => 'Tenant'])->id,
            'product_category_id' => ProductCategory::firstOrCreate(['name' => 'F&B'])->id,
            'is_active' => true,
        ]);
        $oldFirst = $previous->tenancies()->create([
            'unit_id' => $this->unit->id, 'status' => 'active', 'start_date' => '2020-01-01',
        ]);
        $oldSecond = $previous->tenancies()->create([
            'unit_id' => $second->id, 'status' => 'active', 'start_date' => '2020-01-01',
        ]);

        $loo = $this->makeLoo();
        $section = $loo->sections()->where('section_key', 'manajemen_tenant')->first();
        $section->update(['data' => [...$section->data, 'unit_ids' => [$this->unit->id, $second->id]]]);

        $this->complete($loo);

        $this->assertSame('ended', $oldFirst->fresh()->status);
        $this->assertSame('ended', $oldSecond->fresh()->status);
    }

    public function test_loo_backed_tenant_only_allows_pic_edit(): void
    {
        $loo = $this->makeLoo();
        $this->complete($loo);

        $tenant = Tenant::where('loo_id', $loo->id)->first();
        $this->assertTrue($tenant->isLooBacked());

        // Coba ubah field non-PIC + PIC sekaligus. Field non-PIC harus diabaikan.
        $this->actingAs($this->actor)->put("/tenants/{$tenant->id}", [
            'name' => 'NAMA BARU HARUS DIABAIKAN',
            'legal_entity_name' => 'PT BARU HARUS DIABAIKAN',
            'npwp_number' => '99.999.999.9-999.999',
            'pic_name' => 'PIC Baru',
            'pic_phone' => '0899',
            'company_phone' => '0898',
        ])->assertRedirect();

        $tenant->refresh();
        $this->assertSame('Kopi Senja', $tenant->name, 'nama tidak boleh diubah');
        $this->assertSame('PT Senja Abadi', $tenant->legal_entity_name, 'legal entity tidak boleh diubah');
        $this->assertSame('loos/1/sections/npwp.pdf', $tenant->npwp_file_path, 'file npwp tidak boleh diubah');
        $this->assertSame('PIC Baru', $tenant->pic_name, 'PIC boleh diubah');
        $this->assertSame('0899', $tenant->pic_phone);
        $this->assertSame('0898', $tenant->company_phone);
    }

    public function test_legacy_tenant_allows_full_edit(): void
    {
        $legacy = Tenant::create([
            'name' => 'Legacy', 'branch_id' => $this->branch->id,
            'tenant_category_id' => TenantCategory::firstOrCreate(['name' => 'Tenant'])->id,
            'product_category_id' => ProductCategory::firstOrCreate(['name' => 'F&B'])->id,
            'is_active' => true,
        ]);

        $this->assertFalse($legacy->isLooBacked());

        $this->actingAs($this->actor)->put("/tenants/{$legacy->id}", [
            'name' => 'Legacy Baru',
            'legal_entity_name' => 'PT Legacy',
            'tenant_category_id' => $legacy->tenant_category_id,
            'product_category_id' => $legacy->product_category_id,
            'branch_id' => $this->branch->id,
        ])->assertRedirect();

        $legacy->refresh();
        $this->assertSame('Legacy Baru', $legacy->name);
        $this->assertSame('PT Legacy', $legacy->legal_entity_name);
    }

    public function test_loo_backed_tenant_cannot_be_deleted(): void
    {
        $loo = $this->makeLoo();
        $this->complete($loo);

        $tenant = Tenant::where('loo_id', $loo->id)->first();

        $this->actingAs($this->actor)
            ->delete("/tenants/{$tenant->id}")
            ->assertRedirect()
            ->assertSessionHasErrors('tenant');

        $this->assertDatabaseHas('tenants', ['id' => $tenant->id]);
    }

    public function test_sync_only_reads_submitted_sections(): void
    {
        $loo = $this->makeLoo();
        // `pre_fitout` tidak ikut pipeline, jadi LOO tetap bisa completed.
        // Tapi karena belum disubmit, TenantSyncService harus mengabaikannya.
        $loo->sections()->where('section_key', 'pre_fitout')->update(['is_submitted' => false]);

        $this->complete($loo);

        $tenant = Tenant::where('loo_id', $loo->id)->first();
        $this->assertNull($tenant->fitout_pic_name, 'section belum submit tidak boleh ikut tersinkron');
        $this->assertSame('Kopi Senja', $tenant->name, 'section submit tetap ikut tersinkron');
    }

    public function test_completed_loo_for_existing_tenant_reuses_tenant_without_duplication(): void
    {
        $cat = TenantCategory::firstOrCreate(['name' => 'Tenant']);
        $pc = ProductCategory::firstOrCreate(['name' => 'F&B']);
        $existing = Tenant::create([
            'name' => 'Tenant Lama',
            'legal_entity_name' => 'PT Lama Abadi',
            'branch_id' => $this->branch->id,
            'tenant_category_id' => $cat->id,
            'product_category_id' => $pc->id,
            'is_active' => true,
        ]);

        $unit2 = Unit::create([
            'branch_id' => $this->branch->id, 'floor' => 'GF',
            'unit_number' => '02', 'unit_code' => 'GF-02', 'is_active' => true,
        ]);

        $loo = Loo::create([
            'loo_number' => Loo::generateLooNumber('TST', now()->year),
            'branch_id' => $this->branch->id,
            'marketing_id' => $this->actor->id,
            'tenant_id' => $existing->id,
            'tenant_category_id' => $cat->id,
            'unit_id' => $unit2->id,
            'prospective_tenant_name' => 'Tenant Lama Ekspansi',
            'status' => 'setelah_fitout',
            'current_stage' => 'fitout',
        ]);

        $this->fillSection($loo, 'legalitas', []);
        $this->fillSection($loo, 'biaya_termin', [
            'monthly_rent' => 25000000,
            'contract_start_date' => '2026-11-15',
            'contract_end_date' => '2029-11-14',
        ]);
        $this->fillSection($loo, 'manajemen_tenant', [
            'brand_name' => 'Tenant Lama',
            'unit_ids' => [$unit2->id],
        ]);
        $this->fillSection($loo, 'pre_handover', []);
        $this->fillSection($loo, 'fitout_checklist_pre', ['checklist' => []]);
        $this->fillSection($loo, 'fitout_checklist_post', [
            'checklist' => ['footer' => ['date' => '2026-11-10']],
        ]);

        $this->complete($loo);

        $this->assertSame(1, Tenant::count());
        $existing->refresh();
        $this->assertNull($existing->loo_id);
        $this->assertSame('PT Lama Abadi', $existing->legal_entity_name);

        $tenancy = $existing->tenancies()->where('unit_id', $unit2->id)->first();
        $this->assertNotNull($tenancy);
        $this->assertSame('active', $tenancy->status);
        $this->assertSame('2026-11-10', $tenancy->signed_date?->toDateString());
    }

    public function test_adjusted_area_and_rent_are_synced_to_tenancy_on_completion(): void
    {
        $loo = $this->makeLoo();
        $loo->sections()->where('section_key', 'ba_handover')->delete();
        $acct = User::create([
            'name' => 'Accounting Sync',
            'email' => 'acct-sync@t.id',
            'employee_number' => 'A-99',
            'branch_id' => $this->branch->id,
            'password' => bcrypt('x'),
        ]);

        // Simulasikan hasil pengukuran ulang 135 m2 dan penyesuaian harga Accounting.
        $loo->sections()->where('section_key', 'pre_handover')->update([
            'data' => [
                'measured_area_sqm' => 135,
                'handover_signed_date' => '2026-10-05',
            ],
        ]);

        app(\App\Services\LooStateService::class)->confirmPriceAdjustment($loo, [
            'monthly_rent' => 50625000,
            'service_charge' => 6000000,
            'security_deposit' => 3,
            'fitout_dp_pct' => 30,
            'rent_per_sqm' => 375000,
            'contract_start_date' => '2026-10-01',
            'contract_end_date' => '2029-09-30',
        ], $acct, 'Penyesuaian ke 135 m2');

        $this->complete($loo->fresh());

        $tenancy = \App\Models\Tenancy::where('contract_number', $loo->loo_number)->firstOrFail();
        $this->assertSame(135.0, (float) $tenancy->total_area_sqm);
        $this->assertSame(50625000.0, (float) $tenancy->rent_value);
        $this->assertSame('2026-10-05', $tenancy->signed_date?->toDateString());
    }

    public function test_indoor_outdoor_accounting_and_anchor_revenue_sharing_sync_and_progress(): void
    {
        $loo = $this->makeLoo();
        $loo->sections()->where('section_key', 'biaya_termin')->firstOrFail()->update([
            'data' => [
                'area_sqm_loo' => 100,
                'rent_per_sqm' => 300000,
                'monthly_rent' => 30000000,
                'service_charge' => 5000000,
                'promotion_fund' => 1000000,
                'outdoor_area_sqm_loo' => 25,
                'outdoor_rent_per_sqm' => 120000,
                'outdoor_monthly_rent' => 3000000,
                'outdoor_service_charge' => 500000,
                'outdoor_promotion_fund' => 200000,
                'security_deposit' => 3,
                'fitout_dp_pct' => 25,
                'fitout_dp_amount' => 8250000,
                'revenue_sharing_pct' => 6.5,
                'contract_start_date' => '2026-11-01',
                'contract_end_date' => '2029-10-31',
            ],
        ]);
        $loo->unsetRelation('sections');

        // Initial area menggabungkan indoor + outdoor
        $progressService = app(\App\Services\LooProgressService::class);
        $this->assertSame(125.0, $progressService->initialAreaSqm($loo));

        $this->complete($loo->fresh());

        // Pastikan hasil sync masuk lengkap ke tenancy
        $tenancy = \App\Models\Tenancy::where('contract_number', $loo->loo_number)->firstOrFail();
        $this->assertSame(125.0, (float) $tenancy->total_area_sqm);
        $this->assertSame(100.0, (float) $tenancy->area_sqm_indoor);
        $this->assertSame(300000.0, (float) $tenancy->rent_per_sqm_indoor);
        $this->assertSame(25.0, (float) $tenancy->area_sqm_outdoor);
        $this->assertSame(120000.0, (float) $tenancy->rent_per_sqm_outdoor);
        $this->assertSame(33000000.0, (float) $tenancy->rent_value);
        $this->assertSame(5500000.0, (float) $tenancy->service_charge);
        $this->assertSame(99000000.0, (float) $tenancy->deposit_value);
        $this->assertTrue((bool) $tenancy->revenue_sharing);
        $this->assertSame(6.5, (float) $tenancy->percentage_rent_rate);

        // Pastikan field optional outdoor/revenue tidak dianggap "kosong" pada LOO reguler tanpa outdoor
        $regularLoo = $this->makeLoo();
        $progress = $progressService->progress($regularLoo);
        $acctProgress = collect($progress['phases'][0]['sections'])->firstWhere('key', 'biaya_termin');
        $this->assertNotContains('Luas per LOO Outdoor (m²)', $acctProgress['missing']);
        $this->assertNotContains('Revenue Sharing (%)', $acctProgress['missing']);
    }

    public function test_completed_loo_mensinkronkan_pic_operasional_jam_operasional_dan_kategori_bisnis(): void
    {
        $loo = $this->makeLoo();

        $legalSection = $loo->sections()->where('section_key', 'legalitas')->firstOrFail();
        $legalSection->update([
            'data' => [
                ...($legalSection->data ?? []),
                'tgl_akta_terakhir' => '2024-03-15',
                'legal_notes' => 'Akta lengkap disetujui',
            ],
        ]);

        $mgmtSection = $loo->sections()->where('section_key', 'manajemen_tenant')->firstOrFail();
        $mgmtSection->update([
            'data' => [
                ...($mgmtSection->data ?? []),
                'business_category' => 'Specialty Coffee',
                'opening_target_date' => '2026-10-15',
                'operating_hours_start' => '08:00',
                'operating_hours_end' => '22:00',
                'contact_person_name' => 'Rina Operasional',
                'contact_person_phone' => '0813555666',
            ],
        ]);

        $this->complete($loo->fresh());

        $tenant = Tenant::where('loo_id', $loo->id)->firstOrFail();
        $this->assertSame('Rina Operasional', $tenant->pic_name);
        $this->assertSame('0813555666', $tenant->pic_phone);
        $this->assertSame('Specialty Coffee', $tenant->business_category);
        $this->assertSame('2026-10-15', $tenant->opening_target_date?->toDateString());
        $this->assertSame('08:00', $tenant->operating_hours_start);
        $this->assertSame('22:00', $tenant->operating_hours_end);
        $this->assertSame('2024-03-15', $tenant->akta_perubahan_date?->toDateString());
        $this->assertSame('Akta lengkap disetujui', $tenant->legal_notes);
    }
}
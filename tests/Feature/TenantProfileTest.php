<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\ChecklistItem;
use App\Models\ChecklistSection;
use App\Models\ChecklistTemplate;
use App\Models\Inspection;
use App\Models\InspectionAnswer;
use App\Models\InspectionSession;
use App\Models\Loo;
use App\Models\LooSection;
use App\Models\ProductCategory;
use App\Models\PsmAddendum;
use App\Models\PsmContract;
use App\Models\Tenancy;
use App\Models\Tenant;
use App\Models\TenantCategory;
use App\Models\Unit;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class TenantProfileTest extends TestCase
{
    use RefreshDatabase;

    public function test_index_memuat_capa_terbuka_dan_filter_status_has_open_capa(): void
    {
        $this->seed(PermissionSeeder::class);

        $branch = Branch::create(['name' => 'Cabang Test', 'code' => 'TST']);
        $tc = TenantCategory::create(['name' => 'Ritel']);
        $pc = ProductCategory::create(['name' => 'F&B']);

        $tenantWithCapa = Tenant::create([
            'name' => 'Tenant Temuan',
            'branch_id' => $branch->id,
            'tenant_category_id' => $tc->id,
            'product_category_id' => $pc->id,
            'is_active' => true,
        ]);
        $tenantClean = Tenant::create([
            'name' => 'Tenant Bersih',
            'branch_id' => $branch->id,
            'tenant_category_id' => $tc->id,
            'product_category_id' => $pc->id,
            'is_active' => true,
        ]);

        $template = ChecklistTemplate::create(['name' => 'Std F&B', 'is_active' => true]);
        $template->productCategories()->attach($pc->id);
        $section = ChecklistSection::create(['checklist_template_id' => $template->id, 'name' => 'Safety', 'order' => 1]);
        $itemNeg = ChecklistItem::create([
            'checklist_section_id' => $section->id,
            'label' => 'APAR',
            'type' => 'binary_choice',
            'option_positive' => 'Ada',
            'option_negative' => 'Tidak Ada',
            'photo_required_on_negative' => false,
            'order' => 1,
        ]);

        $staff = User::create([
            'name' => 'Staff Uji',
            'email' => 'staff@test.id',
            'employee_number' => 'STF-1',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $staff->assignRole('tenancy_staff');

        $session = InspectionSession::create([
            'branch_id' => $branch->id,
            'user_id' => $staff->id,
            'started_at' => now(),
            'status' => 'in_progress',
        ]);
        $inspection = Inspection::create([
            'inspection_session_id' => $session->id,
            'tenant_id' => $tenantWithCapa->id,
            'checklist_template_id' => $template->id,
            'checklist_snapshot' => $template->toSnapshotArray($tenantWithCapa),
            'status' => 'draft',
        ]);
        InspectionAnswer::create([
            'inspection_id' => $inspection->id,
            'checklist_item_id' => $itemNeg->id,
            'value' => 'Tidak Ada',
            'note' => 'APAR kosong',
        ]);
        $this->actingAs($staff)->post("/inspections/{$inspection->id}/complete")->assertRedirect();

        $res = $this->actingAs($staff)->get('/tenant-profiles')->assertOk();
        $props = $res->viewData('page')['props'];

        $this->assertSame(1, $props['summary']['tenants_with_open_capa']);
        $this->assertSame(0, $props['summary']['tenants_with_pending_permits']);

        $rows = collect($props['tenants']['data'])->keyBy('id');
        $this->assertSame(1, $rows[$tenantWithCapa->id]['open_findings_count']);
        $this->assertSame(0, $rows[$tenantClean->id]['open_findings_count']);

        $filtered = $this->actingAs($staff)
            ->get('/tenant-profiles?status=has_open_capa')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('TenantProfiles/Index')
                ->has('tenants.data', 1)
                ->where('tenants.data.0.id', $tenantWithCapa->id)
            );
    }

    public function test_detail_gating_komersial_mengikuti_izin_tenancies_view(): void
    {
        $this->seed(PermissionSeeder::class);

        $branch = Branch::create(['name' => 'Cabang Utama', 'code' => 'UTM']);
        $tc = TenantCategory::create(['name' => 'Anchor']);
        $pc = ProductCategory::create(['name' => 'Fashion']);
        $unit = Unit::create([
            'branch_id' => $branch->id,
            'floor' => '1',
            'unit_number' => '101',
            'unit_code' => '1-101',
            'size' => 120,
            'is_active' => true,
        ]);

        $tenant = Tenant::create([
            'name' => 'Brand Store',
            'branch_id' => $branch->id,
            'tenant_category_id' => $tc->id,
            'product_category_id' => $pc->id,
            'nib' => '1234567890123',
            'pic_name' => 'Budi Santoso',
            'pic_position' => 'Store Manager',
            'pic_phone' => '081234567890',
            'is_active' => true,
        ]);

        Tenancy::create([
            'unit_id' => $unit->id,
            'tenant_id' => $tenant->id,
            'status' => 'active',
            'start_date' => now()->subMonths(2)->toDateString(),
            'end_date' => now()->addMonths(10)->toDateString(),
            'contract_number' => 'KTR-001',
            'contract_document_path' => 'contracts/ktr-001.pdf',
            'rent_value' => 25000000,
            'rent_period' => 'bulan',
            'service_charge' => 1500000,
            'deposit_value' => 50000000,
            'payment_term' => 'Bulanan',
        ]);

        $manager = User::create([
            'name' => 'Manager User',
            'email' => 'manager@test.id',
            'employee_number' => 'MGR-1',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $manager->assignRole('manager');

        $tenancyStaff = User::create([
            'name' => 'Tenancy User',
            'email' => 'tenancy@test.id',
            'employee_number' => 'TEN-1',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $tenancyStaff->assignRole('tenancy_staff');

        $marketing = User::create([
            'name' => 'Marketing User',
            'email' => 'mkt@test.id',
            'employee_number' => 'MKT-1',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $marketing->assignRole('marketing');

        $this->actingAs($manager)
            ->get("/tenant-profiles/{$tenant->id}/detail")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('TenantProfiles/Show')
                ->where('canViewCommercial', true)
                ->where('canManageTenancies', true)
                ->where('tenant.nib', '1234567890123')
                ->where('tenant.pic_name', 'Budi Santoso')
                ->where('tenancies.0.contract_document_path', 'contracts/ktr-001.pdf')
                ->where('tenancies.0.rent_value', fn ($v) => (float) $v === 25000000.0)
            );

        foreach ([$tenancyStaff, $marketing] as $restrictedUser) {
            $this->actingAs($restrictedUser)
                ->get("/tenant-profiles/{$tenant->id}/detail")
                ->assertOk()
                ->assertInertia(fn (Assert $page) => $page
                    ->component('TenantProfiles/Show')
                    ->where('canViewCommercial', false)
                    ->where('canManageTenancies', false)
                    ->where('tenant.nib', '1234567890123')
                    ->where('tenancies.0.unit.unit_code', '1-101')
                    ->where('tenancies.0.rent_value', null)
                    ->where('tenancies.0.service_charge', null)
                    ->where('tenancies.0.deposit_value', null)
                    ->where('tenancies.0.contract_document_path', null)
                );
        }
    }

    public function test_tenants_index_redirects_to_tenant_profiles_with_query(): void
    {
        $this->seed(PermissionSeeder::class);

        $branch = Branch::create(['name' => 'Cabang Redirect', 'code' => 'RDR']);
        $staff = User::create([
            'name' => 'Staff Redirect',
            'email' => 'redirect@test.id',
            'employee_number' => 'RDR-1',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $staff->assignRole('tenancy_staff');

        $this->actingAs($staff)
            ->get('/tenants?search=Kopi&status=active')
            ->assertRedirect('/tenant-profiles?search=Kopi&status=active');
    }

    public function test_detail_menampilkan_sumber_loo_psm_dan_gate_berkas_legalitas(): void
    {
        Storage::fake('public');
        Storage::fake('local');
        $this->seed(PermissionSeeder::class);

        $branch = Branch::create(['name' => 'Cabang Legal', 'code' => 'LGL']);
        $tc = TenantCategory::create(['name' => 'Tenant']);
        $pc = ProductCategory::create(['name' => 'F&B']);

        $legalUser = User::create([
            'name' => 'Legal Officer',
            'email' => 'legal-prof@test.id',
            'employee_number' => 'LGL-1',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $legalRole = Role::firstOrCreate(['name' => 'legal_profile_test', 'guard_name' => 'web']);
        $legalRole->syncPermissions(['tenants.view', 'tenants.edit', 'loos.view', 'loos.legal_edit', 'psm.view']);
        $legalUser->assignRole($legalRole);

        $tenancyViewer = User::create([
            'name' => 'Tenancy Staff',
            'email' => 'tenancy-prof@test.id',
            'employee_number' => 'TEN-1',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $tenancyViewer->assignRole('tenancy_staff');

        $opsUser = User::create([
            'name' => 'Ops Viewer',
            'email' => 'ops-prof@test.id',
            'employee_number' => 'OPS-1',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $opsRole = Role::firstOrCreate(['name' => 'ops_profile_test', 'guard_name' => 'web']);
        $opsRole->syncPermissions(['tenants.view', 'tenants.edit']);
        $opsUser->assignRole($opsRole);

        $loo = Loo::create([
            'loo_number' => 'LOO/LGL/2026/001',
            'branch_id' => $branch->id,
            'marketing_id' => $legalUser->id,
            'tenant_category_id' => $tc->id,
            'prospective_tenant_name' => 'Kopi LOO',
            'status' => 'completed',
            'current_stage' => 'completed',
            'completed_at' => now(),
        ]);

        Storage::disk('public')->put("loos/{$loo->id}/sections/npwp.pdf", '%PDF-1.4 npwp');
        Storage::disk('public')->put("loos/{$loo->id}/sections/akta-pendirian.pdf", '%PDF-1.4 akta pendirian');
        Storage::disk('public')->put("loos/{$loo->id}/sections/sk.pdf", '%PDF-1.4 sk');
        Storage::disk('public')->put("loos/{$loo->id}/sections/sk-perubahan.pdf", '%PDF-1.4 sk perubahan');

        LooSection::create([
            'loo_id' => $loo->id,
            'section_key' => 'legalitas',
            'section_label' => 'Legalitas',
            'data' => [
                'entity_name' => 'PT Kopi LOO',
                'entity_type' => 'PT',
                'npwp' => "loos/{$loo->id}/sections/npwp.pdf",
                'tgl_akta_pendirian' => '2022-05-01',
                'akta_pendirian' => "loos/{$loo->id}/sections/akta-pendirian.pdf",
                'tgl_sk_pendirian' => '2022-05-10',
                'sk_pendirian' => "loos/{$loo->id}/sections/sk.pdf",
                'tgl_sk_akta_perubahan' => '2024-06-15',
                'sk_akta_perubahan' => "loos/{$loo->id}/sections/sk-perubahan.pdf",
            ],
            'is_submitted' => true,
            'submitted_at' => now(),
        ]);

        $tenant = Tenant::create([
            'loo_id' => $loo->id,
            'name' => 'Kopi LOO',
            'legal_entity_name' => 'PT Kopi LOO',
            'entity_type' => 'PT',
            'branch_id' => $branch->id,
            'tenant_category_id' => $tc->id,
            'product_category_id' => $pc->id,
            'is_active' => true,
        ]);

        PsmContract::create([
            'branch_id' => $branch->id,
            'loo_id' => $loo->id,
            'tenant_id' => $tenant->id,
            'psm_number' => 'PSM/LGL/2026/001',
            'status' => 'signed',
            'signed_date' => '2026-03-01',
            'created_by' => $legalUser->id,
        ]);

        // Role dengan izin legalitas + PSM melihat sumber LOO, PSM, dan seluruh 9 slot berkas legal
        $this->actingAs($legalUser)
            ->get("/tenant-profiles/{$tenant->id}/detail")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('TenantProfiles/Show')
                ->where('tenant.is_loo_backed', true)
                ->where('canEdit', true)
                ->where('canDelete', false)
                ->where('looSource.loo_number', 'LOO/LGL/2026/001')
                ->where('canViewPsm', true)
                ->has('psmContracts', 1)
                ->where('psmContracts.0.psm_number', 'PSM/LGL/2026/001')
                ->where('canViewLegalDocs', true)
                ->where('isRestrictedLegalView', false)
                ->has('legalDocs', 9)
                ->where('legalDocs.0.key', 'npwp')
                ->where('legalDocs.0.has_file', true)
                ->where('legalDocs.1.key', 'nib')
                ->where('legalDocs.1.has_file', false)
                ->where('legalDocs.2.key', 'akta_pendirian')
                ->where('legalDocs.2.has_file', true)
                ->where('legalDocs.2.date', '2022-05-01')
                ->where('legalDocs.3.key', 'sk_pendirian')
                ->where('legalDocs.3.has_file', true)
                ->where('legalDocs.5.key', 'sk_akta_perubahan')
                ->where('legalDocs.5.has_file', true)
                ->where('legalDocs.5.date', '2024-06-15')
            );

        $this->actingAs($legalUser)
            ->get("/tenant-profiles/{$tenant->id}/legal-docs/npwp")
            ->assertOk();
        $this->actingAs($legalUser)
            ->get("/tenant-profiles/{$tenant->id}/legal-docs/akta_pendirian")
            ->assertOk();
        $this->actingAs($legalUser)
            ->get("/tenant-profiles/{$tenant->id}/legal-docs/sk_pendirian")
            ->assertOk();
        $this->actingAs($legalUser)
            ->get("/tenant-profiles/{$tenant->id}/legal-docs/sk_akta_perubahan")
            ->assertOk();

        // Divisi tenancy melihat read-only hanya NPWP & NIB (selaras config/loo.php), ditolak untuk berkas privat lain
        $this->actingAs($tenancyViewer)
            ->get("/tenant-profiles/{$tenant->id}/detail")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('canViewLegalDocs', true)
                ->where('isRestrictedLegalView', true)
                ->has('legalDocs', 2)
                ->where('legalDocs.0.key', 'npwp')
                ->where('legalDocs.1.key', 'nib')
            );

        $this->actingAs($tenancyViewer)
            ->get("/tenant-profiles/{$tenant->id}/legal-docs/npwp")
            ->assertOk();
        $this->actingAs($tenancyViewer)
            ->get("/tenant-profiles/{$tenant->id}/legal-docs/akta_pendirian")
            ->assertForbidden();
        $this->actingAs($tenancyViewer)
            ->get("/tenant-profiles/{$tenant->id}/legal-docs/sk_pendirian")
            ->assertForbidden();
        $this->actingAs($tenancyViewer)
            ->get("/tenant-profiles/{$tenant->id}/legal-docs/sk_akta_perubahan")
            ->assertForbidden();

        // Role operasional biasa tidak boleh melihat PSM maupun berkas legalitas
        $this->actingAs($opsUser)
            ->get("/tenant-profiles/{$tenant->id}/detail")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('looSource', null)
                ->where('canViewPsm', false)
                ->has('psmContracts', 0)
                ->where('canViewLegalDocs', false)
                ->has('legalDocs', 0)
            );

        $this->actingAs($opsUser)
            ->get("/tenant-profiles/{$tenant->id}/legal-docs/npwp")
            ->assertForbidden();
    }

    public function test_detail_multi_loo_mengambil_sumber_dan_berkas_legalitas_loo_terkait(): void
    {
        Storage::fake('public');
        $this->seed(PermissionSeeder::class);

        $branch = Branch::create(['name' => 'Cabang Multi', 'code' => 'MLT']);
        $tc = TenantCategory::create(['name' => 'Tenant']);
        $pc = ProductCategory::create(['name' => 'Retail']);

        $legalUser = User::create([
            'name' => 'Legal Multi',
            'email' => 'legal-mlt@test.id',
            'employee_number' => 'MLT-1',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $legalRole = Role::firstOrCreate(['name' => 'legal_multi_test', 'guard_name' => 'web']);
        $legalRole->syncPermissions(['tenants.view', 'loos.view', 'loos.legal_edit']);
        $legalUser->assignRole($legalRole);

        // Tenant eksisting (loo_id null) yang melakukan ekspansi via LOO baru (`loos.tenant_id`)
        $tenant = Tenant::create([
            'loo_id' => null,
            'name' => 'Toko Eksisting',
            'legal_entity_name' => 'PT Eksisting',
            'branch_id' => $branch->id,
            'tenant_category_id' => $tc->id,
            'product_category_id' => $pc->id,
            'is_active' => true,
        ]);

        $loo = Loo::create([
            'loo_number' => 'LOO/MLT/2026/009',
            'branch_id' => $branch->id,
            'marketing_id' => $legalUser->id,
            'tenant_id' => $tenant->id,
            'tenant_category_id' => $tc->id,
            'prospective_tenant_name' => 'Toko Eksisting',
            'status' => 'completed',
            'current_stage' => 'completed',
            'completed_at' => now(),
        ]);

        Storage::disk('public')->put("loos/{$loo->id}/sections/npwp-ekspansi.pdf", '%PDF-1.4 npwp ekspansi');
        LooSection::create([
            'loo_id' => $loo->id,
            'section_key' => 'legalitas',
            'section_label' => 'Legalitas',
            'data' => [
                'entity_name' => 'PT Eksisting',
                'npwp' => "loos/{$loo->id}/sections/npwp-ekspansi.pdf",
            ],
            'is_submitted' => true,
            'submitted_at' => now(),
        ]);

        $this->actingAs($legalUser)
            ->get("/tenant-profiles/{$tenant->id}/detail")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('tenant.has_loo', true)
                ->has('looSources', 1)
                ->where('looSource.loo_number', 'LOO/MLT/2026/009')
                ->where('canViewLegalDocs', true)
                ->where('legalDocs.0.has_file', true)
            );

        $this->actingAs($legalUser)
            ->get("/tenant-profiles/{$tenant->id}/legal-docs/npwp")
            ->assertOk();
    }

    public function test_update_loo_backed_tenant_mengubah_status_dan_kontak_tanpa_mengubah_nama(): void
    {
        $this->seed(PermissionSeeder::class);

        $branch = Branch::create(['name' => 'Cabang Edit', 'code' => 'EDT']);
        $tc = TenantCategory::create(['name' => 'Tenant']);
        $pc = ProductCategory::create(['name' => 'F&B']);

        $staff = User::create([
            'name' => 'Staff Edit',
            'email' => 'edit-prof@test.id',
            'employee_number' => 'EDT-1',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $staff->assignRole('tenancy_staff');

        $loo = Loo::create([
            'loo_number' => 'LOO/EDT/2026/001',
            'branch_id' => $branch->id,
            'marketing_id' => $staff->id,
            'tenant_category_id' => $tc->id,
            'prospective_tenant_name' => 'Brand Asli',
            'status' => 'completed',
            'current_stage' => 'completed',
        ]);

        $tenant = Tenant::create([
            'loo_id' => $loo->id,
            'name' => 'Brand Asli',
            'legal_entity_name' => 'PT Asli',
            'branch_id' => $branch->id,
            'tenant_category_id' => $tc->id,
            'product_category_id' => $pc->id,
            'is_active' => true,
        ]);

        $this->actingAs($staff)
            ->post("/tenants/{$tenant->id}", [
                '_method' => 'put',
                'name' => 'Nama Palsu',
                'is_active' => 0,
                'company_phone' => '08111222333',
                'company_email' => 'ops@brand.id',
                'company_address' => 'Jl. Jenderal Sudirman No. 1',
                'operating_hours_start' => '09:30',
                'operating_hours_end' => '22:00',
                'description' => 'Bongkar muat lewat pintu loading dock B',
                'contacts' => [
                    ['name' => 'Andi Operasional', 'position' => 'Supervisor', 'phone' => '0812999', 'email' => 'andi@brand.id', 'type' => 'operasional'],
                ],
            ])
            ->assertRedirect();

        $tenant->refresh();
        $this->assertSame('Brand Asli', $tenant->name);
        $this->assertFalse($tenant->is_active);
        $this->assertSame('08111222333', $tenant->company_phone);
        $this->assertSame('ops@brand.id', $tenant->company_email);
        $this->assertSame('Jl. Jenderal Sudirman No. 1', $tenant->company_address);
        $this->assertSame('09:30', $tenant->operating_hours_start);
        $this->assertSame('22:00', $tenant->operating_hours_end);
        $this->assertSame('Bongkar muat lewat pintu loading dock B', $tenant->description);
        $this->assertSame('Andi Operasional', $tenant->pic_name);
        $this->assertSame('Supervisor', $tenant->pic_position);
        $this->assertSame('0812999', $tenant->pic_phone);
        $this->assertDatabaseHas('tenant_contacts', [
            'tenant_id' => $tenant->id,
            'name' => 'Andi Operasional',
            'type' => 'operasional',
        ]);
    }

    public function test_tenant_legacy_tetap_menampilkan_slot_legalitas_kosong_untuk_role_berwenang(): void
    {
        $this->seed(PermissionSeeder::class);

        $branch = Branch::create(['name' => 'Cabang Legacy Slot', 'code' => 'LGS']);
        $tc = TenantCategory::create(['name' => 'Tenant']);
        $pc = ProductCategory::create(['name' => 'F&B']);

        $adminRole = Role::firstOrCreate(['name' => 'legacy_legal_viewer', 'guard_name' => 'web']);
        $adminRole->syncPermissions(['tenants.view', 'loos.legal_edit']);
        $admin = User::create([
            'name' => 'Legal Viewer',
            'email' => 'legacy-legal@test.id',
            'employee_number' => 'LGS-1',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $admin->assignRole($adminRole);

        $tenancy = User::create([
            'name' => 'Tenancy Legacy',
            'email' => 'legacy-tenancy@test.id',
            'employee_number' => 'LGS-2',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $tenancy->assignRole('tenancy_staff');

        $opsRole = Role::firstOrCreate(['name' => 'legacy_ops_viewer', 'guard_name' => 'web']);
        $opsRole->syncPermissions(['tenants.view']);
        $ops = User::create([
            'name' => 'Ops Legacy',
            'email' => 'legacy-ops@test.id',
            'employee_number' => 'LGS-3',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $ops->assignRole($opsRole);

        $tenant = Tenant::create([
            'loo_id' => null,
            'name' => 'Toko Legacy',
            'branch_id' => $branch->id,
            'tenant_category_id' => $tc->id,
            'product_category_id' => $pc->id,
            'is_active' => true,
        ]);

        $this->actingAs($admin)
            ->get("/tenant-profiles/{$tenant->id}/detail")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('canViewLegalDocs', true)
                ->where('isRestrictedLegalView', false)
                ->has('legalDocs', 9)
                ->where('legalDocs.0.has_file', false)
            );

        $this->actingAs($tenancy)
            ->get("/tenant-profiles/{$tenant->id}/detail")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('canViewLegalDocs', true)
                ->where('isRestrictedLegalView', true)
                ->has('legalDocs', 2)
                ->where('legalDocs.0.key', 'npwp')
                ->where('legalDocs.1.key', 'nib')
                ->where('legalDocs.0.has_file', false)
            );

        $this->actingAs($ops)
            ->get("/tenant-profiles/{$tenant->id}/detail")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('canViewLegalDocs', false)
                ->has('legalDocs', 0)
            );
    }

    public function test_tenancies_index_redirects_to_tenant_profiles_with_query(): void
    {
        $this->seed(PermissionSeeder::class);

        $branch = Branch::create(['name' => 'Cabang Tenancies Redirect', 'code' => 'TRD']);
        $staff = User::create([
            'name' => 'Staff Tenancy',
            'email' => 'tenancy-rdr@test.id',
            'employee_number' => 'TRD-1',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $staff->assignRole('tenancy_staff');

        $this->actingAs($staff)
            ->get('/tenancies?search=Kopi&expiring_in_days=30')
            ->assertRedirect('/tenant-profiles?search=Kopi&expiring_in_days=30');
    }

    public function test_index_mendukung_filter_expiring_in_days_dan_summary_segera_berakhir(): void
    {
        $this->seed(PermissionSeeder::class);

        $branch = Branch::create(['name' => 'Cabang Expiring', 'code' => 'EXP']);
        $tc = TenantCategory::create(['name' => 'Tenant']);
        $pc = ProductCategory::create(['name' => 'Fashion']);

        $unitSoon = Unit::create([
            'branch_id' => $branch->id, 'floor' => '1', 'unit_number' => '01', 'unit_code' => 'EXP-1', 'size' => 50, 'is_active' => true,
        ]);
        $unitLater = Unit::create([
            'branch_id' => $branch->id, 'floor' => '1', 'unit_number' => '02', 'unit_code' => 'EXP-2', 'size' => 50, 'is_active' => true,
        ]);

        $tenantSoon = Tenant::create([
            'name' => 'Tenant Segera Habis', 'branch_id' => $branch->id, 'tenant_category_id' => $tc->id, 'product_category_id' => $pc->id, 'is_active' => true,
        ]);
        $tenantLater = Tenant::create([
            'name' => 'Tenant Masih Lama', 'branch_id' => $branch->id, 'tenant_category_id' => $tc->id, 'product_category_id' => $pc->id, 'is_active' => true,
        ]);

        Tenancy::create([
            'unit_id' => $unitSoon->id,
            'tenant_id' => $tenantSoon->id,
            'status' => 'active',
            'start_date' => now()->subMonths(11)->toDateString(),
            'end_date' => now()->addDays(15)->toDateString(),
        ]);
        Tenancy::create([
            'unit_id' => $unitLater->id,
            'tenant_id' => $tenantLater->id,
            'status' => 'active',
            'start_date' => now()->subMonths(2)->toDateString(),
            'end_date' => now()->addDays(180)->toDateString(),
        ]);

        $manager = User::create([
            'name' => 'Manager Expiring',
            'email' => 'mgr-exp@test.id',
            'employee_number' => 'MGR-EXP',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $manager->assignRole('manager');

        $this->actingAs($manager)
            ->get('/tenant-profiles?expiring_in_days=30')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('TenantProfiles/Index')
                ->where('summary.tenants_expiring_soon', 1)
                ->has('tenants.data', 1)
                ->where('tenants.data.0.id', $tenantSoon->id)
            );
    }

    public function test_kontrol_siklus_hunian_mengunci_nominal_dan_menolak_tenancy_staff(): void
    {
        $this->seed(PermissionSeeder::class);

        $branch = Branch::create(['name' => 'Cabang Lifecycle', 'code' => 'LCY']);
        $tc = TenantCategory::create(['name' => 'Tenant']);
        $pc = ProductCategory::create(['name' => 'F&B']);

        $unit = Unit::create([
            'branch_id' => $branch->id, 'floor' => 'GF', 'unit_number' => '10', 'unit_code' => 'LCY-10', 'size' => 80, 'is_active' => true,
        ]);
        $otherUnit = Unit::create([
            'branch_id' => $branch->id, 'floor' => 'GF', 'unit_number' => '11', 'unit_code' => 'LCY-11', 'size' => 80, 'is_active' => true,
        ]);

        $tenant = Tenant::create([
            'name' => 'Tenant Lifecycle', 'branch_id' => $branch->id, 'tenant_category_id' => $tc->id, 'product_category_id' => $pc->id, 'is_active' => true,
        ]);

        $tenancy = Tenancy::create([
            'unit_id' => $unit->id,
            'tenant_id' => $tenant->id,
            'contract_number' => '001 / PSM / XII / 26',
            'status' => 'active',
            'start_date' => '2026-01-01',
            'end_date' => '2028-12-31',
            'rent_value' => 15000000,
        ]);

        $tenancyStaff = User::create([
            'name' => 'Staff Ditolak',
            'email' => 'stf-lcy@test.id',
            'employee_number' => 'LCY-STF',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $tenancyStaff->assignRole('tenancy_staff');

        $manager = User::create([
            'name' => 'Manager Lifecycle',
            'email' => 'mgr-lcy@test.id',
            'employee_number' => 'LCY-MGR',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $manager->assignRole('manager');

        // 4B: tenancy_staff tidak boleh lihat export komersial ataupun mutasi masa sewa
        $this->actingAs($tenancyStaff)->get('/tenancies/export')->assertForbidden();
        $this->actingAs($tenancyStaff)->put("/tenancies/{$tenancy->id}", [
            'status' => 'terminated',
        ])->assertForbidden();

        // Manager boleh mengakhiri hunian, namun field komersial/unit/kontrak tetap terkunci (SSOT)
        $this->actingAs($manager)->put("/tenancies/{$tenancy->id}", [
            'status' => 'terminated',
            'end_date' => '2026-12-09',
            'notes' => 'Tutup toko lebih awal',
            'rent_value' => 99999999,
            'unit_id' => $otherUnit->id,
            'contract_number' => 'PALSU-999',
        ])->assertRedirect();

        $tenancy->refresh();
        $this->assertSame('terminated', $tenancy->status);
        $this->assertSame('2026-12-09', $tenancy->end_date?->toDateString());
        $this->assertSame('Tutup toko lebih awal', $tenancy->notes);
        $this->assertSame($unit->id, $tenancy->unit_id);
        $this->assertSame('001 / PSM / XII / 26', $tenancy->contract_number);
        $this->assertSame(15000000.0, (float) $tenancy->rent_value);
        $this->assertFalse($unit->fresh()->isOccupied());
    }
}

<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\ChecklistItem;
use App\Models\ChecklistSection;
use App\Models\ChecklistTemplate;
use App\Models\Inspection;
use App\Models\InspectionAnswer;
use App\Models\InspectionSession;
use App\Models\ProductCategory;
use App\Models\Tenancy;
use App\Models\Tenant;
use App\Models\TenantCategory;
use App\Models\Unit;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;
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

        $this->actingAs($tenancyStaff)
            ->get("/tenant-profiles/{$tenant->id}/detail")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('TenantProfiles/Show')
                ->where('canViewCommercial', true)
                ->where('tenant.nib', '1234567890123')
                ->where('tenant.pic_name', 'Budi Santoso')
                ->where('tenancies.0.contract_document_path', 'contracts/ktr-001.pdf')
                ->where('tenancies.0.rent_value', fn ($v) => (float) $v === 25000000.0)
            );

        $this->actingAs($marketing)
            ->get("/tenant-profiles/{$tenant->id}/detail")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('TenantProfiles/Show')
                ->where('canViewCommercial', false)
                ->where('tenant.nib', '1234567890123')
                ->where('tenancies.0.unit.unit_code', '1-101')
                ->where('tenancies.0.rent_value', null)
                ->where('tenancies.0.service_charge', null)
                ->where('tenancies.0.deposit_value', null)
                ->where('tenancies.0.contract_document_path', null)
            );
    }
}

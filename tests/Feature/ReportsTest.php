<?php

namespace Tests\Feature;

use App\Models\Approval;
use App\Models\Branch;
use App\Models\ChecklistItem;
use App\Models\ChecklistSection;
use App\Models\ChecklistTemplate;
use App\Models\Department;
use App\Models\Inspection;
use App\Models\InspectionAnswer;
use App\Models\InspectionFinding;
use App\Models\InspectionSession;
use App\Models\Loo;
use App\Models\LooHistory;
use App\Models\LooSection;
use App\Models\PermitRequest;
use App\Models\ProductCategory;
use App\Models\PsmAddendum;
use App\Models\PsmContract;
use App\Models\Tenancy;
use App\Models\Tenant;
use App\Models\TenantCategory;
use App\Models\Unit;
use App\Models\UnitAssignment;
use App\Models\UnitGroup;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Inertia\Testing\AssertableInertia as Assert;
use PhpOffice\PhpSpreadsheet\IOFactory;
use Tests\TestCase;

class ReportsTest extends TestCase
{
    use RefreshDatabase;

    private function seedRichDataset(): array
    {
        $this->seed(PermissionSeeder::class);

        $branchA = Branch::create(['name' => 'Duta Mall Banjarmasin', 'code' => 'BJM']);
        $branchB = Branch::create(['name' => 'Duta Mall Palangka Raya', 'code' => 'PLK']);

        $tcAnchor = TenantCategory::create(['name' => 'Anchor']);
        $tcRegular = TenantCategory::create(['name' => 'Regular']);
        $pcFnb = ProductCategory::create(['name' => 'F&B']);
        $pcFashion = ProductCategory::create(['name' => 'Fashion']);

        $deptOps = Department::create(['name' => 'Operasional']);

        // Branch A Units:
        // 1. Anchor 100 m2 (occupied)
        // 2. Unit Group 2 x 40 = 80 m2 (occupied via UnitGroup primary)
        // 3. Vacant 50 m2 (unmapped)
        // 4. Internal 30 m2 (UnitAssignment)
        $unitA1 = Unit::create(['branch_id' => $branchA->id, 'floor' => 'GF', 'block' => 'A', 'unit_number' => '01', 'unit_code' => 'GF-A-01', 'usage_type' => 'tenant', 'size' => 100, 'polygon_points' => [['x' => 0, 'y' => 0]], 'is_active' => true]);
        $unitA2 = Unit::create(['branch_id' => $branchA->id, 'floor' => '1', 'block' => 'B', 'unit_number' => '02', 'unit_code' => '1-B-02', 'usage_type' => 'tenant', 'size' => 40, 'is_active' => true]);
        $unitA3 = Unit::create(['branch_id' => $branchA->id, 'floor' => '1', 'block' => 'B', 'unit_number' => '03', 'unit_code' => '1-B-03', 'usage_type' => 'tenant', 'size' => 40, 'is_active' => true]);
        $unitA4 = Unit::create(['branch_id' => $branchA->id, 'floor' => '2', 'block' => 'C', 'unit_number' => '04', 'unit_code' => '2-C-04', 'usage_type' => 'tenant', 'size' => 50, 'is_active' => true]);
        $unitA5 = Unit::create(['branch_id' => $branchA->id, 'floor' => 'GF', 'block' => 'X', 'unit_number' => '05', 'unit_code' => 'GF-X-05', 'usage_type' => 'internal', 'size' => 30, 'is_active' => true]);

        // Branch B Unit (untuk uji isolasi cabang)
        $unitB1 = Unit::create(['branch_id' => $branchB->id, 'floor' => 'GF', 'block' => 'A', 'unit_number' => '01', 'unit_code' => 'PLK-01', 'usage_type' => 'tenant', 'size' => 200, 'is_active' => true]);

        UnitAssignment::create([
            'unit_id' => $unitA5->id,
            'department_id' => $deptOps->id,
            'pic_name' => 'Kepala Gudang',
            'started_at' => now()->subDays(10)->toDateString(),
        ]);

        $groupA = UnitGroup::create(['branch_id' => $branchA->id, 'name' => '1-B-02+03']);
        $groupA->units()->attach([$unitA2->id => ['is_primary' => true], $unitA3->id => ['is_primary' => false]]);

        $mktA = User::create([
            'name' => 'Marketing A', 'email' => 'mkta@test.id', 'employee_number' => 'MKT-A',
            'branch_id' => $branchA->id, 'password' => bcrypt('x'), 'is_active' => true,
        ]);
        $mktA->assignRole('marketing');

        $legalA = User::create([
            'name' => 'Legal A', 'email' => 'lgl@test.id', 'employee_number' => 'LGL-A',
            'branch_id' => $branchA->id, 'password' => bcrypt('x'), 'is_active' => true,
        ]);
        $legalA->assignRole('legal');

        $tenancyA = User::create([
            'name' => 'Tenancy Staff A', 'email' => 'tna@test.id', 'employee_number' => 'TEN-A',
            'branch_id' => $branchA->id, 'password' => bcrypt('x'), 'is_active' => true,
        ]);
        $tenancyA->assignRole('tenancy_staff');

        $managerAll = User::create([
            'name' => 'Manager Pusat', 'email' => 'mgr@test.id', 'employee_number' => 'MGR-ALL',
            'branch_id' => $branchA->id, 'password' => bcrypt('x'), 'is_active' => true,
        ]);
        $managerAll->assignRole('manager');

        $staffNone = User::create([
            'name' => 'Staff Tanpa Izin', 'email' => 'stf@test.id', 'employee_number' => 'STF-0',
            'branch_id' => $branchA->id, 'password' => bcrypt('x'), 'is_active' => true,
        ]);
        $staffNone->assignRole('staff');

        // LOO completed + Tenant 1 (dengan PSM signed)
        $looDone = Loo::create([
            'loo_number' => 'LOO/2026/BJM/0001',
            'branch_id' => $branchA->id,
            'marketing_id' => $mktA->id,
            'tenant_category_id' => $tcAnchor->id,
            'prospective_tenant_name' => 'Resto Nusantara',
            'status' => 'completed',
            'current_stage' => 'completed',
            'submitted_at' => now()->subDays(8),
            'completed_at' => now()->subDays(2),
            'price_adjustment_initial_area' => 95,
            'price_adjustment_confirmed_area' => 100,
            'price_adjustment_confirmed_at' => now()->subDays(4),
        ]);
        LooHistory::create([
            'loo_id' => $looDone->id,
            'user_id' => $mktA->id,
            'action' => 'transition',
            'from_status' => 'draft',
            'to_status' => 'pengisian_divisi',
        ]);
        LooSection::create([
            'loo_id' => $looDone->id,
            'section_key' => 'legalitas',
            'section_label' => 'Legalitas',
            'data' => ['npwp' => 'loos/npwp.pdf', 'nib' => 'loos/nib.pdf'],
            'is_submitted' => true,
            'submitted_at' => now()->subDays(6),
        ]);
        LooSection::create([
            'loo_id' => $looDone->id,
            'section_key' => 'biaya_termin',
            'section_label' => 'Biaya & Termin',
            'data' => ['monthly_rent' => 20000000],
            'is_submitted' => true,
            'submitted_at' => now()->subDays(5),
        ]);

        // Active LOO berjalan di branch A
        $looActive = Loo::create([
            'loo_number' => 'LOO/2026/BJM/0002',
            'branch_id' => $branchA->id,
            'marketing_id' => $mktA->id,
            'tenant_category_id' => $tcRegular->id,
            'prospective_tenant_name' => 'Kopi Calon',
            'status' => 'pengisian_divisi',
            'current_stage' => 'marketing',
        ]);
        LooSection::create([
            'loo_id' => $looActive->id,
            'section_key' => 'biaya_termin',
            'section_label' => 'Biaya & Termin',
            'data' => ['monthly_rent' => 12000000],
            'is_submitted' => true,
            'submitted_at' => now(),
        ]);

        $tenant1 = Tenant::create([
            'loo_id' => $looDone->id,
            'name' => 'Resto Nusantara',
            'branch_id' => $branchA->id,
            'tenant_category_id' => $tcAnchor->id,
            'product_category_id' => $pcFnb->id,
            'npwp_file_path' => 'loos/npwp.pdf',
            'is_active' => true,
        ]);
        $looDone->forceFill(['tenant_id' => $tenant1->id])->saveQuietly();

        $tenant2 = Tenant::create([
            'name' => 'Butik Legacy',
            'branch_id' => $branchA->id,
            'tenant_category_id' => $tcRegular->id,
            'product_category_id' => $pcFashion->id,
            'is_active' => true,
        ]);

        $tenantB = Tenant::create([
            'name' => 'Tenant Palangka',
            'branch_id' => $branchB->id,
            'tenant_category_id' => $tcRegular->id,
            'product_category_id' => $pcFashion->id,
            'is_active' => true,
        ]);

        // Tenancies aktif
        Tenancy::create([
            'unit_id' => $unitA1->id,
            'tenant_id' => $tenant1->id,
            'contract_number' => '001 / PSM / XII / 26',
            'status' => 'active',
            'start_date' => now()->subMonths(3)->toDateString(),
            'end_date' => now()->addDays(20)->toDateString(), // bucket 0-30 hari
            'total_area_sqm' => 100,
            'rent_value' => 20000000,
            'service_charge' => 2000000,
            'deposit_value' => 40000000,
            'revenue_sharing' => true,
            'percentage_rent_rate' => 5,
        ]);
        Tenancy::create([
            'unit_id' => $unitA2->id,
            'unit_group_id' => $groupA->id,
            'tenant_id' => $tenant2->id,
            'contract_number' => 'LEG-002',
            'status' => 'active',
            'start_date' => now()->subMonths(1)->toDateString(),
            'end_date' => now()->addDays(200)->toDateString(), // bucket 6-12 bulan
            'total_area_sqm' => 80,
            'rent_value' => 10000000,
            'service_charge' => 1000000,
            'deposit_value' => 20000000,
        ]);
        Tenancy::create([
            'unit_id' => $unitB1->id,
            'tenant_id' => $tenantB->id,
            'contract_number' => 'PLK-001',
            'status' => 'active',
            'start_date' => now()->subMonths(2)->toDateString(),
            'end_date' => now()->addDays(400)->toDateString(),
            'total_area_sqm' => 200,
            'rent_value' => 50000000,
        ]);

        // PSM signed untuk Tenant 1 tanpa scan TTD & tanpa arsip + 1 Adendum
        $psm1 = PsmContract::create([
            'branch_id' => $branchA->id,
            'loo_id' => $looDone->id,
            'tenant_id' => $tenant1->id,
            'psm_number' => '001 / PSM / XII / 26',
            'status' => 'signed',
            'signed_date' => now()->subDays(1)->toDateString(),
            'created_by' => $legalA->id,
        ]);
        PsmAddendum::create([
            'psm_contract_id' => $psm1->id,
            'sequence_no' => 1,
            'addendum_number' => '001 / ADD-I / XII / 26',
            'change_type' => 'penyesuaian_luas',
            'title' => 'Penyesuaian Luas',
            'summary' => 'Penyesuaian luas hasil ukur ulang menjadi 100 m2',
            'status' => 'signed',
            'created_by' => $legalA->id,
        ]);

        // Sidak & CAPA di Branch A
        $tpl = ChecklistTemplate::create(['name' => 'Std Mall', 'is_active' => true]);
        $sec = ChecklistSection::create(['checklist_template_id' => $tpl->id, 'name' => 'Keselamatan', 'order' => 1]);
        $item1 = ChecklistItem::create([
            'checklist_section_id' => $sec->id,
            'label' => 'APAR Kadaluarsa',
            'type' => 'binary_choice',
            'option_positive' => 'Sesuai',
            'option_negative' => 'Tidak Sesuai',
            'photo_required_on_negative' => false,
            'order' => 1,
        ]);
        $item2 = ChecklistItem::create([
            'checklist_section_id' => $sec->id,
            'label' => 'Jalur Evakuasi Bersih',
            'type' => 'binary_choice',
            'option_positive' => 'Sesuai',
            'option_negative' => 'Tidak Sesuai',
            'photo_required_on_negative' => false,
            'order' => 2,
        ]);

        $session = InspectionSession::create([
            'branch_id' => $branchA->id,
            'user_id' => $tenancyA->id,
            'started_at' => now()->subHours(3),
            'status' => 'completed',
        ]);
        $inspection = Inspection::create([
            'inspection_session_id' => $session->id,
            'tenant_id' => $tenant1->id,
            'inspected_by' => $tenancyA->id,
            'added_via' => 'qr',
            'checklist_template_id' => $tpl->id,
            'checklist_snapshot' => $tpl->toSnapshotArray($tenant1),
            'status' => 'completed',
            'completed_at' => now()->subHours(2),
        ]);
        InspectionAnswer::create(['inspection_id' => $inspection->id, 'checklist_item_id' => $item1->id, 'value' => 'Tidak Sesuai']);
        InspectionAnswer::create(['inspection_id' => $inspection->id, 'checklist_item_id' => $item2->id, 'value' => 'Sesuai']);

        InspectionFinding::create([
            'inspection_id' => $inspection->id,
            'tenant_id' => $tenant1->id,
            'branch_id' => $branchA->id,
            'checklist_item_id' => $item1->id,
            'section_name' => 'Keselamatan',
            'item_label' => 'APAR Kadaluarsa',
            'severity' => 'critical',
            'status' => 'open',
            'due_date' => now()->subDays(3)->toDateString(),
        ]);

        // Surat Izin di Branch A: 1 kerja + 1 pameran
        $permitWork = PermitRequest::create([
            'permit_number' => 'IZN-KRJ-01',
            'activity_types' => ['kerja'],
            'request_date' => now()->toDateString(),
            'tenant_id' => $tenant1->id,
            'branch_id' => $branchA->id,
            'store_name_snapshot' => 'Resto Nusantara',
            'requested_by_type' => User::class,
            'requested_by_id' => $tenancyA->id,
            'barcode_token' => (string) Str::uuid(),
            'status' => 'completed',
            'is_external' => true,
            'contractor_company' => 'PT Kontraktor Jaya',
            'is_flagged' => true,
        ]);
        Approval::create([
            'approvable_type' => PermitRequest::class,
            'approvable_id' => $permitWork->id,
            'step_key' => 'tenancy',
            'label' => 'Tenancy',
            'order' => 1,
            'status' => 'approved',
            'approved_at' => now()->addHours(2),
        ]);

        PermitRequest::create([
            'permit_number' => 'IZN-PMR-01',
            'activity_types' => ['pameran'],
            'request_date' => now()->toDateString(),
            'tenant_id' => $tenant2->id,
            'branch_id' => $branchA->id,
            'store_name_snapshot' => 'Booth Pameran Alpha',
            'requested_by_type' => User::class,
            'requested_by_id' => $mktA->id,
            'barcode_token' => (string) Str::uuid(),
            'status' => 'pending',
        ]);

        return compact('branchA', 'branchB', 'mktA', 'legalA', 'tenancyA', 'managerAll', 'staffNone', 'tenant1', 'tenant2');
    }

    public function test_staff_tanpa_izin_ditolak_di_pusat_laporan_dan_export(): void
    {
        $data = $this->seedRichDataset();
        $staff = $data['staffNone'];

        $this->actingAs($staff)->get('/reports')->assertForbidden();
        $this->actingAs($staff)->get('/reports/occupancy/export')->assertForbidden();
        $this->actingAs($staff)->get('/reports/executive/pdf')->assertForbidden();
    }

    public function test_rbac_tab_dan_isolasi_komersial_di_pusat_laporan(): void
    {
        $data = $this->seedRichDataset();
        $tenancy = $data['tenancyA'];

        // tenancy_staff hanya mendapat tab diizinkan, tanpa commercial & legal
        $this->actingAs($tenancy)
            ->get('/reports')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('Reports/Index')
                ->where('activeReport', 'executive')
                ->where('canSwitchBranch', false)
                ->where('filters.branch_id', (string) $data['branchA']->id)
                ->where('availableTabs', fn ($tabs) => collect($tabs)->pluck('key')->all() === ['executive', 'occupancy', 'leasing', 'sidak', 'permits'])
                ->missing('reportData.sections.commercial')
                ->missing('reportData.sections.legal')
            );

        // Tidak boleh membuka / mengekspor laporan commercial ataupun legal
        $this->actingAs($tenancy)->get('/reports?report=commercial')->assertForbidden();
        $this->actingAs($tenancy)->get('/reports/commercial/export')->assertForbidden();
        $this->actingAs($tenancy)->get('/reports?report=legal')->assertForbidden();
        $this->actingAs($tenancy)->get('/reports/legal/export')->assertForbidden();

        // Pada tab leasing, finansial LOO tetap disembunyikan untuk tenancy_staff
        $this->actingAs($tenancy)
            ->get('/reports?report=leasing')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('reportData.hide_financial', true)
                ->where('reportData.kpi.pipeline_monthly_rent', null)
            );

        // Marketing di tab permits hanya menghitung pameran (1 izin), bukan izin kerja (1)
        $this->actingAs($data['mktA'])
            ->get('/reports?report=permits')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('reportData.kpi.total_permits', 1)
            );
    }

    public function test_kalkulasi_akurat_untuk_seluruh_7_laporan_dan_isolasi_cabang(): void
    {
        $data = $this->seedRichDataset();
        $manager = $data['managerAll'];
        $branchAId = $data['branchA']->id;

        // 1. Okupansi (cabang A saja: 3/4 unit terisi = 75%, 180/230 m2 = 78.3%, 1 internal)
        $this->actingAs($manager)
            ->get("/reports?report=occupancy&branch_id={$branchAId}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('reportData.kpi.leasable_units', 4)
                ->where('reportData.kpi.occupied_units', 3)
                ->where('reportData.kpi.vacant_units', 1)
                ->where('reportData.kpi.unit_occupancy_pct', fn ($v) => (float) $v === 75.0)
                ->where('reportData.kpi.leasable_nla_sqm', fn ($v) => (float) $v === 230.0)
                ->where('reportData.kpi.occupied_nla_sqm', fn ($v) => (float) $v === 180.0)
                ->where('reportData.kpi.vacant_nla_sqm', fn ($v) => (float) $v === 50.0)
                ->where('reportData.kpi.nla_occupancy_pct', fn ($v) => (float) $v === 78.3)
                ->where('reportData.kpi.internal_units', 1)
                ->has('reportData.internal_assignments', 1)
            );

        // 2. Komersial (cabang A: Rp 30 jt/bln, 180 m2, 1 kontrak habis <= 90h = Rp 20 jt, 1 belum PSM)
        $this->actingAs($manager)
            ->get("/reports?report=commercial&branch_id={$branchAId}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('reportData.kpi.active_contracts', 2)
                ->where('reportData.kpi.total_monthly_rent', fn ($v) => (float) $v === 30000000.0)
                ->where('reportData.kpi.total_leased_sqm', fn ($v) => (float) $v === 180.0)
                ->where('reportData.kpi.expiring_90d_count', 1)
                ->where('reportData.kpi.expiring_90d_rent', fn ($v) => (float) $v === 20000000.0)
                ->where('reportData.kpi.without_signed_psm_count', 1)
            );

        // 3. Pipeline LOO
        $this->actingAs($manager)
            ->get("/reports?report=leasing&branch_id={$branchAId}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('reportData.hide_financial', false)
                ->where('reportData.kpi.total_period', 2)
                ->where('reportData.kpi.active_pipeline', 1)
                ->where('reportData.kpi.completed_period', 1)
                ->where('reportData.kpi.price_adjustment_count', 1)
                ->where('reportData.price_adjustments.0.delta_sqm', fn ($v) => (float) $v === 5.0)
            );

        // 4. Legal & PSM (1 PSM signed tanpa file & arsip, 1 adendum, 1 tenant aktif belum PSM)
        $this->actingAs($manager)
            ->get("/reports?report=legal&branch_id={$branchAId}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('reportData.kpi.total_psm', 1)
                ->where('reportData.kpi.signed_psm', 1)
                ->where('reportData.kpi.signed_without_file', 1)
                ->where('reportData.kpi.signed_without_archive', 1)
                ->where('reportData.kpi.total_addendums', 1)
                ->where('reportData.kpi.active_tenants_without_signed_psm', 1)
                ->where('reportData.tenants_without_signed_psm.0.tenant_name', 'Butik Legacy')
            );

        // 5. Sidak & CAPA (1 dari 2 item sesuai = 50%, 100% QR, 1 critical overdue CAPA)
        $this->actingAs($manager)
            ->get("/reports?report=sidak&branch_id={$branchAId}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('reportData.kpi.inspections_completed', 1)
                ->where('reportData.kpi.avg_compliance_pct', fn ($v) => (float) $v === 50.0)
                ->where('reportData.kpi.qr_scan_pct', fn ($v) => (float) $v === 100.0)
                ->where('reportData.kpi.overdue_capa', 1)
                ->where('reportData.kpi.critical_open_capa', 1)
                ->where('reportData.top_violations.0.item_label', 'APAR Kadaluarsa')
            );

        // 6. Surat Izin & SLA (2 izin di cabang A, 1 flagged, 1 kontraktor)
        $this->actingAs($manager)
            ->get("/reports?report=permits&branch_id={$branchAId}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('reportData.kpi.total_permits', 2)
                ->where('reportData.kpi.flagged_count', 1)
                ->where('reportData.top_contractors.0.company', 'PT Kontraktor Jaya')
            );

        // 7. Ringkasan Eksekutif lintas semua cabang memuat branch_comparison 2 cabang
        $this->actingAs($manager)
            ->get('/reports?report=executive')
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->has('reportData.branch_comparison', 2)
                ->has('reportData.red_flags')
            );
    }

    public function test_export_excel_semua_laporan_dan_pdf_eksekutif_berhasil(): void
    {
        $data = $this->seedRichDataset();
        $manager = $data['managerAll'];

        foreach (['executive', 'occupancy', 'commercial', 'leasing', 'legal', 'sidak', 'permits'] as $key) {
            $res = $this->actingAs($manager)->get("/reports/{$key}/export");
            $res->assertOk();

            $spreadsheet = IOFactory::load($res->getFile()->getPathname());
            $this->assertGreaterThanOrEqual(2, $spreadsheet->getSheetCount(), "Workbook {$key} minimal 2 sheet");
        }

        $pdfRes = $this->actingAs($manager)->get('/reports/executive/pdf');
        $pdfRes->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $pdfRes->headers->get('content-type'));
        $this->assertStringStartsWith('%PDF-', $pdfRes->getContent());
    }
}

<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\ChecklistTemplate;
use App\Models\Inspection;
use App\Models\InspectionSession;
use App\Models\InspectionWarningLetter;
use App\Models\Loo;
use App\Models\MasterScope;
use App\Models\PermitRequest;
use App\Models\ProductCategory;
use App\Models\PsmContract;
use App\Models\Tenancy;
use App\Models\Tenant;
use App\Models\TenantCategory;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class QuickSearchTest extends TestCase
{
    use RefreshDatabase;

    private Branch $branchA;

    private Branch $branchB;

    private TenantCategory $catRetail;

    private TenantCategory $catPameran;

    private ProductCategory $prodFnb;

    protected function setUp(): void
    {
        parent::setUp();

        foreach ([
            'tenants.view', 'units.view', 'loos.view', 'loos.create',
            'psm.view', 'sidak.view', 'permits.view',
        ] as $perm) {
            Permission::firstOrCreate(['name' => $perm, 'guard_name' => 'web']);
        }

        $this->branchA = Branch::create(['name' => 'Banjarmasin', 'code' => 'BJM', 'is_active' => true]);
        $this->branchB = Branch::create(['name' => 'Samarinda', 'code' => 'SMD', 'is_active' => true]);
        $this->catRetail = TenantCategory::firstOrCreate(['name' => 'Tenant']);
        $this->catPameran = TenantCategory::firstOrCreate(['name' => 'Pameran']);
        $this->prodFnb = ProductCategory::firstOrCreate(['name' => 'Food & Beverage']);
    }

    private function makeUser(string $roleName, array $permissions, ?Branch $branch = null): User
    {
        $role = Role::firstOrCreate(['name' => $roleName, 'guard_name' => 'web']);
        $role->syncPermissions($permissions);

        $user = User::create([
            'name' => 'User '.$roleName,
            'email' => $roleName.uniqid().'@t.id',
            'employee_number' => 'QS-'.uniqid(),
            'branch_id' => ($branch ?? $this->branchA)->id,
            'password' => bcrypt('secret'),
            'is_active' => true,
        ]);
        $user->assignRole($role);

        return $user;
    }

    public function test_tenant_search_links_to_detail_page_and_legacy_show_redirects_browser_requests(): void
    {
        $user = $this->makeUser('qs_admin', ['tenants.view', 'units.view', 'loos.view', 'psm.view', 'sidak.view', 'permits.view']);

        $unit = Unit::create([
            'branch_id' => $this->branchA->id,
            'floor' => 'GF',
            'block' => 'A',
            'unit_number' => '11A',
            'unit_code' => 'GF-A-11A',
            'is_active' => true,
        ]);

        $tenant = Tenant::create([
            'name' => 'Erha Ultimate',
            'branch_id' => $this->branchA->id,
            'tenant_category_id' => $this->catRetail->id,
            'product_category_id' => $this->prodFnb->id,
            'logo_path' => 'tenant-logos/1-erha-ultimate.png',
            'is_active' => true,
        ]);

        Tenancy::create([
            'unit_id' => $unit->id,
            'tenant_id' => $tenant->id,
            'status' => 'active',
            'start_date' => '2026-09-23',
        ]);

        $res = $this->actingAs($user)
            ->getJson('/quick-search?q=Erha')
            ->assertOk();

        $tenants = $res->json('tenants');
        $this->assertCount(1, $tenants);
        $this->assertSame("/tenant-profiles/{$tenant->id}/detail", $tenants[0]['href']);
        $this->assertStringContainsString('GF-A-11A', $tenants[0]['subtitle']);
        $this->assertSame('/storage/tenant-logos/1-erha-ultimate.png', $tenants[0]['avatar']);

        // Bisa dicari via kode unit juga dan Unit menampilkan penghuni aktif
        $byUnit = $this->actingAs($user)
            ->getJson('/quick-search?q=GF-A-11A')
            ->assertOk();
        $this->assertCount(1, $byUnit->json('tenants'));
        $this->assertCount(1, $byUnit->json('units'));
        $this->assertSame('Terisi', $byUnit->json('units.0.meta'));
        $this->assertStringContainsString('Erha Ultimate', $byUnit->json('units.0.subtitle'));

        // Navigasi browser / Inertia ke /tenant-profiles/{id} diarahkan ke /detail
        $this->actingAs($user)
            ->get("/tenant-profiles/{$tenant->id}")
            ->assertRedirect("/tenant-profiles/{$tenant->id}/detail");

        $inertiaVersion = app(\App\Http\Middleware\HandleInertiaRequests::class)->version(request());
        $this->actingAs($user)
            ->withHeaders(array_filter([
                'X-Inertia' => 'true',
                'X-Inertia-Version' => $inertiaVersion,
            ]))
            ->getJson("/tenant-profiles/{$tenant->id}")
            ->assertRedirect("/tenant-profiles/{$tenant->id}/detail");

        // Panggilan JSON murni (tanpa X-Inertia) tetap berfungsi untuk modal legacy
        $this->flushHeaders();
        $this->actingAs($user)
            ->getJson("/tenant-profiles/{$tenant->id}")
            ->assertOk()
            ->assertJsonPath('tenant.id', $tenant->id);
    }

    public function test_quick_search_enforces_branch_tenant_scope_and_module_permissions(): void
    {
        $restricted = $this->makeUser('qs_restricted', ['tenants.view', 'permits.view']);
        $role = Role::where('name', 'qs_restricted')->firstOrFail();
        MasterScope::create([
            'role_id' => $role->id,
            'tenant_category_id' => $this->catRetail->id,
            'can_view' => true,
            'view_own_only' => false,
            'can_create' => false,
            'can_edit' => false,
            'edit_own_only' => false,
            'mode' => 'include',
        ]);

        Tenant::create([
            'name' => 'Alpha Retail',
            'branch_id' => $this->branchA->id,
            'tenant_category_id' => $this->catRetail->id,
            'product_category_id' => $this->prodFnb->id,
            'is_active' => true,
        ]);
        Tenant::create([
            'name' => 'Alpha Pameran',
            'branch_id' => $this->branchA->id,
            'tenant_category_id' => $this->catPameran->id,
            'product_category_id' => $this->prodFnb->id,
            'is_active' => true,
        ]);
        Tenant::create([
            'name' => 'Alpha Samarinda',
            'branch_id' => $this->branchB->id,
            'tenant_category_id' => $this->catRetail->id,
            'product_category_id' => $this->prodFnb->id,
            'is_active' => true,
        ]);

        $res = $this->actingAs($restricted)
            ->getJson('/quick-search?q=Alpha')
            ->assertOk();

        $titles = array_column($res->json('tenants'), 'title');
        $this->assertSame(['Alpha Retail'], $titles);
        $this->assertSame([], $res->json('psms'));
        $this->assertSame([], $res->json('inspections'));
        $this->assertSame([], $res->json('loos'));
    }

    public function test_quick_search_covers_psms_inspections_warning_letters_customer_permits_and_scope(): void
    {
        $user = $this->makeUser('qs_full', ['tenants.view', 'units.view', 'loos.view', 'psm.view', 'sidak.view', 'permits.view']);

        $tenant = Tenant::create([
            'name' => 'Ichiban Sushi',
            'branch_id' => $this->branchA->id,
            'tenant_category_id' => $this->catRetail->id,
            'product_category_id' => $this->prodFnb->id,
            'is_active' => true,
        ]);

        $loo = Loo::create([
            'loo_number' => 'LOO/BJM/2026/001',
            'branch_id' => $this->branchA->id,
            'marketing_id' => $user->id,
            'tenant_category_id' => $this->catRetail->id,
            'prospective_tenant_name' => 'Ichiban Sushi',
            'status' => 'completed',
            'current_stage' => 'completed',
        ]);

        $psm = PsmContract::create([
            'branch_id' => $this->branchA->id,
            'loo_id' => $loo->id,
            'tenant_id' => $tenant->id,
            'psm_number' => '088 / PSM / XII / 26',
            'second_party_entity' => 'PT Ichiban Kuliner',
            'status' => 'signed',
            'created_by' => $user->id,
        ]);

        $tpl = ChecklistTemplate::create(['name' => 'Form Sidak F&B', 'is_active' => true]);
        $session = InspectionSession::create([
            'branch_id' => $this->branchA->id,
            'user_id' => $user->id,
            'status' => 'completed',
            'started_at' => now(),
        ]);
        $inspection = Inspection::create([
            'inspection_session_id' => $session->id,
            'tenant_id' => $tenant->id,
            'inspected_by' => $user->id,
            'checklist_template_id' => $tpl->id,
            'checklist_snapshot' => ['template_name' => 'Form Sidak F&B', 'sections' => []],
            'status' => 'completed',
        ]);
        InspectionWarningLetter::create([
            'inspection_id' => $inspection->id,
            'tenant_id' => $tenant->id,
            'branch_id' => $this->branchA->id,
            'letter_number' => '037 / TC / XII / 26',
            'warning_level' => 1,
            'issued_date' => '2026-12-05',
            'due_date' => '2026-12-19',
            'city' => 'Banjarmasin',
            'mall_name' => 'Duta Mall Banjarmasin',
            'tenant_name_snapshot' => 'Ichiban Sushi',
            'signer_left_name' => 'A',
            'signer_left_position' => 'Spv',
            'signer_right_name' => 'B',
            'signer_right_position' => 'DGM',
            'items' => [['text' => 'Plafon rusak']],
        ]);

        $permit = PermitRequest::create([
            'permit_number' => 'CST-2026-0099',
            'branch_id' => $this->branchA->id,
            'tenant_id' => $tenant->id,
            'job_type' => 'customer_form',
            'activity_types' => ['customer_form'],
            'request_date' => '2026-12-05',
            'store_name_snapshot' => '',
            'customer_form_data' => [
                'customer_company_name' => 'PT Maju Kuliner Sejahtera',
            ],
            'barcode_token' => 'tok-cst-2026-0099',
            'status' => 'pending',
        ]);

        // Cari PSM lewat nomor kontrak
        $psmRes = $this->actingAs($user)->getJson('/quick-search?q=088%20%2F%20PSM')->assertOk();
        $this->assertSame("/psm-contracts/{$psm->id}", $psmRes->json('psms.0.href'));
        $this->assertSame('signed', $psmRes->json('psms.0.meta'));

        // Cari Sidak lewat nomor surat teguran
        $wlRes = $this->actingAs($user)->getJson('/quick-search?q=037%20%2F%20TC')->assertOk();
        $this->assertSame("/inspections/{$inspection->id}", $wlRes->json('inspections.0.href'));
        $this->assertSame('teguran', $wlRes->json('inspections.0.meta'));

        // Cari Permit lewat customer_company_name
        $permitRes = $this->actingAs($user)->getJson('/quick-search?q=Maju%20Kuliner')->assertOk();
        $this->assertSame("/permit-requests/{$permit->id}", $permitRes->json('permits.0.href'));

        // Scope filter ?scope=tenants mendukung > 5 hasil dan mengosongkan modul lain
        for ($n = 1; $n <= 7; $n++) {
            Tenant::create([
                'name' => "Scoped Brand {$n}",
                'branch_id' => $this->branchA->id,
                'tenant_category_id' => $this->catRetail->id,
                'product_category_id' => $this->prodFnb->id,
                'is_active' => true,
            ]);
        }

        $scoped = $this->actingAs($user)->getJson('/quick-search?q=Scoped%20Brand&scope=tenants')->assertOk();
        $this->assertCount(7, $scoped->json('tenants'));
        $this->assertSame([], $scoped->json('units'));
        $this->assertSame([], $scoped->json('loos'));
        $this->assertSame([], $scoped->json('psms'));
        $this->assertSame([], $scoped->json('inspections'));
        $this->assertSame([], $scoped->json('permits'));
    }
}

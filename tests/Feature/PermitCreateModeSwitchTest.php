<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\ProductCategory;
use App\Models\Tenancy;
use App\Models\Tenant;
use App\Models\TenantCategory;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class PermitCreateModeSwitchTest extends TestCase
{
    use RefreshDatabase;

    private function branch(): Branch
    {
        return Branch::firstOrCreate(['code' => 'CMS'], ['name' => 'Cabang Mode Switch']);
    }

    private function makeUser(string $roleName, Branch $branch): User
    {
        Permission::firstOrCreate(['name' => 'permits.create', 'guard_name' => 'web']);
        $role = Role::firstOrCreate(['name' => $roleName, 'guard_name' => 'web']);
        $role->syncPermissions(['permits.create']);

        $user = User::create([
            'name' => 'User '.$roleName,
            'employee_number' => 'MS-'.Str::upper(Str::random(8)),
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
        ]);
        $user->assignRole($roleName);

        return $user;
    }

    private function makeTenant(Branch $branch, string $categoryName, string $tenancyStatus): Tenant
    {
        $cat = TenantCategory::firstOrCreate(['name' => $categoryName]);
        $pc = ProductCategory::firstOrCreate(['name' => 'Retail']);
        $unit = Unit::create([
            'branch_id' => $branch->id,
            'floor' => 'GF',
            'unit_number' => Str::upper(Str::random(6)),
            'unit_code' => 'GF-'.Str::upper(Str::random(6)),
            'is_active' => true,
        ]);

        $tenant = Tenant::create([
            'name' => "{$categoryName} ".Str::upper(Str::random(5)),
            'branch_id' => $branch->id,
            'tenant_category_id' => $cat->id,
            'product_category_id' => $pc->id,
            'is_active' => true,
        ]);

        if ($tenancyStatus !== 'none') {
            Tenancy::create([
                'unit_id' => $unit->id,
                'tenant_id' => $tenant->id,
                'status' => $tenancyStatus,
                'start_date' => today()->toDateString(),
            ]);
        }

        return $tenant;
    }

    public function test_tenancy_staff_gets_scoped_tenant_pools_without_pameran(): void
    {
        $branch = $this->branch();
        $active = $this->makeTenant($branch, 'Tenant', 'active');
        $inactive = $this->makeTenant($branch, 'Tenant', 'none');
        $openCounter = $this->makeTenant($branch, 'Open Counter', 'active');
        $staff = $this->makeUser('tenancy_staff', $branch);

        $props = $this->actingAs($staff)
            ->get('/permit-requests/create')
            ->assertOk()
            ->viewData('page')['props'];

        $tenantIds = collect($props['tenants'])->pluck('id')->all();
        $extraIds = collect($props['tenantPools']['extraCustomer'])->pluck('id')->all();

        $this->assertContains($active->id, $tenantIds);
        $this->assertContains($openCounter->id, $tenantIds);
        $this->assertNotContains($inactive->id, $tenantIds);

        $this->assertNull($props['tenantPools']['active']);
        $this->assertSame([$inactive->id], $extraIds);
        $this->assertSame([], $props['tenantPools']['pameran']);
    }

    public function test_manager_receives_consistent_tenant_pools_across_initial_modes(): void
    {
        $branch = $this->branch();
        $active = $this->makeTenant($branch, 'Tenant', 'active');
        $inactive = $this->makeTenant($branch, 'Tenant', 'none');
        $openCounter = $this->makeTenant($branch, 'Open Counter', 'active');
        $manager = $this->makeUser('manager', $branch);

        // Mode default (kerja): extraCustomer & pameran tersedia di pools
        $kerjaProps = $this->actingAs($manager)
            ->get('/permit-requests/create')
            ->assertOk()
            ->viewData('page')['props'];

        $this->assertEqualsCanonicalizing(
            [$active->id, $openCounter->id],
            collect($kerjaProps['tenants'])->pluck('id')->all()
        );
        $this->assertSame([$inactive->id], collect($kerjaProps['tenantPools']['extraCustomer'])->pluck('id')->all());
        $this->assertSame([$openCounter->id], collect($kerjaProps['tenantPools']['pameran'])->pluck('id')->all());

        // Mode pameran: tenants berisi Open Counter, active pool berisi tenant aktif
        $pameranProps = $this->actingAs($manager)
            ->get('/permit-requests/create?mode=pameran')
            ->assertOk()
            ->viewData('page')['props'];

        $this->assertSame([$openCounter->id], collect($pameranProps['tenants'])->pluck('id')->all());
        $this->assertEqualsCanonicalizing(
            [$active->id, $openCounter->id],
            collect($pameranProps['tenantPools']['active'])->pluck('id')->all()
        );
        $this->assertSame([$inactive->id], collect($pameranProps['tenantPools']['extraCustomer'])->pluck('id')->all());

        // Mode customer: tenants berisi aktif + non-aktif, inactiveCustomerIds menyimpan ID non-aktif
        $customerProps = $this->actingAs($manager)
            ->get('/permit-requests/create?mode=customer')
            ->assertOk()
            ->viewData('page')['props'];

        $this->assertEqualsCanonicalizing(
            [$active->id, $inactive->id, $openCounter->id],
            collect($customerProps['tenants'])->pluck('id')->all()
        );
        $this->assertSame([$inactive->id], $customerProps['tenantPools']['inactiveCustomerIds']);
        $this->assertSame([$openCounter->id], collect($customerProps['tenantPools']['pameran'])->pluck('id')->all());
    }

    public function test_locked_marketing_user_does_not_receive_tenant_pools(): void
    {
        $branch = $this->branch();
        $this->makeTenant($branch, 'Tenant', 'active');
        $openCounter = $this->makeTenant($branch, 'Open Counter', 'active');
        $marketing = $this->makeUser('marketing', $branch);

        $props = $this->actingAs($marketing)
            ->get('/permit-requests/create')
            ->assertOk()
            ->viewData('page')['props'];

        $this->assertTrue($props['isMarketingLocked']);
        $this->assertFalse($props['canChooseMode']);
        $this->assertNull($props['tenantPools']);
        $this->assertSame([$openCounter->id], collect($props['tenants'])->pluck('id')->all());
    }
}

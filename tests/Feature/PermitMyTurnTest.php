<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Department;
use App\Models\PermitRequest;
use App\Models\Position;
use App\Models\ProductCategory;
use App\Models\Tenancy;
use App\Models\Tenant;
use App\Models\TenantCategory;
use App\Models\Unit;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class PermitMyTurnTest extends TestCase
{
    use RefreshDatabase;

    private function seedContext(): array
    {
        $this->seed(PermissionSeeder::class);

        $branch = Branch::create(['name' => 'Cabang Test', 'code' => 'TST']);
        $tenancyDept = Department::create(['name' => 'Tenancy', 'code' => 'TNC', 'branch_id' => $branch->id]);
        $marketingDept = Department::create(['name' => 'Marketing', 'code' => 'MKT', 'branch_id' => $branch->id]);
        $bsDept = Department::create(['name' => 'Building Service', 'code' => 'BS', 'branch_id' => $branch->id]);

        $staffPos = Position::create(['name' => 'Staff']);
        $managerPos = Position::create(['name' => 'Manager']);

        $tc = TenantCategory::create(['name' => 'Tenant']);
        $pc = ProductCategory::create(['name' => 'Retail']);
        $unit = Unit::create(['branch_id' => $branch->id, 'floor' => '1', 'unit_number' => '10', 'unit_code' => '1-10', 'is_active' => true]);
        $tenant = Tenant::create([
            'name' => 'Toko Uji',
            'branch_id' => $branch->id,
            'tenant_category_id' => $tc->id,
            'product_category_id' => $pc->id,
            'is_active' => true,
        ]);
        Tenancy::create(['unit_id' => $unit->id, 'tenant_id' => $tenant->id, 'status' => 'active', 'start_date' => '2026-01-01']);

        $makeUser = function (string $name, string $role, Department $dept, Position $pos) use ($branch): User {
            $u = User::create([
                'name' => $name,
                'email' => Str::slug($name).'-'.Str::random(4).'@t.id',
                'employee_number' => 'U-'.Str::upper(Str::random(6)),
                'branch_id' => $branch->id,
                'department_id' => $dept->id,
                'position_id' => $pos->id,
                'password' => bcrypt('x'),
                'is_active' => true,
            ]);
            $u->assignRole($role);

            return $u;
        };

        return [
            'branch' => $branch,
            'tenant' => $tenant,
            'tenancyDept' => $tenancyDept,
            'marketingDept' => $marketingDept,
            'bsDept' => $bsDept,
            'tenancyStaff' => $makeUser('Tenancy Staff', 'tenancy_staff', $tenancyDept, $staffPos),
            'tenancyManager' => $makeUser('Tenancy Manager', 'manager', $tenancyDept, $managerPos),
            'marketingStaff' => $makeUser('Marketing Staff', 'marketing', $marketingDept, $staffPos),
            'marketingManager' => $makeUser('Marketing Manager', 'manager', $marketingDept, $managerPos),
        ];
    }

    private function createPermitWithSteps(Branch $branch, Tenant $tenant, User $creator, array $activityTypes, string $requestDate, array $steps): PermitRequest
    {
        $permit = PermitRequest::create([
            'permit_number' => 'TST/'.Str::upper(Str::random(8)).'/2026',
            'activity_types' => $activityTypes,
            'request_date' => $requestDate,
            'branch_id' => $branch->id,
            'tenant_id' => $tenant->id,
            'store_name_snapshot' => $tenant->name,
            'work_start_date' => now()->toDateString(),
            'work_end_date' => now()->addDays(2)->toDateString(),
            'requested_by_type' => User::class,
            'requested_by_id' => $creator->id,
            'status' => 'pending',
            'barcode_token' => (string) Str::uuid(),
        ]);

        foreach ($steps as $idx => $step) {
            $permit->approvals()->create([
                'step_key' => $step['step_key'],
                'label' => $step['label'],
                'department_id' => $step['department_id'],
                'status' => $step['status'],
                'order' => $idx + 1,
            ]);
        }

        return $permit;
    }

    public function test_marketing_staff_tidak_mendapat_false_positive_my_turn_pada_step_marketing(): void
    {
        $ctx = $this->seedContext();
        $pameran = $this->createPermitWithSteps(
            $ctx['branch'],
            $ctx['tenant'],
            $ctx['marketingStaff'],
            ['pameran'],
            '2026-10-01',
            [
                ['step_key' => 'marketing', 'label' => 'Approval Marketing', 'department_id' => $ctx['marketingDept']->id, 'status' => 'pending'],
                ['step_key' => 'bs', 'label' => 'Approval BS', 'department_id' => $ctx['bsDept']->id, 'status' => 'pending'],
            ]
        );

        $staffProps = $this->actingAs($ctx['marketingStaff'])->get('/permit-requests')->assertOk()->viewData('page')['props'];
        $this->assertSame(0, $staffProps['summary']['my_turn']);
        $this->assertFalse($staffProps['permits']['data'][0]['is_my_turn']);

        $staffMyTurn = $this->actingAs($ctx['marketingStaff'])->get('/permit-requests?my_turn=1')->assertOk()->viewData('page')['props'];
        $this->assertCount(0, $staffMyTurn['permits']['data']);

        $mgrProps = $this->actingAs($ctx['marketingManager'])->get('/permit-requests')->assertOk()->viewData('page')['props'];
        $this->assertSame(1, $mgrProps['summary']['my_turn']);
        $this->assertTrue($mgrProps['permits']['data'][0]['is_my_turn']);

        $mgrMyTurn = $this->actingAs($ctx['marketingManager'])->get('/permit-requests?my_turn=1')->assertOk()->viewData('page')['props'];
        $this->assertCount(1, $mgrMyTurn['permits']['data']);
        $this->assertSame($pameran->id, $mgrMyTurn['permits']['data'][0]['id']);
    }

    public function test_tenancy_staff_tidak_mendapat_giliran_tenant_manager_dan_filter_my_turn_akurat(): void
    {
        $ctx = $this->seedContext();

        $waitingTenancy = $this->createPermitWithSteps(
            $ctx['branch'],
            $ctx['tenant'],
            $ctx['tenancyStaff'],
            ['kerja'],
            '2026-10-01',
            [
                ['step_key' => 'tenancy', 'label' => 'Approval Tenancy', 'department_id' => $ctx['tenancyDept']->id, 'status' => 'pending'],
                ['step_key' => 'tenant_manager', 'label' => 'Approval Manager Tenant', 'department_id' => $ctx['tenancyDept']->id, 'status' => 'pending'],
            ]
        );

        $waitingManager = $this->createPermitWithSteps(
            $ctx['branch'],
            $ctx['tenant'],
            $ctx['tenancyStaff'],
            ['fit_out'],
            '2026-10-02',
            [
                ['step_key' => 'tenancy', 'label' => 'Approval Tenancy', 'department_id' => $ctx['tenancyDept']->id, 'status' => 'approved'],
                ['step_key' => 'tenant_manager', 'label' => 'Approval Manager Tenant', 'department_id' => $ctx['tenancyDept']->id, 'status' => 'pending'],
            ]
        );

        $staffAll = $this->actingAs($ctx['tenancyStaff'])->get('/permit-requests')->assertOk()->viewData('page')['props'];
        $this->assertSame(1, $staffAll['summary']['my_turn']);
        $rows = collect($staffAll['permits']['data'])->keyBy('id');
        $this->assertTrue($rows[$waitingTenancy->id]['is_my_turn']);
        $this->assertFalse($rows[$waitingManager->id]['is_my_turn']);

        $staffFiltered = $this->actingAs($ctx['tenancyStaff'])->get('/permit-requests?my_turn=1')->assertOk()->viewData('page')['props'];
        $this->assertCount(1, $staffFiltered['permits']['data']);
        $this->assertSame($waitingTenancy->id, $staffFiltered['permits']['data'][0]['id']);

        $mgrFiltered = $this->actingAs($ctx['tenancyManager'])->get('/permit-requests?my_turn=1')->assertOk()->viewData('page')['props'];
        $mgrIds = collect($mgrFiltered['permits']['data'])->pluck('id')->all();
        $this->assertContains($waitingManager->id, $mgrIds);
    }

    public function test_marketing_dapat_menyaring_pameran_berdasarkan_rentang_tanggal(): void
    {
        $ctx = $this->seedContext();
        $oct1 = $this->createPermitWithSteps(
            $ctx['branch'],
            $ctx['tenant'],
            $ctx['marketingStaff'],
            ['pameran'],
            '2026-10-01',
            [['step_key' => 'marketing', 'label' => 'Approval Marketing', 'department_id' => $ctx['marketingDept']->id, 'status' => 'pending']]
        );
        $this->createPermitWithSteps(
            $ctx['branch'],
            $ctx['tenant'],
            $ctx['marketingStaff'],
            ['pameran'],
            '2026-10-20',
            [['step_key' => 'marketing', 'label' => 'Approval Marketing', 'department_id' => $ctx['marketingDept']->id, 'status' => 'pending']]
        );

        $res = $this->actingAs($ctx['marketingStaff'])
            ->get('/permit-requests?date_from=2026-10-01&date_to=2026-10-05')
            ->assertOk();

        $props = $res->viewData('page')['props'];
        $this->assertSame('pameran', $props['categoryLocked']);
        $this->assertCount(1, $props['permits']['data']);
        $this->assertSame($oct1->id, $props['permits']['data'][0]['id']);
    }
}

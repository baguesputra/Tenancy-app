<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\ChecklistTemplate;
use App\Models\Department;
use App\Models\Inspection;
use App\Models\InspectionSession;
use App\Models\ProductCategory;
use App\Models\Tenancy;
use App\Models\Tenant;
use App\Models\TenantCategory;
use App\Models\Unit;
use App\Models\User;
use Inertia\Testing\AssertableInertia as Assert;
use Database\Seeders\DepartmentSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class InspectionSessionTeamTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(DepartmentSeeder::class);
    }

    private function makeUser(string $deptName, ?Branch $branch = null, array $perms = []): User
    {
        foreach ($perms as $p) {
            Permission::firstOrCreate(['name' => $p, 'guard_name' => 'web']);
        }
        $branch ??= Branch::firstOrCreate(['code' => 'TST'], ['name' => 'Cabang Test']);
        $dept = Department::where('name', $deptName)->firstOrFail();
        $user = User::create([
            'name' => $deptName.' '.uniqid(),
            'email' => uniqid().'@t.id',
            'employee_number' => 'U-'.uniqid(),
            'branch_id' => $branch->id,
            'department_id' => $dept->id,
            'is_active' => true,
            'password' => bcrypt('password'),
        ]);
        if ($perms !== []) {
            $role = Role::firstOrCreate(['name' => 'sidak_role_'.uniqid(), 'guard_name' => 'web']);
            $role->syncPermissions($perms);
            $user->assignRole($role);
        }

        return $user;
    }

    public function test_store_creates_session_with_pic_and_team(): void
    {
        $creator = $this->makeUser('Tenancy', null, ['sidak.view', 'sidak.manage', 'sidak.answer']);
        $bs = $this->makeUser('Building Service');
        $eng = $this->makeUser('Engineering');
        $sec = $this->makeUser('Security');

        $res = $this->actingAs($creator)->post('/inspection-sessions', [
            'participant_ids' => [$bs->id, $eng->id, $sec->id],
            'notes' => 'Sidak rutin mingguan',
        ]);

        $res->assertRedirect();
        $session = InspectionSession::latest()->first();
        $this->assertSame($creator->id, $session->user_id);
        $this->assertSame($creator->name, $session->creator_name_snapshot);
        $this->assertSame($creator->name, $session->pic_name);
        $this->assertSame('Sidak rutin mingguan', $session->notes);
        $this->assertSame(
            [$bs->id, $eng->id, $sec->id],
            $session->participants()->orderBy('user_id')->pluck('user_id')->all()
        );
        $this->assertSame(
            ['Building Service', 'Engineering', 'Security'],
            $session->participants()->orderBy('user_id')->pluck('department_name_snapshot')->all()
        );
    }

    public function test_pic_snapshot_immutable_when_user_renamed(): void
    {
        $creator = $this->makeUser('Tenancy', null, ['sidak.view', 'sidak.manage', 'sidak.answer']);
        $bs = $this->makeUser('Building Service');
        $oldName = $creator->name;

        $this->actingAs($creator)->post('/inspection-sessions', [
            'participant_ids' => [$bs->id],
        ])->assertRedirect();

        $creator->update(['name' => 'Nama Baru']);
        $session = InspectionSession::latest()->first();

        $this->assertSame($oldName, $session->fresh()->pic_name);
    }

    public function test_show_mengurutkan_tim_sesuai_urutan_divisi(): void
    {
        $creator = $this->makeUser('Tenancy', null, ['sidak.view', 'sidak.manage', 'sidak.answer']);
        $sec = $this->makeUser('Security');
        $bs = $this->makeUser('Building Service');
        $eng = $this->makeUser('Engineering');

        // Disimpan terbalik dari urutan divisi, supaya tes gagal bila urutan ikut DB.
        $this->actingAs($creator)->post('/inspection-sessions', [
            'participant_ids' => [$sec->id, $eng->id, $bs->id],
        ])->assertRedirect();
        $session = InspectionSession::latest()->first();

        $this->actingAs($creator)->get("/inspection-sessions/{$session->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('departmentOrder', ['Building Service', 'Engineering', 'Security'])
            );
    }

    public function test_show_mengirim_foto_peserta(): void
    {
        $creator = $this->makeUser('Tenancy', null, ['sidak.view', 'sidak.manage', 'sidak.answer']);
        $bs = $this->makeUser('Building Service');
        $bs->update(['photo_url' => 'https://foto.example/bs.jpg']);

        $this->actingAs($creator)->post('/inspection-sessions', [
            'participant_ids' => [$bs->id],
        ])->assertRedirect();
        $session = InspectionSession::latest()->first();

        // Foto dibaca langsung dari user, bukan di-snapshot: ganti foto tetap tampil.
        $bs->update(['photo_url' => 'https://foto.example/bs-baru.jpg']);

        $this->actingAs($creator)->get("/inspection-sessions/{$session->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('InspectionSessions/Show')
                ->where('session.participants.0.user.photo_url', 'https://foto.example/bs-baru.jpg')
            );
    }

    public function test_store_rejects_invalid_participants(): void
    {
        $creator = $this->makeUser('Tenancy', null, ['sidak.view', 'sidak.manage', 'sidak.answer']);
        $marketing = $this->makeUser('Marketing');
        $otherBranch = Branch::create(['name' => 'Luar', 'code' => 'LUAR']);
        $outsider = $this->makeUser('Security', $otherBranch);

        // divisi luar BS/Engineering/Security
        $this->actingAs($creator)->from('/inspection-sessions/create')
            ->post('/inspection-sessions', ['participant_ids' => [$marketing->id]])
            ->assertSessionHasErrors('participant_ids');

        // beda cabang
        $this->actingAs($creator)->from('/inspection-sessions/create')
            ->post('/inspection-sessions', ['participant_ids' => [$outsider->id]])
            ->assertSessionHasErrors('participant_ids');

        // PIC tidak boleh dipilih sebagai peserta
        $this->actingAs($creator)->from('/inspection-sessions/create')
            ->post('/inspection-sessions', ['participant_ids' => [$creator->id]])
            ->assertSessionHasErrors('participant_ids');

        // minimal 1 peserta
        $this->actingAs($creator)->from('/inspection-sessions/create')
            ->post('/inspection-sessions', ['participant_ids' => []])
            ->assertSessionHasErrors('participant_ids');

        $this->assertSame(0, InspectionSession::count());
    }

    public function test_update_participants_while_in_progress(): void
    {
        $creator = $this->makeUser('Tenancy', null, ['sidak.view', 'sidak.manage', 'sidak.answer']);
        $bs = $this->makeUser('Building Service');
        $sec = $this->makeUser('Security');

        $this->actingAs($creator)->post('/inspection-sessions', [
            'participant_ids' => [$bs->id],
        ])->assertRedirect();
        $session = InspectionSession::latest()->first();

        $this->actingAs($creator)
            ->patch("/inspection-sessions/{$session->id}/participants", ['participant_ids' => [$sec->id]])
            ->assertRedirect();

        $this->assertSame([$sec->id], $session->fresh()->participants()->pluck('user_id')->all());
    }

    public function test_update_participants_rejected_when_completed(): void
    {
        $creator = $this->makeUser('Tenancy', null, ['sidak.view', 'sidak.manage', 'sidak.answer']);
        $bs = $this->makeUser('Building Service');
        $sec = $this->makeUser('Security');

        $this->actingAs($creator)->post('/inspection-sessions', [
            'participant_ids' => [$bs->id],
        ])->assertRedirect();
        $session = InspectionSession::latest()->first();

        $this->actingAs($creator)->post("/inspection-sessions/{$session->id}/complete")->assertRedirect();
        $this->actingAs($creator)
            ->patch("/inspection-sessions/{$session->id}/participants", ['participant_ids' => [$sec->id]])
            ->assertStatus(422);

        $this->assertSame([$bs->id], $session->fresh()->participants()->pluck('user_id')->all());
    }

    public function test_create_page_groups_staff_by_department(): void
    {
        $creator = $this->makeUser('Tenancy', null, ['sidak.view', 'sidak.manage', 'sidak.answer']);
        $bs = $this->makeUser('Building Service');

        $res = $this->actingAs($creator)->get('/inspection-sessions/create');
        $res->assertOk();
        $this->assertSame($creator->name, $res->viewData('page')['props']['creatorName']);
        $grouped = $res->viewData('page')['props']['staffByDepartment'];
        $this->assertContains($bs->id, collect($grouped['Building Service'])->pluck('id')->all());
        $this->assertNotContains($creator->id, collect($grouped)->flatten(1)->pluck('id')->all());
    }

    public function test_shared_branch_tenancy_staff_can_collaborate_multiple_sessions_and_track_per_tenant_history(): void
    {
        $branch = Branch::firstOrCreate(['code' => 'TST'], ['name' => 'Cabang Test']);
        $otherBranch = Branch::create(['name' => 'Cabang Lain', 'code' => 'LN']);

        $tenancyA = $this->makeUser('Tenancy', $branch, ['sidak.view', 'sidak.manage', 'sidak.answer']);
        $tenancyB = $this->makeUser('Tenancy', $branch, ['sidak.view', 'sidak.manage', 'sidak.answer']);
        $outsider = $this->makeUser('Tenancy', $otherBranch, ['sidak.view', 'sidak.manage', 'sidak.answer']);
        $bs = $this->makeUser('Building Service', $branch);

        // Opsi 2B: cabang sama boleh punya > 1 sesi in_progress bersamaan (mis. Fashion & F&B)
        $this->actingAs($tenancyA)->post('/inspection-sessions', ['participant_ids' => [$bs->id]])->assertRedirect();
        $this->actingAs($tenancyB)->post('/inspection-sessions', ['participant_ids' => [$bs->id]])->assertRedirect();

        $sessions = InspectionSession::orderBy('created_at')->get();
        $this->assertCount(2, $sessions);
        $sessionA = $sessions[0];

        $tc = TenantCategory::create(['name' => 'Retail']);
        $pc = ProductCategory::create(['name' => 'F&B']);
        $tpl = ChecklistTemplate::create(['name' => 'F&B Std', 'is_active' => true]);
        $tpl->productCategories()->attach($pc->id);

        $unit1 = Unit::create(['branch_id' => $branch->id, 'floor' => 'GF', 'unit_number' => '01', 'unit_code' => 'GF-01', 'is_active' => true]);
        $unit2 = Unit::create(['branch_id' => $branch->id, 'floor' => 'GF', 'unit_number' => '02', 'unit_code' => 'GF-02', 'is_active' => true]);
        $tenant1 = Tenant::create(['name' => 'Tenant Manual', 'branch_id' => $branch->id, 'tenant_category_id' => $tc->id, 'product_category_id' => $pc->id, 'is_active' => true]);
        $tenant2 = Tenant::create(['name' => 'Tenant QR', 'branch_id' => $branch->id, 'tenant_category_id' => $tc->id, 'product_category_id' => $pc->id, 'is_active' => true]);
        Tenancy::create(['unit_id' => $unit1->id, 'tenant_id' => $tenant1->id, 'status' => 'active', 'start_date' => now()->toDateString()]);
        Tenancy::create(['unit_id' => $unit2->id, 'tenant_id' => $tenant2->id, 'status' => 'active', 'start_date' => now()->toDateString()]);

        // Staf A tambah Tenant 1 secara manual di Session A
        $this->actingAs($tenancyA)
            ->post("/inspection-sessions/{$sessionA->id}/tenants", ['tenant_id' => $tenant1->id])
            ->assertRedirect();

        // Staf B (cabang sama) masuk ke Session A, scan QR Tenant 2, dan menyelesaikan Tenant 1 milik Staf A (Opsi 3A)
        $this->actingAs($tenancyB)->get("/inspection-sessions/{$sessionA->id}")->assertOk();
        $this->actingAs($tenancyB)
            ->post("/inspection-sessions/{$sessionA->id}/scan", ['token' => $unit2->scannableCode->token])
            ->assertRedirect();

        $insp1 = Inspection::where('tenant_id', $tenant1->id)->firstOrFail();
        $insp2 = Inspection::where('tenant_id', $tenant2->id)->firstOrFail();

        $this->assertSame($tenancyA->id, $insp1->inspected_by);
        $this->assertSame($tenancyA->name, $insp1->inspector_name_snapshot);
        $this->assertSame('manual', $insp1->added_via);

        $this->assertSame($tenancyB->id, $insp2->inspected_by);
        $this->assertSame($tenancyB->name, $insp2->inspector_name_snapshot);
        $this->assertSame('qr', $insp2->added_via);

        // Staf B selesaikan checklist Tenant 1 + selesaikan Session A
        $this->actingAs($tenancyB)->post("/inspections/{$insp1->id}/complete")->assertRedirect();
        $this->actingAs($tenancyB)->post("/inspection-sessions/{$sessionA->id}/complete")->assertRedirect();

        $insp1->refresh();
        $sessionA->refresh();

        $this->assertSame($tenancyB->id, $insp1->completed_by);
        $this->assertSame($tenancyB->name, $insp1->completed_by_name_snapshot);
        $this->assertSame($tenancyA->id, $sessionA->user_id);
        $this->assertSame($tenancyA->name, $sessionA->creator_name_snapshot);
        $this->assertSame($tenancyB->id, $sessionA->completed_by);
        $this->assertSame($tenancyB->name, $sessionA->completed_by_name_snapshot);

        // Lintas cabang tetap 403
        $this->actingAs($outsider)->get("/inspection-sessions/{$sessionA->id}")->assertForbidden();
        $this->actingAs($outsider)->get("/inspections/{$insp1->id}")->assertForbidden();
    }
}

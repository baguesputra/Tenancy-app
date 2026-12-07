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
use App\Services\NotificationService;
use App\Services\PermitRequestService;
use Carbon\Carbon;
use Database\Seeders\DepartmentSeeder;
use Database\Seeders\TenantCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class PermitRequestFormTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(TenantCategorySeeder::class);
        $this->seed(DepartmentSeeder::class);
        config(['permit.enabled' => true]);
        Carbon::setTestNow(Carbon::create(2026, 9, 29, 10, 0, 0, 'Asia/Makassar'));
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function makeUser(array $roles = ['tenancy_staff']): User
    {
        foreach (['permits.view', 'permits.create', 'permits.revise', 'permits.approve', 'permits.inspect'] as $p) {
            Permission::firstOrCreate(['name' => $p, 'guard_name' => 'web']);
        }
        $branch = Branch::firstOrCreate(['code' => 'TST'], ['name' => 'Cabang Test']);
        $dept = Department::firstOrCreate(['name' => 'Tenancy']);
        $user = User::create([
            'name' => 'Test User',
            'email' => 'test'.uniqid().'@t.id',
            'employee_number' => 'TST-'.uniqid(),
            'branch_id' => $branch->id,
            'department_id' => $dept->id,
            'password' => bcrypt('password'),
        ]);
        foreach ($roles as $role) {
            $r = Role::firstOrCreate(['name' => $role, 'guard_name' => 'web']);
            $r->syncPermissions(['permits.view', 'permits.create', 'permits.revise', 'permits.approve', 'permits.inspect']);
            $user->assignRole($role);
        }

        return $user;
    }

    private function payload(array $overrides = []): array
    {
        $cat = TenantCategory::firstOrCreate(['name' => 'Tenant']);
        $pc = ProductCategory::firstOrCreate(['name' => 'Retail']);
        $branch = Branch::firstOrCreate(['code' => 'TST'], ['name' => 'Cabang Test']);
        $unit = Unit::create([
            'branch_id' => $branch->id, 'floor' => 'GF',
            'unit_number' => uniqid(), 'unit_code' => 'GF-'.uniqid(), 'is_active' => true,
        ]);
        $tenant = Tenant::create([
            'name' => 'Test Tenant '.uniqid(),
            'branch_id' => $branch->id,
            'tenant_category_id' => $cat->id,
            'product_category_id' => $pc->id,
            'is_active' => true,
        ]);
        Tenancy::create([
            'unit_id' => $unit->id, 'tenant_id' => $tenant->id,
            'status' => 'active', 'start_date' => Carbon::today()->toDateString(),
        ]);

        return array_merge([
            'tenant_id' => $tenant->id,
            'activity_types' => ['kerja'],
            'request_date' => Carbon::today()->toDateString(),
            'work_start_date' => Carbon::today()->toDateString(),
            'work_end_date' => Carbon::today()->toDateString(),
            'worker_count' => 3,
            'goods' => [['description' => 'Kabel', 'quantity_note' => '2', 'unit' => 'roll']],
        ], $overrides);
    }

    public function test_worker_count_wajib_diisi(): void
    {
        $user = $this->makeUser();
        $payload = $this->payload();
        unset($payload['worker_count']);

        $this->actingAs($user)
            ->from('/permit-requests/create')
            ->post('/permit-requests', $payload)
            ->assertSessionHasErrors('worker_count');

        $this->actingAs($user)
            ->from('/permit-requests/create')
            ->post('/permit-requests', $this->payload(['worker_count' => 0]))
            ->assertSessionHasErrors('worker_count');
    }

    public function test_jenis_kegiatan_split_diterima_dan_tersimpan(): void
    {
        $user = $this->makeUser();

        $this->actingAs($user)
            ->from('/permit-requests/create')
            ->post('/permit-requests', $this->payload([
                'activity_types' => ['masuk_barang', 'keluar_alat', 'fit_out', 'renovasi'],
            ]))
            ->assertRedirect();

        $permit = PermitRequest::latest('id')->firstOrFail();
        $this->assertSame(['masuk_barang', 'keluar_alat', 'fit_out', 'renovasi'], $permit->activity_types);
        $this->assertSame(3, (int) $permit->worker_count);
        $this->assertSame('roll', $permit->goods()->first()->unit);

        // Nilai gabungan lama ditolak.
        $this->actingAs($user)
            ->from('/permit-requests/create')
            ->post('/permit-requests', $this->payload(['activity_types' => ['masuk_keluar_barang']]))
            ->assertSessionHasErrors('activity_types.0');
    }

    public function test_tanggal_selesai_maksimal_7_hari_untuk_form_umum(): void
    {
        $user = $this->makeUser();
        $start = Carbon::today()->toDateString();

        $this->actingAs($user)
            ->from('/permit-requests/create')
            ->post('/permit-requests', $this->payload([
                'work_start_date' => $start,
                'work_end_date' => Carbon::today()->addDays(6)->toDateString(),
            ]))
            ->assertSessionHasNoErrors();

        $this->actingAs($user)
            ->from('/permit-requests/create')
            ->post('/permit-requests', $this->payload([
                'work_start_date' => $start,
                'work_end_date' => Carbon::today()->addDays(7)->toDateString(),
            ]))
            ->assertSessionHasErrors('work_end_date');

        $this->actingAs($user)
            ->from('/permit-requests/create')
            ->post('/permit-requests', $this->payload([
                'work_start_date' => Carbon::today()->addDays(3)->toDateString(),
                'work_end_date' => Carbon::today()->addDays(1)->toDateString(),
            ]))
            ->assertSessionHasErrors('work_end_date');

        $this->assertDatabaseCount('permit_requests', 1);
    }

    public function test_kegiatan_tidak_dibatasi_7_hari(): void
    {
        $user = $this->makeUser();

        $this->actingAs($user)
            ->from('/permit-requests/create')
            ->post('/permit-requests', $this->payload([
                'form_mode' => 'kegiatan',
                'kegiatan_type' => 'event',
                'event_name' => 'Launching Produk',
                'event_area' => 'Atrium Utama',
                'pic_name' => 'Ibu Mila',
                'work_start_date' => Carbon::today()->toDateString(),
                'work_end_date' => Carbon::today()->addDays(10)->toDateString(),
            ]))
            ->assertSessionHasNoErrors();

        $this->assertDatabaseCount('permit_requests', 1);
    }

    public function test_fit_out_dan_pull_out_tidak_bisa_dipilih_bersamaan(): void
    {
        $user = $this->makeUser();

        $this->actingAs($user)
            ->from('/permit-requests/create')
            ->post('/permit-requests', $this->payload(['activity_types' => ['fit_out', 'pull_out']]))
            ->assertSessionHasErrors(['activity_types' => 'Fit Out dan Pull Out hanya bisa dipilih salah satu.']);

        $this->assertDatabaseCount('permit_requests', 0);
    }

    public function test_fit_out_atau_pull_out_tetap_bisa_diajukan_sendiri(): void
    {
        $user = $this->makeUser();

        foreach (['fit_out', 'pull_out'] as $type) {
            $this->actingAs($user)
                ->from('/permit-requests/create')
                ->post('/permit-requests', $this->payload(['activity_types' => [$type]]))
                ->assertSessionHasNoErrors();
        }

        $this->assertDatabaseCount('permit_requests', 2);
        $this->assertSame(
            [['fit_out'], ['pull_out']],
            PermitRequest::orderBy('id')->get()->pluck('activity_types')->all(),
        );
    }

    public function test_security_diblokir_saat_foto_ktp_kurang(): void
    {
        Storage::fake('public');
        $securityDept = Department::firstOrCreate(['name' => 'Security']);
        foreach (['Tenancy', 'Building Service'] as $d) {
            Department::firstOrCreate(['name' => $d]);
        }

        $staff = $this->makeUser();
        $permit = app(PermitRequestService::class)->create($this->payload(['goods' => []]), $staff);
        $this->assertSame(3, (int) $permit->worker_count);
        $this->assertSame(0, $permit->workers()->count());

        $guard = $this->makeUser();
        $guard->update(['department_id' => $securityDept->id]);

        // Tanpa foto KTP → ditolak.
        $this->actingAs($guard)
            ->post("/permit-requests/{$permit->id}/complete-security-check")
            ->assertSessionHasErrors('security');

        // 1 foto (< 3) → masih ditolak.
        $this->actingAs($guard)->post("/permit-requests/{$permit->id}/ktp-photos", [
            'photo' => UploadedFile::fake()->image('ktp1.jpg'),
        ])->assertRedirect();
        $this->actingAs($guard)
            ->post("/permit-requests/{$permit->id}/complete-security-check")
            ->assertSessionHasErrors('security');

        // 3 foto (= jumlah) → lolos.
        for ($i = 2; $i <= 3; $i++) {
            $this->actingAs($guard)->post("/permit-requests/{$permit->id}/ktp-photos", [
                'photo' => UploadedFile::fake()->image("ktp{$i}.jpg"),
            ])->assertRedirect();
        }
        // Tahap tenancy + BS disetujui dulu agar status bisa completed.
        $permit->approvals()->where('step_key', '!=', 'security')->update(['status' => 'approved']);
        $this->actingAs($guard)
            ->post("/permit-requests/{$permit->id}/complete-security-check")
            ->assertRedirect();
        $this->assertSame('completed', $permit->fresh()->status);
    }

    public function test_flag_manager_menambah_step_setelah_tenancy(): void
    {
        $staff = $this->makeUser();

        $this->actingAs($staff)
            ->from('/permit-requests/create')
            ->post('/permit-requests', $this->payload(['needs_manager_approval' => true]))
            ->assertRedirect();

        $permit = PermitRequest::latest('id')->firstOrFail();
        $this->assertTrue((bool) $permit->needs_manager_approval);
        $this->assertSame(
            ['tenancy', 'tenant_manager', 'bs', 'security'],
            $permit->approvals()->orderBy('order')->pluck('step_key')->all()
        );

        $biasa = app(PermitRequestService::class)->create($this->payload(), $staff);
        $this->assertSame(
            ['tenancy', 'bs', 'security'],
            $biasa->approvals()->orderBy('order')->pluck('step_key')->all()
        );
    }

    public function test_approve_manager_hanya_oleh_role_manager_tenancy(): void
    {
        $staff = $this->makeUser();
        $permit = app(PermitRequestService::class)->create($this->payload(['needs_manager_approval' => true]), $staff);
        $steps = $permit->approvals()->orderBy('order')->get()->keyBy('step_key');

        // Tahap tenancy otomatis disetujui saat pengajuan oleh Tenancy.
        $this->assertSame('approved', $steps['tenancy']->status);
        $this->assertSame($staff->id, $steps['tenancy']->approved_by);

        // Staff tenancy biasa tidak boleh approve tahap manager.
        $this->actingAs($staff)
            ->post("/approvals/{$steps['tenant_manager']->id}/approve")
            ->assertSessionHasErrors('approval');
        $this->assertSame('pending', $steps['tenant_manager']->fresh()->status);

        // Manager tenancy boleh.
        $manager = $this->makeUser(['manager']);
        $this->actingAs($manager)->post("/approvals/{$steps['tenant_manager']->id}/approve")->assertRedirect();
        $this->assertSame('approved', $steps['tenant_manager']->fresh()->status);
    }

    public function test_migrasi_area_jadi_vendor(): void
    {
        $branch = Branch::firstOrCreate(['code' => 'TST'], ['name' => 'Cabang Test']);
        $staff = $this->makeUser();
        $legacy = PermitRequest::create([
            'permit_number' => 'LEG-'.uniqid(),
            'activity_types' => ['kerja'],
            'request_date' => Carbon::today()->toDateString(),
            'tenant_id' => null,
            'branch_id' => $branch->id,
            'store_name_snapshot' => 'Atrium Utama',
            'is_external' => false,
            'contractor_company' => null,
            'requested_by_type' => User::class,
            'requested_by_id' => $staff->id,
            'barcode_token' => uniqid(),
            'status' => 'pending',
        ]);

        $migration = include database_path('migrations/2026_10_13_090100_merge_permit_area_into_vendor.php');
        $migration->up();

        $this->assertTrue((bool) $legacy->fresh()->is_external);

        $res = $this->actingAs($staff)->get('/permit-requests?category=vendor')->assertOk();
        $numbers = collect($res->viewData('page')['props']['permits']['data'])->pluck('permit_number')->all();
        $this->assertContains($legacy->permit_number, $numbers);

        $res = $this->actingAs($staff)->get('/permit-requests?category=tenant')->assertOk();
        $numbers = collect($res->viewData('page')['props']['permits']['data'])->pluck('permit_number')->all();
        $this->assertNotContains($legacy->permit_number, $numbers);
    }

    public function test_customer_form_approval_requires_tenancy_department(): void
    {
        $tenancyUser = $this->makeUser();
        $bsDept = Department::firstOrCreate(['name' => 'Building Service']);
        $bsUser = User::create([
            'name' => 'BS Approver',
            'email' => 'bs'.uniqid().'@t.id',
            'employee_number' => 'BS-'.uniqid(),
            'branch_id' => $tenancyUser->branch_id,
            'department_id' => $bsDept->id,
            'password' => bcrypt('password'),
        ]);
        $bsUser->assignRole('tenancy_staff');

        $permit = app(PermitRequestService::class)->create($this->payload([
            'activity_types' => ['customer_form'],
            'worker_count' => 1,
            'goods' => [],
        ]), $tenancyUser);

        $step = $permit->approvals()->where('step_key', 'tenancy')->firstOrFail();
        $this->assertSame('approved', $step->status);
        $this->assertSame('completed', $permit->fresh()->status);

        // Uji guard departemen pada data legacy berstatus pending.
        $step->update(['status' => 'pending', 'approved_by' => null, 'approved_at' => null]);
        $permit->update(['status' => 'pending']);

        $this->actingAs($bsUser)
            ->post("/approvals/{$step->id}/approve")
            ->assertSessionHasErrors('approval');
        $this->assertSame('pending', $step->fresh()->status);

        $this->actingAs($tenancyUser)
            ->post("/approvals/{$step->id}/approve")
            ->assertRedirect();
        $this->assertSame('approved', $step->fresh()->status);
    }

    public function test_fit_out_dan_pull_out_bebas_batas_maksimal_opsi_a_saat_buat(): void
    {
        $user = $this->makeUser();
        $start = Carbon::today()->toDateString();

        // Fit Out: 30 hari & > 30 hari lolos (hanya tanggal sebelum mulai yang ditolak).
        $this->actingAs($user)
            ->from('/permit-requests/create')
            ->post('/permit-requests', $this->payload([
                'activity_types' => ['fit_out'],
                'work_start_date' => $start,
                'work_end_date' => Carbon::today()->addDays(29)->toDateString(),
            ]))
            ->assertSessionHasNoErrors();

        $this->actingAs($user)
            ->from('/permit-requests/create')
            ->post('/permit-requests', $this->payload([
                'activity_types' => ['kerja', 'fit_out'],
                'work_start_date' => $start,
                'work_end_date' => Carbon::today()->addDays(44)->toDateString(),
            ]))
            ->assertSessionHasNoErrors();

        // Pull Out: 14 hari & > 14 hari lolos.
        $this->actingAs($user)
            ->from('/permit-requests/create')
            ->post('/permit-requests', $this->payload([
                'activity_types' => ['pull_out'],
                'work_start_date' => $start,
                'work_end_date' => Carbon::today()->addDays(13)->toDateString(),
            ]))
            ->assertSessionHasNoErrors();

        $this->actingAs($user)
            ->from('/permit-requests/create')
            ->post('/permit-requests', $this->payload([
                'activity_types' => ['kerja', 'pull_out'],
                'work_start_date' => $start,
                'work_end_date' => Carbon::today()->addDays(20)->toDateString(),
            ]))
            ->assertSessionHasNoErrors();

        // Tanggal sebelum mulai tetap ditolak untuk Fit Out / Pull Out.
        $this->actingAs($user)
            ->from('/permit-requests/create')
            ->post('/permit-requests', $this->payload([
                'activity_types' => ['fit_out'],
                'work_start_date' => Carbon::today()->addDays(5)->toDateString(),
                'work_end_date' => Carbon::today()->addDays(2)->toDateString(),
            ]))
            ->assertSessionHasErrors('work_end_date');

        $this->assertDatabaseCount('permit_requests', 4);
    }

    public function test_create_auto_approves_tenancy_and_notifies_next_department(): void
    {
        $tenancyStaff = $this->makeUser();
        $bsDept = Department::firstOrCreate(['name' => 'Building Service']);
        $bsUser = User::create([
            'name' => 'BS Staff',
            'email' => 'bs-auto-'.uniqid().'@t.id',
            'employee_number' => 'BSA-'.uniqid(),
            'branch_id' => $tenancyStaff->branch_id,
            'department_id' => $bsDept->id,
            'password' => bcrypt('password'),
        ]);

        $permit = app(PermitRequestService::class)->create($this->payload(['goods' => []]), $tenancyStaff);

        $approvals = $permit->approvals()->orderBy('order')->get()->keyBy('step_key');
        $this->assertSame('approved', $approvals['tenancy']->status);
        $this->assertSame($tenancyStaff->id, $approvals['tenancy']->approved_by);
        $this->assertSame('pending', $approvals['bs']->status);
        $this->assertSame('pending', $permit->status);

        // Notifikasi langsung menuju BS, bukan Tenancy.
        $bsNotifs = $bsUser->notifications()->get();
        $this->assertCount(1, $bsNotifs);
        $this->assertSame('Surat Izin Menunggu Persetujuan', $bsNotifs->first()->data['title'] ?? null);
        $this->assertSame(0, $tenancyStaff->notifications()->count());
    }

    public function test_security_check_resolves_department_per_branch_and_blocks_cross_branch(): void
    {
        Storage::fake('public');

        $branchA = Branch::create(['code' => 'BRA', 'name' => 'Cabang A', 'gate_id' => 101, 'is_active' => true]);
        $branchB = Branch::create(['code' => 'BRB', 'name' => 'Cabang B', 'gate_id' => 202, 'is_active' => true]);

        $secA = Department::create(['name' => 'Security', 'company_gate_id' => 101]);
        $secB = Department::create(['name' => 'Security', 'company_gate_id' => 202]);
        $tenB = Department::create(['name' => 'Tenancy', 'company_gate_id' => 202]);
        Department::create(['name' => 'Building Service', 'company_gate_id' => 202]);

        foreach (['permits.view', 'permits.create', 'permits.approve', 'permits.inspect'] as $p) {
            Permission::firstOrCreate(['name' => $p, 'guard_name' => 'web']);
        }
        $role = Role::firstOrCreate(['name' => 'security_staff', 'guard_name' => 'web']);
        $role->syncPermissions(['permits.view', 'permits.inspect']);

        $guardA = User::create([
            'name' => 'Guard A', 'email' => 'ga@t.id', 'employee_number' => 'GA-1',
            'branch_id' => $branchA->id, 'department_id' => $secA->id, 'password' => bcrypt('x'),
        ]);
        $guardA->assignRole('security_staff');

        $guardB = User::create([
            'name' => 'Guard B', 'email' => 'gb@t.id', 'employee_number' => 'GB-1',
            'branch_id' => $branchB->id, 'department_id' => $secB->id, 'password' => bcrypt('x'),
        ]);
        $guardB->assignRole('security_staff');

        $requesterB = User::create([
            'name' => 'Req B', 'email' => 'rb@t.id', 'employee_number' => 'RB-1',
            'branch_id' => $branchB->id, 'department_id' => $tenB->id, 'password' => bcrypt('x'),
        ]);

        $cat = TenantCategory::firstOrCreate(['name' => 'Tenant']);
        $pc = ProductCategory::firstOrCreate(['name' => 'Retail']);
        $unitB = Unit::create([
            'branch_id' => $branchB->id, 'floor' => 'GF',
            'unit_number' => 'B01', 'unit_code' => 'GF-B01', 'is_active' => true,
        ]);
        $tenantB = Tenant::create([
            'name' => 'Tenant B', 'branch_id' => $branchB->id,
            'tenant_category_id' => $cat->id, 'product_category_id' => $pc->id, 'is_active' => true,
        ]);
        Tenancy::create([
            'unit_id' => $unitB->id, 'tenant_id' => $tenantB->id,
            'status' => 'active', 'start_date' => Carbon::today()->toDateString(),
        ]);

        $permitB = app(PermitRequestService::class)->create([
            'tenant_id' => $tenantB->id,
            'activity_types' => ['kerja'],
            'request_date' => Carbon::today()->toDateString(),
            'work_start_date' => Carbon::today()->toDateString(),
            'work_end_date' => Carbon::today()->toDateString(),
            'worker_count' => 1,
            'goods' => [],
        ], $requesterB);

        $permitB->approvals()->where('step_key', '!=', 'security')->update(['status' => 'approved']);

        // Security cabang A tidak boleh menyentuh permit cabang B (web & mobile API).
        $this->actingAs($guardA)
            ->post("/permit-requests/{$permitB->id}/ktp-photos", [
                'photo' => UploadedFile::fake()->image('ktp.jpg'),
            ])
            ->assertForbidden();
        $this->actingAs($guardA, 'sanctum')
            ->getJson("/api/v1/security/permits/{$permitB->id}")
            ->assertForbidden();

        // Security cabang B boleh menyelesaikan cek fisik meski company_gate_id != null.
        $this->actingAs($guardB, 'sanctum')
            ->getJson("/api/v1/security/permits/{$permitB->id}")
            ->assertOk();
        $this->actingAs($guardB)
            ->post("/permit-requests/{$permitB->id}/ktp-photos", [
                'photo' => UploadedFile::fake()->image('ktp.jpg'),
            ])
            ->assertRedirect();
        $this->actingAs($guardB)
            ->post("/permit-requests/{$permitB->id}/complete-security-check")
            ->assertRedirect();
        $this->assertSame('completed', $permitB->fresh()->status);
    }

    public function test_is_goods_permit_accessor_matches_all_goods_activity_types(): void
    {
        foreach (['masuk_keluar_barang', 'masuk_barang', 'keluar_barang'] as $type) {
            $permit = new PermitRequest(['activity_types' => [$type]]);
            $this->assertTrue($permit->is_goods_permit, "Expected true for {$type}");
        }

        $nonGoods = new PermitRequest(['activity_types' => ['kerja']]);
        $this->assertFalse($nonGoods->is_goods_permit);
    }

    public function test_branch_scoped_staff_cannot_submit_permit_for_other_branch_tenant(): void
    {
        $staff = $this->makeUser();
        $otherBranch = Branch::create(['code' => 'OTH', 'name' => 'Cabang Lain', 'is_active' => true]);
        $cat = TenantCategory::firstOrCreate(['name' => 'Tenant']);
        $pc = ProductCategory::firstOrCreate(['name' => 'Retail']);
        $otherUnit = Unit::create([
            'branch_id' => $otherBranch->id, 'floor' => 'GF',
            'unit_number' => '88', 'unit_code' => 'GF-88', 'is_active' => true,
        ]);
        $otherTenant = Tenant::create([
            'name' => 'Tenant Cabang Lain', 'branch_id' => $otherBranch->id,
            'tenant_category_id' => $cat->id, 'product_category_id' => $pc->id, 'is_active' => true,
        ]);
        Tenancy::create([
            'unit_id' => $otherUnit->id, 'tenant_id' => $otherTenant->id,
            'status' => 'active', 'start_date' => Carbon::today()->toDateString(),
        ]);

        $this->actingAs($staff)
            ->get('/permit-requests/create')
            ->assertOk()
            ->assertDontSee('Tenant Cabang Lain');

        $this->actingAs($staff)
            ->post('/permit-requests', [
                'tenant_id' => $otherTenant->id,
                'activity_types' => ['kerja'],
                'request_date' => Carbon::today()->toDateString(),
                'work_start_date' => Carbon::today()->toDateString(),
                'work_end_date' => Carbon::today()->toDateString(),
                'worker_count' => 1,
                'goods' => [],
            ])
            ->assertForbidden();
    }

    public function test_permit_show_and_pdf_work_for_manager_without_lazy_load_errors(): void
    {
        $manager = $this->makeUser(['manager']);
        $mktDept = Department::firstOrCreate(['name' => 'Marketing']);
        $mgrPos = Position::create(['name' => 'Manager']);
        $manager->update(['department_id' => $mktDept->id, 'position_id' => $mgrPos->id]);

        $payload = $this->payload();
        Tenant::whereKey($payload['tenant_id'])->update(['company_phone' => '0511-999888']);
        $permit = app(PermitRequestService::class)->create($payload, $manager);

        $this->actingAs($manager->fresh())
            ->get("/permit-requests/{$permit->id}")
            ->assertOk();

        $this->actingAs($manager->fresh())
            ->get("/permit-requests/{$permit->id}/pdf")
            ->assertOk();
    }

    public function test_notification_service_skips_inactive_users(): void
    {
        $branch = Branch::firstOrCreate(['code' => 'TST'], ['name' => 'Cabang Test']);
        $dept = Department::firstOrCreate(['name' => 'Tenancy']);

        $activeUser = User::create([
            'name' => 'Aktif', 'email' => 'active-n@t.id', 'employee_number' => 'AN-1',
            'branch_id' => $branch->id, 'department_id' => $dept->id, 'is_active' => true, 'password' => bcrypt('x'),
        ]);
        $inactiveUser = User::create([
            'name' => 'Nonaktif', 'email' => 'inactive-n@t.id', 'employee_number' => 'IN-1',
            'branch_id' => $branch->id, 'department_id' => $dept->id, 'is_active' => false, 'password' => bcrypt('x'),
        ]);

        app(NotificationService::class)->notifyDepartment($dept->id, 'Tes', 'Isi pesan', '/dashboard');

        $this->assertDatabaseHas('notifications', ['notifiable_id' => $activeUser->id]);
        $this->assertDatabaseMissing('notifications', ['notifiable_id' => $inactiveUser->id]);
    }

    public function test_index_category_kerja_combines_tenant_and_vendor_counts(): void
    {
        $staff = $this->makeUser();
        $service = app(PermitRequestService::class);

        $tenantPermit = $service->create($this->payload(['goods' => []]), $staff);
        $vendorPermit = $service->create([
            'activity_types' => ['kerja'],
            'request_date' => Carbon::today()->toDateString(),
            'is_external' => true,
            'contractor_company' => 'PT Kontraktor Test',
            'contractor_pic' => 'Budi',
            'contractor_phone' => '0812345',
            'work_start_date' => Carbon::today()->toDateString(),
            'work_end_date' => Carbon::today()->toDateString(),
            'worker_count' => 1,
        ], $staff);
        $parkirPermit = $service->create([
            'tenant_id' => $tenantPermit->tenant_id,
            'activity_types' => ['langganan_parkir'],
            'request_date' => Carbon::today()->toDateString(),
            'vehicle_plate' => 'DA 9999 XX',
            'vehicle_type' => 'mobil',
            'applicant_name' => 'Siti',
            'applicant_position' => 'Manager',
        ], $staff);

        $res = $this->actingAs($staff)->get('/permit-requests?category=kerja')->assertOk();
        $props = $res->viewData('page')['props'];

        $this->assertSame(2, $props['summary']['counts']['kerja']);
        $this->assertSame(1, $props['summary']['counts']['tenant']);
        $this->assertSame(1, $props['summary']['counts']['vendor']);
        $this->assertSame(1, $props['summary']['counts']['parkir']);
        $this->assertSame(2, $props['summary']['filtered_total']);

        $ids = collect($props['permits']['data'])->pluck('id')->all();
        $this->assertContains($tenantPermit->id, $ids);
        $this->assertContains($vendorPermit->id, $ids);
        $this->assertNotContains($parkirPermit->id, $ids);
    }
}

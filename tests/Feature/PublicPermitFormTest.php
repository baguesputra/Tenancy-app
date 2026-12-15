<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Department;
use App\Models\PermitRequest;
use App\Models\ProductCategory;
use App\Models\PublicFormCounter;
use App\Models\PublicFormInvite;
use App\Models\Tenancy;
use App\Models\Tenant;
use App\Models\TenantCategory;
use App\Models\Unit;
use App\Models\User;
use Carbon\Carbon;
use Database\Seeders\DepartmentSeeder;
use Database\Seeders\TenantCategorySeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\RateLimiter;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class PublicPermitFormTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->seed(TenantCategorySeeder::class);
        $this->seed(DepartmentSeeder::class);
        config(['permit.enabled' => true, 'permit.public_min_fill_seconds' => 3]);
        Carbon::setTestNow(Carbon::create(2026, 12, 7, 10, 0, 0, 'Asia/Makassar'));

        foreach (['permits.view', 'permits.create', 'permits.revise', 'permits.approve'] as $permission) {
            Permission::firstOrCreate(['name' => $permission, 'guard_name' => 'web']);
        }
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    private function branch(string $code = 'DM1', string $name = 'Duta Mall 1'): Branch
    {
        return Branch::firstOrCreate(['code' => $code], ['name' => $name]);
    }

    private function staff(string $roleName = 'tenancy_staff', string $departmentName = 'Tenancy', ?Branch $branch = null): User
    {
        $branch ??= $this->branch();
        $department = Department::firstOrCreate(['name' => $departmentName]);

        $user = User::create([
            'name' => 'User '.$roleName,
            'email' => $roleName.uniqid().'@t.id',
            'employee_number' => strtoupper($roleName).'-'.uniqid(),
            'branch_id' => $branch->id,
            'department_id' => $department->id,
            'password' => bcrypt('password'),
        ]);

        $role = Role::firstOrCreate(['name' => $roleName, 'guard_name' => 'web']);
        $role->syncPermissions(['permits.view', 'permits.create', 'permits.revise', 'permits.approve']);
        $user->assignRole($role);

        return $user;
    }

    private function tenant(Branch $branch, string $name = 'Toko Jaya Abadi'): Tenant
    {
        $unit = Unit::create([
            'branch_id' => $branch->id,
            'floor' => 'GF',
            'block' => 'B',
            'unit_number' => (string) random_int(10, 99).uniqid(),
            'unit_code' => 'GF-B-'.uniqid(),
            'is_active' => true,
        ]);

        $tenant = Tenant::create([
            'name' => $name,
            'branch_id' => $branch->id,
            'tenant_category_id' => TenantCategory::firstOrCreate(['name' => 'Tenant'])->id,
            'product_category_id' => ProductCategory::firstOrCreate(['name' => 'Retail'])->id,
            'is_active' => true,
        ]);

        Tenancy::create([
            'unit_id' => $unit->id,
            'tenant_id' => $tenant->id,
            'status' => 'active',
            'start_date' => Carbon::today()->subMonth()->toDateString(),
        ]);

        return $tenant;
    }

    private function solveQuestion(string $question): string
    {
        if (preg_match('/(\d+)\s*\+\s*(\d+)/', $question, $matches)) {
            return (string) ((int) $matches[1] + (int) $matches[2]);
        }

        $this->fail("Unexpected challenge question format: {$question}");
    }

    private function parkPayload(array $challenge, array $overrides = []): array
    {
        return array_merge([
            '_form_guard' => $challenge['guard'],
            'challenge_answer' => $this->solveQuestion($challenge['question']),
            'website_url' => '',
            'request_date' => Carbon::today()->toDateString(),
            'vehicle_plate' => 'DA 1234 XX',
            'vehicle_type' => 'mobil',
            'pic_name' => 'Budi Santoso',
            'applicant_name' => 'Ani Wijaya',
            'applicant_position' => 'Store Manager',
        ], $overrides);
    }

    private function customerPayload(array $challenge, array $overrides = []): array
    {
        return array_merge([
            '_form_guard' => $challenge['guard'],
            'challenge_answer' => $this->solveQuestion($challenge['question']),
            'website_url' => '',
            'customer_company_name' => 'PT Maju Bersama',
            'customer_invoice_address' => 'Jl. Ahmad Yani No. 10 Banjarmasin',
            'customer_company_phone' => '0511-3251234',
            'customer_npwp_number' => '01.234.567.8-901.000',
            'customer_npwp_name' => 'PT Maju Bersama',
            'customer_npwp_address' => 'Jl. Ahmad Yani No. 10 Banjarmasin',
            'customer_pic_name' => 'Rina Kusuma',
            'customer_pic_position' => 'Finance Lead',
            'customer_pic_ktp' => '6371010101900001',
            'customer_pic_phone' => '081234567890',
            'customer_pic_email' => 'rina@majubersama.co.id',
            'customer_tenant_relation' => 'Brand Alpha',
            'customer_billing_description' => 'Tagihan promosi bulanan',
            'customer_amount' => '1500000',
            'customer_city' => 'Banjarmasin',
            'customer_request_date' => Carbon::today()->toDateString(),
            'customer_notes' => 'Mohon diproses',
        ], $overrides);
    }

    public function test_hub_accessible_to_tenancy_staff_and_blocked_for_marketing(): void
    {
        $branch = $this->branch();
        $staff = $this->staff('tenancy_staff', 'Tenancy', $branch);
        $marketing = $this->staff('marketing', 'Marketing', $branch);

        $this->actingAs($staff)
            ->get('/permit-requests/public-forms')
            ->assertOk();

        $this->actingAs($marketing)
            ->get('/permit-requests/public-forms')
            ->assertForbidden();
    }

    public function test_pola_a_parkir_invite_single_use_creates_pending_tenancy_permit_and_hides_number_from_tenant(): void
    {
        $branch = $this->branch();
        $staff = $this->staff('tenancy_staff', 'Tenancy', $branch);
        $tenant = $this->tenant($branch, 'Toko Kopi Nusantara');

        $this->actingAs($staff)->post('/permit-requests/public-forms/invites', [
            'branch_id' => $branch->id,
            'form_type' => 'parkir',
            'tenant_id' => $tenant->id,
            'max_uses' => 1,
            'expires_hours' => 24,
            'label' => 'PIC Kopi',
        ])->assertRedirect();

        $invite = PublicFormInvite::firstOrFail();

        $viewRes = $this->get("/formulir/undangan/{$invite->token}");
        $viewRes->assertOk();
        $this->assertStringContainsString('noindex', (string) $viewRes->headers->get('X-Robots-Tag'));
        $this->assertSame('no-referrer', $viewRes->headers->get('Referrer-Policy'));
        $this->assertSame('DENY', $viewRes->headers->get('X-Frame-Options'));

        $challenge = $viewRes->viewData('page')['props']['challenge'];

        Carbon::setTestNow(Carbon::now()->addSeconds(5));

        // Attempt parameter tampering (status, permit_number, tenant_id) -> must be ignored / tenant locked
        $submitRes = $this->post("/formulir/undangan/{$invite->token}", $this->parkPayload($challenge, [
            'status' => 'completed',
            'permit_number' => '999/FAKE/XII/2026',
            'tenant_id' => 999999,
        ]));

        $submitRes->assertRedirect(route('public-forms.submitted'));

        $permit = PermitRequest::latest('created_at')->firstOrFail();
        $this->assertStringContainsString('/PRK/', $permit->permit_number);
        $this->assertNotSame('999/FAKE/XII/2026', $permit->permit_number);
        $this->assertSame($tenant->id, $permit->tenant_id);
        $this->assertSame('public_invite', $permit->submission_source);
        $this->assertSame($invite->id, $permit->public_invite_id);
        $this->assertNull($permit->requested_by_id);

        // WAJIB: approval tenancy TIDAK auto-approve
        $approvals = $permit->approvals()->orderBy('order')->get()->keyBy('step_key');
        $this->assertSame('pending', $approvals['tenancy']->status);
        $this->assertSame('pending', $approvals['branch_manager']->status);
        $this->assertSame('pending', $permit->status);

        // Receipt page must NOT expose internal permit_number
        $submittedPage = $this->followRedirects($submitRes);
        $submittedPage->assertOk();
        $props = $submittedPage->viewData('page')['props'];
        $this->assertArrayNotHasKey('permit_number', $props['receipt']);
        $this->assertStringNotContainsString($permit->permit_number, json_encode($props));

        // Second open on max_uses=1 must return 410 Gone
        $this->get("/formulir/undangan/{$invite->token}")->assertStatus(410);

        // Internal staff Show & PDF work without lazy-load or null errors
        $this->actingAs($staff)->get("/permit-requests/{$permit->id}")->assertOk();
        $this->actingAs($staff)->get("/permit-requests/{$permit->id}/pdf?preview=1")->assertOk();
    }

    public function test_pola_a_customer_invite_and_revoke(): void
    {
        $branch = $this->branch();
        $staff = $this->staff('tenancy_staff', 'Tenancy', $branch);

        $this->actingAs($staff)->post('/permit-requests/public-forms/invites', [
            'branch_id' => $branch->id,
            'form_type' => 'customer',
            'max_uses' => 2,
            'expires_hours' => 72,
        ])->assertRedirect();

        $invite = PublicFormInvite::firstOrFail();

        $viewRes = $this->get("/formulir/undangan/{$invite->token}")->assertOk();
        $challenge = $viewRes->viewData('page')['props']['challenge'];

        Carbon::setTestNow(Carbon::now()->addSeconds(5));

        $this->post("/formulir/undangan/{$invite->token}", $this->customerPayload($challenge))
            ->assertRedirect(route('public-forms.submitted'));

        $permit = PermitRequest::latest('created_at')->firstOrFail();
        $this->assertStringContainsString('/CST/', $permit->permit_number);
        $this->assertSame('pending', $permit->status);
        $this->assertSame('pending', $permit->approvals()->where('step_key', 'tenancy')->firstOrFail()->status);

        $this->actingAs($staff)
            ->post("/permit-requests/public-forms/invites/{$invite->id}/revoke")
            ->assertRedirect();

        $this->get("/formulir/undangan/{$invite->token}")->assertStatus(410);
    }

    public function test_pola_b_counter_rotates_daily_enforces_code_and_locks_out_brute_force(): void
    {
        $branch = $this->branch();
        $staff = $this->staff('tenancy_staff', 'Tenancy', $branch);

        $counter = PublicFormCounter::forBranch($branch->id);
        $day1Code = $counter->counter_code;

        // Next day auto-rotation
        Carbon::setTestNow(Carbon::now()->addDay());
        $counter = PublicFormCounter::forBranch($branch->id);
        $this->assertSame(Carbon::today('Asia/Makassar')->toDateString(), $counter->code_date->toDateString());
        $day2Code = $counter->counter_code;

        // Manual rotate works
        $this->actingAs($staff)->post('/permit-requests/public-forms/counter/rotate', [
            'branch_id' => $branch->id,
        ])->assertRedirect();
        $counter->refresh();
        $this->assertNotNull($counter->rotated_by);

        $viewRes = $this->get("/formulir/konter/{$counter->public_token}/parkir")->assertOk();
        $props = $viewRes->viewData('page')['props'];
        $this->assertArrayNotHasKey('tenants', $props);
        $this->assertArrayNotHasKey('counter_code', $props);
        $challenge = $props['challenge'];

        Carbon::setTestNow(Carbon::now()->addSeconds(5));

        // 5 wrong counter_code attempts trigger brute-force lockout on the 6th
        for ($i = 0; $i < 5; $i++) {
            $this->from("/formulir/konter/{$counter->public_token}/parkir")
                ->post("/formulir/konter/{$counter->public_token}/parkir", $this->parkPayload($challenge, [
                    'counter_code' => 'WRONG1',
                    'store_name_snapshot' => 'Toko Tamu',
                ]))
                ->assertSessionHasErrors('counter_code');
        }

        $lockoutRes = $this->from("/formulir/konter/{$counter->public_token}/parkir")
            ->post("/formulir/konter/{$counter->public_token}/parkir", $this->parkPayload($challenge, [
                'counter_code' => $counter->counter_code,
                'store_name_snapshot' => 'Toko Tamu',
            ]));
        $lockoutRes->assertSessionHasErrors('counter_code');
        $this->assertStringContainsString('Terlalu banyak percobaan', session('errors')->first('counter_code'));

        // Clear rate limiters, submit valid counter form (with lowercase + spaces tolerated by verifyCode)
        RateLimiter::clear('pf-counter-fail:'.$branch->id.':127.0.0.1');
        RateLimiter::clear('pf-submit:127.0.0.1');

        $freshView = $this->get("/formulir/konter/{$counter->public_token}/parkir")->assertOk();
        $freshChallenge = $freshView->viewData('page')['props']['challenge'];
        Carbon::setTestNow(Carbon::now()->addSeconds(5));

        $this->post("/formulir/konter/{$counter->public_token}/parkir", $this->parkPayload($freshChallenge, [
            'counter_code' => strtolower($counter->counter_code),
            'store_name_snapshot' => 'Toko Tamu Baru',
            'floor_snapshot' => 'L1',
            'block_snapshot' => 'C',
            'unit_number_snapshot' => '12',
        ]))->assertRedirect(route('public-forms.submitted'));

        $permit = PermitRequest::latest('created_at')->firstOrFail();
        $this->assertNull($permit->tenant_id);
        $this->assertSame('Toko Tamu Baru', $permit->store_name_snapshot);
        $this->assertSame('public_counter', $permit->submission_source);

        // PDF render works safely even when tenant_id is null
        $this->actingAs($staff)->get("/permit-requests/{$permit->id}/pdf?preview=1")->assertOk();

        // Kill switch disables both counter and invite routes
        $this->actingAs($staff)->post('/permit-requests/public-forms/counter/toggle', [
            'branch_id' => $branch->id,
            'is_enabled' => false,
        ])->assertRedirect();

        $this->get("/formulir/konter/{$counter->public_token}/parkir")->assertStatus(403);
        $this->get("/formulir/konter/{$counter->public_token}/customer")->assertStatus(403);

        // Poster PDF preview & download (single + combined 1-page)
        $previewPoster = $this->actingAs($staff)
            ->get("/permit-requests/public-forms/poster/parkir?branch_id={$branch->id}&preview=1")
            ->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $previewPoster->headers->get('Content-Type'));
        $this->assertStringContainsString('inline', (string) $previewPoster->headers->get('Content-Disposition'));

        $combinedPoster = $this->actingAs($staff)
            ->get("/permit-requests/public-forms/poster/all?branch_id={$branch->id}&preview=1")
            ->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $combinedPoster->headers->get('Content-Type'));
        $this->assertStringContainsString('Poster-QR-Form-Publik-', (string) $combinedPoster->headers->get('Content-Disposition'));
        $this->assertSame(1, preg_match_all('/\/Type\s*\/Page\b(?!s)/', (string) $combinedPoster->getContent()));

        // Hub counter QRs & invites return embedded-logo PNG data URIs
        $hub = $this->actingAs($staff)
            ->get("/permit-requests/public-forms?branch_id={$branch->id}")
            ->assertOk();
        $hubCounter = $hub->viewData('page')['props']['counter'];
        $this->assertStringStartsWith('data:image/png;base64,', $hubCounter['parkir_qr']);
        $this->assertStringStartsWith('data:image/png;base64,', $hubCounter['customer_qr']);
    }

    public function test_bot_replay_sqli_formula_injection_and_duplicate_defenses(): void
    {
        $branch = $this->branch();
        $staff = $this->staff('tenancy_staff', 'Tenancy', $branch);
        $tenant = $this->tenant($branch, 'Toko Keamanan');

        $invite = PublicFormInvite::create([
            'token' => PublicFormInvite::generateToken(),
            'branch_id' => $branch->id,
            'form_type' => 'parkir',
            'tenant_id' => $tenant->id,
            'max_uses' => 5,
            'used_count' => 0,
            'expires_at' => now()->addHours(24),
            'created_by' => $staff->id,
        ]);

        // 1. Fast submit (< 3s) blocked
        $v1 = $this->get("/formulir/undangan/{$invite->token}")->assertOk();
        $c1 = $v1->viewData('page')['props']['challenge'];
        $this->from("/formulir/undangan/{$invite->token}")
            ->post("/formulir/undangan/{$invite->token}", $this->parkPayload($c1))
            ->assertSessionHasErrors('challenge_answer');

        // 2. Honeypot filled blocked
        Carbon::setTestNow(Carbon::now()->addSeconds(5));
        $this->from("/formulir/undangan/{$invite->token}")
            ->post("/formulir/undangan/{$invite->token}", $this->parkPayload($c1, ['website_url' => 'https://bot.spam']))
            ->assertSessionHasErrors('challenge_answer');

        // 3. Wrong math answer blocked
        $this->from("/formulir/undangan/{$invite->token}")
            ->post("/formulir/undangan/{$invite->token}", $this->parkPayload($c1, ['challenge_answer' => '999']))
            ->assertSessionHasErrors('challenge_answer');

        // 4. Excel formula prefix blocked (consumes $c1 nonce; GET issues a new challenge)
        $this->from("/formulir/undangan/{$invite->token}")
            ->post("/formulir/undangan/{$invite->token}", $this->parkPayload($c1, ['applicant_name' => '=CMD|"/C calc"!A0']))
            ->assertSessionHasErrors('applicant_name');

        // 5. SQL injection string stored as literal stripped text, NOT executed
        $vSqLi = $this->get("/formulir/undangan/{$invite->token}")->assertOk();
        $cSqLi = $vSqLi->viewData('page')['props']['challenge'];
        Carbon::setTestNow(Carbon::now()->addSeconds(5));
        $this->post("/formulir/undangan/{$invite->token}", $this->parkPayload($cSqLi, [
            'applicant_name' => "Budi'; DROP TABLE permit_requests;--",
            'vehicle_plate' => 'DA 8888 ZY',
        ]))->assertRedirect(route('public-forms.submitted'));

        $this->assertDatabaseCount('permit_requests', 1);
        $saved = PermitRequest::firstOrFail();
        $this->assertSame("Budi'; DROP TABLE permit_requests;--", $saved->applicant_name);

        // 6. Nonce replay with same guard ($cSqLi) rejected
        $this->from("/formulir/undangan/{$invite->token}")
            ->post("/formulir/undangan/{$invite->token}", $this->parkPayload($cSqLi, [
                'vehicle_plate' => 'DA 7777 ZY',
            ]))
            ->assertSessionHasErrors('challenge_answer');

        // 7. Duplicate pending plate within 24h rejected with new challenge
        $v2 = $this->get("/formulir/undangan/{$invite->token}")->assertOk();
        $c2 = $v2->viewData('page')['props']['challenge'];
        Carbon::setTestNow(Carbon::now()->addSeconds(5));
        $this->from("/formulir/undangan/{$invite->token}")
            ->post("/formulir/undangan/{$invite->token}", $this->parkPayload($c2, [
                'vehicle_plate' => 'da 8888  zy',
            ]))
            ->assertSessionHasErrors('vehicle_plate');
    }
}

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
use App\Services\PermitRequestService;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Laravel\Sanctum\Sanctum;
use Tests\TestCase;

class PermitLifecycleTest extends TestCase
{
    use RefreshDatabase;

    private function seedActors(): array
    {
        $this->seed(PermissionSeeder::class);

        $branch = Branch::create(['name' => 'Cabang Test', 'code' => 'TST']);
        $tenancyDept = Department::create(['name' => 'Tenancy', 'code' => 'TNC', 'branch_id' => $branch->id]);
        $bsDept = Department::create(['name' => 'Building Service', 'code' => 'BS', 'branch_id' => $branch->id]);
        $secDept = Department::create(['name' => 'Security', 'code' => 'SEC', 'branch_id' => $branch->id]);
        $mktDept = Department::create(['name' => 'Marketing', 'code' => 'MKT', 'branch_id' => $branch->id]);
        $finDept = Department::create(['name' => 'Finance & Accounting', 'code' => 'FIN', 'branch_id' => $branch->id]);

        $staffPos = Position::create(['name' => 'Staff']);
        $mgrPos = Position::create(['name' => 'Manager']);

        $regCat = TenantCategory::create(['name' => 'Tenant']);
        $ocCat = TenantCategory::create(['name' => 'Open Counter']);
        $pc = ProductCategory::create(['name' => 'Retail']);

        $unit1 = Unit::create(['branch_id' => $branch->id, 'floor' => '1', 'unit_number' => '10', 'unit_code' => '1-10', 'is_active' => true]);
        $unit2 = Unit::create(['branch_id' => $branch->id, 'floor' => 'GF', 'unit_number' => 'OC1', 'unit_code' => 'GF-OC1', 'is_active' => true]);

        $tenant = Tenant::create([
            'name' => 'Toko Retail',
            'branch_id' => $branch->id,
            'tenant_category_id' => $regCat->id,
            'product_category_id' => $pc->id,
            'is_active' => true,
        ]);
        Tenancy::create(['unit_id' => $unit1->id, 'tenant_id' => $tenant->id, 'status' => 'active', 'start_date' => '2026-01-01']);

        $ocTenant = Tenant::create([
            'name' => 'Stand Pameran',
            'branch_id' => $branch->id,
            'tenant_category_id' => $ocCat->id,
            'product_category_id' => $pc->id,
            'is_active' => true,
        ]);
        Tenancy::create(['unit_id' => $unit2->id, 'tenant_id' => $ocTenant->id, 'status' => 'active', 'start_date' => '2026-01-01']);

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
            'ocTenant' => $ocTenant,
            'tenancyStaff' => $makeUser('Tenancy Staff', 'tenancy_staff', $tenancyDept, $staffPos),
            'tenancyManager' => $makeUser('Tenancy Manager', 'manager', $tenancyDept, $mgrPos),
            'bsStaff' => $makeUser('BS Staff', 'bs_staff', $bsDept, $staffPos),
            'secStaff' => $makeUser('Security Staff', 'security_staff', $secDept, $staffPos),
            'mktStaff' => $makeUser('Marketing Staff', 'marketing', $mktDept, $staffPos),
            'mktManager' => $makeUser('Marketing Manager', 'manager', $mktDept, $mgrPos),
            'finStaff' => $makeUser('Finance Staff', 'finance_staff', $finDept, $staffPos),
        ];
    }

    public function test_overdue_pre_security_permits_auto_expire_while_awaiting_security_stays_pending(): void
    {
        $ctx = $this->seedActors();
        Carbon::setTestNow('2026-10-01 09:00:00');
        $service = app(PermitRequestService::class);

        $waitingBs = $service->create([
            'activity_types' => ['kerja'],
            'request_date' => '2026-10-01',
            'tenant_id' => $ctx['tenant']->id,
            'work_start_date' => '2026-10-01',
            'work_end_date' => '2026-10-02',
            'worker_count' => 1,
        ], $ctx['tenancyStaff']);
        $waitingBs->approvals()->where('step_key', 'tenancy')->update(['status' => 'approved', 'approved_at' => now()]);

        $waitingSecurity = $service->create([
            'activity_types' => ['kerja'],
            'request_date' => '2026-10-01',
            'tenant_id' => $ctx['tenant']->id,
            'work_start_date' => '2026-10-01',
            'work_end_date' => '2026-10-02',
            'worker_count' => 1,
        ], $ctx['tenancyStaff']);
        $waitingSecurity->approvals()->whereIn('step_key', ['tenancy', 'bs'])->update(['status' => 'approved', 'approved_at' => now()]);

        $parkir = $service->create([
            'activity_types' => ['langganan_parkir'],
            'request_date' => '2026-10-01',
            'tenant_id' => $ctx['tenant']->id,
            'vehicle_plate' => 'DA 1234 BB',
            'vehicle_type' => 'mobil',
            'applicant_name' => 'Budi',
            'applicant_position' => 'Supervisor',
        ], $ctx['tenancyStaff']);

        Carbon::setTestNow('2026-10-03 10:00:00');

        $bsStep = $waitingBs->approvals()->where('step_key', 'bs')->firstOrFail();
        $this->actingAs($ctx['bsStaff'])
            ->post("/approvals/{$bsStep->id}/approve")
            ->assertSessionHasErrors('approval');
        $this->assertSame('expired', $waitingBs->fresh()->status);

        // Buka halaman daftar memicu sync otomatis tanpa menyentuh tahap security atau parkir.
        $this->actingAs($ctx['tenancyStaff'])->get('/permit-requests')->assertOk();

        $this->assertSame('expired', $waitingBs->fresh()->status);
        $this->assertSame('pending', $waitingSecurity->fresh()->status);
        $this->assertTrue($waitingSecurity->fresh()->isExpiredAtSecurity());
        $this->assertSame('pending', $parkir->fresh()->status);

        // Security diblokir melakukan cek fisik & API mobile menyaring surat kedaluwarsa.
        $this->actingAs($ctx['secStaff'])
            ->post("/permit-requests/{$waitingSecurity->id}/ktp-photos", [
                'photo' => UploadedFile::fake()->image('ktp.jpg'),
            ])
            ->assertStatus(422);

        Sanctum::actingAs($ctx['secStaff']);
        $apiRes = $this->getJson('/api/v1/security/permits')->assertOk();
        $this->assertCount(0, $apiRes->json('permits'));

        // Pastikan command artisan terdaftar & berjalan sukses.
        $this->artisan('permits:expire-overdue')->assertExitCode(0);

        Carbon::setTestNow();
    }

    public function test_tenancy_can_close_permit_awaiting_security(): void
    {
        $ctx = $this->seedActors();
        Carbon::setTestNow('2026-10-01 09:00:00');
        $permit = app(PermitRequestService::class)->create([
            'activity_types' => ['kerja'],
            'request_date' => '2026-10-01',
            'tenant_id' => $ctx['tenant']->id,
            'work_start_date' => '2026-10-01',
            'work_end_date' => '2026-10-02',
            'worker_count' => 1,
        ], $ctx['tenancyStaff']);
        $permit->approvals()->whereIn('step_key', ['tenancy', 'bs'])->update(['status' => 'approved', 'approved_at' => now()]);

        Carbon::setTestNow('2026-10-04 10:00:00');

        $this->actingAs($ctx['tenancyStaff'])
            ->post("/permit-requests/{$permit->id}/close", [
                'reason' => 'Pekerjaan sudah rampung dan tidak perlu cek fisik lagi.',
            ])
            ->assertRedirect();

        $fresh = $permit->fresh();
        $this->assertSame('closed', $fresh->status);
        $this->assertSame($ctx['tenancyStaff']->id, $fresh->closed_by);
        $this->assertNotNull($fresh->closed_at);
        $this->assertSame('Pekerjaan sudah rampung dan tidak perlu cek fisik lagi.', $fresh->closed_reason);

        // Tidak boleh tutup dua kali atau cek security setelah ditutup.
        $this->actingAs($ctx['secStaff'])
            ->post("/permit-requests/{$permit->id}/complete-security-check")
            ->assertForbidden();

        Carbon::setTestNow();
    }

    public function test_extend_tc_permit_auto_approves_tenancy_copies_security_data_safely_and_closes_parent(): void
    {
        Storage::fake('public');
        $ctx = $this->seedActors();
        Carbon::setTestNow('2026-10-01 09:00:00');

        $parent = app(PermitRequestService::class)->create([
            'activity_types' => ['kerja', 'masuk_barang'],
            'request_date' => '2026-10-01',
            'tenant_id' => $ctx['tenant']->id,
            'job_type' => 'Perbaikan Instalasi',
            'work_start_date' => '2026-10-01',
            'work_end_date' => '2026-10-07',
            'work_start_time' => '09:00',
            'work_end_time' => '18:00',
            'worker_count' => 1,
            'notes' => 'Bawa tangga lipat.',
            'goods' => [
                ['description' => 'Kabel Roll', 'quantity_note' => '2', 'unit' => 'roll'],
            ],
        ], $ctx['tenancyStaff']);

        $parent->approvals()->whereIn('step_key', ['tenancy', 'bs'])->update(['status' => 'approved', 'approved_at' => now()]);

        // Security sempat unggah 1 KTP dan verifikasi 1 barang sebelum jadwal habis.
        $ktpPath = UploadedFile::fake()->image('ktp-parent.jpg')->store('permit-ktp', 'public');
        $goodPath = UploadedFile::fake()->image('good-parent.jpg')->store('permit-goods', 'public');

        $parent->ktpPhotos()->create(['photo_path' => $ktpPath, 'checked_at' => now()]);
        $parent->goods()->firstOrFail()->update([
            'is_verified' => true,
            'photo_path' => $goodPath,
            'checked_at' => now(),
            'mismatch_note' => 'Merk berbeda sedikit',
        ]);

        // Melewati batas jadwal: cek default tanggal harus mulai "hari ini" (2026-10-10).
        Carbon::setTestNow('2026-10-10 11:00:00');

        $showProps = $this->actingAs($ctx['tenancyStaff'])
            ->get("/permit-requests/{$parent->id}")
            ->assertOk()
            ->viewData('page')['props'];

        $this->assertTrue($showProps['can_extend']);
        $this->assertTrue($showProps['can_close']);
        $this->assertSame('2026-10-10', $showProps['extend_defaults']['work_start_date']);
        $this->assertSame('2026-10-16', $showProps['extend_defaults']['work_end_date']);
        $this->assertSame(7, $showProps['extend_defaults']['max_days']);

        // Validasi: > 7 hari ditolak untuk TC.
        $this->actingAs($ctx['tenancyStaff'])
            ->post("/permit-requests/{$parent->id}/extend", [
                'work_start_date' => '2026-10-10',
                'work_end_date' => '2026-10-20',
                'extension_note' => 'Terlalu panjang untuk surat TC biasa.',
            ])
            ->assertSessionHasErrors('work_end_date');

        // Perpanjangan custom 4 hari berhasil.
        $res = $this->actingAs($ctx['tenancyStaff'])
            ->post("/permit-requests/{$parent->id}/extend", [
                'work_start_date' => '2026-10-10',
                'work_end_date' => '2026-10-13',
                'extension_note' => 'Lanjut finishing plafon & rapikan kabel.',
            ]);

        $child = PermitRequest::where('parent_permit_id', $parent->id)->firstOrFail();
        $res->assertRedirect(route('permit-requests.show', $child->id));

        // Nomor baru & QR baru, chain & notes terhubung.
        $this->assertNotSame($parent->permit_number, $child->permit_number);
        $this->assertNotSame($parent->scannableCode->token, $child->scannableCode->token);
        $this->assertSame(1, $child->extension_number);
        $this->assertSame($parent->id, $child->root_permit_id);
        $this->assertStringContainsString("[Perpanjangan ke-1 dari {$parent->permit_number}]", $child->notes);
        $this->assertStringContainsString('Bawa tangga lipat.', $child->notes);

        // Opsi 1: step tenancy otomatis approved, langsung menunggu BS.
        $approvals = $child->approvals()->orderBy('order')->get()->keyBy('step_key');
        $this->assertSame('approved', $approvals['tenancy']->status);
        $this->assertSame($ctx['tenancyStaff']->id, $approvals['tenancy']->approved_by);
        $this->assertSame('pending', $approvals['bs']->status);
        $this->assertSame('pending', $approvals['security']->status);

        // Parent otomatis ditutup.
        $parentFresh = $parent->fresh();
        $this->assertSame('closed', $parentFresh->status);
        $this->assertSame("Diperpanjang ke surat {$child->permit_number}", $parentFresh->closed_reason);

        // Data cek fisik terbawa & file terkopi independen.
        $childKtp = $child->ktpPhotos()->firstOrFail();
        $this->assertSame($parent->id, $childKtp->carried_from_permit_id);
        $this->assertNotSame($ktpPath, $childKtp->photo_path);
        Storage::disk('public')->assertExists($childKtp->photo_path);

        $childGood = $child->goods()->firstOrFail();
        $this->assertTrue((bool) $childGood->is_verified);
        $this->assertSame($parent->id, $childGood->carried_from_permit_id);
        $this->assertNotSame($goodPath, $childGood->photo_path);
        Storage::disk('public')->assertExists($childGood->photo_path);

        // BS approve child -> masuk Security -> Security hapus KTP bawaan tidak menghapus file parent!
        $this->actingAs($ctx['bsStaff'])->post("/approvals/{$approvals['bs']->id}/approve")->assertRedirect();
        $this->actingAs($ctx['secStaff'])->delete("/permit-ktp-photos/{$childKtp->id}")->assertRedirect();
        Storage::disk('public')->assertMissing($childKtp->photo_path);
        Storage::disk('public')->assertExists($ktpPath);

        // Rantai linier: parent tidak boleh dicabangkan lagi.
        $this->actingAs($ctx['tenancyStaff'])
            ->post("/permit-requests/{$parent->id}/extend", [
                'work_start_date' => '2026-10-14',
                'work_end_date' => '2026-10-16',
                'extension_note' => 'Coba bercabang dari parent.',
            ])
            ->assertSessionHasErrors('permit');

        Carbon::setTestNow();
    }

    public function test_pameran_extension_respects_marketing_role_and_custom_duration(): void
    {
        $ctx = $this->seedActors();
        Carbon::setTestNow('2026-10-01 09:00:00');

        $pameran = app(PermitRequestService::class)->create([
            'activity_types' => ['pameran'],
            'request_date' => '2026-10-01',
            'tenant_id' => $ctx['ocTenant']->id,
            'stand_name' => 'Booth Kopi',
            'work_start_date' => '2026-10-01',
            'work_end_date' => '2026-10-05',
            'pic_name' => 'Rina',
            'pic_phone' => '08111',
            'worker_count' => 1,
        ], $ctx['mktStaff']);

        $pameran->approvals()->whereIn('step_key', ['marketing', 'finance', 'bs'])->update(['status' => 'approved', 'approved_at' => now()]);
        Carbon::setTestNow('2026-10-06 09:00:00');

        // Tenancy tidak berwenang memperpanjang pameran.
        $this->actingAs($ctx['tenancyStaff'])
            ->post("/permit-requests/{$pameran->id}/extend", [
                'work_start_date' => '2026-10-06',
                'work_end_date' => '2026-10-12',
                'extension_note' => 'Tidak diizinkan untuk tenancy.',
            ])
            ->assertForbidden();

        // Marketing staff memperpanjang > 7 hari: step marketing tetap pending menunggu Manager Marketing.
        $this->actingAs($ctx['mktStaff'])
            ->post("/permit-requests/{$pameran->id}/extend", [
                'work_start_date' => '2026-10-06',
                'work_end_date' => '2026-10-20',
                'extension_note' => 'Pameran diperpanjang 2 minggu sesuai kontrak.',
            ])
            ->assertRedirect();

        $ext1 = PermitRequest::where('parent_permit_id', $pameran->id)->firstOrFail();
        $ext1Approvals = $ext1->approvals()->orderBy('order')->get()->keyBy('step_key');
        $this->assertSame('pending', $ext1Approvals['marketing']->status);
        $this->assertSame('closed', $pameran->fresh()->status);

        // Selesaikan ext1 -> lalu perpanjang lagi oleh Marketing Manager -> marketing otomatis approved!
        $ext1->approvals()->update(['status' => 'approved', 'approved_at' => now()]);
        $ext1->update(['status' => 'completed']);

        $this->actingAs($ctx['mktManager'])
            ->post("/permit-requests/{$ext1->id}/extend", [
                'work_start_date' => '2026-10-21',
                'work_end_date' => '2026-10-27',
                'extension_note' => 'Tambahan event akhir bulan.',
            ])
            ->assertRedirect();

        $ext2 = PermitRequest::where('parent_permit_id', $ext1->id)->firstOrFail();
        $ext2Approvals = $ext2->approvals()->orderBy('order')->get()->keyBy('step_key');
        $this->assertSame('approved', $ext2Approvals['marketing']->status);
        $this->assertSame('pending', $ext2Approvals['finance']->status);
        $this->assertCount(3, $ext2->extensionChain());

        Carbon::setTestNow();
    }

    public function test_fit_out_and_pull_out_extensions_and_revisions_follow_opsi_a_duration_rules(): void
    {
        $ctx = $this->seedActors();
        Carbon::setTestNow('2026-10-01 09:00:00');
        $service = app(PermitRequestService::class);

        $fitOut = $service->create([
            'activity_types' => ['fit_out'],
            'request_date' => '2026-10-01',
            'tenant_id' => $ctx['tenant']->id,
            'work_start_date' => '2026-10-01',
            'work_end_date' => '2026-10-30',
            'worker_count' => 2,
        ], $ctx['tenancyStaff']);

        // Revisi Fit Out > 7 hari (mis. 40 hari) diizinkan.
        $this->actingAs($ctx['tenancyStaff'])
            ->post("/permit-requests/{$fitOut->id}/revise", [
                'work_start_date' => '2026-10-01',
                'work_end_date' => '2026-11-09',
                'reason' => 'Material utama datang terlambat sehingga butuh tambahan waktu.',
            ])
            ->assertRedirect();
        $this->assertSame('2026-11-09', $fitOut->fresh()->work_end_date->toDateString());

        $fitOut->approvals()->where('step_key', 'bs')->update(['status' => 'approved', 'approved_at' => now()]);
        Carbon::setTestNow('2026-11-10 09:00:00');

        $fitProps = $this->actingAs($ctx['tenancyStaff'])
            ->get("/permit-requests/{$fitOut->id}")
            ->assertOk()
            ->viewData('page')['props'];

        $this->assertSame(30, $fitProps['extend_defaults']['default_days']);
        $this->assertNull($fitProps['extend_defaults']['max_days']);
        $this->assertSame('2026-11-10', $fitProps['extend_defaults']['work_start_date']);
        $this->assertSame('2026-12-09', $fitProps['extend_defaults']['work_end_date']);

        // Perpanjang Fit Out 45 hari lolos (Opsi A tanpa batas atas).
        $this->actingAs($ctx['tenancyStaff'])
            ->post("/permit-requests/{$fitOut->id}/extend", [
                'work_start_date' => '2026-11-10',
                'work_end_date' => '2026-12-24',
                'extension_note' => 'Pekerjaan interior berlanjut hingga akhir Desember.',
            ])
            ->assertRedirect();

        // Pull Out: default perpanjangan 14 hari & bebas batas atas.
        Carbon::setTestNow('2026-10-01 09:00:00');
        $pullOut = $service->create([
            'activity_types' => ['pull_out'],
            'request_date' => '2026-10-01',
            'tenant_id' => $ctx['tenant']->id,
            'work_start_date' => '2026-10-01',
            'work_end_date' => '2026-10-14',
            'worker_count' => 2,
        ], $ctx['tenancyStaff']);
        $pullOut->approvals()->where('step_key', 'bs')->update(['status' => 'approved', 'approved_at' => now()]);

        Carbon::setTestNow('2026-10-15 09:00:00');
        $pullProps = $this->actingAs($ctx['tenancyStaff'])
            ->get("/permit-requests/{$pullOut->id}")
            ->assertOk()
            ->viewData('page')['props'];

        $this->assertSame(14, $pullProps['extend_defaults']['default_days']);
        $this->assertNull($pullProps['extend_defaults']['max_days']);
        $this->assertSame('2026-10-15', $pullProps['extend_defaults']['work_start_date']);
        $this->assertSame('2026-10-28', $pullProps['extend_defaults']['work_end_date']);

        $this->actingAs($ctx['tenancyStaff'])
            ->post("/permit-requests/{$pullOut->id}/extend", [
                'work_start_date' => '2026-10-15',
                'work_end_date' => '2026-11-05',
                'extension_note' => 'Pembongkaran aset masih berlanjut 22 hari.',
            ])
            ->assertRedirect();

        // Kerja biasa saat revisi > 7 hari tetap ditolak.
        $kerja = $service->create([
            'activity_types' => ['kerja'],
            'request_date' => '2026-10-15',
            'tenant_id' => $ctx['tenant']->id,
            'work_start_date' => '2026-10-15',
            'work_end_date' => '2026-10-17',
            'worker_count' => 1,
        ], $ctx['tenancyStaff']);

        $this->actingAs($ctx['tenancyStaff'])
            ->post("/permit-requests/{$kerja->id}/revise", [
                'work_start_date' => '2026-10-15',
                'work_end_date' => '2026-10-25',
                'reason' => 'Mencoba memperpanjang jadwal kerja biasa melebihi 7 hari.',
            ])
            ->assertSessionHasErrors('work_end_date');

        Carbon::setTestNow();
    }
}

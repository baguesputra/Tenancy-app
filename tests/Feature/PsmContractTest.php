<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Loo;
use App\Models\ProductCategory;
use App\Models\PsmAddendum;
use App\Models\PsmContract;
use App\Models\Tenancy;
use App\Models\Tenant;
use App\Models\TenantCategory;
use App\Models\Unit;
use App\Models\User;
use App\Services\PsmDocumentService;
use App\Services\TenantSyncService;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class PsmContractTest extends TestCase
{
    use RefreshDatabase;

    private function makeBranch(string $code = 'BJM', string $name = 'Duta Mall Banjarmasin'): Branch
    {
        return Branch::firstOrCreate(['code' => $code], ['name' => $name]);
    }

    private function userWithRole(string $roleName, array $permissions, ?Branch $branch = null): User
    {
        foreach ($permissions as $p) {
            Permission::firstOrCreate(['name' => $p, 'guard_name' => 'web']);
        }

        $role = Role::firstOrCreate(['name' => $roleName, 'guard_name' => 'web']);
        $role->syncPermissions($permissions);

        $branch ??= $this->makeBranch();

        $user = User::create([
            'name' => 'Test '.$roleName,
            'email' => $roleName.'@'.uniqid().'.test.id',
            'employee_number' => 'EMP-'.uniqid(),
            'branch_id' => $branch->id,
            'password' => bcrypt('secret'),
            'is_active' => true,
        ]);
        $user->assignRole($roleName);

        return $user;
    }

    private function makeLoo(?Branch $branch = null, string $status = 'pengisian_divisi'): Loo
    {
        $branch ??= $this->makeBranch();
        $cat = TenantCategory::firstOrCreate(['name' => 'Tenant']);
        $productCat = ProductCategory::firstOrCreate(['name' => 'Fashion']);
        $mkt = $this->userWithRole('marketing', ['loos.view', 'loos.create'], $branch);

        $unit = Unit::create([
            'branch_id' => $branch->id,
            'unit_code' => 'GF-'.rand(100, 999),
            'unit_number' => (string) rand(100, 999),
            'floor' => 'GF',
            'size' => 100,
            'usage_type' => 'tenant',
            'is_active' => true,
        ]);

        $loo = Loo::create([
            'loo_number' => Loo::generateLooNumber($branch->code, 2026),
            'branch_id' => $branch->id,
            'marketing_id' => $mkt->id,
            'tenant_category_id' => $cat->id,
            'unit_id' => $unit->id,
            'prospective_tenant_name' => 'Brand Nusantara',
            'status' => $status,
            'current_stage' => 'marketing',
            'loo_received_date' => '2026-12-01',
        ]);

        $loo->sections()->create([
            'section_key' => 'legalitas',
            'section_label' => 'Legalitas',
            'data' => [
                'entity_name' => 'PT Nusantara Retail Jaya',
                'entity_type' => 'PT',
                'pic_legal_name' => 'Budi Santoso',
                'pic_legal_phone' => '08123456789',
                'pic_legal_email' => 'legal@nusantara.test',
            ],
            'is_submitted' => true,
            'submitted_at' => now(),
            'filled_by' => $mkt->id,
            'filled_at' => now(),
        ]);

        $loo->sections()->create([
            'section_key' => 'biaya_termin',
            'section_label' => 'Biaya & Termin',
            'data' => [
                'monthly_rent' => 25000000,
                'service_charge' => 5000000,
                'promotion_fund' => 1500000,
                'security_deposit' => 3,
                'fitout_dp_pct' => 30,
                'fitout_dp_amount' => 7500000,
                'area_sqm_loo' => 100,
                'rent_per_sqm' => 250000,
                'contract_start_date' => '2027-01-01',
                'contract_end_date' => '2029-12-31',
            ],
            'is_submitted' => true,
            'submitted_at' => now(),
            'filled_by' => $mkt->id,
            'filled_at' => now(),
        ]);

        $loo->sections()->create([
            'section_key' => 'manajemen_tenant',
            'section_label' => 'Manajemen Tenant',
            'data' => [
                'brand_name' => 'Brand Nusantara',
                'trade_name' => 'PT Nusantara Retail Jaya',
                'tenant_category_id' => $cat->id,
                'product_categories' => [$productCat->id],
                'unit_ids' => [$unit->id],
                'contact_person_name' => 'Ani Wijaya',
                'contact_person_phone' => '08129876543',
            ],
            'is_submitted' => true,
            'submitted_at' => now(),
            'filled_by' => $mkt->id,
            'filled_at' => now(),
        ]);

        return $loo->fresh(['sections', 'unit', 'branch']);
    }

    public function test_legal_can_create_psm_after_legalitas_locked_and_add_sequential_addendums_after_loo_completed(): void
    {
        Storage::fake('local');
        Storage::fake('public');

        $branch = $this->makeBranch();
        $legal = $this->userWithRole('legal', [
            'loos.view', 'loos.legal_edit', 'loos.transition',
            'psm.view', 'psm.view_documents', 'psm.manage',
        ], $branch);

        // Legalitas sudah submitted (locked) dan status LOO masih berjalan
        $loo = $this->makeLoo($branch, 'pengukuran_ulang');

        $draftFile = UploadedFile::fake()->create('draft-psm.pdf', 120, 'application/pdf');

        $this->actingAs($legal)
            ->post('/psm-contracts', [
                'loo_id' => $loo->id,
                'branch_id' => $branch->id,
                'status' => 'review',
                'title' => 'PSM Brand Nusantara',
                'second_party_entity' => 'PT Nusantara Retail Jaya',
                'second_party_name' => 'Budi Santoso',
                'effective_start_date' => '2027-01-01',
                'effective_end_date' => '2029-12-31',
                'special_clauses' => 'Hak eksklusif display atrium 1x/tahun.',
                'notes' => 'Catatan negosiasi pasal 5.',
                'draft_file' => $draftFile,
            ])
            ->assertRedirect();

        $psm = PsmContract::where('loo_id', $loo->id)->firstOrFail();
        $this->assertStringContainsString('/ PSM /', $psm->psm_number);
        $this->assertSame('review', $psm->status);
        $this->assertNotNull($psm->draft_file_path);
        Storage::disk('local')->assertExists($psm->draft_file_path);
        Storage::disk('public')->assertMissing($psm->draft_file_path);

        // Tidak bisa membuat 2 PSM induk untuk LOO yang sama
        $this->actingAs($legal)
            ->post('/psm-contracts', [
                'loo_id' => $loo->id,
                'branch_id' => $branch->id,
                'status' => 'draft',
            ])
            ->assertStatus(422);

        // Simulasikan LOO sudah completed — Legal masih boleh update PSM & menambah Adendum berurutan I, II, III
        $loo->forceFill(['status' => 'completed', 'completed_at' => now()])->save();

        $signedPsmFile = UploadedFile::fake()->create('psm-signed.pdf', 200, 'application/pdf');
        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}", [
                'status' => 'signed',
                'psm_number' => $psm->psm_number,
                'signed_date' => '2026-12-10',
                'archive_location' => 'Lemari Legal B2',
                'signed_file' => $signedPsmFile,
            ])
            ->assertRedirect();

        $psm->refresh();
        $this->assertSame('signed', $psm->status);
        $this->assertSame($legal->id, $psm->signed_recorded_by);
        Storage::disk('local')->assertExists($psm->signed_file_path);

        // Tambah 3 Adendum berturut-turut (Ad. I signed, Ad. II cancelled, Ad. III draft sesuai aturan 1 antrean aktif)
        foreach (['Ketentuan Operasional', 'Perubahan Tambahan', 'Catatan Final'] as $idx => $title) {
            $status = match ($idx) {
                0 => 'signed',
                1 => 'cancelled',
                default => 'draft',
            };

            $this->actingAs($legal)
                ->post("/psm-contracts/{$psm->id}/addendums", [
                    'change_type' => 'perubahan_pasal_lainnya',
                    'title' => $title,
                    'summary' => "Ringkasan perubahan {$title}",
                    'status' => $status,
                    'signed_file' => $idx === 0 ? UploadedFile::fake()->create('add1-signed.pdf', 90, 'application/pdf') : null,
                ])
                ->assertRedirect();
        }

        $addendums = $psm->addendums()->orderBy('sequence_no')->get();
        $this->assertCount(3, $addendums);
        $this->assertSame([1, 2, 3], $addendums->pluck('sequence_no')->all());
        $this->assertSame(['I', 'II', 'III'], $addendums->map->roman_sequence->all());
        $this->assertStringContainsString('ADD-I / PSM', $addendums[0]->addendum_number);
        $this->assertStringContainsString('ADD-II / PSM', $addendums[1]->addendum_number);

        // Hapus adendum draft boleh, adendum signed tidak boleh
        $this->actingAs($legal)
            ->delete("/psm-contracts/{$psm->id}/addendums/{$addendums[0]->id}")
            ->assertStatus(422);

        $this->actingAs($legal)
            ->delete("/psm-contracts/{$psm->id}/addendums/{$addendums[1]->id}")
            ->assertRedirect();

        $this->assertDatabaseMissing('psm_addendums', ['id' => $addendums[1]->id]);

        // Riwayat LOO mencatat aktivitas PSM
        $this->assertDatabaseHas('loo_histories', ['loo_id' => $loo->id, 'action' => 'psm_created']);
        $this->assertDatabaseHas('loo_histories', ['loo_id' => $loo->id, 'action' => 'psm_signed']);
        $this->assertDatabaseHas('loo_histories', ['loo_id' => $loo->id, 'action' => 'psm_addendum_created']);
        $this->assertDatabaseHas('loo_histories', ['loo_id' => $loo->id, 'action' => 'psm_addendum_signed']);
    }

    public function test_auto_generate_docx_and_pdf_for_psm_and_addendum(): void
    {
        $branch = $this->makeBranch();
        $legal = $this->userWithRole('legal', ['psm.view', 'psm.view_documents', 'psm.manage'], $branch);
        $loo = $this->makeLoo($branch);

        $psm = PsmContract::create([
            'branch_id' => $branch->id,
            'loo_id' => $loo->id,
            'psm_number' => '001 / PSM / XII / 26',
            'title' => 'PSM Brand Nusantara',
            'status' => 'draft',
            'signing_city' => 'Banjarmasin',
            'first_party_company' => 'PT Pengelola Duta Mall Banjarmasin',
            'first_party_name' => 'Dodi Triciptadi',
            'first_party_position' => 'Deputy General Manager',
            'second_party_entity' => 'PT Nusantara Retail Jaya',
            'second_party_name' => 'Budi Santoso',
            'effective_start_date' => '2027-01-01',
            'effective_end_date' => '2029-12-31',
            'special_clauses' => 'Wajib buka sesuai jam operasional mall.',
            'created_by' => $legal->id,
        ]);

        $addendum = PsmAddendum::create([
            'psm_contract_id' => $psm->id,
            'sequence_no' => 1,
            'addendum_number' => '001 / ADD-I / PSM / XII / 26',
            'change_type' => 'perpanjangan_sewa',
            'title' => 'Perpanjangan Masa Sewa',
            'summary' => 'Masa sewa diperpanjang 1 tahun.',
            'clause_details' => 'Pasal 2 diubah berakhir 31 Desember 2030.',
            'change_payload' => [
                'new_end_date' => '2030-12-31',
                'duration_label' => '1 Tahun',
            ],
            'status' => 'draft',
            'created_by' => $legal->id,
        ]);

        // Generate PSM PDF
        $pdfRes = $this->actingAs($legal)->get("/psm-contracts/{$psm->id}/generate/pdf");
        $pdfRes->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $pdfRes->headers->get('Content-Type'));
        $this->assertStringStartsWith('%PDF', $pdfRes->getContent());

        // Generate PSM DOCX
        $docxRes = $this->actingAs($legal)->get("/psm-contracts/{$psm->id}/generate/docx");
        $docxRes->assertOk();
        $this->assertStringContainsString(
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            (string) $docxRes->headers->get('Content-Type')
        );
        ob_start();
        $docxRes->sendContent();
        $docxBytes = ob_get_clean();
        $this->assertStringStartsWith('PK', $docxBytes);

        // Generate Addendum PDF & DOCX
        $addPdfRes = $this->actingAs($legal)->get("/psm-contracts/{$psm->id}/addendums/{$addendum->id}/generate/pdf");
        $addPdfRes->assertOk();
        $this->assertStringStartsWith('%PDF', $addPdfRes->getContent());

        $addDocxRes = $this->actingAs($legal)->get("/psm-contracts/{$psm->id}/addendums/{$addendum->id}/generate/docx");
        $addDocxRes->assertOk();
        ob_start();
        $addDocxRes->sendContent();
        $addDocxBytes = ob_get_clean();
        $this->assertStringStartsWith('PK', $addDocxBytes);
    }

    public function test_rbac_access_matrix_and_privacy_isolation(): void
    {
        Storage::fake('local');

        $branchA = $this->makeBranch('BJM', 'Banjarmasin');
        $branchB = $this->makeBranch('PKY', 'Palangkaraya');

        $legalA = $this->userWithRole('legal', ['loos.view', 'loos.legal_edit', 'loos.transition', 'psm.view', 'psm.view_documents', 'psm.manage'], $branchA);
        $legalB = $this->userWithRole('legal', ['loos.view', 'loos.legal_edit', 'loos.transition', 'psm.view', 'psm.view_documents', 'psm.manage'], $branchB);
        $accounting = $this->userWithRole('accounting', ['loos.view', 'loos.accounting_edit', 'loos.transition', 'psm.view', 'psm.view_documents'], $branchA);
        $gm = $this->userWithRole('gm_approval', ['loos.view', 'loos.fitout_approve', 'loos.transition', 'psm.view', 'psm.view_documents'], $branchA);
        $tenancyStaff = $this->userWithRole('tenancy_staff', ['loos.view', 'loos.tenant_mgmt_edit', 'loos.transition', 'tenancies.view'], $branchA);

        $loo = $this->makeLoo($branchA);
        $signedPath = UploadedFile::fake()->create('signed-psm.pdf', 100, 'application/pdf')->store('psm/1/signed', 'local');

        $psm = PsmContract::create([
            'branch_id' => $branchA->id,
            'loo_id' => $loo->id,
            'psm_number' => '010 / PSM / XII / 26',
            'title' => 'PSM Rahasia',
            'status' => 'signed',
            'signed_date' => '2026-12-05',
            'special_clauses' => 'Klausul khusus komersial',
            'notes' => 'Catatan rahasia legal',
            'signed_file_path' => $signedPath,
            'signed_original_name' => 'signed-psm.pdf',
            'signed_mime' => 'application/pdf',
            'created_by' => $legalA->id,
        ]);

        // Accounting & GM: boleh read-only + preview/download + export, TIDAK boleh mutasi
        $this->actingAs($accounting)->get('/psm-contracts')->assertOk();
        $this->actingAs($accounting)->get("/psm-contracts/{$psm->id}")->assertOk();
        $this->actingAs($accounting)->get("/psm-contracts/{$psm->id}/files/signed")->assertOk();
        $this->actingAs($gm)->get("/psm-contracts/{$psm->id}/generate/pdf")->assertOk();
        $this->actingAs($accounting)->get('/psm-contracts/export')->assertOk();

        $this->actingAs($accounting)->post('/psm-contracts', ['loo_id' => $loo->id, 'status' => 'draft'])->assertStatus(403);
        $this->actingAs($gm)->post("/psm-contracts/{$psm->id}", ['status' => 'cancelled'])->assertStatus(403);
        $this->actingAs($accounting)->post("/psm-contracts/{$psm->id}/addendums", [
            'change_type' => 'perpanjangan_sewa',
            'title' => 'Test',
            'summary' => 'Test',
            'status' => 'draft',
        ])->assertStatus(403);

        // Tenancy Staff: dilarang ke /psm-contracts, files, draft, export (403)
        $this->actingAs($tenancyStaff)->get('/psm-contracts')->assertStatus(403);
        $this->actingAs($tenancyStaff)->get("/psm-contracts/{$psm->id}")->assertStatus(403);
        $this->actingAs($tenancyStaff)->get("/psm-contracts/{$psm->id}/files/signed")->assertStatus(403);
        $this->actingAs($tenancyStaff)->get("/psm-contracts/{$psm->id}/generate/pdf")->assertStatus(403);
        $this->actingAs($tenancyStaff)->get('/psm-contracts/export')->assertStatus(403);

        // Di Loos/Show dan Loos/FitoutChecklist, Tenancy Staff hanya menerima ringkasan non-sensitif
        $this->actingAs($tenancyStaff)
            ->get("/loos/{$loo->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('psm.restricted', true)
                ->where('psm.psm_number', '010 / PSM / XII / 26')
                ->where('psm.status', 'signed')
                ->missing('psm.signed_file')
                ->missing('psm.draft_file')
                ->missing('psm.notes')
                ->missing('psm.special_clauses')
                ->missing('psm.generate_pdf_url')
                ->where('psmPrefill', null)
            );

        $this->actingAs($tenancyStaff)
            ->get("/loos/{$loo->id}/fitout")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('psmSummary.restricted', true)
                ->where('psmSummary.psm_number', '010 / PSM / XII / 26')
                ->where('canManagePsm', false)
            );

        // Cross-branch Legal ditolak
        $this->actingAs($legalB)->get("/psm-contracts/{$psm->id}")->assertStatus(403);
        $this->actingAs($legalB)->get("/psm-contracts/{$psm->id}/files/signed")->assertStatus(403);
    }

    public function test_price_adjustment_notifies_legal_and_tenancy_sync_uses_psm_number_non_destructively(): void
    {
        $branch = $this->makeBranch();
        $legal = $this->userWithRole('legal', ['loos.view', 'psm.view', 'psm.view_documents', 'psm.manage'], $branch);
        $accounting = $this->userWithRole('accounting', ['loos.view', 'loos.accounting_edit', 'loos.transition'], $branch);
        $tenantMgmt = $this->userWithRole('tenant_mgmt', ['loos.view', 'loos.tenant_mgmt_edit', 'loos.transition'], $branch);

        $loo = $this->makeLoo($branch, 'pengukuran_ulang');

        // Buat PSM sebelum LOO completed
        $psm = PsmContract::create([
            'branch_id' => $branch->id,
            'loo_id' => $loo->id,
            'psm_number' => '088 / PSM / XII / 26',
            'status' => 'signed',
            'signed_date' => '2026-12-06',
            'effective_start_date' => '2027-01-01',
            'effective_end_date' => '2029-12-31',
            'created_by' => $legal->id,
        ]);

        // Submit pengukuran ulang dengan luas berbeda -> penyesuaian_harga
        $this->actingAs($tenantMgmt)
            ->post("/loos/{$loo->id}/sections/pre_handover", [
                'ba_measurement_number' => '001 / TC / XII / 26',
                'measurement_date' => '2026-12-06',
                'first_party_name' => 'Dodi',
                'first_party_position' => 'DGM',
                'first_party_address' => 'Jl. A. Yani',
                'first_party_phone' => '0511',
                'second_party_name' => 'Budi',
                'second_party_store_name' => 'Brand Nusantara',
                'second_party_position' => 'PIC',
                'second_party_phone' => '0812',
                'unit_location' => 'Lantai GF No. 1',
                'measured_area_sqm' => 112.5,
                'ba_handover_number' => '002 / TC / XII / 26',
                'handover_city' => 'Banjarmasin',
                'handover_signed_date' => '2026-12-06',
                'unit_floor' => 'GF',
                'unit_number' => '1',
                'submit' => '1',
            ])
            ->assertRedirect();

        $loo->refresh();
        $this->assertSame('penyesuaian_harga', $loo->status);

        // Accounting konfirmasi penyesuaian harga -> notif terkirim ke Legal (psm.manage)
        $this->actingAs($accounting)
            ->post("/loos/{$loo->id}/price-adjustment/confirm", [
                'monthly_rent' => 28000000,
                'service_charge' => 5500000,
                'rent_per_sqm' => 250000,
                'contract_start_date' => '2027-01-01',
                'contract_end_date' => '2029-12-31',
                'price_adjustment_notes' => 'Disesuaikan ke 112.5 m²',
            ])
            ->assertRedirect();

        $legal->refresh();
        $this->assertTrue(
            $legal->notifications()->get()->contains(fn ($n) => str_contains((string) ($n->data['title'] ?? ''), 'PSM')),
            'Legal should receive a notification after price adjustment confirmation.'
        );

        // Jalankan TenantSyncService -> contract_number di tenancies memakai psm_number & psm.tenant_id terisi
        [$tenant, $tenancy] = app(TenantSyncService::class)->sync($loo->fresh());
        $this->assertInstanceOf(Tenant::class, $tenant);
        $this->assertInstanceOf(Tenancy::class, $tenancy);
        $this->assertSame('088 / PSM / XII / 26', $tenancy->contract_number);
        $this->assertSame($tenant->id, $psm->fresh()->tenant_id);

        // Tambah & tandatangani Adendum perpanjangan sewa -> sesuai Opsi 2A, PSM & tenancies.end_date tersinkron otomatis dengan snapshot sebelum
        $originalEndDate = $tenancy->end_date->toDateString();
        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}/addendums", [
                'change_type' => 'perpanjangan_sewa',
                'title' => 'Perpanjangan 1 Tahun',
                'summary' => 'Perpanjangan s.d. 2030-12-31',
                'status' => 'signed',
                'effective_date' => '2029-01-01',
                'signed_date' => '2027-02-01',
                'change_payload' => [
                    'new_end_date' => '2030-12-31',
                    'duration_label' => '1 Tahun',
                ],
            ])
            ->assertRedirect();

        $this->assertSame('2030-12-31', $psm->fresh()->effective_end_date?->toDateString());
        $this->assertSame('2030-12-31', $tenancy->fresh()->end_date?->toDateString());
        $signedExt = $psm->addendums()->latest('id')->firstOrFail();
        $this->assertSame($originalEndDate, $signedExt->before_snapshot['effective_end_date'] ?? null);
        $this->assertNotNull($signedExt->applied_at);
    }

    public function test_cancelled_loo_blocks_psm_mutation(): void
    {
        $branch = $this->makeBranch();
        $legal = $this->userWithRole('legal', ['psm.view', 'psm.view_documents', 'psm.manage'], $branch);
        $loo = $this->makeLoo($branch);

        $psm = PsmContract::create([
            'branch_id' => $branch->id,
            'loo_id' => $loo->id,
            'psm_number' => '099 / PSM / XII / 26',
            'status' => 'draft',
            'created_by' => $legal->id,
        ]);

        $loo->forceFill(['status' => 'cancelled', 'cancelled_at' => now()])->save();

        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}", ['status' => 'review'])
            ->assertStatus(422);

        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}/addendums", [
                'change_type' => 'perubahan_pasal_lainnya',
                'title' => 'Adendum Batal',
                'summary' => 'Tidak boleh ditambahkan',
                'status' => 'draft',
            ])
            ->assertStatus(422);
    }

    public function test_addendum_is_blocked_unless_parent_psm_is_signed(): void
    {
        $branch = $this->makeBranch();
        $legal = $this->userWithRole('legal', ['psm.view', 'psm.view_documents', 'psm.manage'], $branch);
        $loo = $this->makeLoo($branch);

        $psm = PsmContract::create([
            'branch_id' => $branch->id,
            'loo_id' => $loo->id,
            'psm_number' => '101 / PSM / XII / 26',
            'status' => 'draft',
            'created_by' => $legal->id,
        ]);

        foreach (['draft', 'review', 'ready_to_sign', 'expired', 'terminated', 'cancelled'] as $nonSignedStatus) {
            $psm->forceFill(['status' => $nonSignedStatus])->save();

            $this->actingAs($legal)
                ->post("/psm-contracts/{$psm->id}/addendums", [
                    'change_type' => 'perubahan_pasal_lainnya',
                    'title' => "Adendum saat {$nonSignedStatus}",
                    'summary' => 'Harus ditolak karena induk belum berstatus Ditandatangani.',
                    'status' => 'draft',
                ])
                ->assertStatus(422);
        }

        $psm->forceFill(['status' => 'signed', 'signed_date' => '2026-12-08'])->save();

        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}/addendums", [
                'change_type' => 'perubahan_pasal_lainnya',
                'title' => 'Adendum Sah Pasca TTD',
                'summary' => 'Diizinkan karena PSM induk sudah berstatus Ditandatangani.',
                'status' => 'draft',
            ])
            ->assertRedirect();

        $this->assertDatabaseHas('psm_addendums', [
            'psm_contract_id' => $psm->id,
            'sequence_no' => 1,
            'title' => 'Adendum Sah Pasca TTD',
        ]);
    }

    public function test_signed_psm_locks_substance_and_allows_only_admin_updates_and_missing_scan(): void
    {
        Storage::fake('local');

        $branch = $this->makeBranch();
        $legal = $this->userWithRole('legal', ['loos.view', 'psm.view', 'psm.view_documents', 'psm.manage'], $branch);
        $loo = $this->makeLoo($branch);

        $psm = PsmContract::create([
            'branch_id' => $branch->id,
            'loo_id' => $loo->id,
            'psm_number' => '102 / PSM / XII / 26',
            'title' => 'PSM Terkunci',
            'status' => 'signed',
            'signed_date' => '2026-12-08',
            'effective_start_date' => '2027-01-01',
            'effective_end_date' => '2029-12-31',
            'second_party_entity' => 'PT Nusantara Retail Jaya',
            'special_clauses' => 'Klausul awal terkunci.',
            'created_by' => $legal->id,
        ]);

        // Ditolak: ubah substansi, turunkan status ke pra-TTD, atau unggah draft
        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}", [
            'status' => 'signed',
            'special_clauses' => 'Klausul diubah ilegal.',
        ])->assertStatus(422);

        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}", [
            'status' => 'signed',
            'psm_number' => '999 / PSM / XII / 26',
        ])->assertStatus(422);

        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}", [
            'status' => 'signed',
            'effective_end_date' => '2030-12-31',
        ])->assertStatus(422);

        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}", [
            'status' => 'signed',
            'second_party_entity' => 'PT Palsu',
        ])->assertStatus(422);

        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}", [
            'status' => 'review',
        ])->assertStatus(422);

        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}", [
            'status' => 'signed',
            'draft_file' => UploadedFile::fake()->create('revisi.pdf', 50, 'application/pdf'),
        ])->assertStatus(422);

        // Diizinkan: perbarui arsip, catatan, & lengkapi scan TTD yang belum terunggah
        $scanFile = UploadedFile::fake()->create('psm-final-ttd.pdf', 120, 'application/pdf');
        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}", [
            'status' => 'signed',
            'archive_location' => 'Lemari Legal C3',
            'notes' => 'Arsip lengkap terverifikasi.',
            'signed_file' => $scanFile,
        ])->assertRedirect();

        $psm->refresh();
        $this->assertSame('Lemari Legal C3', $psm->archive_location);
        $this->assertSame('Arsip lengkap terverifikasi.', $psm->notes);
        $this->assertNotNull($psm->signed_file_path);
        Storage::disk('local')->assertExists($psm->signed_file_path);

        // Ditolak setelah scan TTD ada: timpa atau hapus scan TTD
        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}", [
            'status' => 'signed',
            'signed_file' => UploadedFile::fake()->create('psm-timpa.pdf', 90, 'application/pdf'),
        ])->assertStatus(422);

        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}", [
            'status' => 'signed',
            'remove_signed_file' => '1',
        ])->assertStatus(422);

        // Diizinkan: transisi maju signed -> expired -> terminated, ditolak mundur terminated -> signed
        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}", ['status' => 'expired'])->assertRedirect();
        $this->assertSame('expired', $psm->fresh()->status);

        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}", ['status' => 'terminated'])->assertRedirect();
        $this->assertSame('terminated', $psm->fresh()->status);

        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}", ['status' => 'signed'])->assertStatus(422);
    }

    public function test_price_adjustment_notification_distinguishes_draft_psm_vs_signed_psm(): void
    {
        $branch = $this->makeBranch();
        $legal = $this->userWithRole('legal', ['loos.view', 'psm.view', 'psm.view_documents', 'psm.manage'], $branch);
        $accounting = $this->userWithRole('accounting', ['loos.view', 'loos.accounting_edit', 'loos.transition'], $branch);
        $tenantMgmt = $this->userWithRole('tenant_mgmt', ['loos.view', 'loos.tenant_mgmt_edit', 'loos.transition'], $branch);

        $loo = $this->makeLoo($branch, 'pengukuran_ulang');

        PsmContract::create([
            'branch_id' => $branch->id,
            'loo_id' => $loo->id,
            'psm_number' => '103 / PSM / XII / 26',
            'status' => 'draft',
            'created_by' => $legal->id,
        ]);

        $this->actingAs($tenantMgmt)
            ->post("/loos/{$loo->id}/sections/pre_handover", [
                'ba_measurement_number' => '003 / TC / XII / 26',
                'measurement_date' => '2026-12-08',
                'first_party_name' => 'Dodi',
                'first_party_position' => 'DGM',
                'first_party_address' => 'Jl. A. Yani',
                'first_party_phone' => '0511',
                'second_party_name' => 'Budi',
                'second_party_store_name' => 'Brand Nusantara',
                'second_party_position' => 'PIC',
                'second_party_phone' => '0812',
                'unit_location' => 'Lantai GF No. 1',
                'measured_area_sqm' => 118.0,
                'ba_handover_number' => '004 / TC / XII / 26',
                'handover_city' => 'Banjarmasin',
                'handover_signed_date' => '2026-12-08',
                'unit_floor' => 'GF',
                'unit_number' => '1',
                'submit' => '1',
            ])
            ->assertRedirect();

        $this->actingAs($accounting)
            ->post("/loos/{$loo->id}/price-adjustment/confirm", [
                'monthly_rent' => 29500000,
                'service_charge' => 5900000,
                'rent_per_sqm' => 250000,
                'contract_start_date' => '2027-01-01',
                'contract_end_date' => '2029-12-31',
                'price_adjustment_notes' => 'Disepakati sesuai ukur ulang',
            ])
            ->assertRedirect();

        $notif = $legal->notifications()->latest()->first();
        $this->assertNotNull($notif);
        $this->assertStringContainsString('Perbarui Draft PSM', (string) ($notif->data['title'] ?? ''));
        $this->assertStringContainsString('belum perlu Adendum', (string) ($notif->data['message'] ?? ''));
    }

    public function test_adendum_perubahan_badan_hukum_hanya_memperbarui_profil_tenant_setelah_signed(): void
    {
        Storage::fake('local');
        Storage::fake('public');

        $branch = $this->makeBranch();
        $legal = $this->userWithRole(
            'legal_profile_addendum',
            ['psm.view', 'psm.view_documents', 'psm.manage', 'tenants.view', 'loos.view', 'loos.legal_edit'],
            $branch
        );
        $loo = $this->makeLoo($branch, 'completed');
        $loo->forceFill(['completed_at' => now()])->save();

        $oldNpwpPath = "loos/{$loo->id}/sections/npwp-lama.pdf";
        Storage::disk('public')->put($oldNpwpPath, '%PDF-1.4 npwp lama');
        $legalSection = $loo->sections()->where('section_key', 'legalitas')->firstOrFail();
        $legalSection->update([
            'data' => [
                ...($legalSection->data ?? []),
                'entity_name' => 'CV Lama Abadi',
                'entity_type' => 'CV',
                'npwp' => $oldNpwpPath,
            ],
        ]);

        $tc = TenantCategory::firstOrCreate(['name' => 'Tenant']);
        $pc = ProductCategory::firstOrCreate(['name' => 'Fashion']);
        $tenant = Tenant::create([
            'loo_id' => $loo->id,
            'branch_id' => $branch->id,
            'tenant_category_id' => $tc->id,
            'product_category_id' => $pc->id,
            'name' => 'Brand Lama',
            'legal_entity_name' => 'CV Lama Abadi',
            'entity_type' => 'CV',
            'npwp_file_path' => $oldNpwpPath,
            'is_active' => true,
        ]);

        $psm = PsmContract::create([
            'branch_id' => $branch->id,
            'loo_id' => $loo->id,
            'tenant_id' => $tenant->id,
            'psm_number' => '104 / PSM / XII / 26',
            'status' => 'signed',
            'signed_date' => '2026-12-01',
            'created_by' => $legal->id,
        ]);

        // 1. Draft Adendum perubahan badan hukum -> TIDAK langsung menimpa Profil Tenant
        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}/addendums", [
                'change_type' => 'perubahan_badan_hukum',
                'title' => 'Pengalihan Badan Hukum ke PT Baru',
                'summary' => 'Perubahan badan hukum dari CV Lama Abadi menjadi PT Baru Sejahtera',
                'status' => 'draft',
                'profile_changes' => [
                    'brand_name' => 'Brand Baru',
                    'legal_entity_name' => 'PT Baru Sejahtera',
                    'entity_type' => 'PT',
                    'akta_pendirian_date' => '2026-11-10',
                    'sk_akta_perubahan_date' => '2026-12-01',
                    'legal_pic_name' => 'Bapak Legal Baru',
                ],
                'legal_doc_files' => [
                    'npwp' => UploadedFile::fake()->create('npwp-baru.pdf', 120, 'application/pdf'),
                    'akta_pendirian' => UploadedFile::fake()->create('akta-pendirian-baru.pdf', 120, 'application/pdf'),
                    'sk_akta_perubahan' => UploadedFile::fake()->create('sk-perubahan-baru.pdf', 120, 'application/pdf'),
                ],
            ])
            ->assertRedirect();

        $addendum = PsmAddendum::where('psm_contract_id', $psm->id)->latest('id')->firstOrFail();
        $tenant->refresh();

        $this->assertNull($addendum->profile_applied_at);
        $this->assertSame('Brand Lama', $tenant->name);
        $this->assertSame('CV Lama Abadi', $tenant->legal_entity_name);
        $this->assertSame('CV', $tenant->entity_type);
        $this->assertSame($oldNpwpPath, $tenant->npwp_file_path);

        // 2. Ubah status Adendum menjadi `signed` -> otomatis memperbarui Profil Tenant, LOO awal tetap utuh
        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}/addendums/{$addendum->id}", [
                'change_type' => 'perubahan_badan_hukum',
                'title' => 'Pengalihan Badan Hukum ke PT Baru',
                'summary' => 'Perubahan badan hukum dari CV Lama Abadi menjadi PT Baru Sejahtera',
                'status' => 'signed',
                'signed_date' => '2026-12-08',
            ])
            ->assertRedirect();

        $tenant->refresh();
        $addendum->refresh();
        $legalSection->refresh();

        $this->assertNotNull($addendum->profile_applied_at);
        $this->assertSame('Brand Baru', $tenant->name);
        $this->assertSame('PT Baru Sejahtera', $tenant->legal_entity_name);
        $this->assertSame('PT', $tenant->entity_type);
        $this->assertSame('2026-11-10', $tenant->akta_pendirian_date?->toDateString());
        $this->assertSame('2026-12-01', $tenant->sk_akta_perubahan_date?->toDateString());
        $this->assertSame('Bapak Legal Baru', $tenant->legal_pic_name);
        $this->assertSame($addendum->id, $tenant->last_legal_addendum_id);
        $this->assertNotSame($oldNpwpPath, $tenant->npwp_file_path);
        $this->assertNotNull($tenant->akta_pendirian_file_path);
        $this->assertNotNull($tenant->sk_akta_perubahan_file_path);
        $this->assertSame($oldNpwpPath, $legalSection->data['npwp'], 'Arsip LOO awal tidak boleh tertimpa');

        $this->actingAs($legal)
            ->get("/tenant-profiles/{$tenant->id}/detail")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('tenant.name', 'Brand Baru')
                ->where('lastLegalAddendum.roman_sequence', 'I')
                ->where('legalDocs.0.key', 'npwp')
                ->where('legalDocs.0.source', 'addendum')
                ->where('legalDocs.0.filename', 'npwp-baru.pdf')
                ->where('legalDocs.2.key', 'akta_pendirian')
                ->where('legalDocs.2.source', 'addendum')
                ->where('legalDocs.2.filename', 'akta-pendirian-baru.pdf')
                ->where('legalDocs.5.key', 'sk_akta_perubahan')
                ->where('legalDocs.5.source', 'addendum')
                ->where('legalDocs.5.filename', 'sk-perubahan-baru.pdf')
            );

        $this->actingAs($legal)
            ->get("/tenant-profiles/{$tenant->id}/legal-docs/npwp")
            ->assertOk();
        $this->actingAs($legal)
            ->get("/tenant-profiles/{$tenant->id}/legal-docs/akta_pendirian")
            ->assertOk();
        $this->actingAs($legal)
            ->get("/tenant-profiles/{$tenant->id}/legal-docs/sk_akta_perubahan")
            ->assertOk();
    }

    public function test_psm_signed_expired_terminated_syncs_target_tenancy_without_affecting_other_units(): void
    {
        $branch = $this->makeBranch('SYN', 'Cabang Sinkron PSM');
        $legal = $this->userWithRole('legal_sync', ['psm.view', 'psm.view_documents', 'psm.manage'], $branch);
        $mkt = $this->userWithRole('marketing_sync', ['loos.view', 'loos.create'], $branch);

        $tc = TenantCategory::firstOrCreate(['name' => 'Tenant']);
        $pc = ProductCategory::firstOrCreate(['name' => 'Fashion']);

        $unit1 = Unit::create([
            'branch_id' => $branch->id, 'floor' => '1', 'unit_number' => 'S1', 'unit_code' => 'SYN-01', 'size' => 60, 'is_active' => true,
        ]);
        $unit2 = Unit::create([
            'branch_id' => $branch->id, 'floor' => '1', 'unit_number' => 'S2', 'unit_code' => 'SYN-02', 'size' => 60, 'is_active' => true,
        ]);

        $tenant = Tenant::create([
            'name' => 'Tenant Multi Unit', 'branch_id' => $branch->id, 'tenant_category_id' => $tc->id, 'product_category_id' => $pc->id, 'is_active' => true,
        ]);

        $loo1 = Loo::create([
            'loo_number' => '001 / LOO / XII / 26',
            'branch_id' => $branch->id,
            'marketing_id' => $mkt->id,
            'tenant_id' => $tenant->id,
            'unit_id' => $unit1->id,
            'tenant_category_id' => $tc->id,
            'prospective_tenant_name' => 'Tenant Multi Unit',
            'status' => 'completed',
            'current_stage' => 'completed',
        ]);
        $loo2 = Loo::create([
            'loo_number' => '002 / LOO / XII / 26',
            'branch_id' => $branch->id,
            'marketing_id' => $mkt->id,
            'tenant_id' => $tenant->id,
            'unit_id' => $unit2->id,
            'tenant_category_id' => $tc->id,
            'prospective_tenant_name' => 'Tenant Multi Unit',
            'status' => 'completed',
            'current_stage' => 'completed',
        ]);

        $tenancy1 = Tenancy::create([
            'unit_id' => $unit1->id,
            'tenant_id' => $tenant->id,
            'contract_number' => '001 / LOO / XII / 26',
            'sp_number' => '001 / LOO / XII / 26',
            'status' => 'active',
            'start_date' => '2026-01-01',
            'end_date' => '2027-01-01',
        ]);
        $tenancy2 = Tenancy::create([
            'unit_id' => $unit2->id,
            'tenant_id' => $tenant->id,
            'contract_number' => '002 / LOO / XII / 26',
            'sp_number' => '002 / LOO / XII / 26',
            'status' => 'active',
            'start_date' => '2026-02-01',
            'end_date' => '2028-02-01',
        ]);

        $psm1 = PsmContract::create([
            'branch_id' => $branch->id,
            'loo_id' => $loo1->id,
            'tenant_id' => $tenant->id,
            'psm_number' => '010 / PSM / XII / 26',
            'status' => 'draft',
            'created_by' => $legal->id,
        ]);
        $psm2 = PsmContract::create([
            'branch_id' => $branch->id,
            'loo_id' => $loo2->id,
            'tenant_id' => $tenant->id,
            'psm_number' => '011 / PSM / XII / 26',
            'status' => 'signed',
            'signed_date' => '2026-02-01',
            'created_by' => $legal->id,
        ]);

        // 1. PSM1 ditandatangani -> tenancy1 tersinkron nomor & periode, tenancy2 tetap utuh
        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm1->id}", [
                'psm_number' => '010 / PSM / XII / 26',
                'status' => 'signed',
                'signed_date' => '2026-03-01',
                'effective_start_date' => '2026-03-01',
                'effective_end_date' => '2029-02-28',
            ])
            ->assertRedirect();

        $tenancy1->refresh();
        $tenancy2->refresh();
        $this->assertSame('010 / PSM / XII / 26', $tenancy1->contract_number);
        $this->assertSame('2026-03-01', $tenancy1->signed_date?->toDateString());
        $this->assertSame('2026-03-01', $tenancy1->start_date?->toDateString());
        $this->assertSame('2029-02-28', $tenancy1->end_date?->toDateString());
        $this->assertSame('002 / LOO / XII / 26', $tenancy2->contract_number);
        $this->assertSame('active', $tenancy2->status);

        // 2. PSM1 menjadi expired -> hanya tenancy1 menjadi ended dan unit1 kosong; unit2 tetap terisi
        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm1->id}", [
                'status' => 'expired',
            ])
            ->assertRedirect();

        $this->assertSame('ended', $tenancy1->fresh()->status);
        $this->assertFalse($unit1->fresh()->isOccupied());
        $this->assertSame('active', $tenancy2->fresh()->status);
        $this->assertTrue($unit2->fresh()->isOccupied());

        // 3. PSM2 menjadi terminated -> tenancy2 menjadi terminated
        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm2->id}", [
                'status' => 'terminated',
            ])
            ->assertRedirect();

        $this->assertSame('terminated', $tenancy2->fresh()->status);
        $this->assertFalse($unit2->fresh()->isOccupied());
    }

    public function test_change_type_hanya_menerima_empat_kategori_baru_dan_legacy_label_tetap_aman(): void
    {
        $branch = $this->makeBranch('LGC', 'Cabang Legacy');
        $legal = $this->userWithRole('legal_legacy', ['psm.view', 'psm.view_documents', 'psm.manage'], $branch);

        $psm = PsmContract::create([
            'branch_id' => $branch->id,
            'psm_number' => '201 / PSM / XII / 26',
            'second_party_entity' => 'PT Legacy Nusantara',
            'status' => 'signed',
            'signed_date' => '2026-01-01',
            'created_by' => $legal->id,
        ]);

        foreach (['penyesuaian_luas', 'perubahan_harga', 'perubahan_unit', 'relaksasi_pembayaran'] as $deprecatedType) {
            $this->actingAs($legal)
                ->post("/psm-contracts/{$psm->id}/addendums", [
                    'change_type' => $deprecatedType,
                    'title' => 'Test Tipe Lama',
                    'summary' => 'Harus ditolak oleh validasi baru.',
                    'status' => 'draft',
                ])
                ->assertSessionHasErrors('change_type');
        }

        $legacyModel = new PsmAddendum(['change_type' => 'penyesuaian_luas']);
        $this->assertSame('Penyesuaian Luas', $legacyModel->changeTypeLabel());
    }

    public function test_rantai_adendum_perpanjangan_perubahan_pemilik_pemberhentian_dan_kunci_pasca_ttd(): void
    {
        Storage::fake('local');

        $branch = $this->makeBranch('CHN', 'Cabang Rantai Adendum');
        $legal = $this->userWithRole('legal_chain', ['psm.view', 'psm.view_documents', 'psm.manage'], $branch);
        $tc = TenantCategory::firstOrCreate(['name' => 'Tenant']);
        $pc = ProductCategory::firstOrCreate(['name' => 'F&B']);

        $unit1 = Unit::create([
            'branch_id' => $branch->id, 'floor' => '1', 'unit_number' => 'C1', 'unit_code' => 'CHN-01', 'size' => 80, 'is_active' => true,
        ]);
        $unit2 = Unit::create([
            'branch_id' => $branch->id, 'floor' => '1', 'unit_number' => 'C2', 'unit_code' => 'CHN-02', 'size' => 70, 'is_active' => true,
        ]);

        $tenant = Tenant::create([
            'name' => 'Kopi Awal',
            'trade_name' => 'Kopi Awal',
            'legal_entity_name' => 'PT Kopi Lama',
            'entity_type' => 'PT',
            'company_address' => 'Jl. Lama No. 1',
            'branch_id' => $branch->id,
            'tenant_category_id' => $tc->id,
            'product_category_id' => $pc->id,
            'is_active' => true,
        ]);

        $tenancy1 = Tenancy::create([
            'unit_id' => $unit1->id,
            'tenant_id' => $tenant->id,
            'contract_number' => '301 / PSM / XII / 26',
            'status' => 'active',
            'start_date' => '2026-01-01',
            'end_date' => '2027-12-31',
        ]);
        $tenancy2 = Tenancy::create([
            'unit_id' => $unit2->id,
            'tenant_id' => $tenant->id,
            'contract_number' => '999 / PSM / XII / 26',
            'status' => 'active',
            'start_date' => '2026-02-01',
            'end_date' => '2028-12-31',
        ]);

        $psm = PsmContract::create([
            'branch_id' => $branch->id,
            'tenant_id' => $tenant->id,
            'psm_number' => '301 / PSM / XII / 26',
            'title' => 'PSM Kopi Awal',
            'status' => 'signed',
            'signed_date' => '2026-01-01',
            'effective_start_date' => '2026-01-01',
            'effective_end_date' => '2027-12-31',
            'second_party_entity' => 'PT Kopi Lama',
            'second_party_name' => 'Bapak Lama',
            'second_party_position' => 'Direktur',
            'second_party_address' => 'Jl. Lama No. 1',
            'created_by' => $legal->id,
        ]);

        // 1. Validasi Perpanjangan Sewa: wajib new_end_date saat signed & harus > effective_end_date sekarang
        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}/addendums", [
                'change_type' => 'perpanjangan_sewa',
                'title' => 'Perpanjangan Gagal',
                'summary' => 'Tanpa tanggal baru saat TTD',
                'status' => 'signed',
            ])
            ->assertSessionHasErrors('change_payload.new_end_date');

        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}/addendums", [
                'change_type' => 'perpanjangan_sewa',
                'title' => 'Perpanjangan Mundur',
                'summary' => 'Tanggal baru lebih kecil dari akhir kontrak',
                'status' => 'draft',
                'change_payload' => ['new_end_date' => '2027-06-30'],
            ])
            ->assertSessionHasErrors('change_payload.new_end_date');

        // 2. Buat Adendum I sebagai draft -> aturan 3A memblokir Adendum II selama Adendum I masih terbuka
        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}/addendums", [
                'change_type' => 'perpanjangan_sewa',
                'title' => 'Perpanjangan 2 Tahun',
                'summary' => 'Perpanjangan masa sewa hingga 31 Desember 2029.',
                'status' => 'draft',
                'effective_date' => '2028-01-01',
                'change_payload' => [
                    'new_end_date' => '2029-12-31',
                    'duration_label' => '2 Tahun',
                    'rent_notes' => 'Tarif mengikuti eskalasi standar.',
                ],
            ])
            ->assertRedirect();

        $add1 = PsmAddendum::where('psm_contract_id', $psm->id)->where('sequence_no', 1)->firstOrFail();

        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}/addendums", [
                'change_type' => 'perubahan_pasal_lainnya',
                'title' => 'Adendum Paralel Ditolak',
                'summary' => 'Harus ditolak karena Adendum I belum selesai.',
                'status' => 'draft',
            ])
            ->assertStatus(422);

        // 3. Tandatangani Adendum I (body minimal tanpa mengirim ulang change_payload -> payload draft tetap terjaga)
        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}/addendums/{$add1->id}", [
                'change_type' => 'perpanjangan_sewa',
                'title' => 'Perpanjangan 2 Tahun',
                'summary' => 'Perpanjangan masa sewa hingga 31 Desember 2029.',
                'status' => 'signed',
                'signed_date' => '2027-11-15',
            ])
            ->assertRedirect();

        $add1->refresh();
        $psm->refresh();
        $this->assertSame('2029-12-31', $psm->effective_end_date?->toDateString());
        $this->assertSame('2029-12-31', $tenancy1->fresh()->end_date?->toDateString());
        $this->assertSame('2028-12-31', $tenancy2->fresh()->end_date?->toDateString());
        $this->assertSame('2027-12-31', $add1->before_snapshot['effective_end_date'] ?? null);
        $this->assertNotNull($add1->applied_at);

        // 4. Kunci substansi pasca-TTD pada Adendum I
        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}/addendums/{$add1->id}", [
            'status' => 'signed',
            'title' => 'Ubah Judul Ilegal',
        ])->assertStatus(422);

        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}/addendums/{$add1->id}", [
            'status' => 'draft',
        ])->assertStatus(422);

        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}/addendums/{$add1->id}", [
            'status' => 'signed',
            'change_payload' => ['new_end_date' => '2035-01-01'],
        ])->assertStatus(422);

        // Diizinkan update arsip, catatan, & upload pertama scan TTD final
        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}/addendums/{$add1->id}", [
            'status' => 'signed',
            'archive_location' => 'Ordner Legal 01',
            'notes' => 'Sudah dibukukan',
            'signed_file' => UploadedFile::fake()->create('add1-ttd.pdf', 80, 'application/pdf'),
        ])->assertRedirect()->assertSessionHasNoErrors();

        $add1->refresh();
        $this->assertSame('Ordner Legal 01', $add1->archive_location);
        $this->assertNotNull($add1->signed_file_path);

        // Scan TTD kedua / hapus ditolak
        $this->actingAs($legal)->post("/psm-contracts/{$psm->id}/addendums/{$add1->id}", [
            'status' => 'signed',
            'signed_file' => UploadedFile::fake()->create('add1-timpa.pdf', 80, 'application/pdf'),
        ])->assertStatus(422);

        // 5. Adendum II: Perubahan PT / Pemilik (menyinkronkan Tenant + psm.second_party_* sekaligus)
        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}/addendums", [
                'change_type' => 'perubahan_badan_hukum',
                'title' => 'Pengalihan PT dan Pemilik Baru',
                'summary' => 'Dialihkan ke PT Kopi Nusantara dengan penandatangan baru.',
                'status' => 'signed',
                'effective_date' => '2028-06-01',
                'signed_date' => '2028-05-20',
                'change_payload' => ['transfer_type' => 'perubahan_pt_dan_pemilik'],
                'profile_changes' => [
                    'legal_entity_name' => 'PT Kopi Nusantara',
                    'second_party_name' => 'Ibu Pemilik Baru',
                    'second_party_position' => 'Direktur Utama',
                    'second_party_address' => 'Jl. Baru No. 88',
                ],
            ])
            ->assertRedirect();

        $add2 = PsmAddendum::where('psm_contract_id', $psm->id)->where('sequence_no', 2)->firstOrFail();
        $psm->refresh();
        $tenant->refresh();

        $this->assertSame('PT Kopi Nusantara', $tenant->legal_entity_name);
        $this->assertSame('Jl. Baru No. 88', $tenant->company_address);
        $this->assertSame('PT Kopi Nusantara', $psm->second_party_entity);
        $this->assertSame('Ibu Pemilik Baru', $psm->second_party_name);
        $this->assertSame('Direktur Utama', $psm->second_party_position);
        $this->assertSame('Jl. Baru No. 88', $psm->second_party_address);
        $this->assertSame('PT Kopi Lama', $add2->before_snapshot['second_party_entity'] ?? null);
        $this->assertSame('Bapak Lama', $add2->before_snapshot['second_party_name'] ?? null);

        // 6. Generate DOCX & PDF Adendum II harus merujuk Adendum I
        $pdfRes = $this->actingAs($legal)->get("/psm-contracts/{$psm->id}/addendums/{$add2->id}/generate/pdf");
        $pdfRes->assertOk();
        $this->assertStringStartsWith('%PDF', $pdfRes->getContent());

        // 7. Adendum III: Pemberhentian Tenant -> langsung terminated dengan effective_date & mengunci adendum baru
        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}/addendums", [
                'change_type' => 'pemberhentian_tenant',
                'title' => 'Pengakhiran Kontrak Tanpa Tanggal',
                'summary' => 'Harus gagal karena effective_date wajib saat signed.',
                'status' => 'signed',
            ])
            ->assertSessionHasErrors('effective_date');

        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}/addendums", [
                'change_type' => 'pemberhentian_tenant',
                'title' => 'Pengakhiran Sewa Lebih Awal',
                'summary' => 'Para pihak sepakat mengakhiri sewa lebih awal.',
                'status' => 'signed',
                'effective_date' => '2028-10-31',
                'signed_date' => '2028-10-01',
                'change_payload' => [
                    'termination_reason' => 'kesepakatan_bersama',
                    'handover_notes' => 'BA Serah Terima unit selesai.',
                ],
            ])
            ->assertRedirect();

        $add3 = PsmAddendum::where('psm_contract_id', $psm->id)->where('sequence_no', 3)->firstOrFail();
        $psm->refresh();
        $this->assertSame('terminated', $psm->status);
        $this->assertSame('2028-10-31', $psm->effective_end_date?->toDateString());
        $this->assertSame('terminated', $tenancy1->fresh()->status);
        $this->assertSame('2028-10-31', $tenancy1->fresh()->end_date?->toDateString());
        $this->assertFalse($unit1->fresh()->isOccupied());
        // Unit lain pada tenant multi-unit dan is_active tenant tidak ikut dimatikan
        $this->assertSame('active', $tenancy2->fresh()->status);
        $this->assertTrue($unit2->fresh()->isOccupied());
        $this->assertTrue((bool) $tenant->fresh()->is_active);
        $this->assertSame('signed', $add3->before_snapshot['status'] ?? null);
        $this->assertSame('2029-12-31', $add3->before_snapshot['effective_end_date'] ?? null);

        // Blade termination clause & DOCX generation
        $bladeHtml = view('pdf.psm-addendum-draft', [
            'psm' => $psm->fresh(),
            'addendum' => $add3->fresh(),
            'ctx' => app(\App\Services\PsmDocumentService::class)->buildDocumentContext($psm->fresh()),
            'addendumExtras' => [
                'prior_chain_text' => ', sebagaimana telah diubah sebelumnya melalui Adendum ke-I, Adendum ke-II',
                'detail_rows' => $add3->resolveDiffs($psm, $tenant),
                'extra_notes' => [['label' => 'Alasan Pemberhentian', 'value' => 'Kesepakatan Bersama']],
                'is_termination' => true,
            ],
        ])->render();
        $this->assertStringContainsString('PENGAKHIRAN PERJANJIAN', $bladeHtml);

        $termDocx = $this->actingAs($legal)->get("/psm-contracts/{$psm->id}/addendums/{$add3->id}/generate/docx");
        $termDocx->assertOk();

        // Tidak boleh membuat Adendum IV setelah Pemberhentian
        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}/addendums", [
                'change_type' => 'perubahan_pasal_lainnya',
                'title' => 'Adendum IV Ditolak',
                'summary' => 'Kontrak sudah terminated.',
                'status' => 'draft',
            ])
            ->assertStatus(422);

        // Standalone PSM show tetap memiliki derived history & baseline
        $this->actingAs($legal)
            ->get("/psm-contracts/{$psm->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->where('contract.baseline.effective_end_date', '2027-12-31')
                ->where('contract.baseline.second_party_entity', 'PT Kopi Lama')
                ->where('contract.terminating_addendum.roman_sequence', 'III')
                ->has('history')
            );
    }

    public function test_cancelled_addendum_tidak_bisa_diaktifkan_jika_ada_draft_aktif_atau_induk_terminated(): void
    {
        $branch = $this->makeBranch('ACT', 'Cabang Reaktivasi');
        $legal = $this->userWithRole('legal_reactivate', ['psm.view', 'psm.view_documents', 'psm.manage'], $branch);

        $psm = PsmContract::create([
            'branch_id' => $branch->id,
            'psm_number' => '401 / PSM / XII / 26',
            'second_party_entity' => 'PT Uji Reaktivasi',
            'status' => 'signed',
            'signed_date' => '2026-01-01',
            'created_by' => $legal->id,
        ]);

        $cancelled = PsmAddendum::create([
            'psm_contract_id' => $psm->id,
            'sequence_no' => 1,
            'addendum_number' => '401 / ADD-I / PSM / XII / 26',
            'change_type' => 'perubahan_pasal_lainnya',
            'title' => 'Adendum I Batal',
            'summary' => 'Dibatalkan.',
            'status' => 'cancelled',
            'created_by' => $legal->id,
        ]);

        PsmAddendum::create([
            'psm_contract_id' => $psm->id,
            'sequence_no' => 2,
            'addendum_number' => '402 / ADD-II / PSM / XII / 26',
            'change_type' => 'perubahan_pasal_lainnya',
            'title' => 'Adendum II Draft',
            'summary' => 'Sedang berjalan.',
            'status' => 'draft',
            'created_by' => $legal->id,
        ]);

        $this->actingAs($legal)
            ->post("/psm-contracts/{$psm->id}/addendums/{$cancelled->id}", [
                'change_type' => 'perubahan_pasal_lainnya',
                'title' => 'Adendum I Batal',
                'summary' => 'Dibatalkan.',
                'status' => 'draft',
            ])
            ->assertStatus(422);
    }

    public function test_accounting_optional_internet_phone_deposits_normalisasi_dan_tampil_di_psm(): void
    {
        $branch = $this->makeBranch('DEP', 'Duta Mall Banjarmasin');
        $accounting = $this->userWithRole('accounting_dep', ['loos.view', 'loos.accounting_edit', 'loos.transition'], $branch);
        $legal = $this->userWithRole('legal_dep', ['loos.view', 'psm.view', 'psm.view_documents', 'psm.manage'], $branch);
        $loo = $this->makeLoo($branch);

        // Simpan deposit internet + pemasangan, sedangkan deposit telepon 0 -> biaya pemasangan telepon otomatis dinullkan
        $this->actingAs($accounting)
            ->post("/loos/{$loo->id}/sections/biaya_termin", [
                'area_sqm_loo' => 100,
                'rent_per_sqm' => 250000,
                'monthly_rent' => 25000000,
                'service_charge' => 5000000,
                'promotion_fund' => 1500000,
                'security_deposit' => 3,
                'internet_deposit' => 1500000,
                'internet_installation_fee' => 500000,
                'phone_deposit' => 0,
                'phone_installation_fee' => 350000,
                'fitout_dp_pct' => 30,
                'fitout_dp_amount' => 7500000,
                'contract_start_date' => '2027-01-01',
                'contract_end_date' => '2029-12-31',
                'submit' => '1',
            ])
            ->assertRedirect();

        $savedData = $loo->sections()->where('section_key', 'biaya_termin')->firstOrFail()->data;
        $this->assertSame(1500000.0, (float) $savedData['internet_deposit']);
        $this->assertSame(500000.0, (float) $savedData['internet_installation_fee']);
        $this->assertNull($savedData['phone_installation_fee']);

        $psm = PsmContract::create([
            'branch_id' => $branch->id,
            'loo_id' => $loo->id,
            'psm_number' => '501 / PSM / XII / 26',
            'status' => 'draft',
            'created_by' => $legal->id,
        ]);

        $ctx = app(PsmDocumentService::class)->buildDocumentContext($psm);
        $this->assertSame('Rp 1.500.000', $ctx['internet_deposit_rp']);
        $this->assertSame('Rp 500.000', $ctx['internet_installation_fee_rp']);
        $this->assertNull($ctx['phone_deposit_rp']);
        $this->assertNull($ctx['phone_installation_fee_rp']);

        $html = view('pdf.psm-draft', ['psm' => $psm, 'ctx' => $ctx])->render();
        $this->assertStringContainsString('Deposit Sewa (Gabungan)', $html);
        $this->assertStringContainsString('Deposit Internet', $html);
        $this->assertStringContainsString('Biaya Pemasangan Internet', $html);
        $this->assertStringNotContainsString('Deposit Telepon', $html);
        $this->assertStringNotContainsString('Security Deposit (Gabungan)', $html);
    }
}

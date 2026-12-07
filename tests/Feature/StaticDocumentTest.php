<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\Department;
use App\Models\PermitRequest;
use App\Models\StaticDocument;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\View;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;

class StaticDocumentTest extends TestCase
{
    use RefreshDatabase;

    private function makeUser(array $permissions = ['permits.view']): User
    {
        foreach (array_unique([...$permissions, 'permits.view']) as $p) {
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
        $role = Role::firstOrCreate(['name' => 'test_role_'.uniqid(), 'guard_name' => 'web']);
        $role->syncPermissions(array_unique([...$permissions, 'permits.view']));
        $user->assignRole($role);

        return $user;
    }

    private function makePermit(User $user, array $activityTypes): PermitRequest
    {
        return PermitRequest::create([
            'permit_number' => 'TC/TST/'.uniqid(),
            'activity_types' => $activityTypes,
            'request_date' => now()->toDateString(),
            'branch_id' => $user->branch_id,
            'store_name_snapshot' => 'Test Tenant',
            'pic_name' => 'Risa',
            'pic_phone' => '0812',
            'worker_count' => 10,
            'requested_by_type' => User::class,
            'requested_by_id' => $user->id,
            'status' => 'pending',
            'barcode_token' => (string) Str::uuid(),
        ]);
    }

    public function test_peraturan_fallback_ke_pdf_bawaan_bila_belum_ada_upload(): void
    {
        $user = $this->makeUser();
        $permit = $this->makePermit($user, ['fit_out']);

        $this->actingAs($user)
            ->get("/permit-requests/{$permit->id}/peraturan-fitout")
            ->assertOk()
            ->assertHeader('content-type', 'application/pdf');
    }

    public function test_peraturan_ditolak_bila_bukan_fitout(): void
    {
        $user = $this->makeUser();
        $permit = $this->makePermit($user, ['lembur']);

        $this->actingAs($user)->get("/permit-requests/{$permit->id}/peraturan-fitout")->assertForbidden();
        $this->actingAs($user)->get("/permit-requests/{$permit->id}/tata-tertib-lembur")->assertOk();
    }

    public function test_file_branch_diprioritaskan_dari_file_semua_branch(): void
    {
        Storage::fake('local');
        $user = $this->makeUser();
        $permit = $this->makePermit($user, ['fit_out']);

        Storage::disk('local')->put('static-documents/all.docx', 'isi-all');
        Storage::disk('local')->put('static-documents/cabang.docx', 'isi-cabang');
        StaticDocument::create([
            'key' => 'peraturan-fitout', 'branch_id' => null,
            'file_path' => 'static-documents/all.docx', 'original_name' => 'all.docx', 'size' => 7,
            'uploaded_by' => $user->id,
        ]);
        StaticDocument::create([
            'key' => 'peraturan-fitout', 'branch_id' => $user->branch_id,
            'file_path' => 'static-documents/cabang.docx', 'original_name' => 'cabang.docx', 'size' => 10,
            'uploaded_by' => $user->id,
        ]);

        $this->actingAs($user)
            ->get("/permit-requests/{$permit->id}/peraturan-fitout")
            ->assertOk()
            ->assertDownload('cabang.docx');
    }

    public function test_halaman_show_menyertakan_format_file_upload(): void
    {
        Storage::fake('local');
        $user = $this->makeUser();
        $permit = $this->makePermit($user, ['fit_out', 'lembur']);

        $this->actingAs($user)->get("/permit-requests/{$permit->id}")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('doc_files.peraturan-fitout', null)
                ->where('doc_files.tata-tertib-lembur', null));

        Storage::disk('local')->put('static-documents/aturan.docx', 'isi');
        StaticDocument::create([
            'key' => 'peraturan-fitout', 'branch_id' => null,
            'file_path' => 'static-documents/aturan.docx', 'original_name' => 'aturan.docx', 'size' => 3,
            'uploaded_by' => $user->id,
        ]);

        $this->actingAs($user)->get("/permit-requests/{$permit->id}")
            ->assertOk()
            ->assertInertia(fn ($page) => $page
                ->where('doc_files.peraturan-fitout', 'DOCX')
                ->where('doc_files.tata-tertib-lembur', null));
    }

    public function test_kode_fitout_dan_penitipan_dijaga_jenis_kegiatan(): void
    {
        $user = $this->makeUser();
        $fitout = $this->makePermit($user, ['fit_out']);
        $pullout = $this->makePermit($user, ['pull_out']);
        $barang = $this->makePermit($user, ['masuk_barang']);
        $lembur = $this->makePermit($user, ['lembur']);

        $this->actingAs($user)->get("/permit-requests/{$fitout->id}/kode-fitout")->assertOk();
        $this->actingAs($user)->get("/permit-requests/{$pullout->id}/kode-fitout")->assertOk();
        $this->actingAs($user)->get("/permit-requests/{$barang->id}/kode-fitout")->assertForbidden();

        $this->actingAs($user)->get("/permit-requests/{$fitout->id}/penitipan-barang")->assertOk();
        $this->actingAs($user)->get("/permit-requests/{$pullout->id}/penitipan-barang")->assertOk();
        $this->actingAs($user)->get("/permit-requests/{$barang->id}/penitipan-barang")->assertOk();
        $this->actingAs($user)->get("/permit-requests/{$lembur->id}/penitipan-barang")->assertForbidden();
    }

    public function test_seluruh_dokumen_pullout_tersedia_dan_berjudul_pullout(): void
    {
        $user = $this->makeUser();
        $pullout = $this->makePermit($user, ['pull_out']);
        $pullout->update(['contractor_pic' => 'Vendor', 'contractor_phone' => '0813']);

        foreach (['fitout-tempel', 'pernyataan-tenant', 'pernyataan-kontraktor', 'kode-fitout', 'peraturan-fitout', 'penitipan-barang'] as $doc) {
            $this->actingAs($user)
                ->get("/permit-requests/{$pullout->id}/{$doc}")
                ->assertOk()
                ->assertHeader('content-type', 'application/pdf');
        }

        foreach (['fitout-tempel', 'kode-fitout', 'peraturan-fitout'] as $doc) {
            $response = $this->actingAs($user)->get("/permit-requests/{$pullout->id}/{$doc}");
            $this->assertStringContainsString('Pullout', (string) $response->headers->get('content-disposition'));
        }
    }

    public function test_varian_pullout_ditolak_untuk_permit_fitout_saja(): void
    {
        $user = $this->makeUser();
        $permit = $this->makePermit($user, ['fit_out']);

        $this->actingAs($user)
            ->get("/permit-requests/{$permit->id}/kode-fitout?jenis=pull_out")
            ->assertForbidden();
        $this->actingAs($user)
            ->get("/permit-requests/{$permit->id}/pernyataan-tenant?jenis=pull_out")
            ->assertForbidden();
    }

    public function test_data_lama_dengan_fitout_dan_pullout_tetap_mendukung_kedua_varian(): void
    {
        $user = $this->makeUser();
        $permit = $this->makePermit($user, ['fit_out', 'pull_out']);
        $permit->update(['contractor_pic' => 'Vendor']);

        foreach (['fit_out', 'pull_out'] as $jenis) {
            foreach (['fitout-tempel', 'pernyataan-tenant', 'pernyataan-kontraktor', 'kode-fitout', 'peraturan-fitout', 'penitipan-barang'] as $doc) {
                $this->actingAs($user)
                    ->get("/permit-requests/{$permit->id}/{$doc}?jenis={$jenis}")
                    ->assertOk();
            }
        }
    }

    public function test_upload_statis_dipakai_untuk_varian_pullout(): void
    {
        Storage::fake('local');
        $user = $this->makeUser();
        $permit = $this->makePermit($user, ['pull_out']);

        Storage::disk('local')->put('static-documents/aturan.docx', 'isi');
        StaticDocument::create([
            'key' => 'peraturan-fitout', 'branch_id' => null,
            'file_path' => 'static-documents/aturan.docx', 'original_name' => 'aturan.docx', 'size' => 3,
            'uploaded_by' => $user->id,
        ]);

        $this->actingAs($user)
            ->get("/permit-requests/{$permit->id}/peraturan-fitout?jenis=pull_out")
            ->assertOk()
            ->assertDownload('aturan.docx');
    }

    public function test_upload_butuh_izin_documents_manage_dan_menimpa_file_lama(): void
    {
        Storage::fake('local');
        $user = $this->makeUser(['settings.documents']);
        $tanpaIzin = $this->makeUser();

        $this->actingAs($tanpaIzin)->post('/settings/documents', [])->assertForbidden();

        $this->actingAs($user)->post('/settings/documents', [
            'key' => 'peraturan-fitout',
            'branch_id' => '',
            'file' => UploadedFile::fake()->create('aturan.docx', 100, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
        ])->assertSessionHasNoErrors();

        $this->assertDatabaseCount('static_documents', 1);
        $first = StaticDocument::first()->file_path;
        $this->assertTrue(Storage::disk('local')->exists($first));

        $this->actingAs($user)->post('/settings/documents', [
            'key' => 'peraturan-fitout',
            'branch_id' => '',
            'file' => UploadedFile::fake()->create('aturan-baru.docx', 100, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'),
        ])->assertSessionHasNoErrors();

        $this->assertDatabaseCount('static_documents', 1);
        $this->assertFalse(Storage::disk('local')->exists($first));

        $this->actingAs($user)->post('/settings/documents', [
            'key' => 'peraturan-fitout',
            'file' => UploadedFile::fake()->create('jahat.exe', 100, 'application/x-msdownload'),
        ])->assertSessionHasErrors('file');
    }

    public function test_preview_mengirim_pdf_inline_tetap_unduh_docx_dan_fallback_blade(): void
    {
        Storage::fake('local');
        $user = $this->makeUser();
        $fitout = $this->makePermit($user, ['fit_out']);

        // Fallback Blade bawaan: preview=1 inline, default attachment
        $bladePreview = $this->actingAs($user)->get("/permit-requests/{$fitout->id}/peraturan-fitout?preview=1");
        $bladePreview->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $bladePreview->headers->get('Content-Type'));
        $this->assertStringContainsString('inline', (string) $bladePreview->headers->get('Content-Disposition'));
        $this->assertStringContainsString('no-store', (string) $bladePreview->headers->get('Cache-Control'));

        // Uploaded PDF StaticDocument: preview=1 inline, default attachment
        Storage::disk('local')->put('static-documents/aturan.pdf', '%PDF-1.4 test');
        StaticDocument::create([
            'key' => 'peraturan-fitout',
            'branch_id' => $user->branch_id,
            'file_path' => 'static-documents/aturan.pdf',
            'original_name' => 'aturan.pdf',
            'mime' => 'application/pdf',
            'size' => 13,
            'uploaded_by' => $user->id,
        ]);

        $uploadedPdfPreview = $this->actingAs($user)->get("/permit-requests/{$fitout->id}/peraturan-fitout?preview=1");
        $uploadedPdfPreview->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $uploadedPdfPreview->headers->get('Content-Type'));
        $this->assertStringContainsString('inline', (string) $uploadedPdfPreview->headers->get('Content-Disposition'));
        $this->assertStringContainsString('no-store', (string) $uploadedPdfPreview->headers->get('Cache-Control'));

        $this->actingAs($user)
            ->get("/permit-requests/{$fitout->id}/peraturan-fitout")
            ->assertOk()
            ->assertDownload('aturan.pdf');

        // Uploaded DOCX StaticDocument: tetap attachment meski preview=1
        Storage::disk('local')->put('static-documents/lembur.docx', 'isi-docx');
        StaticDocument::create([
            'key' => 'tata-tertib-lembur',
            'branch_id' => $user->branch_id,
            'file_path' => 'static-documents/lembur.docx',
            'original_name' => 'lembur.docx',
            'mime' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'size' => 8,
            'uploaded_by' => $user->id,
        ]);
        $lembur = $this->makePermit($user, ['lembur']);

        $this->actingAs($user)
            ->get("/permit-requests/{$lembur->id}/tata-tertib-lembur?preview=1")
            ->assertOk()
            ->assertDownload('lembur.docx');
    }

    public function test_penitipan_barang_menggunakan_akses_rentang_tanggal_dan_daftar_barang_dinamis(): void
    {
        $user = $this->makeUser();

        $captured = null;
        View::composer('pdf.permit-penitipan-barang', function ($view) use (&$captured) {
            if ($captured === null) {
                $captured = $view->getData();
            }
        });

        // Case 1: masuk_barang dengan access_route + daftar barang diisi
        $barang = $this->makePermit($user, ['masuk_barang']);
        $barang->update([
            'work_start_date' => '2026-12-07',
            'work_end_date' => '2026-12-13',
            'access_route' => 'Loading Dock Barat via Koridor LG',
        ]);
        $barang->goods()->createMany([
            ['description' => 'Rak Display Besi', 'quantity_note' => '4', 'unit' => 'unit'],
            ['description' => 'Meja Kasir HPL', 'quantity_note' => '1', 'unit' => 'set'],
        ]);

        $captured = null;
        $this->actingAs($user)->get("/permit-requests/{$barang->id}/penitipan-barang")->assertOk();
        $this->assertNotNull($captured);

        $htmlBarang = view('pdf.permit-penitipan-barang', $captured)->render();
        $this->assertStringContainsString('di area Loading Dock Barat via Koridor LG.', $htmlBarang);
        $this->assertStringContainsString('Rak Display Besi (4 unit)', $htmlBarang);
        $this->assertStringContainsString('Meja Kasir HPL (1 set)', $htmlBarang);
        $this->assertStringContainsString('loading barang berlangsung pada tanggal 07 Desember 2026 – 13 Desember 2026.', $htmlBarang);
        $this->assertStringContainsString('Akses Loading Dock Barat via Koridor LG (penitipan tidak boleh melebihi 24 jam, dari hari Senin – Jumat)', $htmlBarang);
        $this->assertStringNotContainsString('loading dock DM 1', $htmlBarang);
        $this->assertStringNotContainsString('Material Fit Out', $htmlBarang);

        // Case 2: pull_out tanpa barang dan tanpa access_route (pakai fallback)
        $pullout = $this->makePermit($user, ['pull_out']);
        $captured = null;
        $this->actingAs($user)->get("/permit-requests/{$pullout->id}/penitipan-barang?jenis=pull_out")->assertOk();
        $this->assertNotNull($captured);

        $htmlPullout = view('pdf.permit-penitipan-barang', $captured)->render();
        $this->assertStringContainsString('di area Loading Dock.', $htmlPullout);
        $this->assertStringContainsString('Material Pull Out', $htmlPullout);
        $this->assertStringContainsString('Furniture / Meuble', $htmlPullout);
        $this->assertStringContainsString('selama pull out berlangsung', $htmlPullout);
        $this->assertStringContainsString('Akses Loading Dock (penitipan tidak boleh melebihi 24 jam, dari hari Senin – Jumat)', $htmlPullout);
    }
}

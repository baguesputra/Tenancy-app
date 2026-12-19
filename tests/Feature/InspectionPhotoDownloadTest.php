<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\ChecklistItem;
use App\Models\ChecklistSection;
use App\Models\ChecklistTemplate;
use App\Models\Inspection;
use App\Models\InspectionAnswer;
use App\Models\InspectionExtraPhoto;
use App\Models\InspectionFinding;
use App\Models\InspectionPhoto;
use App\Models\InspectionSession;
use App\Models\ProductCategory;
use App\Models\ScannableCode;
use App\Models\Tenant;
use App\Models\TenantCategory;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Spatie\Permission\Models\Role;
use Tests\TestCase;
use ZipArchive;

class InspectionPhotoDownloadTest extends TestCase
{
    use RefreshDatabase;

    private function seedContext(string $sessionStatus = 'completed', string $inspectionStatus = 'completed'): array
    {
        $this->seed(PermissionSeeder::class);
        Storage::fake('public');

        $branch = Branch::create(['name' => 'Duta Mall Banjarmasin', 'code' => 'DMB']);
        $otherBranch = Branch::create(['name' => 'Cabang Lain', 'code' => 'LIN']);
        $tc = TenantCategory::create(['name' => 'Ritel']);
        $pc = ProductCategory::create(['name' => 'F&B']);
        $tenant = Tenant::create([
            'name' => 'Erha Ultimate',
            'branch_id' => $branch->id,
            'tenant_category_id' => $tc->id,
            'product_category_id' => $pc->id,
            'is_active' => true,
        ]);

        $template = ChecklistTemplate::create(['name' => 'Standar Toko', 'is_active' => true]);
        $template->productCategories()->attach($pc->id);
        $section = ChecklistSection::create(['checklist_template_id' => $template->id, 'name' => 'Kebersihan', 'order' => 1]);
        $item = ChecklistItem::create([
            'checklist_section_id' => $section->id,
            'label' => 'Kebersihan Lantai',
            'type' => 'binary_choice',
            'option_positive' => 'Ya',
            'option_negative' => 'Tidak',
            'photo_required_on_negative' => true,
            'order' => 1,
        ]);

        $staff = User::create([
            'name' => 'Staff Sidak',
            'email' => 'staff@sidak.test',
            'employee_number' => 'STF-01',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $staff->assignRole('tenancy_staff');

        $otherStaff = User::create([
            'name' => 'Staff Lain',
            'email' => 'other@sidak.test',
            'employee_number' => 'OTH-01',
            'branch_id' => $otherBranch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $otherStaff->assignRole('tenancy_staff');

        $tenantOnlyRole = Role::firstOrCreate(['name' => 'tenant_viewer_only', 'guard_name' => 'web']);
        $tenantOnlyRole->syncPermissions(['tenants.view']);
        $tenantViewer = User::create([
            'name' => 'Viewer Tenant',
            'email' => 'viewer@sidak.test',
            'employee_number' => 'VW-01',
            'branch_id' => $branch->id,
            'password' => bcrypt('x'),
            'is_active' => true,
        ]);
        $tenantViewer->assignRole($tenantOnlyRole);

        $startedAt = Carbon::create(2026, 12, 19, 9, 0, 0, 'Asia/Makassar');
        $session = InspectionSession::create([
            'branch_id' => $branch->id,
            'user_id' => $staff->id,
            'started_at' => $startedAt,
            'status' => $sessionStatus,
        ]);

        $inspection = Inspection::create([
            'inspection_session_id' => $session->id,
            'tenant_id' => $tenant->id,
            'checklist_template_id' => $template->id,
            'checklist_snapshot' => [
                'template_name' => 'Standar Toko',
                'sections' => [[
                    'id' => $section->id,
                    'name' => 'Kebersihan',
                    'items' => [[
                        'id' => $item->id,
                        'label' => 'Kebersihan Lantai',
                        'type' => 'binary_choice',
                        'option_positive' => 'Ya',
                        'option_negative' => 'Tidak',
                    ]],
                ]],
            ],
            'status' => $inspectionStatus,
            'completed_at' => $inspectionStatus === 'completed' ? $startedAt : null,
        ]);

        $answer = InspectionAnswer::create([
            'inspection_id' => $inspection->id,
            'checklist_item_id' => $item->id,
            'value' => 'Tidak',
            'note' => 'Area kasir berdebu',
        ]);

        $answerBytes = 'BINARY-ANSWER-PHOTO-CONTENT';
        $extraBytes = 'BINARY-EXTRA-PHOTO-CONTENT';
        $capaBytes = 'BINARY-CAPA-PHOTO-CONTENT';

        Storage::disk('public')->put('inspection-photos/ans-1.jpg', $answerBytes);
        Storage::disk('public')->put('inspection-photos/ext-1.png', $extraBytes);
        Storage::disk('public')->put('capa-photos/res-1.webp', $capaBytes);

        $answerPhoto = InspectionPhoto::create([
            'inspection_answer_id' => $answer->id,
            'path' => 'inspection-photos/ans-1.jpg',
            'uploaded_at' => $startedAt,
        ]);

        $extraPhoto = InspectionExtraPhoto::create([
            'inspection_id' => $inspection->id,
            'path' => 'inspection-photos/ext-1.png',
            'description' => 'Kabel Terjuntai Belakang',
            'uploaded_at' => $startedAt,
        ]);

        $finding = InspectionFinding::create([
            'inspection_id' => $inspection->id,
            'inspection_answer_id' => $answer->id,
            'tenant_id' => $tenant->id,
            'branch_id' => $branch->id,
            'checklist_item_id' => $item->id,
            'section_name' => 'Kebersihan',
            'item_label' => 'Kebersihan Lantai',
            'severity' => 'major',
            'status' => 'submitted',
            'resolution_note' => 'Sudah dibersihkan',
            'resolution_photo_path' => 'capa-photos/res-1.webp',
            'resolved_by_name' => 'PIC Toko',
            'resolved_at' => $startedAt,
        ]);

        $token = ScannableCode::create([
            'token' => (string) Str::uuid(),
            'scannable_type' => Inspection::class,
            'scannable_id' => $inspection->id,
        ])->token;

        return compact(
            'branch', 'otherBranch', 'tenant', 'template', 'section', 'item',
            'staff', 'otherStaff', 'tenantViewer', 'session', 'inspection',
            'answerPhoto', 'extraPhoto', 'finding', 'token',
            'answerBytes', 'extraBytes', 'capaBytes'
        );
    }

    public function test_staff_can_download_single_photos_with_descriptive_filenames_and_original_bytes(): void
    {
        $ctx = $this->seedContext();

        $ansRes = $this->actingAs($ctx['staff'])
            ->get("/inspection-photos/{$ctx['answerPhoto']->id}/download");
        $ansRes->assertOk();
        $this->assertStringContainsString('attachment;', (string) $ansRes->headers->get('Content-Disposition'));
        $this->assertStringContainsString('2026-12-19_erha-ultimate_kebersihan-lantai_1.jpg', (string) $ansRes->headers->get('Content-Disposition'));
        $this->assertSame($ctx['answerBytes'], $ansRes->streamedContent());

        $extRes = $this->actingAs($ctx['staff'])
            ->get("/inspection-extra-photos/{$ctx['extraPhoto']->id}/download");
        $extRes->assertOk();
        $this->assertStringContainsString('2026-12-19_erha-ultimate_lain-lain_kabel-terjuntai-belakang_1.png', (string) $extRes->headers->get('Content-Disposition'));
        $this->assertSame($ctx['extraBytes'], $extRes->streamedContent());

        $capaRes = $this->actingAs($ctx['staff'])
            ->get("/inspection-findings/{$ctx['finding']->id}/resolution-photo/download");
        $capaRes->assertOk();
        $this->assertStringContainsString('2026-12-19_erha-ultimate_perbaikan-capa_kebersihan-lantai.webp', (string) $capaRes->headers->get('Content-Disposition'));
        $this->assertSame($ctx['capaBytes'], $capaRes->streamedContent());
    }

    public function test_staff_can_download_inspection_zip_containing_all_three_subfolders(): void
    {
        $ctx = $this->seedContext();

        $res = $this->actingAs($ctx['staff'])
            ->get("/inspections/{$ctx['inspection']->id}/photos/download");

        $res->assertOk();
        $this->assertStringContainsString('application/zip', (string) $res->headers->get('Content-Type'));
        $this->assertStringContainsString('foto-sidak-erha-ultimate-2026-12-19.zip', (string) $res->headers->get('Content-Disposition'));

        $file = $res->getFile();
        $zip = new ZipArchive;
        $this->assertTrue($zip->open($file->getPathname()) === true);

        $entries = [];
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $name = $zip->getNameIndex($i);
            $entries[$name] = $zip->getFromIndex($i);
        }
        $zip->close();

        $this->assertCount(3, $entries);
        $this->assertSame($ctx['answerBytes'], $entries['01-checklist/01_kebersihan_kebersihan-lantai_1.jpg'] ?? null);
        $this->assertSame($ctx['extraBytes'], $entries['02-lain-lain/01_kabel-terjuntai-belakang.png'] ?? null);
        $this->assertSame($ctx['capaBytes'], $entries['03-perbaikan-capa/01_kebersihan-lantai.webp'] ?? null);
    }

    public function test_zip_download_returns_404_when_inspection_has_no_photos(): void
    {
        $ctx = $this->seedContext();

        $emptyTenant = Tenant::create([
            'name' => 'Tenant Tanpa Foto',
            'branch_id' => $ctx['branch']->id,
            'tenant_category_id' => $ctx['tenant']->tenant_category_id,
            'product_category_id' => $ctx['tenant']->product_category_id,
            'is_active' => true,
        ]);

        $emptyInspection = Inspection::create([
            'inspection_session_id' => $ctx['session']->id,
            'tenant_id' => $emptyTenant->id,
            'checklist_template_id' => $ctx['template']->id,
            'checklist_snapshot' => ['template_name' => 'Standar Toko', 'sections' => []],
            'status' => 'completed',
        ]);

        $this->actingAs($ctx['staff'])
            ->get("/inspections/{$emptyInspection->id}/photos/download")
            ->assertNotFound();
    }

    public function test_cross_branch_staff_cannot_download_sidak_photos_or_zip(): void
    {
        $ctx = $this->seedContext();

        $this->actingAs($ctx['otherStaff'])
            ->get("/inspections/{$ctx['inspection']->id}/photos/download")
            ->assertForbidden();

        $this->actingAs($ctx['otherStaff'])
            ->get("/inspection-photos/{$ctx['answerPhoto']->id}/download")
            ->assertForbidden();

        $this->actingAs($ctx['otherStaff'])
            ->get("/inspection-extra-photos/{$ctx['extraPhoto']->id}/download")
            ->assertForbidden();

        $this->actingAs($ctx['otherStaff'])
            ->get("/inspection-findings/{$ctx['finding']->id}/resolution-photo/download")
            ->assertForbidden();
    }

    public function test_tenant_profile_routes_allow_tenants_view_and_enforce_scope(): void
    {
        $ctx = $this->seedContext();

        $showJson = $this->actingAs($ctx['tenantViewer'])
            ->getJson("/tenant-profiles/{$ctx['tenant']->id}/inspections/{$ctx['inspection']->id}")
            ->assertOk();

        $showJson->assertJsonPath('inspection.total_photos_count', 3);
        $showJson->assertJsonPath('inspection.photos_download_url', "/tenant-profiles/{$ctx['tenant']->id}/inspections/{$ctx['inspection']->id}/photos/download");
        $this->assertCount(1, $showJson->json('extraPhotos'));

        $this->actingAs($ctx['tenantViewer'])
            ->get("/tenant-profiles/{$ctx['tenant']->id}/inspections/{$ctx['inspection']->id}/photos/answer/{$ctx['answerPhoto']->id}/download")
            ->assertOk();

        $this->actingAs($ctx['tenantViewer'])
            ->get("/tenant-profiles/{$ctx['tenant']->id}/inspections/{$ctx['inspection']->id}/photos/extra/{$ctx['extraPhoto']->id}/download")
            ->assertOk();

        $this->actingAs($ctx['tenantViewer'])
            ->get("/tenant-profiles/{$ctx['tenant']->id}/inspections/{$ctx['inspection']->id}/photos/download")
            ->assertOk();

        // Cross-branch blocked
        $this->actingAs($ctx['otherStaff'])
            ->get("/tenant-profiles/{$ctx['tenant']->id}/inspections/{$ctx['inspection']->id}/photos/download")
            ->assertForbidden();

        // Mismatched tenant/inspection returns 404
        $otherTenant = Tenant::create([
            'name' => 'Tenant Lain',
            'branch_id' => $ctx['branch']->id,
            'tenant_category_id' => $ctx['tenant']->tenant_category_id,
            'product_category_id' => $ctx['tenant']->product_category_id,
            'is_active' => true,
        ]);

        $this->actingAs($ctx['tenantViewer'])
            ->get("/tenant-profiles/{$otherTenant->id}/inspections/{$ctx['inspection']->id}/photos/download")
            ->assertNotFound();
    }

    public function test_public_qr_scan_routes_allow_guest_on_completed_inspection_and_block_idor_or_incomplete(): void
    {
        $ctx = $this->seedContext('completed', 'completed');

        $this->get("/scan/{$ctx['token']}/photos/answer/{$ctx['answerPhoto']->id}/download")->assertOk();
        $this->get("/scan/{$ctx['token']}/photos/extra/{$ctx['extraPhoto']->id}/download")->assertOk();
        $this->get("/scan/{$ctx['token']}/photos/finding/{$ctx['finding']->id}/download")->assertOk();
        $this->get("/scan/{$ctx['token']}/photos/download")->assertOk();

        // Incomplete inspection with another QR token must return 404
        $draftSession = InspectionSession::create([
            'branch_id' => $ctx['branch']->id,
            'user_id' => $ctx['staff']->id,
            'started_at' => now(),
            'status' => 'in_progress',
        ]);
        $draftInspection = Inspection::create([
            'inspection_session_id' => $draftSession->id,
            'tenant_id' => $ctx['tenant']->id,
            'checklist_template_id' => $ctx['template']->id,
            'checklist_snapshot' => ['template_name' => 'Standar Toko', 'sections' => []],
            'status' => 'draft',
        ]);
        $draftToken = ScannableCode::create([
            'token' => (string) Str::uuid(),
            'scannable_type' => Inspection::class,
            'scannable_id' => $draftInspection->id,
        ])->token;

        $this->get("/scan/{$draftToken}/photos/download")->assertNotFound();

        // IDOR: photo belonging to completed inspection accessed via another completed inspection token -> 404
        $otherTenant = Tenant::create([
            'name' => 'Tenant Sidak Lain',
            'branch_id' => $ctx['branch']->id,
            'tenant_category_id' => $ctx['tenant']->tenant_category_id,
            'product_category_id' => $ctx['tenant']->product_category_id,
            'is_active' => true,
        ]);
        $otherCompleted = Inspection::create([
            'inspection_session_id' => $ctx['session']->id,
            'tenant_id' => $otherTenant->id,
            'checklist_template_id' => $ctx['template']->id,
            'checklist_snapshot' => ['template_name' => 'Standar Toko', 'sections' => []],
            'status' => 'completed',
        ]);
        $otherToken = ScannableCode::create([
            'token' => (string) Str::uuid(),
            'scannable_type' => Inspection::class,
            'scannable_id' => $otherCompleted->id,
        ])->token;

        $this->get("/scan/{$otherToken}/photos/answer/{$ctx['answerPhoto']->id}/download")->assertNotFound();
        $this->get("/scan/{$otherToken}/photos/extra/{$ctx['extraPhoto']->id}/download")->assertNotFound();
        $this->get("/scan/{$otherToken}/photos/finding/{$ctx['finding']->id}/download")->assertNotFound();
    }
}

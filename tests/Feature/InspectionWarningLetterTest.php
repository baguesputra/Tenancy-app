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
use App\Models\InspectionWarningLetter;
use App\Models\ProductCategory;
use App\Models\Tenancy;
use App\Models\Tenant;
use App\Models\TenantCategory;
use App\Models\Unit;
use App\Models\UnitGroup;
use App\Models\User;
use App\Services\InspectionFindingService;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Tests\TestCase;
use ZipArchive;

class InspectionWarningLetterTest extends TestCase
{
    use RefreshDatabase;

    private Branch $branch;

    private User $manager;

    private User $viewer;

    private Tenant $tenant;

    private Inspection $inspection;

    private ChecklistItem $itemPlafon;

    private InspectionPhoto $answerPhoto;

    private InspectionExtraPhoto $extraPhoto;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        Carbon::setTestNow(Carbon::create(2026, 12, 5, 10, 0, 0, 'Asia/Makassar'));

        foreach (['sidak.view', 'sidak.manage', 'sidak.answer', 'tenants.view', 'tenancies.view'] as $perm) {
            Permission::firstOrCreate(['name' => $perm, 'guard_name' => 'web']);
        }

        $this->branch = Branch::create([
            'name' => 'Banjarmasin',
            'code' => 'BJM',
            'company_name' => 'Duta Mall Banjarmasin',
            'is_active' => true,
        ]);

        $manageRole = Role::firstOrCreate(['name' => 'tenancy_spv', 'guard_name' => 'web']);
        $manageRole->syncPermissions(['sidak.view', 'sidak.manage', 'sidak.answer', 'tenants.view']);

        $viewRole = Role::firstOrCreate(['name' => 'sidak_viewer', 'guard_name' => 'web']);
        $viewRole->syncPermissions(['sidak.view', 'tenants.view']);

        $this->manager = User::create([
            'name' => 'Alamsyah',
            'email' => 'alam@t.id',
            'employee_number' => 'EMP-WL-1',
            'branch_id' => $this->branch->id,
            'password' => bcrypt('secret'),
        ]);
        $this->manager->assignRole($manageRole);

        $this->viewer = User::create([
            'name' => 'Viewer Sidak',
            'email' => 'viewer@t.id',
            'employee_number' => 'EMP-WL-2',
            'branch_id' => $this->branch->id,
            'password' => bcrypt('secret'),
        ]);
        $this->viewer->assignRole($viewRole);

        $tenantCat = TenantCategory::firstOrCreate(['name' => 'Tenant']);
        $prodCat = ProductCategory::firstOrCreate(['name' => 'Food & Beverage']);

        $this->tenant = Tenant::create([
            'name' => 'Ichiban Sushi',
            'branch_id' => $this->branch->id,
            'tenant_category_id' => $tenantCat->id,
            'product_category_id' => $prodCat->id,
            'is_active' => true,
        ]);

        $u1 = Unit::create(['branch_id' => $this->branch->id, 'floor' => '1', 'block' => 'B', 'unit_number' => '009', 'unit_code' => '1-B-009', 'is_active' => true]);
        $u2 = Unit::create(['branch_id' => $this->branch->id, 'floor' => '1', 'block' => 'B', 'unit_number' => '010', 'unit_code' => '1-B-010', 'is_active' => true]);
        $u3 = Unit::create(['branch_id' => $this->branch->id, 'floor' => '1', 'block' => 'T', 'unit_number' => '022', 'unit_code' => '1-T-022', 'is_active' => true]);
        $u4 = Unit::create(['branch_id' => $this->branch->id, 'floor' => '1', 'block' => 'T', 'unit_number' => '023', 'unit_code' => '1-T-023', 'is_active' => true]);

        $group = UnitGroup::create(['branch_id' => $this->branch->id, 'name' => 'Ichiban Area', 'is_active' => true]);
        $group->units()->attach([$u1->id => ['is_primary' => true], $u2->id => ['is_primary' => false], $u3->id => ['is_primary' => false], $u4->id => ['is_primary' => false]]);

        Tenancy::create([
            'unit_id' => $u1->id,
            'unit_group_id' => $group->id,
            'tenant_id' => $this->tenant->id,
            'status' => 'active',
            'start_date' => '2026-01-01',
        ]);

        $template = ChecklistTemplate::create(['name' => 'Checklist F&B', 'is_active' => true]);
        $section = ChecklistSection::create(['checklist_template_id' => $template->id, 'name' => 'Fisik Toko', 'order' => 1]);
        $this->itemPlafon = ChecklistItem::create([
            'checklist_section_id' => $section->id,
            'label' => 'Plafon',
            'type' => 'binary_choice',
            'option_positive' => 'Baik',
            'option_negative' => 'Rusak',
            'photo_required_on_negative' => true,
            'order' => 1,
        ]);

        $session = InspectionSession::create([
            'user_id' => $this->manager->id,
            'branch_id' => $this->branch->id,
            'status' => 'completed',
            'started_at' => now(),
            'ended_at' => now(),
        ]);

        $this->inspection = Inspection::create([
            'inspection_session_id' => $session->id,
            'tenant_id' => $this->tenant->id,
            'inspected_by' => $this->manager->id,
            'checklist_template_id' => $template->id,
            'checklist_snapshot' => [
                'template_name' => 'Checklist F&B',
                'sections' => [[
                    'id' => $section->id,
                    'name' => 'Fisik Toko',
                    'items' => [[
                        'id' => $this->itemPlafon->id,
                        'label' => 'Plafon',
                        'type' => 'binary_choice',
                        'option_positive' => 'Baik',
                        'option_negative' => 'Rusak',
                    ]],
                ]],
            ],
            'status' => 'completed',
            'completed_at' => now(),
        ]);

        $answer = InspectionAnswer::create([
            'inspection_id' => $this->inspection->id,
            'checklist_item_id' => $this->itemPlafon->id,
            'value' => 'Rusak',
            'note' => 'Plafon dalam kondisi rusak di area kasir',
        ]);

        Storage::disk('public')->put('inspection-photos/plafon.png', $this->makePngBytes());
        Storage::disk('public')->put('inspection-photos/baby-chair.png', $this->makePngBytes());

        $this->answerPhoto = InspectionPhoto::create([
            'inspection_answer_id' => $answer->id,
            'path' => 'inspection-photos/plafon.png',
            'uploaded_at' => now(),
        ]);

        $this->extraPhoto = InspectionExtraPhoto::create([
            'inspection_id' => $this->inspection->id,
            'path' => 'inspection-photos/baby-chair.png',
            'description' => 'Baby chair dalam kondisi rusak dan perlu diganti',
            'uploaded_at' => now(),
        ]);

        app(InspectionFindingService::class)->syncFromInspection($this->inspection);
    }

    protected function tearDown(): void
    {
        Carbon::setTestNow();
        parent::tearDown();
    }

    public function test_show_builds_autofilled_warning_letter_draft_with_multi_unit_address_and_photos(): void
    {
        $res = $this->actingAs($this->manager)
            ->get("/inspections/{$this->inspection->id}")
            ->assertOk();

        $props = $res->viewData('page')['props'];
        $draft = $props['warningLetterDraft'];

        $this->assertNotNull($draft);
        $this->assertSame('001 / TC / XII / 26', $draft['letter_number']);
        $this->assertSame('2026-12-05', $draft['issued_date']);
        $this->assertSame('2026-12-19', $draft['due_date']);
        $this->assertSame('Ichiban Sushi', $draft['tenant_name_snapshot']);
        $this->assertSame('Food & Beverage', $draft['tenant_category_label']);
        $this->assertSame('Lantai 1 Blok B No. 009, 010 dan Blok T No. 022, 023', $draft['unit_location_snapshot']);
        $this->assertCount(2, $draft['items']);
        $this->assertSame(['inspection-photos/plafon.png'], $draft['items'][0]['photo_paths']);
        $this->assertSame(['inspection-photos/baby-chair.png'], $draft['items'][1]['photo_paths']);
    }

    public function test_upsert_enforces_single_letter_per_level_whitelists_photos_and_syncs_open_capa_due_date(): void
    {
        // Tanpa permission sidak.manage ditolak 403
        $this->actingAs($this->viewer)
            ->postJson("/inspections/{$this->inspection->id}/warning-letter", [])
            ->assertForbidden();

        // Sidak masih draft ditolak 422
        $draftSession = InspectionSession::create(['user_id' => $this->manager->id, 'branch_id' => $this->branch->id, 'started_at' => now(), 'status' => 'in_progress']);
        $draftInspection = Inspection::create([
            'inspection_session_id' => $draftSession->id,
            'tenant_id' => $this->tenant->id,
            'inspected_by' => $this->manager->id,
            'checklist_template_id' => $this->inspection->checklist_template_id,
            'checklist_snapshot' => ['sections' => []],
            'status' => 'draft',
        ]);
        $this->actingAs($this->manager)
            ->postJson("/inspections/{$draftInspection->id}/warning-letter", $this->validPayload())
            ->assertStatus(422);

        // Tidak boleh langsung membuat Teguran II sebelum Teguran I ada
        $this->actingAs($this->manager)
            ->postJson("/inspections/{$this->inspection->id}/warning-letter", $this->validPayload([
                'warning_level' => 2,
                'previous_letter_number' => '001 / TC / XII / 26',
                'previous_letter_date' => '2026-12-05',
                'previous_letter_subject' => 'Teguran Sidak Ke- I Tenant Food & Beverage',
            ]))
            ->assertStatus(422);

        // Tidak mendukung level 3
        $this->actingAs($this->manager)
            ->postJson("/inspections/{$this->inspection->id}/warning-letter", $this->validPayload([
                'warning_level' => 3,
            ]))
            ->assertStatus(422);

        // Buat temuan kedua berstatus verified agar memastikan hanya CAPA non-verified yang ikut tersinkron
        $verifiedFinding = InspectionFinding::create([
            'inspection_id' => $this->inspection->id,
            'tenant_id' => $this->tenant->id,
            'branch_id' => $this->branch->id,
            'item_label' => 'Verified Item',
            'severity' => 'minor',
            'status' => 'verified',
            'due_date' => '2026-12-10',
        ]);

        // Simpan Teguran I (foto illegal otomatis terbuang oleh whitelist)
        $payload = $this->validPayload([
            'letter_number' => '037 / TC / XII / 26',
            'due_date' => '2026-12-18',
            'sync_capa_due_date' => true,
            'items' => [
                [
                    'text' => 'Plafon dalam kondisi rusak dan perlu perbaikan',
                    'photo_title' => 'Kondisi Plafon',
                    'source_type' => 'finding',
                    'photo_paths' => ['inspection-photos/plafon.png', '../../etc/passwd'],
                ],
                [
                    'text' => 'Box panel listrik harus dilengkapi APAR Mini Otomatis',
                    'photo_title' => '',
                    'source_type' => 'manual',
                    'photo_paths' => [],
                ],
            ],
        ]);

        $this->actingAs($this->manager)
            ->postJson("/inspections/{$this->inspection->id}/warning-letter", $payload)
            ->assertOk();

        // Update Teguran I pada level yang sama tetap menjaga tepat 1 record untuk level 1
        $this->actingAs($this->manager)
            ->postJson("/inspections/{$this->inspection->id}/warning-letter", $this->validPayload([
                'letter_number' => '037 / TC / XII / 26',
                'warning_level' => 1,
                'due_date' => '2026-12-20',
                'sync_capa_due_date' => true,
            ]))
            ->assertOk();

        $this->assertSame(1, InspectionWarningLetter::where('inspection_id', $this->inspection->id)->count());

        $letter = InspectionWarningLetter::where('inspection_id', $this->inspection->id)->firstOrFail();
        $this->assertSame(1, $letter->warning_level);
        $this->assertSame(['inspection-photos/plafon.png'], $letter->items[0]['photo_paths'] ?? []);

        $openFinding = InspectionFinding::where('inspection_id', $this->inspection->id)
            ->where('checklist_item_id', $this->itemPlafon->id)
            ->firstOrFail();
        $this->assertSame('2026-12-20', $openFinding->due_date->toDateString());
        $this->assertSame('2026-12-10', $verifiedFinding->fresh()->due_date->toDateString());
    }

    public function test_escalation_to_level_two_locks_level_one_and_generates_level_two_pdf_docx(): void
    {
        $openFinding = InspectionFinding::where('inspection_id', $this->inspection->id)
            ->where('checklist_item_id', $this->itemPlafon->id)
            ->firstOrFail();

        // Terbitkan Teguran I dengan 2 kelompok foto (plafon open, baby chair extra photo)
        $this->actingAs($this->manager)
            ->postJson("/inspections/{$this->inspection->id}/warning-letter", $this->validPayload([
                'letter_number' => '104 / TC / XII / 26',
                'subject' => 'Review Sidak Tenant Food & Beverages',
                'issued_date' => '2026-12-01',
                'due_date' => '2026-12-04',
                'items' => [
                    [
                        'text' => 'Plafon dalam kondisi rusak',
                        'photo_title' => 'Kondisi Plafon',
                        'source_type' => 'finding',
                        'source_id' => (string) $openFinding->id,
                        'photo_paths' => ['inspection-photos/plafon.png'],
                    ],
                    [
                        'text' => 'Baby chair kotor',
                        'photo_title' => 'Kondisi Baby Chair',
                        'source_type' => 'extra_photo',
                        'photo_paths' => ['inspection-photos/baby-chair.png'],
                    ],
                ],
            ]))
            ->assertOk();

        $level1 = InspectionWarningLetter::where('inspection_id', $this->inspection->id)
            ->where('warning_level', 1)
            ->firstOrFail();

        // Tandai temuan plafon sudah verified agar eskalasi menyaring sisa foto yang belum selesai
        $openFinding->update(['status' => 'verified']);

        // Cek draft eskalasi di Inertia prop Inspections/Show
        $showRes = $this->actingAs($this->manager)
            ->get("/inspections/{$this->inspection->id}")
            ->assertOk();
        $escDraft = $showRes->viewData('page')['props']['warningLetterEscalationDraft'];
        $this->assertNotNull($escDraft);
        $this->assertSame(2, $escDraft['warning_level']);
        $this->assertSame('2026-12-05', $escDraft['issued_date']);
        $this->assertSame('2026-12-12', $escDraft['due_date']); // 2A: default +7 hari
        $this->assertSame('104 / TC / XII / 26', $escDraft['previous_letter_number']);
        $this->assertSame('2026-12-01', $escDraft['previous_letter_date']);
        $this->assertSame('Review Sidak Tenant Food & Beverages', $escDraft['previous_letter_subject']);
        $this->assertSame(['Direksi PT Govindo Utama'], $escDraft['cc_list']); // 3A: 1 baris
        $this->assertCount(1, $escDraft['items']);
        $this->assertSame(['inspection-photos/baby-chair.png'], $escDraft['items'][0]['photo_paths']);

        // Terbitkan Teguran II (1B: tanpa text poin badan surat)
        $this->actingAs($this->manager)
            ->postJson("/inspections/{$this->inspection->id}/warning-letter", $this->validPayload([
                'warning_level' => 2,
                'letter_number' => '120 / TC / XII / 26',
                'subject' => 'Teguran Ke-II Tindak Lanjut Hasil Sidak Tenant Ichiban Sushi',
                'issued_date' => '2026-12-05',
                'due_date' => '2026-12-12',
                'previous_letter_number' => '104 / TC / XII / 26',
                'previous_letter_date' => '2026-12-01',
                'previous_letter_subject' => 'Review Sidak Tenant Food & Beverages',
                'cc_list' => ['Direksi PT Govindo Utama'],
                'letterhead_mode' => 'digital',
                'items' => [
                    [
                        'text' => '',
                        'photo_title' => 'Kondisi Baby Chair',
                        'source_type' => 'extra_photo',
                        'photo_paths' => ['inspection-photos/baby-chair.png'],
                    ],
                ],
            ]))
            ->assertOk();

        $this->assertSame(2, InspectionWarningLetter::where('inspection_id', $this->inspection->id)->count());

        $level2 = InspectionWarningLetter::where('inspection_id', $this->inspection->id)
            ->where('warning_level', 2)
            ->firstOrFail();
        $this->assertSame($level1->id, $level2->parent_letter_id);

        // 4A: Teguran I terkunci setelah Teguran II terbit
        $this->actingAs($this->manager)
            ->postJson("/inspections/{$this->inspection->id}/warning-letter", $this->validPayload([
                'warning_level' => 1,
                'letter_number' => '104 / TC / XII / 26',
            ]))
            ->assertStatus(422);

        // PDF & DOCX masing-masing surat dapat diunduh terpisah
        $this->actingAs($this->viewer)
            ->get("/inspections/{$this->inspection->id}/warning-letters/{$level1->id}/pdf?preview=1")
            ->assertOk();

        $docx2 = $this->actingAs($this->viewer)
            ->get("/inspections/{$this->inspection->id}/warning-letters/{$level2->id}/docx")
            ->assertOk();

        $zip = new ZipArchive();
        $this->assertTrue($zip->open($docx2->getFile()->getPathname()) === true);
        $xml = (string) $zip->getFromName('word/document.xml');
        $this->assertStringContainsString('Teguran Ke-II Tindak Lanjut Hasil Sidak Tenant Ichiban Sushi', $xml);
        $this->assertStringContainsString('No. 104 / TC / XII / 26', $xml);
        $this->assertStringContainsString('Review Sidak Tenant Food &amp; Beverages', $xml);
        $this->assertStringContainsString('Foto Kondisi Review Sidak di ICHIBAN SUSHI', $xml);
        // 1B: tidak ada list bernomor di badan Surat II
        $this->assertStringNotContainsString('w:numPr', $xml);
        $this->assertStringNotContainsString('Plafon dalam kondisi rusak', $xml);
        $zip->close();

        // Tenant profile mengembalikan kedua badge warning_letters
        $profileRes = $this->actingAs($this->viewer)
            ->get("/tenant-profiles/{$this->tenant->id}/detail")
            ->assertOk();
        $inspProp = $profileRes->viewData('page')['props']['inspections'][0];
        $this->assertCount(2, $inspProp['warning_letters']);
        $this->assertSame('104 / TC / XII / 26', $inspProp['warning_letters'][0]['letter_number']);
        $this->assertSame('120 / TC / XII / 26', $inspProp['warning_letters'][1]['letter_number']);
        $this->assertSame('120 / TC / XII / 26', $inspProp['warning_letter']['letter_number']);
    }

    public function test_pdf_and_docx_outputs_include_letter_body_and_embedded_photos_and_cross_branch_is_blocked(): void
    {
        $this->actingAs($this->manager)
            ->postJson("/inspections/{$this->inspection->id}/warning-letter", $this->validPayload([
                'letterhead_mode' => 'digital',
            ]))
            ->assertOk();

        // PDF preview OK untuk viewer cabang sama
        $pdfRes = $this->actingAs($this->viewer)
            ->get("/inspections/{$this->inspection->id}/warning-letter/pdf?preview=1")
            ->assertOk();
        $this->assertStringContainsString('application/pdf', (string) $pdfRes->headers->get('Content-Type'));
        $this->assertStringContainsString('inline', (string) $pdfRes->headers->get('Content-Disposition'));

        // DOCX download berisi dokumen XML & gambar lampiran
        $docxRes = $this->actingAs($this->viewer)
            ->get("/inspections/{$this->inspection->id}/warning-letter/docx")
            ->assertOk();
        $this->assertStringContainsString(
            'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            (string) $docxRes->headers->get('Content-Type')
        );

        $file = $docxRes->getFile();
        $zip = new ZipArchive();
        $this->assertTrue($zip->open($file->getPathname()) === true);
        $xml = (string) $zip->getFromName('word/document.xml');
        $this->assertStringContainsString('Ichiban Sushi', $xml);
        $this->assertStringContainsString('001 / TC / XII / 26', $xml);
        $this->assertStringContainsString('Plafon dalam kondisi rusak dan perlu perbaikan', $xml);
        $mediaEntries = [];
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $entry = (string) $zip->getNameIndex($i);
            if (str_starts_with($entry, 'word/media/')) {
                $mediaEntries[] = $entry;
            }
        }
        $this->assertNotEmpty($mediaEntries);
        $zip->close();

        // Tenant profile API mengembalikan badge warning_letter pada riwayat sidak
        $profileRes = $this->actingAs($this->viewer)
            ->get("/tenant-profiles/{$this->tenant->id}/detail")
            ->assertOk();
        $inspectionsProp = $profileRes->viewData('page')['props']['inspections'];
        $this->assertSame('001 / TC / XII / 26', $inspectionsProp[0]['warning_letter']['letter_number']);

        // Cabang lain ditolak 403
        $otherBranch = Branch::create(['name' => 'Samarinda', 'code' => 'SMD', 'is_active' => true]);
        $otherUser = User::create([
            'name' => 'Other Staff',
            'email' => 'other@t.id',
            'employee_number' => 'EMP-WL-9',
            'branch_id' => $otherBranch->id,
            'password' => bcrypt('secret'),
        ]);
        $otherUser->assignRole('sidak_viewer');

        $this->actingAs($otherUser)
            ->get("/inspections/{$this->inspection->id}/warning-letter/pdf")
            ->assertForbidden();
    }

    private function validPayload(array $overrides = []): array
    {
        return array_merge([
            'letter_number' => '001 / TC / XII / 26',
            'warning_level' => 1,
            'issued_date' => '2026-12-05',
            'due_date' => '2026-12-18',
            'city' => 'Banjarmasin',
            'mall_name' => 'Duta Mall Banjarmasin',
            'tenant_name_snapshot' => 'Ichiban Sushi',
            'tenant_category_label' => 'Food & Beverage',
            'unit_location_snapshot' => 'Lantai 1 Blok B No. 009, 010',
            'office_phone' => '(0511 327 8888 - ext. 109)',
            'signer_left_name' => 'M. Nazaruddin Alamsyah',
            'signer_left_position' => 'Spv. Tenancy & FO Department',
            'signer_right_name' => 'Dodi Triciptadi',
            'signer_right_position' => 'Deputy General Manager',
            'cc_list' => ['Direksi PT Govindo Utama'],
            'letterhead_mode' => 'preprinted',
            'sync_capa_due_date' => true,
            'items' => [
                [
                    'text' => 'Plafon dalam kondisi rusak dan perlu perbaikan',
                    'photo_title' => 'Kondisi Plafon',
                    'source_type' => 'finding',
                    'photo_paths' => ['inspection-photos/plafon.png'],
                ],
            ],
        ], $overrides);
    }

    private function makePngBytes(): string
    {
        $img = imagecreatetruecolor(80, 60);
        $color = imagecolorallocate($img, 27, 54, 93);
        imagefilledrectangle($img, 0, 0, 79, 59, $color);
        ob_start();
        imagepng($img);
        $bytes = (string) ob_get_clean();
        imagedestroy($img);

        return $bytes;
    }
}

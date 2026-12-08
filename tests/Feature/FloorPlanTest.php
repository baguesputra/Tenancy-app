<?php

namespace Tests\Feature;

use App\Models\Branch;
use App\Models\FloorPlan;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Spatie\Permission\Models\Permission;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

class FloorPlanTest extends TestCase
{
    use RefreshDatabase;

    protected User $user;
    protected Branch $branch;

    protected function setUp(): void
    {
        parent::setUp();

        $this->branch = Branch::firstOrCreate(['code' => 'BJM'], ['name' => 'Banjarmasin', 'is_active' => true]);

        Permission::firstOrCreate(['name' => 'units.view']);
        Permission::firstOrCreate(['name' => 'units.edit']);

        $this->user = User::factory()->create([
            'branch_id' => $this->branch->id,
            'is_active' => true,
        ]);
        $this->user->givePermissionTo(['units.view', 'units.edit']);

        FloorPlan::firstOrCreate([
            'branch_id' => $this->branch->id,
            'floor' => 'GF',
        ], [
            'name' => 'Ground Floor',
            'floor_order' => 1,
            'elevation_y' => 0.0,
            'image_width' => 1000,
            'image_height' => 600,
            'is_active' => true,
        ]);
    }

    public function test_floor_plans_index_accessible_and_renders(): void
    {
        $response = $this->actingAs($this->user)->get('/floor-plans');
        $response->assertOk();
    }

    public function test_floor_plans_editor_accessible(): void
    {
        $response = $this->actingAs($this->user)->get('/floor-plans/editor/GF');
        $response->assertOk();
    }

    public function test_save_polygons_updates_unit_points(): void
    {
        $unit = Unit::firstOrCreate([
            'branch_id' => $this->branch->id,
            'unit_code' => 'GF-TEST-01',
        ], [
            'floor' => 'GF',
            'unit_number' => 'TEST-01',
            'is_active' => true,
        ]);

        $payload = [
            'units' => [
                [
                    'id' => $unit->id,
                    'polygon_points' => [[10, 10], [50, 10], [50, 50], [10, 50]],
                    'custom_color' => '#10b981',
                ],
            ],
        ];

        $response = $this->actingAs($this->user)->post('/floor-plans/polygons', $payload);
        $response->assertSessionHas('success');

        $unit->refresh();
        $this->assertCount(4, $unit->polygon_points);
        $this->assertEquals('#10b981', $unit->custom_color);
    }

    public function test_parse_cad_svg_detects_polygon_and_label(): void
    {
        $unit = Unit::firstOrCreate([
            'branch_id' => $this->branch->id,
            'unit_code' => 'GF-CAD-01',
        ], [
            'floor' => 'GF',
            'unit_number' => 'CAD-01',
            'is_active' => true,
        ]);

        $svgContent = <<<SVG
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 500">
    <polygon points="10,10 100,10 100,100 10,100" />
    <text x="50" y="50">GF-CAD-01</text>
</svg>
SVG;

        $file = UploadedFile::fake()->createWithContent('plan.svg', $svgContent);

        $response = $this->actingAs($this->user)->post('/floor-plans/parse-cad', [
            'file' => $file,
            'branch_id' => $this->branch->id,
            'floor' => 'GF',
        ]);

        $response->assertOk();
        $response->assertJsonPath('success', true);
        $response->assertJsonPath('total_detected', 1);
        $response->assertJsonPath('matched_count', 1);
        $response->assertJsonPath('matches.0.unit_code', 'GF-CAD-01');
        $response->assertJsonPath('matches.0.matched', true);
    }

    public function test_readonly_units_viewer_cannot_access_editor_or_mutate_floor_plans(): void
    {
        $viewer = User::factory()->create([
            'branch_id' => $this->branch->id,
            'is_active' => true,
        ]);
        $viewer->givePermissionTo(['units.view']);

        $this->actingAs($viewer)->get('/floor-plans')->assertOk();
        $this->actingAs($viewer)->get('/floor-plans/editor/GF')->assertForbidden();
        $this->actingAs($viewer)->post('/floor-plans/polygons', ['units' => []])->assertForbidden();

        $plan = FloorPlan::where('branch_id', $this->branch->id)->firstOrFail();
        $this->actingAs($viewer)->post('/floor-plans/upload', [
            'floor_plan_id' => $plan->id,
            'image' => UploadedFile::fake()->image('plan.png'),
        ])->assertForbidden();

        $this->actingAs($viewer)->post('/floor-plans/parse-cad', [
            'file' => UploadedFile::fake()->createWithContent('plan.svg', '<svg></svg>'),
            'branch_id' => $this->branch->id,
            'floor' => 'GF',
        ])->assertForbidden();
    }

    public function test_editor_cannot_modify_other_branch_units_or_floor_plans(): void
    {
        $otherBranch = Branch::firstOrCreate(['code' => 'SBY'], ['name' => 'Surabaya', 'is_active' => true]);
        $otherUnit = Unit::create([
            'branch_id' => $otherBranch->id,
            'floor' => 'GF',
            'unit_number' => 'SBY-01',
            'unit_code' => 'GF-SBY-01',
            'is_active' => true,
        ]);
        $otherPlan = FloorPlan::create([
            'branch_id' => $otherBranch->id,
            'floor' => 'GF',
            'name' => 'Ground Floor SBY',
            'floor_order' => 1,
            'elevation_y' => 0.0,
            'image_width' => 1000,
            'image_height' => 600,
            'is_active' => true,
        ]);

        $this->actingAs($this->user)->post('/floor-plans/polygons', [
            'units' => [
                [
                    'id' => $otherUnit->id,
                    'polygon_points' => [[0, 0], [10, 0], [10, 10]],
                ],
            ],
        ])->assertForbidden();

        $this->actingAs($this->user)->post('/floor-plans/upload', [
            'floor_plan_id' => $otherPlan->id,
            'image' => UploadedFile::fake()->image('plan.png'),
        ])->assertForbidden();

        $this->actingAs($this->user)->post('/floor-plans/parse-cad', [
            'file' => UploadedFile::fake()->createWithContent('plan.svg', '<svg></svg>'),
            'branch_id' => $otherBranch->id,
            'floor' => 'GF',
        ])->assertForbidden();
    }

    public function test_can_crud_dynamic_floors_including_basement_per_branch(): void
    {
        // Tambah Basement dengan floor_order negatif
        $this->actingAs($this->user)->post('/floor-plans/floors', [
            'branch_id' => $this->branch->id,
            'floor' => 'B1',
            'name' => 'Basement 1',
            'floor_order' => -1,
        ])->assertSessionHas('success');

        $basement = FloorPlan::where('branch_id', $this->branch->id)->where('floor', 'B1')->firstOrFail();
        $this->assertSame(-1, $basement->floor_order);
        $this->assertSame('-4.00', (string) $basement->elevation_y);

        // Tolak duplikat kode lantai (case-insensitive) pada cabang sama
        $this->actingAs($this->user)->post('/floor-plans/floors', [
            'branch_id' => $this->branch->id,
            'floor' => 'b1',
            'name' => 'Duplikat Basement',
            'floor_order' => -2,
        ])->assertSessionHasErrors('floor');

        // Unit di B1 ikut tersinkron saat kode lantai diubah ke B
        $unit = Unit::create([
            'branch_id' => $this->branch->id,
            'floor' => 'B1',
            'unit_number' => '01',
            'unit_code' => 'B1-01',
            'is_active' => true,
        ]);

        $this->actingAs($this->user)->put("/floor-plans/floors/{$basement->id}", [
            'floor' => 'B',
            'name' => 'Basement',
            'floor_order' => -1,
        ])->assertSessionHas('success');

        $this->assertSame('B', $unit->fresh()->floor);

        // Tidak boleh hapus lantai yang masih punya unit aktif
        $this->actingAs($this->user)->delete("/floor-plans/floors/{$basement->id}")
            ->assertSessionHasErrors('floor');
        $this->assertDatabaseHas('floor_plans', ['id' => $basement->id]);

        // Setelah unit nonaktif, lantai boleh dihapus
        $unit->update(['is_active' => false]);
        $this->actingAs($this->user)->delete("/floor-plans/floors/{$basement->id}")
            ->assertSessionHas('success');
        $this->assertDatabaseMissing('floor_plans', ['id' => $basement->id]);
    }

    public function test_floor_management_enforces_rbac_and_branch_isolation(): void
    {
        $viewer = User::factory()->create([
            'branch_id' => $this->branch->id,
            'is_active' => true,
        ]);
        $viewer->givePermissionTo(['units.view']);

        $plan = FloorPlan::where('branch_id', $this->branch->id)->firstOrFail();

        $this->actingAs($viewer)->post('/floor-plans/floors', [
            'branch_id' => $this->branch->id,
            'floor' => 'B',
            'name' => 'Basement',
            'floor_order' => -1,
        ])->assertForbidden();

        $this->actingAs($viewer)->put("/floor-plans/floors/{$plan->id}", [
            'floor' => 'GF',
            'name' => 'Ubah',
            'floor_order' => 0,
        ])->assertForbidden();

        $this->actingAs($viewer)->delete("/floor-plans/floors/{$plan->id}")->assertForbidden();

        // Cross-branch isolation
        $otherBranch = Branch::firstOrCreate(['code' => 'SBY'], ['name' => 'Surabaya', 'is_active' => true]);
        $otherPlan = FloorPlan::create([
            'branch_id' => $otherBranch->id,
            'floor' => 'B',
            'name' => 'Basement SBY',
            'floor_order' => -1,
            'elevation_y' => -4.0,
            'image_width' => 1000,
            'image_height' => 600,
            'is_active' => true,
        ]);

        $this->actingAs($this->user)->post('/floor-plans/floors', [
            'branch_id' => $otherBranch->id,
            'floor' => '1',
            'name' => 'Lantai 1 SBY',
            'floor_order' => 1,
        ])->assertForbidden();

        $this->actingAs($this->user)->put("/floor-plans/floors/{$otherPlan->id}", [
            'floor' => 'B1',
            'name' => 'Hijack',
            'floor_order' => -1,
        ])->assertForbidden();

        $this->actingAs($this->user)->delete("/floor-plans/floors/{$otherPlan->id}")->assertForbidden();
    }

    public function test_floor_plans_unit_query_param_focuses_unit_and_selects_its_floor(): void
    {
        FloorPlan::firstOrCreate([
            'branch_id' => $this->branch->id,
            'floor' => '1',
        ], [
            'name' => 'Lantai 1',
            'floor_order' => 2,
            'elevation_y' => 4.5,
            'image_width' => 1000,
            'image_height' => 600,
            'is_active' => true,
        ]);

        $unit = Unit::create([
            'branch_id' => $this->branch->id,
            'unit_code' => '1-101',
            'floor' => '1',
            'unit_number' => '101',
            'is_active' => true,
        ]);

        $this->actingAs($this->user)
            ->get("/floor-plans?unit={$unit->id}")
            ->assertOk()
            ->assertInertia(fn (Assert $page) => $page
                ->component('FloorPlan/Index')
                ->where('activeFloor', '1')
                ->where('focusUnitId', $unit->id)
            );
    }
}

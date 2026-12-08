<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\FloorPlan;
use App\Models\Loo;
use App\Models\PermitRequest;
use App\Models\Unit;
use App\Services\BranchScopeService;
use enshrined\svgSanitize\Sanitizer;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;

class FloorPlanController extends Controller
{
    public function __construct(private BranchScopeService $branchScope) {}

    public function index(Request $request)
    {
        $user = $request->user();
        $canPickBranch = $user ? $user->canViewAllBranches() : false;
        $branches = Branch::where('is_active', true)->select('id', 'name', 'code')->get();

        $branchId = (int) ($request->branch_id ?? ($user?->branch_id ?: ($branches->first()?->id ?? 1)));
        if (! $canPickBranch && $user?->branch_id) {
            $branchId = (int) $user->branch_id;
        }

        $floorPlans = FloorPlan::where('branch_id', $branchId)
            ->where('is_active', true)
            ->orderBy('floor_order')
            ->orderBy('id')
            ->get();

        $requestedFloor = $request->floor;
        $requestedUnitId = is_numeric($request->unit) ? (int) $request->unit : null;
        $activeFloor = ($requestedFloor && $floorPlans->contains('floor', $requestedFloor))
            ? $requestedFloor
            : ($floorPlans->firstWhere('floor', 'GF')?->floor ?? $floorPlans->first()?->floor ?? '');

        // Unit ID dengan LOO berjalan
        $looUnitIds = Loo::where('branch_id', $branchId)
            ->whereNotIn('status', ['completed', 'cancelled'])
            ->whereNotNull('unit_id')
            ->pluck('unit_id')
            ->flip()
            ->toArray();

        // Unit ID dengan Fitout berjalan (via PermitRequest yang diajukan/disetujui untuk tenant terkait)
        $fitoutUnitIds = PermitRequest::join('tenancies', function ($join) {
                $join->on('tenancies.tenant_id', '=', 'permit_requests.tenant_id')
                    ->where('tenancies.status', '=', 'active');
            })
            ->where('permit_requests.branch_id', $branchId)
            ->whereIn('permit_requests.status', ['approved', 'pending'])
            ->whereNotNull('tenancies.unit_id')
            ->pluck('tenancies.unit_id')
            ->flip()
            ->toArray();

        // Muat seluruh unit aktif cabang untuk tampilan 3D gedung dinamis & perpindahan 2D cepat
        $allUnits = Unit::where('branch_id', $branchId)
            ->where('is_active', true)
            ->with([
                'activeTenancy.tenant.tenantCategory',
                'activeTenancy.tenant.productCategory',
                'activeAssignment.department',
                'group.activeTenancy.tenant',
            ])
            ->get()
            ->map(function ($u) use ($looUnitIds, $fitoutUnitIds) {
                $group = $u->group->first();
                $tenancy = $u->activeTenancy ?: $group?->activeTenancy;

                $status = 'Kosong';
                if ($tenancy && $tenancy->status === 'active') {
                    $status = 'Aktif';
                } elseif (isset($looUnitIds[$u->id])) {
                    $status = 'LOO';
                } elseif (isset($fitoutUnitIds[$u->id])) {
                    $status = 'Fitout';
                } elseif ($u->activeAssignment || $u->usage_type === 'internal') {
                    $status = 'Internal';
                } elseif ($u->usage_type === 'common') {
                    $status = 'Fasilitas';
                }

                $tenant = $tenancy?->tenant;

                return [
                    'id' => $u->id,
                    'unit_code' => $u->unit_code,
                    'floor' => $u->floor,
                    'block' => $u->block,
                    'unit_number' => $u->unit_number,
                    'usage_type' => $u->usage_type,
                    'group_name' => $group?->name,
                    'internal_department' => $u->activeAssignment?->department?->name,
                    'size' => $u->size ? (float) $u->size : null,
                    'polygon_points' => $u->polygon_points,
                    'custom_color' => $u->custom_color,
                    'status' => $status,
                    'tenant' => $tenant ? [
                        'id' => $tenant->id,
                        'name' => $tenant->name,
                        'trade_name' => $tenant->trade_name,
                        'logo_url' => $tenant->logo_url,
                        'category' => $tenant->tenantCategory?->name ?? $tenant->productCategory?->name ?? 'Retail',
                        'pic_name' => $tenant->pic_name,
                        'pic_phone' => $tenant->pic_phone,
                        'company_email' => $tenant->company_email,
                        'contract_number' => $tenancy?->contract_number,
                    ] : null,
                ];
            });

        // Okupansi peta dihitung dari unit yang disewakan saja.
        $leasableUnits = $allUnits->where('usage_type', 'tenant');
        $totalUnits = $leasableUnits->count();
        $occupiedUnits = $leasableUnits->where('status', 'Aktif')->count();
        $looUnits = $leasableUnits->where('status', 'LOO')->count();
        $fitoutUnits = $leasableUnits->where('status', 'Fitout')->count();
        $vacantUnits = $leasableUnits->where('status', 'Kosong')->count();
        $internalUnits = $allUnits->where('status', 'Internal')->count();
        $commonUnits = $allUnits->where('status', 'Fasilitas')->count();

        $registeredFloors = $floorPlans->pluck('floor')->map(fn ($f) => strtolower(trim((string) $f)))->all();
        $missingUnitFloors = $allUnits
            ->pluck('floor')
            ->filter(fn ($f) => is_string($f) && trim($f) !== '')
            ->unique()
            ->filter(fn ($f) => ! in_array(strtolower(trim($f)), $registeredFloors, true))
            ->values();

        if ($requestedUnitId) {
            $targetUnit = $allUnits->firstWhere('id', $requestedUnitId);
            if ($targetUnit && ! empty($targetUnit['floor']) && $floorPlans->contains('floor', $targetUnit['floor'])) {
                $activeFloor = $targetUnit['floor'];
            }
        }

        return Inertia::render('FloorPlan/Index', [
            'branches' => $branches,
            'activeBranchId' => $branchId,
            'canPickBranch' => $canPickBranch,
            'floorPlans' => $floorPlans,
            'activeFloor' => $activeFloor,
            'focusUnitId' => $requestedUnitId,
            'units' => $allUnits,
            'missingUnitFloors' => $missingUnitFloors,
            'summary' => [
                'total' => $totalUnits,
                'occupied' => $occupiedUnits,
                'loo' => $looUnits,
                'fitout' => $fitoutUnits,
                'vacant' => $vacantUnits,
                'internal' => $internalUnits,
                'common' => $commonUnits,
            ],
        ]);
    }

    public function storeFloor(Request $request)
    {
        $validated = $request->validate([
            'branch_id' => 'required|exists:branches,id',
            'floor' => 'required|string|max:20',
            'name' => 'required|string|max:100',
            'floor_order' => 'required|integer|min:-20|max:100',
            'elevation_y' => 'nullable|numeric|min:-100|max:500',
        ]);

        $user = $request->user();
        $branchId = (int) $validated['branch_id'];
        abort_unless(
            $branchId === (int) $user->branch_id || $user->canViewAllBranches(),
            403,
            'Anda tidak memiliki akses untuk mengelola lantai cabang ini.'
        );

        $floorCode = trim($validated['floor']);
        $exists = FloorPlan::where('branch_id', $branchId)
            ->whereRaw('LOWER(floor) = ?', [strtolower($floorCode)])
            ->exists();

        if ($exists) {
            return back()->withErrors([
                'floor' => "Kode lantai \"{$floorCode}\" sudah terdaftar di cabang ini.",
            ]);
        }

        $floorOrder = (int) $validated['floor_order'];
        $elevationY = isset($validated['elevation_y']) && $validated['elevation_y'] !== ''
            ? (float) $validated['elevation_y']
            : ($floorOrder * 4.0);

        FloorPlan::create([
            'branch_id' => $branchId,
            'floor' => $floorCode,
            'name' => trim($validated['name']),
            'floor_order' => $floorOrder,
            'elevation_y' => $elevationY,
            'image_width' => 1000,
            'image_height' => 600,
            'is_active' => true,
        ]);

        return back()->with('success', "Lantai {$floorCode} ({$validated['name']}) berhasil ditambahkan.");
    }

    public function updateFloor(Request $request, FloorPlan $floorPlan)
    {
        $user = $request->user();
        abort_unless(
            (int) $floorPlan->branch_id === (int) $user->branch_id || $user->canViewAllBranches(),
            403,
            'Anda tidak memiliki akses untuk mengubah lantai cabang ini.'
        );

        $validated = $request->validate([
            'floor' => 'required|string|max:20',
            'name' => 'required|string|max:100',
            'floor_order' => 'required|integer|min:-20|max:100',
            'elevation_y' => 'nullable|numeric|min:-100|max:500',
        ]);

        $floorCode = trim($validated['floor']);
        $exists = FloorPlan::where('branch_id', $floorPlan->branch_id)
            ->where('id', '!=', $floorPlan->id)
            ->whereRaw('LOWER(floor) = ?', [strtolower($floorCode)])
            ->exists();

        if ($exists) {
            return back()->withErrors([
                'floor' => "Kode lantai \"{$floorCode}\" sudah digunakan lantai lain di cabang ini.",
            ]);
        }

        $oldFloor = $floorPlan->floor;
        $floorOrder = (int) $validated['floor_order'];
        $elevationY = isset($validated['elevation_y']) && $validated['elevation_y'] !== ''
            ? (float) $validated['elevation_y']
            : ($floorOrder * 4.0);

        DB::transaction(function () use ($floorPlan, $oldFloor, $floorCode, $validated, $floorOrder, $elevationY) {
            $floorPlan->update([
                'floor' => $floorCode,
                'name' => trim($validated['name']),
                'floor_order' => $floorOrder,
                'elevation_y' => $elevationY,
            ]);

            if ($oldFloor !== $floorCode) {
                Unit::where('branch_id', $floorPlan->branch_id)
                    ->where('floor', $oldFloor)
                    ->update(['floor' => $floorCode]);
            }
        });

        return back()->with('success', "Lantai {$floorCode} berhasil diperbarui.");
    }

    public function destroyFloor(Request $request, FloorPlan $floorPlan)
    {
        $user = $request->user();
        abort_unless(
            (int) $floorPlan->branch_id === (int) $user->branch_id || $user->canViewAllBranches(),
            403,
            'Anda tidak memiliki akses untuk menghapus lantai cabang ini.'
        );

        $unitCount = Unit::where('branch_id', $floorPlan->branch_id)
            ->where('floor', $floorPlan->floor)
            ->where('is_active', true)
            ->count();

        if ($unitCount > 0) {
            return back()->withErrors([
                'floor' => "Lantai {$floorPlan->floor} masih memiliki {$unitCount} unit aktif. Pindahkan atau nonaktifkan unit terlebih dahulu.",
            ]);
        }

        if ($floorPlan->image_path && Storage::disk('public')->exists($floorPlan->image_path)) {
            Storage::disk('public')->delete($floorPlan->image_path);
        }

        $code = $floorPlan->floor;
        $floorPlan->delete();

        return back()->with('success', "Lantai {$code} berhasil dihapus.");
    }

    public function editor(Request $request, $floor = null)
    {
        $user = $request->user();
        $canPickBranch = $user ? $user->canViewAllBranches() : false;
        $branches = Branch::where('is_active', true)->select('id', 'name', 'code')->get();

        $branchId = (int) ($request->branch_id ?? ($user?->branch_id ?: ($branches->first()?->id ?? 1)));
        if (! $canPickBranch && $user?->branch_id) {
            $branchId = (int) $user->branch_id;
        }

        $floorPlans = FloorPlan::where('branch_id', $branchId)
            ->where('is_active', true)
            ->orderBy('floor_order')
            ->orderBy('id')
            ->get();

        $requestedFloor = $floor ?? $request->floor;
        $activeFloor = ($requestedFloor && $floorPlans->contains('floor', $requestedFloor))
            ? $requestedFloor
            : ($floorPlans->firstWhere('floor', 'GF')?->floor ?? $floorPlans->first()?->floor ?? '');
        $currentPlan = $floorPlans->firstWhere('floor', $activeFloor);

        $units = Unit::where('branch_id', $branchId)
            ->where('floor', $activeFloor)
            ->where('is_active', true)
            ->with(['activeTenancy.tenant'])
            ->orderBy('unit_code')
            ->get()
            ->map(function ($u) {
                return [
                    'id' => $u->id,
                    'unit_code' => $u->unit_code,
                    'floor' => $u->floor,
                    'size' => $u->size,
                    'polygon_points' => $u->polygon_points,
                    'custom_color' => $u->custom_color,
                    'has_polygon' => ! empty($u->polygon_points),
                    'tenant_name' => $u->activeTenancy?->tenant?->name,
                ];
            });

        return Inertia::render('FloorPlan/Editor', [
            'branches' => $branches,
            'activeBranchId' => $branchId,
            'canPickBranch' => $canPickBranch,
            'floorPlans' => $floorPlans,
            'activeFloor' => $activeFloor,
            'currentPlan' => $currentPlan,
            'units' => $units,
        ]);
    }

    public function savePolygons(Request $request)
    {
        $validated = $request->validate([
            'units' => 'required|array',
            'units.*.id' => 'required|exists:units,id',
            'units.*.polygon_points' => 'nullable|array',
            'units.*.custom_color' => 'nullable|string|max:7',
        ]);

        $user = $request->user();
        if (! $user->canViewAllBranches()) {
            $unitIds = collect($validated['units'])->pluck('id')->unique()->values();
            $hasForeignUnit = Unit::whereIn('id', $unitIds)
                ->where('branch_id', '!=', $user->branch_id)
                ->exists();
            abort_if($hasForeignUnit, 403, 'Anda tidak memiliki akses ke unit cabang lain.');
        }

        foreach ($validated['units'] as $item) {
            Unit::where('id', $item['id'])->update([
                'polygon_points' => $item['polygon_points'] ?? null,
                'custom_color' => $item['custom_color'] ?? null,
            ]);
        }

        return back()->with('success', 'Koordinat poligon unit berhasil disimpan.');
    }

    public function uploadPlan(Request $request)
    {
        $request->validate([
            'floor_plan_id' => 'required|exists:floor_plans,id',
            'image' => 'required|file|max:30720',
        ]);

        $plan = FloorPlan::findOrFail($request->floor_plan_id);
        $user = $request->user();
        abort_unless(
            (int) $plan->branch_id === (int) $user->branch_id || $user->canViewAllBranches(),
            403,
            'Anda tidak memiliki akses ke denah cabang ini.'
        );

        $file = $request->file('image');
        $ext = strtolower($file->getClientOriginalExtension());

        if (! in_array($ext, ['svg', 'png', 'jpg', 'jpeg', 'webp'])) {
            return back()->withErrors(['image' => 'Format file harus berupa SVG, PNG, JPG, JPEG, atau WebP.']);
        }

        $width = 1000;
        $height = 600;
        $viewBox = '0 0 1000 600';

        if ($ext === 'svg') {
            $svgContent = file_get_contents($file->getRealPath());

            // Sanitasi SVG dengan svg-sanitize
            $sanitizer = new Sanitizer();
            $cleanSvg = $sanitizer->sanitize($svgContent);

            // Ekstrak viewBox / width / height jika ada
            if (preg_match('/viewBox=[\'"]([^\'"]+)[\'"]/i', $cleanSvg, $m)) {
                $viewBox = trim($m[1]);
                $parts = preg_split('/[\s,]+/', $viewBox);
                if (count($parts) === 4) {
                    $width = (int) $parts[2];
                    $height = (int) $parts[3];
                }
            } elseif (preg_match('/width=[\'"]([0-9.]+)[\'"]/i', $cleanSvg, $mw) && preg_match('/height=[\'"]([0-9.]+)[\'"]/i', $cleanSvg, $mh)) {
                $width = (int) round((float) $mw[1]);
                $height = (int) round((float) $mh[1]);
                $viewBox = "0 0 {$width} {$height}";
            }

            $fileName = "floor_{$plan->branch_id}_{$plan->floor}_" . time() . '.svg';
            $path = "floorplans/{$fileName}";
            Storage::disk('public')->put($path, $cleanSvg);
        } else {
            $info = getimagesize($file->getRealPath());
            if ($info) {
                $width = $info[0];
                $height = $info[1];
                $viewBox = "0 0 {$width} {$height}";
            }
            $fileName = "floor_{$plan->branch_id}_{$plan->floor}_" . time() . ".{$ext}";
            $path = $file->storeAs('floorplans', $fileName, 'public');
        }

        // Hapus file lama jika ada
        if ($plan->image_path && Storage::disk('public')->exists($plan->image_path)) {
            Storage::disk('public')->delete($plan->image_path);
        }

        $plan->update([
            'image_path' => $path,
            'image_width' => $width,
            'image_height' => $height,
            'viewbox' => $viewBox,
        ]);

        return back()->with('success', 'Denah lantai berhasil diunggah.');
    }

    /**
     * Auto-Detect poligon dan label dari file SVG / DXF CAD
     */
    public function parseCad(Request $request)
    {
        $request->validate([
            'file' => 'required|file|max:30720',
            'branch_id' => 'required|exists:branches,id',
            'floor' => 'required|string',
        ]);

        $user = $request->user();
        abort_unless(
            (int) $request->branch_id === (int) $user->branch_id || $user->canViewAllBranches(),
            403,
            'Anda tidak memiliki akses ke cabang ini.'
        );

        $file = $request->file('file');
        $ext = strtolower($file->getClientOriginalExtension());
        $content = file_get_contents($file->getRealPath());

        $existingUnits = Unit::where('branch_id', $request->branch_id)
            ->where('floor', $request->floor)
            ->select('id', 'unit_code')
            ->get()
            ->keyBy(fn ($u) => strtoupper(trim($u->unit_code)));

        $detectedMatches = [];

        if ($ext === 'svg') {
            $detectedMatches = $this->parseSvgPolygonsAndLabels($content, $existingUnits);
        } elseif ($ext === 'dxf') {
            $detectedMatches = $this->parseDxfPolygonsAndLabels($content, $existingUnits);
        }

        return response()->json([
            'success' => true,
            'total_detected' => count($detectedMatches),
            'matched_count' => collect($detectedMatches)->where('matched', true)->count(),
            'matches' => $detectedMatches,
        ]);
    }

    /**
     * Ekstraksi poligon & teks dari file SVG via DOM & Point-In-Polygon
     */
    private function parseSvgPolygonsAndLabels(string $svgContent, $existingUnits): array
    {
        $polygons = [];
        $labels = [];

        // 1. Ekstrak poligon SVG <polygon points="..." />
        if (preg_match_all('/<polygon\b[^>]*points=[\'"]([^\'"]+)[\'"][^>]*>/i', $svgContent, $matches)) {
            foreach ($matches[1] as $ptsStr) {
                $rawPairs = preg_split('/[\s,]+/', trim($ptsStr));
                $pts = [];
                for ($i = 0; $i < count($rawPairs) - 1; $i += 2) {
                    $pts[] = [(float) $rawPairs[$i], (float) $rawPairs[$i + 1]];
                }
                if (count($pts) >= 3) {
                    $polygons[] = $pts;
                }
            }
        }

        // 2. Ekstrak teks SVG <text x="..." y="...">Label</text>
        if (preg_match_all('/<text\b[^>]*x=[\'"]([0-9.]+)[\'"][^>]*y=[\'"]([0-9.]+)[\'"][^>]*>(.*?)<\/text>/is', $svgContent, $tMatches, PREG_SET_ORDER)) {
            foreach ($tMatches as $tm) {
                $x = (float) $tm[1];
                $y = (float) $tm[2];
                $label = trim(strip_tags($tm[3]));
                if (! empty($label)) {
                    $labels[] = ['text' => $label, 'x' => $x, 'y' => $y];
                }
            }
        }

        // 3. Algoritma Point-In-Polygon (Ray Casting)
        $results = [];
        foreach ($polygons as $poly) {
            $matchedLabel = null;
            foreach ($labels as $lbl) {
                if ($this->pointInPolygon($lbl['x'], $lbl['y'], $poly)) {
                    $matchedLabel = $lbl['text'];
                    break;
                }
            }

            $cleanCode = $matchedLabel ? strtoupper(trim($matchedLabel)) : null;
            $dbUnit = $cleanCode && isset($existingUnits[$cleanCode]) ? $existingUnits[$cleanCode] : null;

            $results[] = [
                'detected_label' => $matchedLabel,
                'unit_id' => $dbUnit?->id,
                'unit_code' => $dbUnit?->unit_code ?? $matchedLabel,
                'polygon_points' => $poly,
                'matched' => (bool) $dbUnit,
            ];
        }

        return $results;
    }

    /**
     * Parsing DXF teks & poligon sederhana
     */
    private function parseDxfPolygonsAndLabels(string $dxfContent, $existingUnits): array
    {
        // Simple DXF entity parser
        $lines = explode("\n", str_replace("\r", "", $dxfContent));
        $polygons = [];
        $labels = [];

        $count = count($lines);
        for ($i = 0; $i < $count - 1; $i++) {
            $code = trim($lines[$i]);
            $val = trim($lines[$i + 1]);

            // Deteksi teks
            if ($code === '0' && ($val === 'TEXT' || $val === 'MTEXT')) {
                $tx = 0;
                $ty = 0;
                $textVal = '';
                for ($j = $i + 2; $j < min($i + 40, $count - 1); $j += 2) {
                    $c = trim($lines[$j]);
                    $v = trim($lines[$j + 1]);
                    if ($c === '10') $tx = (float) $v;
                    if ($c === '20') $ty = (float) $v;
                    if ($c === '1') $textVal = $v;
                    if ($c === '0') break;
                }
                if (! empty($textVal)) {
                    $labels[] = ['text' => $textVal, 'x' => $tx, 'y' => $ty];
                }
            }
        }

        $results = [];
        foreach ($labels as $lbl) {
            $cleanCode = strtoupper(trim($lbl['text']));
            $dbUnit = isset($existingUnits[$cleanCode]) ? $existingUnits[$cleanCode] : null;
            if ($dbUnit) {
                // Default box jika poligon belum terurai dari DXF
                $x = $lbl['x'];
                $y = $lbl['y'];
                $box = [
                    [$x - 40, $y - 30],
                    [$x + 40, $y - 30],
                    [$x + 40, $y + 30],
                    [$x - 40, $y + 30],
                ];
                $results[] = [
                    'detected_label' => $lbl['text'],
                    'unit_id' => $dbUnit->id,
                    'unit_code' => $dbUnit->unit_code,
                    'polygon_points' => $box,
                    'matched' => true,
                ];
            }
        }

        return $results;
    }

    /**
     * Ray-Casting algorithm: Uji apakah titik (px, py) ada di dalam polygon
     */
    private function pointInPolygon(float $px, float $py, array $polygon): bool
    {
        $inside = false;
        $numPoints = count($polygon);
        $j = $numPoints - 1;

        for ($i = 0; $i < $numPoints; $i++) {
            $xi = $polygon[$i][0];
            $yi = $polygon[$i][1];
            $xj = $polygon[$j][0];
            $yj = $polygon[$j][1];

            $intersect = (($yi > $py) !== ($yj > $py))
                && ($px < ($xj - $xi) * ($py - $yi) / (($yj - $yi) ?: 0.000000001) + $xi);

            if ($intersect) {
                $inside = ! $inside;
            }
            $j = $i;
        }

        return $inside;
    }
}


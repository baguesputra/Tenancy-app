<?php

namespace App\Http\Controllers;

use App\Models\Loo;
use App\Models\PermitRequest;
use App\Models\Tenant;
use App\Models\Unit;
use App\Services\BranchScopeService;
use App\Services\PermitRequestVisibilityService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QuickSearchController extends Controller
{
    public function __construct(
        private BranchScopeService $branchScope,
        private PermitRequestVisibilityService $permitVisibility,
    ) {}

    /**
     * Pencarian lintas modul untuk Command Palette (Ctrl+K).
     * Seluruh hasil tetap disaring berdasarkan permission, isolasi cabang, dan visibilitas pameran.
     */
    public function __invoke(Request $request): JsonResponse
    {
        $raw = trim((string) $request->query('q', ''));
        if (mb_strlen($raw) < 2) {
            return response()->json([
                'tenants' => [],
                'units' => [],
                'loos' => [],
                'permits' => [],
            ]);
        }

        $user = $request->user();
        $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $raw);
        $like = "%{$escaped}%";

        $tenants = [];
        if ($user->can('tenants.view')) {
            $tenantsQuery = Tenant::select(['id', 'name', 'trade_name', 'legal_entity_name', 'is_active'])
                ->where(function ($q) use ($like) {
                    $q->where('name', 'like', $like)
                        ->orWhere('trade_name', 'like', $like)
                        ->orWhere('legal_entity_name', 'like', $like)
                        ->orWhere('pic_name', 'like', $like);
                });
            $this->branchScope->apply($tenantsQuery, $user);

            $tenants = $tenantsQuery->orderBy('name')->limit(5)->get()->map(fn (Tenant $t) => [
                'id' => $t->id,
                'title' => $t->name,
                'subtitle' => $t->trade_name ?: ($t->legal_entity_name ?: 'Profil Tenant'),
                'meta' => $t->is_active ? 'Aktif' : 'Nonaktif',
                'href' => "/tenant-profiles/{$t->id}",
            ])->values()->all();
        }

        $units = [];
        if ($user->can('units.view')) {
            $unitsQuery = Unit::select(['id', 'unit_code', 'floor', 'block', 'unit_number', 'usage_type'])
                ->where(function ($q) use ($like) {
                    $q->where('unit_code', 'like', $like)
                        ->orWhere('unit_number', 'like', $like)
                        ->orWhere('floor', 'like', $like)
                        ->orWhere('block', 'like', $like);
                });
            $this->branchScope->apply($unitsQuery, $user);

            $units = $unitsQuery->orderBy('floor')->orderBy('unit_number')->limit(5)->get()->map(fn (Unit $u) => [
                'id' => $u->id,
                'title' => $u->unit_code ?: trim("{$u->floor}-{$u->block}-{$u->unit_number}", '-'),
                'subtitle' => trim("Lantai {$u->floor}".($u->block ? " · Blok {$u->block}" : '')),
                'meta' => match ($u->usage_type) {
                    'internal' => 'Internal',
                    'common' => 'Umum',
                    default => 'Sewa',
                },
                'href' => '/units?search='.rawurlencode($u->unit_code ?: $u->unit_number),
            ])->values()->all();
        }

        $loos = [];
        if ($user->can('loos.view')) {
            $loosQuery = Loo::select(['id', 'loo_number', 'prospective_tenant_name', 'tenant_id', 'status'])
                ->with('tenant:id,name')
                ->where(function ($q) use ($like) {
                    $q->where('loo_number', 'like', $like)
                        ->orWhere('prospective_tenant_name', 'like', $like)
                        ->orWhereHas('tenant', fn ($t) => $t->where('name', 'like', $like));
                });
            $this->branchScope->apply($loosQuery, $user);

            $loos = $loosQuery->latest()->limit(5)->get()->map(fn (Loo $l) => [
                'id' => $l->id,
                'title' => $l->loo_number,
                'subtitle' => $l->tenant?->name ?? $l->prospective_tenant_name ?? 'Tenant prospektif',
                'meta' => str_replace('_', ' ', ucfirst((string) $l->status)),
                'href' => "/loos/{$l->id}",
            ])->values()->all();
        }

        $permits = [];
        if ($user->can('permits.view')) {
            $permitsQuery = $this->permitVisibility->applyView(
                PermitRequest::select(['id', 'permit_number', 'store_name_snapshot', 'event_name', 'status']),
                $user
            )->where(function ($q) use ($like) {
                $q->where('permit_number', 'like', $like)
                    ->orWhere('store_name_snapshot', 'like', $like)
                    ->orWhere('event_name', 'like', $like)
                    ->orWhere('pic_name', 'like', $like)
                    ->orWhere('vehicle_plate', 'like', $like);
            });

            $permits = $permitsQuery->latest()->limit(5)->get()->map(fn (PermitRequest $p) => [
                'id' => $p->id,
                'title' => $p->permit_number,
                'subtitle' => $p->store_name_snapshot ?: ($p->event_name ?: 'Surat Izin'),
                'meta' => ucfirst((string) $p->status),
                'href' => "/permit-requests/{$p->id}",
            ])->values()->all();
        }

        return response()->json([
            'tenants' => $tenants,
            'units' => $units,
            'loos' => $loos,
            'permits' => $permits,
        ]);
    }
}

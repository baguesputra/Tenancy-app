<?php

namespace App\Http\Controllers;

use App\Models\Inspection;
use App\Models\InspectionWarningLetter;
use App\Models\Loo;
use App\Models\PermitRequest;
use App\Models\PsmContract;
use App\Models\Tenant;
use App\Models\Unit;
use App\Services\BranchScopeService;
use App\Services\PermitRequestVisibilityService;
use App\Services\TenantScopeService;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class QuickSearchController extends Controller
{
    private const VALID_SCOPES = ['all', 'tenants', 'units', 'loos', 'psms', 'inspections', 'permits'];

    public function __construct(
        private BranchScopeService $branchScope,
        private PermitRequestVisibilityService $permitVisibility,
        private TenantScopeService $tenantScope,
    ) {}

    /**
     * Pencarian lintas modul untuk Command Palette (Ctrl+K).
     * Seluruh hasil tetap disaring berdasarkan permission, isolasi cabang,
     * TenantScopeService, dan visibilitas pameran.
     */
    public function __invoke(Request $request): JsonResponse
    {
        $raw = trim((string) $request->query('q', ''));
        $scope = (string) $request->query('scope', 'all');
        if (! in_array($scope, self::VALID_SCOPES, true)) {
            $scope = 'all';
        }

        if (mb_strlen($raw) < 2) {
            return response()->json([
                'tenants' => [],
                'units' => [],
                'loos' => [],
                'psms' => [],
                'inspections' => [],
                'permits' => [],
            ]);
        }

        $user = $request->user();
        $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $raw);
        $like = "%{$escaped}%";
        $limit = $scope === 'all' ? 5 : 12;
        $shouldSearch = fn (string $key): bool => $scope === 'all' || $scope === $key;

        $tenants = [];
        if ($shouldSearch('tenants') && $user->can('tenants.view')) {
            $tenantsQuery = Tenant::select(['id', 'name', 'trade_name', 'legal_entity_name', 'logo_path', 'product_category_id', 'is_active'])
                ->with([
                    'activeTenancy:id,tenant_id,unit_id',
                    'activeTenancy.unit:id,unit_code',
                    'productCategory:id,name',
                ])
                ->where(function ($q) use ($like) {
                    $q->where('name', 'like', $like)
                        ->orWhere('trade_name', 'like', $like)
                        ->orWhere('legal_entity_name', 'like', $like)
                        ->orWhere('pic_name', 'like', $like)
                        ->orWhereHas('activeTenancy.unit', fn ($u) => $u->where('unit_code', 'like', $like));
                });
            $this->branchScope->apply($tenantsQuery, $user);
            $this->tenantScope->applyView($tenantsQuery, $user);

            $tenants = $tenantsQuery->orderBy('name')->limit($limit)->get()->map(function (Tenant $t) {
                $unitCode = $t->activeTenancy?->unit?->unit_code;
                $catName = $t->productCategory?->name;
                $detailParts = array_filter([
                    $unitCode,
                    $catName ?: ($t->trade_name ?: $t->legal_entity_name),
                ]);

                return [
                    'id' => $t->id,
                    'title' => $t->name,
                    'subtitle' => $detailParts !== [] ? implode(' · ', $detailParts) : 'Profil Tenant',
                    'meta' => $t->is_active ? 'Aktif' : 'Nonaktif',
                    'avatar' => $t->logo_url,
                    'href' => "/tenant-profiles/{$t->id}/detail",
                ];
            })->values()->all();
        }

        $units = [];
        if ($shouldSearch('units') && $user->can('units.view')) {
            $unitsQuery = Unit::select(['id', 'unit_code', 'floor', 'block', 'unit_number', 'usage_type', 'is_active'])
                ->with([
                    'activeTenancy:id,unit_id,tenant_id',
                    'activeTenancy.tenant:id,name',
                    'group:id',
                    'group.activeTenancy:id,unit_group_id,tenant_id',
                    'group.activeTenancy.tenant:id,name',
                ])
                ->where(function ($q) use ($like) {
                    $q->where('unit_code', 'like', $like)
                        ->orWhere('unit_number', 'like', $like)
                        ->orWhere('floor', 'like', $like)
                        ->orWhere('block', 'like', $like)
                        ->orWhereHas('activeTenancy.tenant', fn ($t) => $t->where('name', 'like', $like))
                        ->orWhereHas('group.activeTenancy.tenant', fn ($t) => $t->where('name', 'like', $like));
                });
            $this->branchScope->apply($unitsQuery, $user);

            $units = $unitsQuery->orderBy('floor')->orderBy('unit_number')->limit($limit)->get()->map(function (Unit $u) {
                $occupant = $u->activeTenancy?->tenant?->name ?? $u->group->first()?->activeTenancy?->tenant?->name;
                $locParts = array_filter([
                    $u->floor !== null && $u->floor !== '' ? "Lantai {$u->floor}" : null,
                    $u->block ? "Blok {$u->block}" : null,
                    $occupant ?: match ($u->usage_type) {
                        'internal' => 'Internal',
                        'common' => 'Fasilitas Umum',
                        default => 'Kosong',
                    },
                ]);

                $meta = $occupant
                    ? 'Terisi'
                    : match ($u->usage_type) {
                        'internal' => 'Internal',
                        'common' => 'Umum',
                        default => $u->is_active ? 'Kosong' : 'Nonaktif',
                    };

                return [
                    'id' => $u->id,
                    'title' => $u->unit_code ?: trim("{$u->floor}-{$u->block}-{$u->unit_number}", '-'),
                    'subtitle' => implode(' · ', $locParts),
                    'meta' => $meta,
                    'href' => '/units?search='.rawurlencode($u->unit_code ?: $u->unit_number),
                ];
            })->values()->all();
        }

        $loos = [];
        if ($shouldSearch('loos') && $user->can('loos.view')) {
            $loosQuery = Loo::select(['id', 'loo_number', 'prospective_tenant_name', 'tenant_id', 'status'])
                ->with('tenant:id,name')
                ->where(function ($q) use ($like) {
                    $q->where('loo_number', 'like', $like)
                        ->orWhere('prospective_tenant_name', 'like', $like)
                        ->orWhereHas('tenant', fn ($t) => $t->where('name', 'like', $like));
                });
            $this->branchScope->apply($loosQuery, $user);

            $loos = $loosQuery->latest()->limit($limit)->get()->map(fn (Loo $l) => [
                'id' => $l->id,
                'title' => $l->loo_number,
                'subtitle' => $l->tenant?->name ?? $l->prospective_tenant_name ?? 'Tenant prospektif',
                'meta' => str_replace('_', ' ', ucfirst((string) $l->status)),
                'href' => "/loos/{$l->id}",
            ])->values()->all();
        }

        $psms = [];
        if ($shouldSearch('psms') && $user->can('psm.view')) {
            $psmsQuery = PsmContract::select(['id', 'psm_number', 'title', 'second_party_entity', 'tenant_id', 'loo_id', 'status'])
                ->with(['tenant:id,name', 'loo:id,loo_number,prospective_tenant_name'])
                ->where(function ($q) use ($like) {
                    $q->where('psm_number', 'like', $like)
                        ->orWhere('title', 'like', $like)
                        ->orWhere('second_party_entity', 'like', $like)
                        ->orWhereHas('tenant', fn ($t) => $t->where('name', 'like', $like))
                        ->orWhereHas('loo', fn ($l) => $l->where('loo_number', 'like', $like)
                            ->orWhere('prospective_tenant_name', 'like', $like));
                });
            $this->branchScope->apply($psmsQuery, $user);

            $psms = $psmsQuery->latest('id')->limit($limit)->get()->map(function (PsmContract $p) {
                $tenantLabel = $p->tenant?->name ?? $p->loo?->prospective_tenant_name ?? $p->second_party_entity;
                $subParts = array_filter([$tenantLabel, $p->loo?->loo_number]);

                return [
                    'id' => $p->id,
                    'title' => $p->psm_number ?: ($p->title ?: "PSM #{$p->id}"),
                    'subtitle' => $subParts !== [] ? implode(' · ', $subParts) : 'Kontrak PSM',
                    'meta' => (string) $p->status,
                    'href' => "/psm-contracts/{$p->id}",
                ];
            })->values()->all();
        }

        $inspections = [];
        if ($shouldSearch('inspections') && $user->can('sidak.view')) {
            $hasTenantScope = $this->tenantScope->hasAnyScope($user);

            $warningQuery = InspectionWarningLetter::select(['id', 'inspection_id', 'letter_number', 'warning_level', 'tenant_name_snapshot', 'unit_location_snapshot'])
                ->where(function ($q) use ($like) {
                    $q->where('letter_number', 'like', $like)
                        ->orWhere('tenant_name_snapshot', 'like', $like)
                        ->orWhere('unit_location_snapshot', 'like', $like);
                });
            $this->branchScope->apply($warningQuery, $user, 'inspection_warning_letters.branch_id');
            if ($hasTenantScope) {
                $warningQuery->whereHas('tenant', fn ($t) => $this->tenantScope->applyView($t, $user));
            }

            $warningLetters = $warningQuery->latest('issued_date')->limit($limit)->get();
            $matchedInspectionIds = [];

            foreach ($warningLetters as $w) {
                $matchedInspectionIds[] = $w->inspection_id;
                $inspections[] = [
                    'id' => "wl-{$w->id}",
                    'title' => $w->letter_number,
                    'subtitle' => "Teguran Ke-{$w->warning_level_roman} · {$w->tenant_name_snapshot}",
                    'meta' => 'teguran',
                    'href' => "/inspections/{$w->inspection_id}",
                ];
            }

            $remaining = $limit - count($inspections);
            if ($remaining > 0) {
                $inspQuery = Inspection::select(['id', 'tenant_id', 'inspection_session_id', 'checklist_snapshot', 'status'])
                    ->with(['tenant:id,name', 'session:id,branch_id,started_at,status'])
                    ->when($matchedInspectionIds !== [], fn ($q) => $q->whereNotIn('id', $matchedInspectionIds))
                    ->whereHas('session', function ($s) use ($user) {
                        $this->branchScope->apply($s, $user, 'inspection_sessions.branch_id');
                    })
                    ->where(function ($q) use ($like) {
                        $q->whereHas('tenant', fn ($t) => $t->where('name', 'like', $like))
                            ->orWhere('notes', 'like', $like)
                            ->orWhere('other_notes', 'like', $like);
                    });

                if ($hasTenantScope) {
                    $inspQuery->whereHas('tenant', fn ($t) => $this->tenantScope->applyView($t, $user));
                }

                $rows = $inspQuery->latest('created_at')->limit($remaining)->get();
                foreach ($rows as $i) {
                    $tpl = $i->checklist_snapshot['template_name'] ?? 'Form Sidak';
                    $dateLabel = $i->session?->started_at?->format('d M Y');
                    $inspections[] = [
                        'id' => "insp-{$i->id}",
                        'title' => $i->tenant?->name ?? 'Sidak Tenant',
                        'subtitle' => implode(' · ', array_filter([$tpl, $dateLabel])),
                        'meta' => (string) $i->status,
                        'href' => "/inspections/{$i->id}",
                    ];
                }
            }
        }

        $permits = [];
        if ($shouldSearch('permits') && $user->can('permits.view')) {
            $permitsQuery = $this->permitVisibility->applyView(
                PermitRequest::select(['id', 'permit_number', 'store_name_snapshot', 'customer_form_data', 'contractor_company', 'applicant_name', 'event_name', 'status']),
                $user
            )->where(function ($q) use ($like) {
                $q->where('permit_number', 'like', $like)
                    ->orWhere('store_name_snapshot', 'like', $like)
                    ->orWhere('customer_form_data->customer_company_name', 'like', $like)
                    ->orWhere('contractor_company', 'like', $like)
                    ->orWhere('applicant_name', 'like', $like)
                    ->orWhere('event_name', 'like', $like)
                    ->orWhere('pic_name', 'like', $like)
                    ->orWhere('vehicle_plate', 'like', $like);
            });

            $permits = $permitsQuery->latest()->limit($limit)->get()->map(function (PermitRequest $p) {
                $customerCompany = data_get($p->customer_form_data, 'customer_company_name');

                return [
                    'id' => $p->id,
                    'title' => $p->permit_number,
                    'subtitle' => $p->store_name_snapshot
                        ?: ($customerCompany ?: ($p->contractor_company ?: ($p->applicant_name ?: ($p->event_name ?: 'Surat Izin')))),
                    'meta' => (string) $p->status,
                    'href' => "/permit-requests/{$p->id}",
                ];
            })->values()->all();
        }

        return response()->json([
            'tenants' => $tenants,
            'units' => $units,
            'loos' => $loos,
            'psms' => $psms,
            'inspections' => $inspections,
            'permits' => $permits,
        ]);
    }
}

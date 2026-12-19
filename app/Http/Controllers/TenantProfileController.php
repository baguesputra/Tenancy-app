<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\Inspection;
use App\Models\InspectionExtraPhoto;
use App\Models\InspectionPhoto;
use App\Models\Loo;
use App\Models\PermitRequest;
use App\Models\ProductCategory;
use App\Models\PsmAddendum;
use App\Models\Tenant;
use App\Models\TenantCategory;
use App\Models\User;
use App\Services\BranchScopeService;
use App\Services\InspectionFindingService;
use App\Services\InspectionPhotoDownloadService;
use App\Services\PermitRequestVisibilityService;
use App\Services\QrCodeService;
use App\Services\TenantScopeService;
use Illuminate\Http\Request;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;

class TenantProfileController extends Controller
{
    public function __construct(
        private BranchScopeService $branchScope,
        private TenantScopeService $tenantScope,
        private PermitRequestVisibilityService $permitVisibility,
        private InspectionFindingService $findingService,
        private QrCodeService $qrCode,
        private InspectionPhotoDownloadService $photoDownloader,
    ) {}

    public function index(Request $request)
    {
        $baseQuery = Tenant::query();
        $this->branchScope->apply($baseQuery, $request->user());
        $this->tenantScope->applyView($baseQuery, $request->user());

        $agg = (clone $baseQuery)->toBase()->selectRaw('
            count(*) as total,
            sum(is_active = 1) as active,
            sum(is_active = 0) as inactive
        ')->first();

        $pendingPermitsQuery = PermitRequest::where('status', 'pending');
        $this->branchScope->apply($pendingPermitsQuery, $request->user());
        $this->permitVisibility->applyView($pendingPermitsQuery, $request->user());
        $pendingPermitsCount = $pendingPermitsQuery->count();

        $tenantsWithPendingPermits = (clone $baseQuery)
            ->whereHas('permitRequests', fn ($pq) => $this->permitVisibility->applyView($pq->where('status', 'pending'), $request->user()))
            ->count();

        $tenantsWithOpenCapa = (clone $baseQuery)
            ->whereHas('findings', fn ($fq) => $fq->where('status', '!=', 'verified'))
            ->count();

        $expiringToday = now()->toDateString();
        $expiringIn30Days = now()->addDays(30)->toDateString();
        $tenantsExpiringSoon = (clone $baseQuery)
            ->whereHas('activeTenancy', fn ($tq) => $tq
                ->whereNotNull('end_date')
                ->whereBetween('end_date', [$expiringToday, $expiringIn30Days]))
            ->count();

        $expiringDays = is_numeric($request->expiring_in_days) ? (int) $request->expiring_in_days : 0;

        $query = Tenant::select([
                'id', 'branch_id', 'loo_id', 'last_legal_addendum_id',
                'name', 'trade_name', 'business_category', 'operating_hours_start', 'operating_hours_end', 'description',
                'legal_entity_name', 'entity_type', 'logo_path',
                'pic_name', 'pic_position', 'pic_phone', 'company_phone', 'company_email', 'company_address',
                'tenant_category_id', 'product_category_id', 'is_active', 'created_by',
            ])
            ->with([
                'branch:id,name',
                'tenantCategory:id,name',
                'productCategory:id,name',
                'contacts:id,tenant_id,name,position,phone,email,type',
                'activeTenancy:id,tenant_id,unit_id,status,end_date',
                'activeTenancy.unit:id,unit_code,floor',
            ])
            ->when($request->search, fn ($q) => $q->where(function ($qq) use ($request) {
                $qq->where('tenants.name', 'like', "%{$request->search}%")
                    ->orWhere('tenants.legal_entity_name', 'like', "%{$request->search}%")
                    ->orWhere('tenants.company_phone', 'like', "%{$request->search}%")
                    ->orWhereHas('activeTenancy.unit', fn ($u) => $u->where('unit_code', 'like', "%{$request->search}%"));
            }))
            ->when($request->tenant_category_id, fn ($q) => $q->where('tenants.tenant_category_id', $request->tenant_category_id))
            ->when($request->product_category_id, fn ($q) => $q->where('tenants.product_category_id', $request->product_category_id))
            ->when($request->source === 'loo', fn ($q) => $q->where(fn ($w) => $w
                ->whereNotNull('tenants.loo_id')
                ->orWhereHas('loos', fn ($lq) => $lq->where('status', 'completed'))))
            ->when($request->source === 'legacy', fn ($q) => $q
                ->whereNull('tenants.loo_id')
                ->whereDoesntHave('loos', fn ($lq) => $lq->where('status', 'completed')))
            ->when($request->status === 'active', fn ($q) => $q->where('tenants.is_active', true))
            ->when($request->status === 'inactive', fn ($q) => $q->where('tenants.is_active', false))
            ->when($request->status === 'has_open_capa', fn ($q) => $q->whereHas('findings', fn ($fq) => $fq->where('status', '!=', 'verified')))
            ->when($request->status === 'has_pending_permit', fn ($q) => $q->whereHas('permitRequests', fn ($pq) => $this->permitVisibility->applyView($pq->where('status', 'pending'), $request->user())))
            ->when($expiringDays > 0 && $expiringDays <= 3650, function ($q) use ($expiringDays) {
                $today = now()->toDateString();
                $until = now()->addDays($expiringDays)->toDateString();
                $q->whereHas('activeTenancy', fn ($tq) => $tq
                    ->whereNotNull('end_date')
                    ->whereBetween('end_date', [$today, $until]));
            })
            ->withCount([
                'tenancies',
                'loos as completed_loos_count' => fn ($q) => $q->where('status', 'completed'),
                'inspections',
                'inspections as inspections_completed_count' => fn ($q) => $q->where('status', 'completed'),
                'findings as open_findings_count' => fn ($q) => $q->where('status', '!=', 'verified'),
                'permitRequests as permits_pending_count' => fn ($q) => $this->permitVisibility->applyView($q->where('status', 'pending'), $request->user()),
            ])
            ->latest();

        $this->branchScope->apply($query, $request->user());
        $this->tenantScope->applyView($query, $request->user());

        $total = (int) ($agg->total ?? 0);
        $active = (int) ($agg->active ?? 0);
        $inactive = (int) ($agg->inactive ?? 0);
        $canPickBranch = $request->user()->canViewAllBranches();

        return Inertia::render('TenantProfiles/Index', [
            'tenants' => $query->paginate(15)->withQueryString(),
            'filters' => $request->only(['search', 'tenant_category_id', 'product_category_id', 'source', 'status', 'expiring_in_days']),
            'tenantCategories' => TenantCategory::orderBy('name')->get(['id', 'name']),
            'productCategories' => ProductCategory::orderBy('name')->get(['id', 'name']),
            'branches' => $canPickBranch ? Branch::orderBy('name')->get(['id', 'name']) : [],
            'canPickBranch' => $canPickBranch,
            'tenantScope' => [
                'editOwnOnlyCategoryIds' => $this->tenantScope->editOwnOnlyCategoryIds($request->user()),
            ],
            'summary' => [
                'total' => $total,
                'active' => $active,
                'inactive' => $inactive,
                'pending_permits' => $pendingPermitsCount,
                'tenants_with_pending_permits' => $tenantsWithPendingPermits,
                'tenants_with_open_capa' => $tenantsWithOpenCapa,
                'tenants_expiring_soon' => $tenantsExpiringSoon,
            ],
        ]);
    }

    public function show(Tenant $tenant, Request $request)
    {
        $this->authorizeView($tenant, $request);

        if ($request->header('X-Inertia') || ! $request->wantsJson()) {
            return redirect()->route('tenant-profiles.detail', $tenant);
        }

        $tenant->load([
            'branch:id,name', 'tenantCategory:id,name', 'productCategory:id,name',
            'contacts:id,tenant_id,name,position,phone,email,type',
            'activeTenancy:id,tenant_id,unit_id,status', 'activeTenancy.unit:id,unit_code',
            'tenancies' => fn ($q) => $q->select(['id', 'tenant_id', 'unit_id', 'status', 'start_date', 'end_date', 'contract_number'])->with('unit:id,unit_code')->latest('start_date')->take(20),
            'inspections' => fn ($q) => $q->select(['id', 'tenant_id', 'inspection_session_id', 'checklist_snapshot', 'status', 'is_flagged'])->with('session:id,status,started_at')->withCount(['answers as answered_count' => fn ($aq) => $aq->whereNotNull('value')->where('value', '!=', '')])->latest()->take(20),
            'permitRequests' => fn ($q) => $this->permitVisibility->applyView($q->select(['id', 'tenant_id', 'permit_number', 'status', 'job_type', 'request_date']), $request->user())->latest()->take(20),
        ]);

        $inspections = $tenant->inspections->map(fn ($i) => [
            'id' => $i->id,
            'template_name' => $i->checklist_snapshot['template_name'] ?? '—',
            'status' => $i->status,
            'is_flagged' => $i->is_flagged,
            'session_status' => $i->session->status,
            'session_started_at' => $i->session->started_at?->toDateTimeString(),
            'answered' => $i->answered_count ?? 0,
            'total' => collect($i->checklist_snapshot['sections'] ?? [])->sum(fn ($s) => count($s['items'] ?? [])),
        ])->values();

        return response()->json([
            'tenant' => [
                'id' => $tenant->id,
                'name' => $tenant->name,
                'logo_url' => $tenant->logo_url,
                'legal_entity_name' => $tenant->legal_entity_name,
                'company_phone' => $tenant->company_phone,
                'company_email' => $tenant->company_email,
                'company_address' => $tenant->company_address,
                'npwp_number' => $tenant->npwp_number,
                'siup_number' => $tenant->siup_number,
                'contacts' => $tenant->contacts,
                'tenancies' => $tenant->tenancies,
                'permit_requests' => $tenant->permitRequests,
            ],
            'inspections' => $inspections,
        ]);
    }

    public function showInspection(Tenant $tenant, Inspection $inspection, Request $request)
    {
        $this->authorizeView($tenant, $request);
        abort_unless($inspection->tenant_id === $tenant->id, 404);

        $inspection->load(['session.user', 'answers.photos', 'extraPhotos', 'findings:id,inspection_id,resolution_photo_path']);
        $snapshot = $this->mergeSnapshot($inspection, $tenant);

        $failed = 0;
        $photoCount = 0;
        foreach ($snapshot['sections'] as $section) {
            foreach ($section['items'] ?? [] as $item) {
                if (($item['answer']['value'] ?? null) === ($item['option_negative'] ?? "\0")) {
                    $failed++;
                }
                $photoCount += count($item['answer']['photos'] ?? []);
            }
        }

        $extraPhotos = $inspection->extraPhotos->map(fn ($p) => [
            'id' => $p->id,
            'url' => $p->url(),
            'description' => $p->description,
            'download_url' => route('tenant-profiles.inspection.photos.extra.download', [$tenant->id, $inspection->id, $p->id], false),
        ])->values();

        $capaPhotoCount = $inspection->findings->whereNotNull('resolution_photo_path')->count();
        $totalPhotosCount = $photoCount + $extraPhotos->count() + $capaPhotoCount;

        return response()->json([
            'inspection' => [
                'id' => $inspection->id,
                'status' => $inspection->status,
                'is_flagged' => $inspection->is_flagged,
                'notes' => $inspection->notes,
                'other_notes' => $inspection->other_notes,
                'synced_at' => $inspection->synced_at?->toDateTimeString(),
                'session_status' => $inspection->session->status,
                'session_started_at' => $inspection->session->started_at?->toDateTimeString(),
                'session_ended_at' => $inspection->session->ended_at?->toDateTimeString(),
                'session_officer' => $inspection->session->user?->name,
                'failed_count' => $failed,
                'photo_count' => $photoCount,
                'total_photos_count' => $totalPhotosCount,
                'photos_download_url' => $totalPhotosCount > 0
                    ? route('tenant-profiles.inspection.photos.download', [$tenant->id, $inspection->id], false)
                    : null,
            ],
            'checklistSnapshot' => $snapshot,
            'extraPhotos' => $extraPhotos,
        ]);
    }

    public function downloadInspectionPhotos(Tenant $tenant, Inspection $inspection, Request $request)
    {
        $this->authorizeView($tenant, $request);
        abort_unless($inspection->tenant_id === $tenant->id, 404);

        return $this->photoDownloader->downloadInspectionZip($inspection);
    }

    public function downloadInspectionAnswerPhoto(Tenant $tenant, Inspection $inspection, InspectionPhoto $photo, Request $request)
    {
        $this->authorizeView($tenant, $request);
        abort_unless($inspection->tenant_id === $tenant->id, 404);
        $photo->loadMissing('answer');
        abort_unless($photo->answer?->inspection_id === $inspection->id, 404);

        return $this->photoDownloader->downloadAnswerPhoto($photo);
    }

    public function downloadInspectionExtraPhoto(Tenant $tenant, Inspection $inspection, InspectionExtraPhoto $photo, Request $request)
    {
        $this->authorizeView($tenant, $request);
        abort_unless($inspection->tenant_id === $tenant->id, 404);
        abort_unless($photo->inspection_id === $inspection->id, 404);

        return $this->photoDownloader->downloadExtraPhoto($photo);
    }

    public function full(Tenant $tenant, Request $request)
    {
        $this->authorizeView($tenant, $request);

        $user = $request->user();
        $canViewPsm = $user->can('psm.view');

        $relations = [
            'branch:id,name', 'tenantCategory:id,name', 'productCategory:id,name',
            'contacts:id,tenant_id,name,position,phone,email,type',
            'lastLegalAddendum.contract:id,psm_number',
            'activeTenancy:id,tenant_id,unit_id,status,start_date,end_date',
            'activeTenancy.unit:id,unit_code',
            'activeTenancy.unit.scannableCode:scannable_type,scannable_id,token',
            'tenancies' => fn ($q) => $q->with(['unit:id,unit_code,size,floor,block', 'unit.scannableCode:scannable_type,scannable_id,token'])->latest('start_date')->take(30),
            'inspections' => fn ($q) => $q->select(['id', 'tenant_id', 'inspection_session_id', 'checklist_snapshot', 'status', 'is_flagged', 'synced_at'])->with(['session.user:id,name', 'warningLetters' => fn ($wq) => $wq->select(['id', 'inspection_id', 'letter_number', 'warning_level', 'issued_date', 'due_date'])->orderBy('warning_level')])->withCount(['answers as answered_count' => fn ($aq) => $aq->whereNotNull('value')->where('value', '!=', '')])->latest()->take(30),
            'findings' => fn ($q) => $q->with(['verifier:id,name', 'inspection:id,completed_at'])->latest('created_at')->take(50),
            'permitRequests' => fn ($q) => $this->permitVisibility->applyView($q->with(['workers:permit_request_id,name,is_present,mismatch_note', 'ktpPhotos:permit_request_id', 'goods:permit_request_id,description,quantity_note,photo_path,is_verified,mismatch_note', 'approvals.approvedBy:id,name']), $user)->latest()->take(30),
        ];

        if ($canViewPsm) {
            $relations['psmContracts'] = fn ($q) => $q
                ->with(['addendums' => fn ($aq) => $aq->orderBy('sequence_no')])
                ->withCount([
                    'addendums',
                    'addendums as signed_addendums_count' => fn ($aq) => $aq->where('status', 'signed'),
                ])
                ->latest('id');
        }

        $tenant->load($relations);

        $canViewCommercial = $user->can('tenancies.view');
        $now = now()->startOfDay();
        $tenancies = $tenant->tenancies->map(fn ($c) => [
            'id' => $c->id,
            'status' => $c->status,
            'start_date' => $c->start_date?->toDateString(),
            'end_date' => $c->end_date?->toDateString(),
            'signed_date' => $c->signed_date?->toDateString(),
            'contract_number' => $c->contract_number,
            'contract_document_path' => $canViewCommercial ? $c->contract_document_path : null,
            'rent_value' => $canViewCommercial ? $c->rent_value : null,
            'rent_period' => $canViewCommercial ? $c->rent_period : null,
            'service_charge' => $canViewCommercial ? $c->service_charge : null,
            'deposit_value' => $canViewCommercial ? $c->deposit_value : null,
            'payment_term' => $canViewCommercial ? $c->payment_term : null,
            'percentage_rent_rate' => $canViewCommercial ? $c->percentage_rent_rate : null,
            'percentage_rent_breakpoint' => $canViewCommercial ? $c->percentage_rent_breakpoint : null,
            'notes' => $c->notes,
            'days_remaining' => $c->end_date ? (int) $now->diffInDays($c->end_date->copy()->startOfDay(), false) : null,
            'unit' => $c->unit ? [
                'unit_code' => $c->unit->unit_code,
                'size' => $c->unit->size,
                'floor' => $c->unit->floor,
                'block' => $c->unit->block,
                'scan_url' => $c->unit->scanUrl,
            ] : null,
        ])->values();

        $inspections = $tenant->inspections->map(function ($i) {
            $total = collect($i->checklist_snapshot['sections'] ?? [])->sum(fn ($s) => count($s['items'] ?? []));
            $letters = $i->warningLetters->map(fn ($w) => [
                'id' => $w->id,
                'letter_number' => $w->letter_number,
                'warning_level' => (int) $w->warning_level,
                'warning_level_roman' => $w->warning_level_roman,
                'issued_date' => $w->issued_date?->toDateString(),
                'due_date' => $w->due_date?->toDateString(),
                'pdf_url' => "/inspections/{$i->id}/warning-letters/{$w->id}/pdf",
            ])->values();
            $latestLetter = $letters->last();

            return [
                'id' => $i->id,
                'template_name' => $i->checklist_snapshot['template_name'] ?? '—',
                'status' => $i->status,
                'is_flagged' => $i->is_flagged,
                'synced_at' => $i->synced_at?->toDateTimeString(),
                'session_status' => $i->session->status,
                'session_started_at' => $i->session->started_at?->toDateTimeString(),
                'session_ended_at' => $i->session->ended_at?->toDateTimeString(),
                'session_officer' => $i->session->user?->name,
                'answered' => $i->answered_count ?? 0,
                'total' => $total,
                'warning_letter' => $latestLetter,
                'warning_letters' => $letters,
            ];
        })->values();

        $permits = $tenant->permitRequests->map(function ($p) {
            $workers = $p->workers;
            $goods = $p->goods;

            return [
                'id' => $p->id,
                'permit_number' => $p->permit_number,
                'status' => $p->status,
                'is_flagged' => $p->is_flagged,
                'is_expired' => $p->is_expired,
                'expires_at' => $p->expires_at?->toDateTimeString(),
                'job_type' => $p->job_type,
                'activity_types' => $p->activity_types,
                'request_date' => $p->request_date?->toDateString(),
                'work_start_date' => $p->work_start_date?->toDateString(),
                'work_end_date' => $p->work_end_date?->toDateString(),
                'work_start_time' => $p->work_start_time?->format('H:i'),
                'work_end_time' => $p->work_end_time?->format('H:i'),
                'location' => trim(collect([$p->floor_snapshot, $p->block_snapshot, $p->unit_number_snapshot])->filter()->implode(' / ')) ?: null,
                'pic_name' => $p->pic_name,
                'pic_phone' => $p->pic_phone,
                'is_external' => $p->is_external,
                'contractor_company' => $p->contractor_company,
                'contractor_pic' => $p->contractor_pic,
                'contractor_phone' => $p->contractor_phone,
                'access_route' => $p->access_route,
                'notes' => $p->notes,
                'workers_present' => $workers->isNotEmpty() ? $workers->where('is_present', true)->count() : $p->ktpPhotos->count(),
                'workers_total' => $workers->isNotEmpty() ? $workers->count() : ($p->worker_count ?? 0),
                'goods_verified' => $goods->where('is_verified', true)->count(),
                'goods_total' => $goods->count(),
                'approvals' => $p->approvals->map(fn ($a) => [
                    'label' => $a->label,
                    'status' => $a->status,
                    'notes' => $a->notes,
                    'approved_by' => $a->approvedBy?->name,
                    'approved_at' => $a->approved_at?->toDateTimeString(),
                ])->values(),
            ];
        })->values();

        $activeUnit = $tenant->activeTenancy?->unit;
        $scanUrl = $activeUnit?->scanUrl;
        $unitQr = $scanUrl
            ? $this->qrCode->forTenant($scanUrl, $tenant, 520)
            : null;

        $contactsByType = $tenant->contacts->groupBy(fn ($c) => $c->type ?: 'Umum')->map->values();

        // ponytail: kirim kolom yg dipakai FE saja — toArray() full bawa relasi duplikat
        $isLooBacked = $tenant->isLooBacked();
        $relatedLoos = $this->relatedLoos($tenant);
        $primaryLoo = $relatedLoos->first();
        $hasFullLegal = $this->hasFullLegalAccess($user);
        $allowedLegalKeys = $this->allowedLegalDocKeys($user);

        $tenantArr = $tenant->only([
                'id', 'loo_id', 'last_legal_addendum_id', 'created_by', 'branch_id', 'tenant_category_id', 'product_category_id',
                'name', 'trade_name', 'business_category', 'operating_hours_start', 'operating_hours_end', 'description',
                'logo_url', 'legal_entity_name', 'entity_type',
                'npwp_number', 'siup_number', 'nib', 'tdp_number',
                'pic_name', 'pic_position', 'pic_phone',
                'legal_pic_name', 'legal_pic_phone', 'legal_pic_email',
                'fitout_pic_name', 'fitout_pic_phone', 'fitout_pic_email',
                'company_phone', 'company_email', 'company_address', 'is_active',
            ])
            + [
                'opening_target_date' => $tenant->opening_target_date?->toDateString(),
                'akta_pendirian_date' => $tenant->akta_pendirian_date?->toDateString(),
                'akta_date' => $tenant->akta_date?->toDateString(),
                'akta_perubahan_date' => $tenant->akta_perubahan_date?->toDateString(),
                'sk_akta_perubahan_date' => $tenant->sk_akta_perubahan_date?->toDateString(),
                'legal_notes' => $hasFullLegal ? $tenant->legal_notes : null,
                'is_loo_backed' => $isLooBacked,
                'has_loo' => $isLooBacked || $relatedLoos->isNotEmpty(),
            ]
            + ['contacts' => $tenant->contacts->map->only(['id', 'name', 'position', 'phone', 'email', 'type'])->values()]
            + ['tenant_category' => $tenant->tenantCategory?->only(['name'])]
            + ['product_category' => $tenant->productCategory?->only(['name'])]
            + ['branch' => $tenant->branch?->only(['name'])];

        $looSources = $user->can('loos.view')
            ? $relatedLoos->map(fn (Loo $l) => [
                'id' => $l->id,
                'loo_number' => $l->loo_number,
                'status' => $l->status,
                'completed_at' => $l->completed_at?->toDateString(),
                'url' => "/loos/{$l->id}",
            ])->values()->all()
            : [];
        $looSource = $looSources[0] ?? null;

        $psmContracts = $canViewPsm
            ? $tenant->psmContracts->map(fn ($p) => [
                'id' => $p->id,
                'psm_number' => $p->psm_number,
                'title' => $p->title,
                'status' => $p->status,
                'signed_date' => $p->signed_date?->toDateString(),
                'effective_start_date' => $p->effective_start_date?->toDateString(),
                'effective_end_date' => $p->effective_end_date?->toDateString(),
                'addendums_count' => (int) ($p->addendums_count ?? 0),
                'signed_addendums_count' => (int) ($p->signed_addendums_count ?? 0),
                'url' => "/psm-contracts/{$p->id}",
                'addendums' => $p->addendums->sortBy('sequence_no')->values()->map(fn (PsmAddendum $a) => [
                    'id' => $a->id,
                    'roman_sequence' => $a->roman_sequence,
                    'addendum_number' => $a->addendum_number,
                    'change_type' => $a->change_type,
                    'change_type_label' => $a->changeTypeLabel(),
                    'title' => $a->title,
                    'status' => $a->status,
                    'status_label' => $a->statusLabel(),
                    'effective_date' => $a->effective_date?->toDateString(),
                    'signed_date' => $a->signed_date?->toDateString(),
                    'profile_applied_at' => $a->profile_applied_at?->toISOString(),
                ])->all(),
            ])->values()
            : [];

        $resolvedLegalDocs = $this->resolveLegalDocuments($tenant, $primaryLoo, $allowedLegalKeys);
        $legalDocs = collect($resolvedLegalDocs)
            ->map(fn (array $doc) => collect($doc)->except(['_disk', '_path'])->all())
            ->values()
            ->all();
        $canViewLegalDocs = $allowedLegalKeys !== [];
        $isRestrictedLegalView = ! $hasFullLegal && $allowedLegalKeys !== [];

        $lastLegalAddendum = $tenant->lastLegalAddendum ? [
            'id' => $tenant->lastLegalAddendum->id,
            'roman_sequence' => $tenant->lastLegalAddendum->roman_sequence,
            'addendum_number' => $tenant->lastLegalAddendum->addendum_number,
            'signed_date' => $tenant->lastLegalAddendum->signed_date?->toDateString(),
            'psm_number' => $tenant->lastLegalAddendum->contract?->psm_number,
            'psm_url' => ($canViewPsm && $tenant->lastLegalAddendum->psm_contract_id)
                ? "/psm-contracts/{$tenant->lastLegalAddendum->psm_contract_id}"
                : null,
        ] : null;

        $canEdit = $user->can('tenants.edit') && $this->tenantScope->canEdit($user, $tenant);
        $canDelete = $user->can('tenants.delete') && ! $isLooBacked && ! $tenant->tenancies()->exists() && ! $tenant->inspections()->exists();
        $canPickBranch = $user->canViewAllBranches();

        $repeatCounts = $this->findingService->repeatCountsForTenant(
            $tenant->id,
            $tenant->findings->pluck('checklist_item_id')->all()
        );
        $findings = $tenant->findings->map(fn ($f) => array_merge(
            $this->findingService->serialize($f, $repeatCounts[$f->checklist_item_id] ?? 1),
            [
                'inspection_url' => "/inspections/{$f->inspection_id}",
                'created_at' => $f->created_at?->toISOString(),
            ]
        ))->values();

        return Inertia::render('TenantProfiles/Show', [
            'tenant' => $tenantArr,
            'tenancies' => $tenancies,
            'inspections' => $inspections,
            'findings' => $findings,
            'permits' => $permits,
            'contactsByType' => $contactsByType,
            'unitQr' => $unitQr,
            'canViewCommercial' => $canViewCommercial,
            'canManageTenancies' => $user->can('tenancies.edit'),
            'looSource' => $looSource,
            'looSources' => $looSources,
            'psmContracts' => $psmContracts,
            'canViewPsm' => $canViewPsm,
            'legalDocs' => $legalDocs,
            'canViewLegalDocs' => $canViewLegalDocs,
            'isRestrictedLegalView' => $isRestrictedLegalView,
            'lastLegalAddendum' => $lastLegalAddendum,
            'canEdit' => $canEdit,
            'canDelete' => $canDelete,
            'tenantCategories' => $canEdit ? TenantCategory::orderBy('name')->get(['id', 'name']) : [],
            'productCategories' => $canEdit ? ProductCategory::orderBy('name')->get(['id', 'name']) : [],
            'branches' => ($canEdit && $canPickBranch) ? Branch::orderBy('name')->get(['id', 'name']) : [],
            'canPickBranch' => $canPickBranch,
            'filters' => $request->only(['search', 'product_category_id', 'status']),
        ]);
    }

    public function showPermit(Tenant $tenant, PermitRequest $permit, Request $request)
    {
        $this->authorizeView($tenant, $request);
        abort_unless($permit->tenant_id === $tenant->id, 404);
        abort_unless($this->permitVisibility->canView($request->user(), $permit), 403);

        $permit->load(['workers', 'goods', 'approvals.approvedBy', 'scannableCode']);

        return response()->json([
            'permit' => array_merge($permit->toArray(), [
                'scan_url' => $permit->scan_url,
                'expires_at' => $permit->expires_at?->toDateTimeString(),
                'location_snapshot' => trim(collect([$permit->floor_snapshot, $permit->block_snapshot, $permit->unit_number_snapshot])->filter()->implode(' / ')) ?: null,
                'workers_present' => $permit->workers->where('is_present', true)->count(),
                'workers_total' => $permit->workers->count(),
                'goods_verified' => $permit->goods->where('is_verified', true)->count(),
                'goods_total' => $permit->goods->count(),
                'workers_detail' => $permit->workers->map(fn ($w) => [
                    'id' => $w->id,
                    'name' => $w->name,
                    'is_present' => $w->is_present,
                    'mismatch_note' => $w->mismatch_note,
                ])->values(),
                'goods_detail' => $permit->goods->map(fn ($g) => [
                    'id' => $g->id,
                    'description' => $g->description,
                    'quantity_note' => $g->quantity_note,
                    'photo_url' => $g->photo_url,
                    'is_verified' => $g->is_verified,
                    'mismatch_note' => $g->mismatch_note,
                ])->values(),
                'approvals' => $permit->approvals->map(fn ($a) => [
                    'label' => $a->label,
                    'status' => $a->status,
                    'notes' => $a->notes,
                    'approved_by' => $a->approvedBy?->name,
                    'approved_at' => $a->approved_at?->toDateTimeString(),
                ])->values(),
            ]),
        ]);
    }

    private function mergeSnapshot(Inspection $inspection, ?Tenant $tenant = null): array
    {
        $answersByItemId = $inspection->answers->keyBy('checklist_item_id');
        $snapshot = $inspection->checklist_snapshot;
        foreach ($snapshot['sections'] as &$section) {
            foreach ($section['items'] as &$item) {
                $existingAnswer = $answersByItemId->get($item['id']);
                $item['answer'] = $existingAnswer ? [
                    'value' => $existingAnswer->value,
                    'note' => $existingAnswer->note,
                    'photos' => $existingAnswer->photos->map(fn ($p) => [
                        'id' => $p->id,
                        'url' => $p->url(),
                        'download_url' => $tenant
                            ? route('tenant-profiles.inspection.photos.answer.download', [$tenant->id, $inspection->id, $p->id], false)
                            : route('inspections.photos.answer.download', $p->id, false),
                    ]),
                ] : null;
            }
        }

        return $snapshot;
    }

    public function legalDoc(Tenant $tenant, string $docKey, Request $request)
    {
        $this->authorizeView($tenant, $request);

        $allowedKeys = $this->allowedLegalDocKeys($request->user());
        abort_unless(in_array($docKey, $allowedKeys, true), 403, 'Anda tidak berwenang membuka berkas legalitas ini.');

        $primaryLoo = $this->relatedLoos($tenant)->first();
        $docs = $this->resolveLegalDocuments($tenant, $primaryLoo, [$docKey]);
        $doc = $docs[0] ?? null;

        $disk = $doc['_disk'] ?? null;
        $path = $doc['_path'] ?? null;
        abort_unless($disk && $path && Storage::disk($disk)->exists($path), 404);

        $filename = $doc['filename'] ?: basename($path);
        $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
        $mime = Storage::disk($disk)->mimeType($path) ?: match ($ext) {
            'pdf' => 'application/pdf',
            'jpg', 'jpeg' => 'image/jpeg',
            'png' => 'image/png',
            'webp' => 'image/webp',
            default => 'application/octet-stream',
        };

        $isInline = $mime === 'application/pdf' || $ext === 'pdf' || str_starts_with($mime, 'image/');
        $disposition = ($request->boolean('download') || ! $isInline) ? 'attachment' : 'inline';
        $safeFilename = str_replace('"', '', $filename);

        return response(Storage::disk($disk)->get($path), 200, [
            'Content-Type' => $mime,
            'Content-Disposition' => "{$disposition}; filename=\"{$safeFilename}\"",
            'Cache-Control' => 'private, no-store, no-cache, must-revalidate',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function hasFullLegalAccess(User $user): bool
    {
        return $user->can(config('loo_sections.legalitas.permission', 'loos.legal_edit'))
            || $user->can('psm.view_documents')
            || $user->can('psm.manage');
    }

    /**
     * @return array<int, string>
     */
    private function allowedLegalDocKeys(User $user): array
    {
        if ($this->hasFullLegalAccess($user)) {
            return PsmAddendum::LEGAL_DOC_KEYS;
        }

        if ($user->hasAnyRole(config('loo.tenant_view.roles', ['tenancy_staff', 'tenant_mgmt']))) {
            $readonlyFields = config('loo.tenant_view.readonly_sections.legalitas', []);

            return array_values(array_intersect(PsmAddendum::LEGAL_DOC_KEYS, $readonlyFields));
        }

        return [];
    }

    /**
     * @return Collection<int, Loo>
     */
    private function relatedLoos(Tenant $tenant): Collection
    {
        return Loo::query()
            ->where(function ($q) use ($tenant) {
                $q->where('tenant_id', $tenant->id);
                if ($tenant->loo_id) {
                    $q->orWhere('id', $tenant->loo_id);
                }
            })
            ->orderByRaw("CASE WHEN status = 'completed' THEN 0 ELSE 1 END")
            ->orderByDesc('completed_at')
            ->orderByDesc('id')
            ->get(['id', 'loo_number', 'status', 'completed_at']);
    }

    /**
     * @param  array<int, string>  $allowedKeys
     * @return array<int, array<string, mixed>>
     */
    private function resolveLegalDocuments(Tenant $tenant, ?Loo $primaryLoo, array $allowedKeys): array
    {
        if ($allowedKeys === []) {
            return [];
        }

        $legalSection = $primaryLoo
            ? ($primaryLoo->sections()->where('section_key', 'legalitas')->where('is_submitted', true)->first()
                ?? $primaryLoo->sections()->where('section_key', 'legalitas')->first())
            : null;
        $secData = $legalSection?->data ?? [];

        $signedLegalAddendums = PsmAddendum::query()
            ->where('status', 'signed')
            ->where('change_type', 'perubahan_badan_hukum')
            ->whereHas('contract', function ($q) use ($tenant) {
                $q->where('tenant_id', $tenant->id);
                if ($tenant->loo_id) {
                    $q->orWhere('loo_id', $tenant->loo_id);
                }
            })
            ->orderByDesc('signed_date')
            ->orderByDesc('sequence_no')
            ->orderByDesc('id')
            ->get();

        $out = [];
        foreach ($allowedKeys as $docKey) {
            $def = PsmAddendum::LEGAL_DOC_DEFINITIONS[$docKey] ?? null;
            if (! $def) {
                continue;
            }

            $resolvedDisk = null;
            $resolvedPath = null;
            $resolvedName = null;
            $source = null;
            $sourceLabel = null;

            foreach ($signedLegalAddendums as $add) {
                $meta = $add->profile_changes['legal_docs'][$docKey] ?? null;
                if (is_array($meta) && ! empty($meta['path'])) {
                    $resolvedDisk = 'local';
                    $resolvedPath = (string) $meta['path'];
                    $resolvedName = $meta['original_name'] ?? basename($resolvedPath);
                    $source = 'addendum';
                    $sourceLabel = "Adendum {$add->roman_sequence}";
                    break;
                }
            }

            if (! $resolvedPath && is_string($secData[$docKey] ?? null) && $secData[$docKey] !== '') {
                $resolvedDisk = 'public';
                $resolvedPath = (string) $secData[$docKey];
                $resolvedName = basename($resolvedPath);
                $source = 'loo';
                $sourceLabel = $primaryLoo?->loo_number ?? 'LOO';
            }

            $tenantCol = $def['tenant_column'];
            if (! $resolvedPath && is_string($tenant->{$tenantCol} ?? null) && $tenant->{$tenantCol} !== '') {
                $candidate = (string) $tenant->{$tenantCol};
                $resolvedDisk = Storage::disk('local')->exists($candidate)
                    ? 'local'
                    : (Storage::disk('public')->exists($candidate)
                        ? 'public'
                        : (Str::startsWith($candidate, 'psm/') ? 'local' : 'public'));
                $resolvedPath = $candidate;
                $resolvedName = basename($candidate);
                $source = 'tenant';
                $sourceLabel = 'Arsip Tenant';
            }

            $date = null;
            if (! empty($def['tenant_date_column']) || ! empty($def['date_key'])) {
                $tenantDateCol = $def['tenant_date_column'] ?? null;
                $secDateKey = $def['date_key'] ?? null;
                $tenantDateVal = $tenantDateCol ? $tenant->{$tenantDateCol} : null;
                $date = ($tenantDateVal instanceof \Carbon\CarbonInterface ? $tenantDateVal->toDateString() : ($tenantDateVal ?: null))
                    ?? ($secDateKey ? ($secData[$secDateKey] ?? null) : null);
            }

            $hasFile = is_string($resolvedPath) && $resolvedPath !== '';
            $url = $hasFile ? "/tenant-profiles/{$tenant->id}/legal-docs/{$docKey}" : null;

            $out[] = [
                'key' => $docKey,
                'label' => $def['label'],
                'has_file' => $hasFile,
                'filename' => $resolvedName,
                'date' => $date,
                'source' => $source,
                'source_label' => $sourceLabel,
                'is_pdf' => $hasFile && str_ends_with(strtolower($resolvedPath), '.pdf'),
                'url' => $url,
                'download_url' => $url ? $url.'?download=1' : null,
                '_disk' => $resolvedDisk,
                '_path' => $resolvedPath,
            ];
        }

        return $out;
    }

    private function authorizeView(Tenant $tenant, Request $request): void
    {
        $user = $request->user();
        abort_unless($tenant->branch_id === $user->branch_id || $user->canViewAllBranches(), 403);

        $allowed = Tenant::query();
        $this->tenantScope->applyView($allowed, $user);
        abort_unless($allowed->where('tenants.id', $tenant->id)->exists(), 403);
    }
}

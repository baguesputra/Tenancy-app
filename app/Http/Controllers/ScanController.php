<?php

namespace App\Http\Controllers;

use App\Models\Inspection;
use App\Models\PermitRequest;
use App\Models\ScannableCode;
use App\Models\Unit;
use App\Models\UnitGroup;
use App\Services\InspectionFindingService;
use App\Services\InspectionService;
use App\Services\InspectionSessionService;
use App\Services\PermitScanWindowService;
use Illuminate\Http\Request;
use Inertia\Inertia;

class ScanController extends Controller
{
    public function __invoke(
        Request $request,
        string $token,
        InspectionSessionService $sessions,
        InspectionService $inspections,
        PermitScanWindowService $scanWindow,
        InspectionFindingService $findingService,
    ) {
        $scannable = ScannableCode::with('scannable')
            ->where('token', $token)
            ->firstOrFail();

        $model = $scannable->scannable;
        if (! $model) {
            abort(404, 'Scannable target not found');
        }

        $webUser = $request->user('web');

        return match (get_class($model)) {
            // Dokumen publik: bisa dibuka siapa pun pemegang QR, tanpa login.
            PermitRequest::class => $this->handlePermit($model, $scanWindow),
            Inspection::class => $this->handleInspection($model, $token, $findingService),
            Unit::class => $this->handleUnit($model, $token, $webUser, $request, $sessions, $inspections),
            UnitGroup::class => $this->handleUnitGroup($model, $token, $webUser, $request, $sessions, $inspections),
            default => abort(400, 'Unsupported scannable type'),
        };
    }

    private function handlePermit(PermitRequest $permit, PermitScanWindowService $scanWindow)
    {
        if ($permit->is_expired || $permit->status === 'expired') {
            $label = $permit->expires_at?->translatedFormat('d M Y, H:i').' WITA';

            return Inertia::render('Scan/Expired', [
                'permit_number' => $permit->permit_number,
                'store_name' => $permit->store_name_snapshot,
                'expires_label' => $label,
            ])->toResponse(request())->setStatusCode(410);
        }

        if ($permit->isScanWindowLimited() && ! $scanWindow->isOpen()) {
            return Inertia::render('Scan/Closed', [
                'permit_number' => $permit->permit_number,
                'store_name' => $permit->store_name_snapshot,
                'next_open_label' => $scanWindow->nextOpenAt()?->translatedFormat('d M Y, H:i').' WITA',
                'summary' => $scanWindow->summary(),
            ])->toResponse(request())->setStatusCode(403);
        }

        $permit->load(['approvals' => fn ($q) => $q->orderBy('order')]);

        $activityLabels = collect($permit->activity_types ?? [])
            ->map(fn ($v) => self::ACTIVITY_LABELS[$v] ?? $v)
            ->values();

        return Inertia::render('Scan/PermitStatus', [
            'permit' => [
                'permit_number' => $permit->permit_number,
                'store_name' => $permit->store_name_snapshot,
                'status' => $permit->status,
                'status_label' => self::STATUS_LABELS[$permit->status] ?? $permit->status,
                'job_type' => $permit->job_type,
                'activity_labels' => $activityLabels,
                'request_date' => $permit->request_date?->toDateString(),
                'work_start_date' => $permit->work_start_date?->toDateString(),
                'work_end_date' => $permit->work_end_date?->toDateString(),
                'work_start_time' => $permit->work_start_time?->format('H:i'),
                'work_end_time' => $permit->work_end_time?->format('H:i'),
                'location' => trim(collect([$permit->floor_snapshot, $permit->block_snapshot, $permit->unit_number_snapshot])->filter()->implode(' / ')) ?: null,
                'pic_name' => $permit->pic_name,
                'is_goods_permit' => $permit->is_goods_permit,
                'expires_label' => $permit->expires_at?->translatedFormat('d M Y, H:i').' WITA',
                'approvals' => $permit->approvals->map(fn ($a) => [
                    'label' => $a->label,
                    'status' => $a->status,
                ])->values(),
            ],
        ]);
    }

    private function handleInspection(Inspection $inspection, string $token, InspectionFindingService $findingService)
    {
        $inspection->load(['tenant:id,name', 'tenant.activeTenancy.unit:id,unit_code,floor,block,unit_number', 'session', 'answers.photos', 'extraPhotos', 'findings']);

        // Hasil sidak hanya boleh dilihat publik setelah selesai.
        $done = $inspection->status === 'completed'
            || ($inspection->session && $inspection->session->status === 'completed');
        abort_unless($done, 404);

        $answersByItemId = $inspection->answers->keyBy('checklist_item_id');

        $snapshot = $inspection->checklist_snapshot;
        $answered = 0;
        $total = 0;
        $checklistPhotoCount = 0;
        foreach ($snapshot['sections'] as &$section) {
            foreach ($section['items'] as &$item) {
                $total++;
                $existingAnswer = $answersByItemId->get($item['id']);
                if ($existingAnswer?->value) {
                    $answered++;
                }
                if ($existingAnswer) {
                    $checklistPhotoCount += $existingAnswer->photos->count();
                }
                $item['answer'] = $existingAnswer ? [
                    'value' => $existingAnswer->value,
                    'note' => $existingAnswer->note,
                    'photos' => $existingAnswer->photos->map(fn ($p) => [
                        'id' => $p->id,
                        'url' => $p->url(),
                        'download_url' => route('scan.inspections.photos.answer.download', [
                            'token' => $token,
                            'photo' => $p->id,
                        ], false),
                    ]),
                ] : null;
            }
        }

        $extraPhotos = $inspection->extraPhotos->map(fn ($p) => [
            'id' => $p->id,
            'url' => $p->url(),
            'description' => $p->description,
            'download_url' => route('scan.inspections.photos.extra.download', [
                'token' => $token,
                'photo' => $p->id,
            ], false),
        ])->values();

        $capaPhotoCount = 0;
        $findings = $inspection->findings
            ->map(function ($f) use ($findingService, $token, &$capaPhotoCount) {
                $data = $findingService->serialize($f, 1, true);
                if (is_string($f->resolution_photo_path) && $f->resolution_photo_path !== '') {
                    $capaPhotoCount++;
                    $data['resolution_photo_download_url'] = route('scan.inspections.photos.finding.download', [
                        'token' => $token,
                        'finding' => $f->id,
                    ], false);
                } else {
                    $data['resolution_photo_download_url'] = null;
                }

                return $data;
            })
            ->values();

        $totalPhotosCount = $checklistPhotoCount + $extraPhotos->count() + $capaPhotoCount;

        return Inertia::render('Scan/InspectionStatus', [
            'token' => $token,
            'inspection' => [
                'id' => $inspection->id,
                'store_name' => $inspection->tenant?->name ?? '—',
                'template_name' => $snapshot['template_name'] ?? '—',
                'status' => $inspection->status,
                'session_status' => $inspection->session->status,
                'session_started_at' => $inspection->session->started_at?->toDateTimeString(),
                'location' => ($unit = $inspection->tenant?->activeTenancy?->unit)
                    ? trim(collect([
                        $unit->floor ? "Lantai {$unit->floor}" : null,
                        $unit->block ? "Blok {$unit->block}" : null,
                        $unit->unit_number ? "No. {$unit->unit_number}" : null,
                    ])->filter()->implode(' · ')) ?: null
                    : null,
            ],
            'checklistSnapshot' => $snapshot,
            'extraPhotos' => $extraPhotos,
            'findings' => $findings,
            'photosDownloadUrl' => $totalPhotosCount > 0
                ? route('scan.inspections.photos.download', ['token' => $token], false)
                : null,
            'totalPhotosCount' => $totalPhotosCount,
            'progress' => ['answered' => $answered, 'total' => $total],
        ]);
    }

    private function handleUnit(
        Unit $unit,
        string $token,
        $webUser,
        Request $request,
        InspectionSessionService $sessions,
        InspectionService $inspections,
    ) {
        // QR unit hanya untuk operasional staff — guest diarahkan ke login staff.
        if (! $webUser) {
            $request->session()->put('scan_redirect_token', $token);

            return redirect()->route('login');
        }

        if ($webUser->can('sidak.manage')) {
            abort_unless(
                (int) $unit->branch_id === (int) $webUser->branch_id || $webUser->canViewAllBranches(),
                403,
                'Unit ini bukan milik cabang Anda.'
            );

            $unit->loadMissing(['activeTenancy.tenant', 'group.activeTenancy.tenant']);
            $tenancy = $unit->activeTenancy
                ?? $unit->group->first(fn (UnitGroup $g): bool => $g->activeTenancy !== null)?->activeTenancy;
            abort_unless($tenancy && $tenancy->tenant, 404, 'Unit kosong, tidak ada tenant aktif.');

            return $this->startInspection($tenancy->tenant, $webUser, $sessions, $inspections);
        }

        return $this->redirectAfterScan($webUser);
    }

    /**
     * QR area gabungan: kontrak menempel di unit primary grup, jadi konteks
     * tenant diambil dari tenancy grup.
     */
    private function handleUnitGroup(
        UnitGroup $group,
        string $token,
        $webUser,
        Request $request,
        InspectionSessionService $sessions,
        InspectionService $inspections,
    ) {
        if (! $webUser) {
            $request->session()->put('scan_redirect_token', $token);

            return redirect()->route('login');
        }

        if ($webUser->can('sidak.manage')) {
            abort_unless(
                (int) $group->branch_id === (int) $webUser->branch_id || $webUser->canViewAllBranches(),
                403,
                'Area gabungan ini bukan milik cabang Anda.'
            );

            $group->loadMissing('activeTenancy.tenant');
            $tenancy = $group->activeTenancy;

            if (! $tenancy || ! $tenancy->tenant) {
                return back()->withErrors(['token' => 'Area gabungan belum ditempati tenant aktif.']);
            }

            return $this->startInspection($tenancy->tenant, $webUser, $sessions, $inspections);
        }

        return $this->redirectAfterScan($webUser);
    }

    private function startInspection($tenant, $webUser, InspectionSessionService $sessions, InspectionService $inspections)
    {
        $ongoing = $inspections->findOngoingInspectionInBranch((int) $webUser->branch_id, $tenant);
        if ($ongoing) {
            return redirect()->route('inspections.show', $ongoing->id);
        }

        $session = $sessions->getOrCreateActiveSession($webUser);
        $inspection = $inspections->addInspection($session, $tenant, null, $webUser, 'qr');

        return redirect()->route('inspections.show', $inspection->id);
    }

    private function redirectAfterScan($webUser)
    {
        return $webUser->can('units.view')
            ? redirect()->route('units.index')
            : redirect()->route('dashboard');
    }

    private const ACTIVITY_LABELS = [
        'kerja' => 'Kerja',
        'lembur' => 'Lembur',
        'masuk_barang' => 'Masuk Barang',
        'keluar_barang' => 'Keluar Barang',
        'masuk_alat' => 'Masuk Alat Kerja/Properti',
        'keluar_alat' => 'Keluar Alat Kerja/Properti',
        'fit_out' => 'Fit Out',
        'pull_out' => 'Pull Out',
        'renovasi' => 'Renovasi',
        'pameran' => 'Pameran / Open Counter',
    ];

    private const STATUS_LABELS = [
        'pending' => 'Menunggu Persetujuan',
        'completed' => 'Selesai',
        'approved' => 'Disetujui',
        'rejected' => 'Ditolak',
        'cancelled' => 'Dibatalkan',
        'expired' => 'Kedaluwarsa',
        'closed' => 'Ditutup',
    ];
}

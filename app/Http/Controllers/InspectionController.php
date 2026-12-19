<?php

namespace App\Http\Controllers;

use App\Models\ChecklistItem;
use App\Models\Inspection;
use App\Models\InspectionExtraPhoto;
use App\Models\InspectionPhoto;
use App\Models\ScannableCode;
use App\Services\InspectionFindingService;
use App\Services\InspectionPhotoDownloadService;
use App\Services\InspectionService;
use App\Services\InspectionWarningLetterService;
use App\Services\QrCodeService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;

class InspectionController extends Controller
{
    public function __construct(
        private InspectionService $inspectionService,
        private InspectionFindingService $findingService,
        private QrCodeService $qrCode,
        private InspectionWarningLetterService $warningLetterService,
        private InspectionPhotoDownloadService $photoDownloader,
    ) {}

    public function show(Inspection $inspection, Request $request)
    {
        $this->authorizeAccess($inspection, $request);

        $inspection->load([
            'tenant.productCategory',
            'tenant.branch',
            'tenant.activeTenancy.unit:id,unit_code,floor,block,unit_number',
            'tenant.activeTenancy.unitGroup.units:id,unit_code,floor,block,unit_number',
            'inspector:id,name,photo_url',
            'completedBy:id,name',
            'session.branch',
            'session.user:id,name,photo_url',
            'session.completedBy:id,name',
            'session.participants.user:id,photo_url',
            'answers.photos', 'extraPhotos',
            'findings.verifier:id,name',
            'warningLetters',
        ]);

        // Gabungkan snapshot checklist dengan jawaban yang sudah ada,
        // supaya frontend tinggal render tanpa perlu query terpisah
        $answersByItemId = $inspection->answers->keyBy('checklist_item_id');

        $snapshot = $inspection->checklist_snapshot;
        foreach ($snapshot['sections'] as &$section) {
            foreach ($section['items'] as &$item) {
                $existingAnswer = $answersByItemId->get($item['id']);
                $item['answer'] = $existingAnswer ? [
                    'id' => $existingAnswer->id,
                    'value' => $existingAnswer->value,
                    'note' => $existingAnswer->note,
                    'photos' => $existingAnswer->photos->map(fn ($p) => [
                        'id' => $p->id,
                        'url' => $p->url(),
                        'download_url' => route('inspections.photos.answer.download', $p->id, false),
                    ]),
                ] : null;
            }
        }

        $unit = $inspection->tenant->activeTenancy?->unit;
        $repeatCounts = $this->findingService->repeatCountsForTenant(
            $inspection->tenant_id,
            $inspection->findings->pluck('checklist_item_id')->all()
        );
        $findings = $inspection->findings->map(fn ($f) => $this->findingService->serialize(
            $f,
            $repeatCounts[$f->checklist_item_id] ?? 1
        ))->values();

        $isCompleted = $inspection->status === 'completed'
            || ($inspection->session && $inspection->session->status === 'completed');

        $allWarningLetters = $inspection->warningLetters;
        $level1Letter = $allWarningLetters->firstWhere('warning_level', 1);
        $level2Letter = $allWarningLetters->firstWhere('warning_level', 2);
        $hasLevel2 = $level2Letter !== null;

        $serializedLetters = $allWarningLetters->map(fn ($l) => $this->warningLetterService->serialize(
            $l,
            $l->warning_level === 1 && $hasLevel2
        ))->values();
        $latestLetterPayload = $serializedLetters->last() ?: null;

        return Inertia::render('Inspections/Show', [
            'inspection' => [
                'id' => $inspection->id,
                'status' => $inspection->status,
                'completed_at' => $inspection->completed_at,
                'notes' => $inspection->notes,
                'other_notes' => $inspection->other_notes,
                'tenant' => $inspection->tenant,
                'session_id' => $inspection->inspection_session_id,
                'session_status' => $inspection->session->status,
            ],
            // Kop formulir ala form sidak Excel (read-only).
            'formHeader' => [
                'inspected_at' => $inspection->session->started_at?->toISOString(),
                'location' => $unit ? trim(collect([
                    $unit->floor ? "Lantai {$unit->floor}" : null,
                    $unit->block ? "Blok {$unit->block}" : null,
                    $unit->unit_number ? "No. {$unit->unit_number}" : null,
                ])->filter()->implode(' · ')) ?: null : null,
                'tenant_pic' => [
                    'name' => $inspection->tenant->pic_name,
                    'position' => $inspection->tenant->pic_position,
                    'phone' => $inspection->tenant->pic_phone,
                ],
                'officers' => $inspection->session->participants->map(fn ($p) => [
                    'name' => $p->name_snapshot,
                    'department' => $p->department_name_snapshot,
                    'photo_url' => $p->user?->photo_url,
                ])->values(),
                'inspector' => $inspection->inspector_name ?? $inspection->session->creator_name,
                'inspector_photo_url' => $inspection->inspector?->photo_url ?? $inspection->session->user?->photo_url,
                'added_via' => $inspection->added_via,
                'completed_by' => $inspection->completed_by_name,
                'session_creator' => $inspection->session->creator_name,
                'session_creator_photo_url' => $inspection->session->user?->photo_url,
                'session_completed_by' => $inspection->session->completed_by_name,
            ],
            'checklistSnapshot' => $snapshot,
            'findings' => $findings,
            'warningLetters' => $serializedLetters,
            'warningLetter' => $latestLetterPayload,
            'warningLetterDraft' => $isCompleted
                ? $this->warningLetterService->buildDraft($inspection)
                : null,
            'warningLetterEscalationDraft' => ($isCompleted && $level1Letter && ! $level2Letter)
                ? $this->warningLetterService->buildEscalationDraft($inspection, $level1Letter)
                : null,
            'warningLetterPhotos' => $isCompleted
                ? $this->warningLetterService->availablePhotos($inspection)
                : [],
            'share' => $this->publicShare($inspection),
            'extraPhotos' => $inspection->extraPhotos->map(fn ($p) => [
                'id' => $p->id,
                'url' => $p->url(),
                'description' => $p->description,
                'download_url' => route('inspections.photos.extra.download', $p->id, false),
            ]),
        ]);
    }

    /**
     * QR + link publik hasil sidak untuk dibagikan ke tenant.
     * Hanya aktif setelah sidak/sesi selesai (halaman publik 404 sebelumnya).
     */
    private function publicShare(Inspection $inspection): ?array
    {
        $done = $inspection->status === 'completed'
            || ($inspection->session && $inspection->session->status === 'completed');

        if (! $done) {
            return null;
        }

        if (! $inspection->scannableCode) {
            $inspection->setRelation('scannableCode', ScannableCode::create([
                'token' => (string) Str::uuid(),
                'scannable_type' => Inspection::class,
                'scannable_id' => $inspection->id,
            ]));
        }

        $inspection->loadMissing('tenant');
        $url = $inspection->scanUrl;

        return [
            'url' => $url,
            'qr' => $this->qrCode->forTenant($url, $inspection->tenant, 400),
        ];
    }

    public function updateNotes(Inspection $inspection, Request $request)
    {
        $this->authorizeAccess($inspection, $request);
        abort_unless($inspection->session->status === 'in_progress', 422, 'Sesi ini sudah ditandai selesai dan tidak bisa diubah lagi.');

        $validated = $request->validate([
            'notes' => 'nullable|string|max:5000',
            'other_notes' => 'nullable|string|max:5000',
        ]);

        $inspection->update($validated);

        return back()->with('success', 'Catatan tersimpan.');
    }

    public function saveAnswer(Inspection $inspection, Request $request)
    {
        $this->authorizeAccess($inspection, $request);

        $validated = $request->validate([
            'checklist_item_id' => 'required|exists:checklist_items,id',
            'value' => 'nullable|string|max:255',
            'note' => 'nullable|string|max:1000',
            'photo' => 'nullable|image|max:5120', // maksimal 5MB
        ]);

        $item = ChecklistItem::findOrFail($validated['checklist_item_id']);
        $snapshotIds = collect($inspection->checklist_snapshot['sections'] ?? [])
            ->flatMap(fn ($s) => $s['items'] ?? [])->pluck('id')->map(fn ($v) => (string) $v)->all();
        abort_unless(in_array((string) $item->id, $snapshotIds, true), 422, 'Item bukan bagian dari checklist inspeksi ini.');

        $currentAnswer = $inspection->answers()->where('checklist_item_id', $item->id)->first();
        $answer = $this->inspectionService->saveAnswer(
            $inspection,
            $item,
            array_key_exists('value', $validated) ? $validated['value'] : $currentAnswer?->value,
            array_key_exists('note', $validated) ? $validated['note'] : $currentAnswer?->note,
            $request->file('photo'),
        );

        $answer->load('photos');

        $payload = [
            'checklist_item_id' => $item->id,
            'value' => $answer->value,
            'note' => $answer->note,
            'photos' => $answer->photos->map(fn ($p) => [
                'id' => $p->id,
                'url' => $p->url(),
                'download_url' => route('inspections.photos.answer.download', $p->id, false),
            ]),
        ];

        if ($request->wantsJson()) {
            return response()->json(['answer' => $payload]);
        }

        return back()->with('answer', $payload);
    }

    public function destroyAnswerPhoto(InspectionPhoto $photo, Request $request)
    {
        $inspection = $photo->answer->inspection;
        $this->authorizeAccess($inspection, $request);
        abort_unless($inspection->session->status === 'in_progress', 422, 'Sesi ini sudah ditandai selesai dan tidak bisa diubah lagi.');

        Storage::disk('public')->delete($photo->path);
        $photo->delete();

        if ($request->wantsJson()) {
            return response()->json(['deleted' => true]);
        }

        return back()->with('success', 'Foto dihapus.');
    }

    public function complete(Inspection $inspection, Request $request)
    {
        $this->authorizeAccess($inspection, $request);

        $this->inspectionService->markCompleted($inspection, $request->user());

        return redirect()->route('sessions.show', $inspection->inspection_session_id)
            ->with('success', 'Checklist tenant ini selesai disimpan.');
    }

    /**
     * Foto tambahan di luar checklist (section Lain-lain): tanpa batas, tiap foto ada keterangan.
     */
    public function storeExtraPhoto(Inspection $inspection, Request $request)
    {
        $this->authorizeAccess($inspection, $request);
        abort_unless($inspection->session->status === 'in_progress', 422, 'Sesi ini sudah ditandai selesai dan tidak bisa diubah lagi.');

        $validated = $request->validate([
            'photo' => 'required|image|max:5120', // maksimal 5MB
            'description' => 'nullable|string|max:255',
        ]);

        $photo = $inspection->extraPhotos()->create([
            'path' => $request->file('photo')->store('inspection-photos', 'public'),
            'description' => $validated['description'] ?? null,
            'uploaded_at' => now(),
        ]);

        $payload = [
            'id' => $photo->id,
            'url' => $photo->url(),
            'description' => $photo->description,
            'download_url' => route('inspections.photos.extra.download', $photo->id, false),
        ];

        if ($request->wantsJson()) {
            return response()->json(['photo' => $payload]);
        }

        return back()->with('success', 'Foto lain-lain tersimpan.');
    }

    public function destroyExtraPhoto(InspectionExtraPhoto $photo, Request $request)
    {
        $inspection = $photo->inspection;
        $this->authorizeAccess($inspection, $request);
        abort_unless($inspection->session->status === 'in_progress', 422, 'Sesi ini sudah ditandai selesai dan tidak bisa diubah lagi.');

        Storage::disk('public')->delete($photo->path);
        $photo->delete();

        if ($request->wantsJson()) {
            return response()->json(['deleted' => true]);
        }

        return back()->with('success', 'Foto dihapus.');
    }

    public function downloadAllPhotos(Inspection $inspection, Request $request)
    {
        $this->authorizeAccess($inspection, $request);

        return $this->photoDownloader->downloadInspectionZip($inspection);
    }

    public function downloadAnswerPhoto(InspectionPhoto $photo, Request $request)
    {
        $photo->loadMissing('answer.inspection');
        $this->authorizeAccess($photo->answer->inspection, $request);

        return $this->photoDownloader->downloadAnswerPhoto($photo);
    }

    public function downloadExtraPhoto(InspectionExtraPhoto $photo, Request $request)
    {
        $photo->loadMissing('inspection');
        $this->authorizeAccess($photo->inspection, $request);

        return $this->photoDownloader->downloadExtraPhoto($photo);
    }

    private function authorizeAccess(Inspection $inspection, Request $request): void
    {
        $user = $request->user();
        $inspection->loadMissing('session');
        $isOwner = $inspection->session->user_id === $user->id;
        $isSameBranch = $user->branch_id && (int) $inspection->session->branch_id === (int) $user->branch_id;
        abort_unless($isOwner || $isSameBranch || $user->canViewAllBranches(), 403);
    }
}
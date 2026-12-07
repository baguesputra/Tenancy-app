<?php

namespace App\Services;

use App\Models\ChecklistItem;
use App\Models\ChecklistTemplate;
use App\Models\Inspection;
use App\Models\InspectionAnswer;
use App\Models\InspectionPhoto;
use App\Models\InspectionSession;
use App\Models\PermitRequest;
use App\Models\ScannableCode;
use App\Models\Tenant;
use App\Models\Unit;
use App\Models\UnitGroup;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class InspectionService
{
    /**
     * Ekstrak token QR dari string mentah maupun URL `/scan/{token}` agar kompatibel
     * dengan isi stiker QR (`route('scan.resolve', $token)`).
     */
    public function extractScanToken(string $raw): string
    {
        $text = trim($raw);
        if ($text === '') {
            return '';
        }

        $path = parse_url($text, PHP_URL_PATH);
        if (is_string($path) && $path !== '') {
            $parts = array_values(array_filter(explode('/', $path), fn (string $p): bool => $p !== ''));
            $scanKeys = array_keys($parts, 'scan', true);
            if ($scanKeys !== []) {
                $lastIdx = end($scanKeys);
                if (isset($parts[$lastIdx + 1])) {
                    return trim($parts[$lastIdx + 1]);
                }
            }
        }

        if (preg_match('#scan/([A-Za-z0-9_-]+)#', $text, $matches)) {
            return $matches[1];
        }

        return $text;
    }

    /**
     * Resolusi tenant aktif dari token QR unit atau area gabungan (`UnitGroup`).
     * Unit anggota grup non-primary ikut mewarisi kontrak aktif dari grupnya.
     */
    public function resolveTenantFromScanToken(string $rawToken): Tenant
    {
        $token = $this->extractScanToken($rawToken);
        $scannable = $token !== ''
            ? ScannableCode::with('scannable')->where('token', $token)->first()
            : null;

        $model = $scannable?->scannable;

        if ($model instanceof Unit) {
            $model->loadMissing(['activeTenancy.tenant', 'group.activeTenancy.tenant']);
            $tenancy = $model->activeTenancy
                ?? $model->group->first(fn (UnitGroup $g): bool => $g->activeTenancy !== null)?->activeTenancy;

            if (! $tenancy || ! $tenancy->tenant) {
                throw ValidationException::withMessages([
                    'token' => "Unit {$model->unit_code} kosong, tidak ada tenant aktif.",
                ]);
            }

            return $tenancy->tenant;
        }

        if ($model instanceof UnitGroup) {
            $model->loadMissing('activeTenancy.tenant');
            $tenancy = $model->activeTenancy;

            if (! $tenancy || ! $tenancy->tenant) {
                throw ValidationException::withMessages([
                    'token' => "Area gabungan {$model->name} kosong, tidak ada tenant aktif.",
                ]);
            }

            return $tenancy->tenant;
        }

        if ($model instanceof PermitRequest) {
            throw ValidationException::withMessages([
                'token' => 'Ini adalah QR Surat Izin, bukan QR unit untuk sidak.',
            ]);
        }

        if ($model instanceof Inspection) {
            throw ValidationException::withMessages([
                'token' => 'Ini adalah QR Hasil Sidak, bukan QR unit untuk memulai sidak.',
            ]);
        }

        throw ValidationException::withMessages([
            'token' => 'QR tidak dikenal. Pastikan QR unit yang dipindai.',
        ]);
    }

    public function findOngoingInspectionInBranch(int $branchId, Tenant $tenant, ?string $excludeSessionId = null): ?Inspection
    {
        return Inspection::with(['session.user:id,name', 'inspector:id,name'])
            ->where('tenant_id', $tenant->id)
            ->when($excludeSessionId, fn ($q) => $q->where('inspection_session_id', '!=', $excludeSessionId))
            ->whereHas('session', fn ($q) => $q->where('branch_id', $branchId)->where('status', 'in_progress'))
            ->latest()
            ->first();
    }

    public function findOngoingInspection(User $user, Tenant $tenant): ?Inspection
    {
        return Inspection::where('tenant_id', $tenant->id)
            ->whereHas('session', fn ($q) => $q->where('user_id', $user->id)->where('status', 'in_progress'))
            ->latest()
            ->first();
    }

    public function findOtherOngoingInspection(User $user, Tenant $tenant): ?Inspection
    {
        return Inspection::with(['session.user:id,name', 'inspector:id,name'])
            ->where('tenant_id', $tenant->id)
            ->whereHas('session', fn ($q) => $q->where('user_id', '!=', $user->id)
                ->where('branch_id', $user->branch_id)
                ->where('status', 'in_progress'))
            ->latest()
            ->first();
    }

    public function addInspection(
        InspectionSession $session,
        Tenant $tenant,
        ?string $uuid = null,
        ?User $actor = null,
        ?string $addedVia = null,
    ): Inspection {
        $this->ensureSessionIsEditable($session);

        if ($tenant->branch_id !== $session->branch_id) {
            throw ValidationException::withMessages([
                'tenant_id' => 'Tenant tidak berada di cabang yang sama dengan sesi ini.',
            ]);
        }

        if (! $uuid) {
            $existing = Inspection::where('inspection_session_id', $session->id)
                ->where('tenant_id', $tenant->id)
                ->first();

            if ($existing) {
                return $existing;
            }
        }

        $tenant->loadMissing(['productCategory:id,name', 'activeTenancy.unit:id,floor']);

        $template = ChecklistTemplate::with('sections.items')->whereHas('productCategories', fn ($q) => $q->where('product_categories.id', $tenant->product_category_id)
        )->where('is_active', true)->first();

        if (! $template) {
            throw ValidationException::withMessages([
                'tenant_id' => 'Tidak ada checklist template aktif untuk jenis bisnis tenant ini.',
            ]);
        }

        $id = $uuid ?? (string) Str::uuid();
        $session->loadMissing('user:id,name');
        $inspectorId = $actor?->id ?? $session->user_id;
        $inspectorSnapshot = $actor?->name ?? $session->creator_name_snapshot ?? $session->user?->name;

        return DB::transaction(function () use ($id, $session, $tenant, $template, $inspectorId, $inspectorSnapshot, $addedVia) {
            $existing = Inspection::where('inspection_session_id', $session->id)
                ->where('tenant_id', $tenant->id)
                ->lockForUpdate()
                ->first();

            if ($existing) {
                return $existing;
            }

            return Inspection::updateOrCreate(
                ['id' => $id],
                [
                    'inspection_session_id' => $session->id,
                    'tenant_id' => $tenant->id,
                    'inspected_by' => $inspectorId,
                    'inspector_name_snapshot' => $inspectorSnapshot,
                    'added_via' => $addedVia,
                    'checklist_template_id' => $template->id,
                    'checklist_snapshot' => $template->toSnapshotArray($tenant),
                    'status' => 'draft',
                ]
            );
        });
    }

    public function saveAnswer(
        Inspection $inspection,
        ChecklistItem $item,
        ?string $value,
        ?string $note = null,
        ?UploadedFile $photo = null,
        ?string $answerUuid = null
    ): InspectionAnswer {
        $this->ensureSessionIsEditable($inspection->session);

        // ponytail: id jawaban stabil — UUID kiriman hanya dipakai saat create,
        // update tak boleh sentuh PK karena foto FK ke id ini (1451)
        $answer = InspectionAnswer::firstOrNew([
            'inspection_id' => $inspection->id,
            'checklist_item_id' => $item->id,
        ]);
        if (! $answer->exists) {
            $answer->id = $answerUuid ?? (string) Str::uuid();
        }
        $answer->value = $value;
        $answer->note = $note;
        $answer->save();

        if ($photo) {
            $this->attachPhoto($answer, $photo);
        }

        return $answer;
    }

    public function clearPhotos(InspectionAnswer $answer): void
    {
        foreach ($answer->photos as $photo) {
            Storage::disk('public')->delete($photo->path);
            $photo->delete();
        }
    }

    public function attachPhoto(InspectionAnswer $answer, UploadedFile $photo): InspectionPhoto
    {
        $this->ensureSessionIsEditable($answer->inspection->session);

        if ($answer->photos()->count() >= 3) {
            throw ValidationException::withMessages(['photo' => 'Maksimal 3 foto per jawaban checklist.']);
        }

        $path = $photo->store('inspection-photos', 'public');

        return InspectionPhoto::create([
            'inspection_answer_id' => $answer->id,
            'path' => $path,
            'uploaded_at' => now(),
        ]);
    }

    public function markCompleted(Inspection $inspection, ?User $actor = null): Inspection
    {
        $this->ensureSessionIsEditable($inspection->session);

        $inspection->load('answers.checklistItem', 'answers.photos');

        $isFlagged = $inspection->answers->contains(function (InspectionAnswer $answer) {
            $item = $answer->checklistItem;

            return $item->type === 'binary_choice'
                && $item->photo_required_on_negative
                && $answer->value === $item->option_negative
                && $answer->photos->isEmpty();
        });

        // Idempoten: submit ulang tidak menggeser jam selesai maupun penyelesai pertama yang sudah tercatat.
        $inspection->update([
            'status' => 'completed',
            'is_flagged' => $isFlagged,
            'completed_at' => $inspection->completed_at ?? now(),
            'completed_by' => $inspection->completed_by ?? $actor?->id,
            'completed_by_name_snapshot' => $inspection->completed_by_name_snapshot ?? $actor?->name,
        ]);

        app(InspectionFindingService::class)->syncFromInspection($inspection);

        return $inspection;
    }

    /**
     * Guard utama: begitu sesi ditandai selesai, semua inspeksi di dalamnya
     * (apa pun statusnya) tidak boleh diubah lagi.
     */
    private function ensureSessionIsEditable(InspectionSession $session): void
    {
        if ($session->status !== 'in_progress') {
            throw ValidationException::withMessages([
                'session' => 'Sesi ini sudah ditandai selesai dan tidak bisa diubah lagi.',
            ]);
        }
    }

    public function getOrCreateActiveSession(User $user): InspectionSession
    {
        $active = InspectionSession::where('user_id', $user->id)
            ->where('status', 'in_progress')
            ->first();

        if ($active) {
            return $active;
        }

        return $this->startOrSync($user, null);
    }
}

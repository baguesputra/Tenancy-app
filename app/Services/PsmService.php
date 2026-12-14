<?php

namespace App\Services;

use App\Models\Loo;
use App\Models\PsmAddendum;
use App\Models\PsmContract;
use App\Models\Tenancy;
use App\Models\User;
use Carbon\CarbonInterface;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;

class PsmService
{
    public function __construct(
        private LooPreHandoverService $preHandover,
        private LooProgressService $progress,
        private LooStateService $state,
        private PsmNumberService $numbers,
    ) {}

    public function buildPrefillFromLoo(Loo $loo): array
    {
        $loo->loadMissing(['branch', 'tenant.contacts', 'unit', 'sections']);

        $ctx = $this->preHandover->buildContext($loo);
        $legal = $loo->sections->firstWhere('section_key', 'legalitas')?->data ?? [];
        $acct = $loo->sections->firstWhere('section_key', 'biaya_termin')?->data ?? [];
        $mgmt = $loo->sections->firstWhere('section_key', 'manajemen_tenant')?->data ?? [];

        $branchCode = strtoupper((string) ($loo->branch?->code ?? ''));
        $psmDefaults = config("psm.branch_defaults.{$branchCode}", []);
        $baDefaults = config("loo.ba_defaults.{$branchCode}", []);

        $brandName = $ctx['tenant_division']['brand_name'] ?: ($loo->tenant?->name ?? $loo->prospective_tenant_name ?? '');
        $unitLabel = $ctx['tenant_division']['formatted_location'] ?: ($loo->unit?->unit_code ?? '');
        $titleParts = array_filter([
            $brandName !== '' ? "PSM {$brandName}" : 'Perjanjian Sewa Menyewa',
            $unitLabel !== '' ? "({$unitLabel})" : null,
        ]);

        return [
            'branch_id' => $loo->branch_id,
            'loo_id' => $loo->id,
            'tenant_id' => $loo->tenant_id,
            'psm_number' => '',
            'title' => implode(' ', $titleParts),
            'status' => 'draft',
            'drafted_at' => now()->timezone('Asia/Makassar')->toDateString(),
            'sent_to_tenant_at' => '',
            'signed_date' => '',
            'effective_start_date' => ! empty($acct['contract_start_date']) ? substr((string) $acct['contract_start_date'], 0, 10) : '',
            'effective_end_date' => ! empty($acct['contract_end_date']) ? substr((string) $acct['contract_end_date'], 0, 10) : '',
            'signing_city' => $psmDefaults['signing_city'] ?? ($baDefaults['handover_city'] ?? ($loo->branch?->name ?? '')),
            'first_party_company' => $psmDefaults['company_name'] ?? ($loo->branch?->name ? "PT Pengelola {$loo->branch->name}" : ''),
            'first_party_name' => $psmDefaults['first_party_name'] ?? ($baDefaults['first_party_name'] ?? ''),
            'first_party_position' => $psmDefaults['first_party_position'] ?? ($baDefaults['first_party_position'] ?? 'Deputy General Manager'),
            'first_party_address' => $psmDefaults['first_party_address'] ?? ($baDefaults['first_party_address'] ?? ''),
            'second_party_entity' => (string) ($legal['entity_name'] ?? $loo->tenant?->legal_entity_name ?? $mgmt['trade_name'] ?? $brandName),
            'second_party_name' => $ctx['legal_division']['resolved_pic_name'] ?: ($loo->tenant?->pic_name ?? ''),
            'second_party_position' => (string) ($loo->tenant?->pic_position ?? 'Direktur / Penanggung Jawab'),
            'second_party_address' => (string) ($loo->tenant?->company_address ?? ''),
            'archive_location' => '',
            'special_clauses' => '',
            'notes' => '',
        ];
    }

    public function createContract(
        array $data,
        User $actor,
        ?UploadedFile $draft = null,
        ?UploadedFile $signed = null,
    ): PsmContract {
        return DB::transaction(function () use ($data, $actor, $draft, $signed) {
            $status = $data['status'] ?? 'draft';
            $psmNumber = trim((string) ($data['psm_number'] ?? ''));
            if ($psmNumber === '') {
                $psmNumber = $this->numbers->nextPsmNumber((int) $data['branch_id']);
            }

            $signedDate = $data['signed_date'] ?? null;
            if ($status === 'signed' && empty($signedDate)) {
                $signedDate = now()->timezone('Asia/Makassar')->toDateString();
            }

            $psm = PsmContract::create([
                'branch_id' => $data['branch_id'],
                'loo_id' => $data['loo_id'] ?? null,
                'tenant_id' => $data['tenant_id'] ?? null,
                'psm_number' => $psmNumber,
                'title' => $data['title'] ?? null,
                'status' => $status,
                'drafted_at' => $data['drafted_at'] ?? now()->timezone('Asia/Makassar')->toDateString(),
                'sent_to_tenant_at' => $data['sent_to_tenant_at'] ?? null,
                'signed_date' => $signedDate,
                'effective_start_date' => $data['effective_start_date'] ?? null,
                'effective_end_date' => $data['effective_end_date'] ?? null,
                'signing_city' => $data['signing_city'] ?? null,
                'first_party_company' => $data['first_party_company'] ?? null,
                'first_party_name' => $data['first_party_name'] ?? null,
                'first_party_position' => $data['first_party_position'] ?? null,
                'first_party_address' => $data['first_party_address'] ?? null,
                'second_party_entity' => $data['second_party_entity'] ?? null,
                'second_party_name' => $data['second_party_name'] ?? null,
                'second_party_position' => $data['second_party_position'] ?? null,
                'second_party_address' => $data['second_party_address'] ?? null,
                'archive_location' => $data['archive_location'] ?? null,
                'special_clauses' => $data['special_clauses'] ?? null,
                'notes' => $data['notes'] ?? null,
                'created_by' => $actor->id,
                'updated_by' => $actor->id,
                'signed_recorded_by' => $status === 'signed' ? $actor->id : null,
            ]);

            $fileUpdates = [];
            if ($draft) {
                $fileUpdates = array_merge($fileUpdates, $this->storePrivateFile($draft, "psm/{$psm->id}/draft", 'draft', $actor));
            }
            if ($signed) {
                $fileUpdates = array_merge($fileUpdates, $this->storePrivateFile($signed, "psm/{$psm->id}/signed", 'signed', $actor));
            }
            if ($fileUpdates !== []) {
                $psm->forceFill($fileUpdates)->save();
            }

            $this->syncTenanciesFromPsm($psm);

            if ($psm->loo_id && ($loo = $psm->loo)) {
                $this->state->log($loo, $actor, 'psm_created', [], [
                    'psm_id' => $psm->id,
                    'psm_number' => $psm->psm_number,
                    'status' => $psm->status,
                ]);
                if ($status === 'signed') {
                    $this->state->log($loo, $actor, 'psm_signed', [], [
                        'psm_id' => $psm->id,
                        'psm_number' => $psm->psm_number,
                        'signed_date' => $psm->signed_date?->toDateString(),
                    ]);
                }
            }

            return $psm->fresh(['addendums', 'loo', 'tenant', 'branch']);
        });
    }

    public function updateContract(
        PsmContract $psm,
        array $data,
        User $actor,
        ?UploadedFile $draft = null,
        ?UploadedFile $signed = null,
        bool $removeDraft = false,
        bool $removeSigned = false,
    ): PsmContract {
        $locked = $psm->isSubstanceLocked();

        if ($locked) {
            $newStatus = $data['status'] ?? $psm->status;
            abort_unless(
                in_array($newStatus, $psm->allowedNextStatuses(), true),
                422,
                'PSM yang sudah ditandatangani tidak dapat dikembalikan ke status pra-TTD atau dibatalkan.'
            );
            abort_if($draft || $removeDraft, 422, 'File draft PSM tidak dapat diubah setelah PSM ditandatangani.');
            abort_if($removeSigned, 422, 'Scan TTD final tidak dapat dihapus setelah PSM ditandatangani.');
            abort_if(
                $signed && ! empty($psm->signed_file_path),
                422,
                'Scan TTD final sudah tersimpan dan terkunci. Gunakan Adendum untuk dokumen perubahan.'
            );
        }

        return DB::transaction(function () use ($psm, $data, $actor, $draft, $signed, $removeDraft, $removeSigned, $locked) {
            $oldStatus = $psm->status;
            $newStatus = $data['status'] ?? $oldStatus;

            if ($locked) {
                $attributes = [
                    'status' => $newStatus,
                    'archive_location' => array_key_exists('archive_location', $data) ? $data['archive_location'] : $psm->archive_location,
                    'notes' => array_key_exists('notes', $data) ? $data['notes'] : $psm->notes,
                    'updated_by' => $actor->id,
                ];

                if ($signed) {
                    $attributes = array_merge($attributes, $this->storePrivateFile($signed, "psm/{$psm->id}/signed", 'signed', $actor));
                }

                $psm->forceFill($attributes)->save();
                $this->syncTenanciesFromPsm($psm);

                if ($psm->loo_id && ($loo = $psm->loo)) {
                    $this->state->log($loo, $actor, 'psm_updated', [
                        'from_status' => $oldStatus,
                        'to_status' => $newStatus,
                    ], [
                        'psm_id' => $psm->id,
                        'psm_number' => $psm->psm_number,
                    ]);
                }

                return $psm->fresh(['addendums', 'loo', 'tenant', 'branch']);
            }

            $psmNumber = trim((string) ($data['psm_number'] ?? $psm->psm_number ?? ''));
            if ($psmNumber === '') {
                $psmNumber = $this->numbers->nextPsmNumber((int) $psm->branch_id);
            }

            $signedDate = array_key_exists('signed_date', $data) ? $data['signed_date'] : $psm->signed_date;
            if ($newStatus === 'signed' && empty($signedDate)) {
                $signedDate = now()->timezone('Asia/Makassar')->toDateString();
            }

            $attributes = [
                'psm_number' => $psmNumber,
                'title' => array_key_exists('title', $data) ? $data['title'] : $psm->title,
                'status' => $newStatus,
                'drafted_at' => array_key_exists('drafted_at', $data) ? $data['drafted_at'] : $psm->drafted_at,
                'sent_to_tenant_at' => array_key_exists('sent_to_tenant_at', $data) ? $data['sent_to_tenant_at'] : $psm->sent_to_tenant_at,
                'signed_date' => $signedDate,
                'effective_start_date' => array_key_exists('effective_start_date', $data) ? $data['effective_start_date'] : $psm->effective_start_date,
                'effective_end_date' => array_key_exists('effective_end_date', $data) ? $data['effective_end_date'] : $psm->effective_end_date,
                'signing_city' => array_key_exists('signing_city', $data) ? $data['signing_city'] : $psm->signing_city,
                'first_party_company' => array_key_exists('first_party_company', $data) ? $data['first_party_company'] : $psm->first_party_company,
                'first_party_name' => array_key_exists('first_party_name', $data) ? $data['first_party_name'] : $psm->first_party_name,
                'first_party_position' => array_key_exists('first_party_position', $data) ? $data['first_party_position'] : $psm->first_party_position,
                'first_party_address' => array_key_exists('first_party_address', $data) ? $data['first_party_address'] : $psm->first_party_address,
                'second_party_entity' => array_key_exists('second_party_entity', $data) ? $data['second_party_entity'] : $psm->second_party_entity,
                'second_party_name' => array_key_exists('second_party_name', $data) ? $data['second_party_name'] : $psm->second_party_name,
                'second_party_position' => array_key_exists('second_party_position', $data) ? $data['second_party_position'] : $psm->second_party_position,
                'second_party_address' => array_key_exists('second_party_address', $data) ? $data['second_party_address'] : $psm->second_party_address,
                'archive_location' => array_key_exists('archive_location', $data) ? $data['archive_location'] : $psm->archive_location,
                'special_clauses' => array_key_exists('special_clauses', $data) ? $data['special_clauses'] : $psm->special_clauses,
                'notes' => array_key_exists('notes', $data) ? $data['notes'] : $psm->notes,
                'updated_by' => $actor->id,
            ];

            if ($newStatus === 'signed' && ($oldStatus !== 'signed' || ! $psm->signed_recorded_by)) {
                $attributes['signed_recorded_by'] = $actor->id;
            } elseif ($newStatus !== 'signed' && $oldStatus === 'signed') {
                $attributes['signed_recorded_by'] = null;
            }

            if ($draft) {
                $this->deletePrivatePath($psm->draft_file_path);
                $attributes = array_merge($attributes, $this->storePrivateFile($draft, "psm/{$psm->id}/draft", 'draft', $actor));
            } elseif ($removeDraft) {
                $this->deletePrivatePath($psm->draft_file_path);
                $attributes = array_merge($attributes, $this->emptyFileMeta('draft'));
            }

            if ($signed) {
                $this->deletePrivatePath($psm->signed_file_path);
                $attributes = array_merge($attributes, $this->storePrivateFile($signed, "psm/{$psm->id}/signed", 'signed', $actor));
            } elseif ($removeSigned) {
                $this->deletePrivatePath($psm->signed_file_path);
                $attributes = array_merge($attributes, $this->emptyFileMeta('signed'));
            }

            $psm->forceFill($attributes)->save();
            $this->syncTenanciesFromPsm($psm);

            if ($psm->loo_id && ($loo = $psm->loo)) {
                $action = ($newStatus === 'signed' && $oldStatus !== 'signed') ? 'psm_signed' : 'psm_updated';
                $this->state->log($loo, $actor, $action, [
                    'from_status' => $oldStatus,
                    'to_status' => $newStatus,
                ], [
                    'psm_id' => $psm->id,
                    'psm_number' => $psm->psm_number,
                ]);
            }

            return $psm->fresh(['addendums', 'loo', 'tenant', 'branch']);
        });
    }

    public function deleteContract(PsmContract $psm, User $actor): void
    {
        abort_unless(
            in_array($psm->status, ['draft', 'cancelled'], true),
            422,
            'Hanya PSM berstatus Draft atau Dibatalkan yang dapat dihapus.'
        );

        abort_if(
            $psm->addendums()->where('status', 'signed')->exists(),
            422,
            'PSM yang memiliki Adendum berstatus Ditandatangani tidak dapat dihapus.'
        );

        DB::transaction(function () use ($psm, $actor) {
            $loo = $psm->loo;
            $psmNumber = $psm->psm_number;
            $psmId = $psm->id;

            Storage::disk('local')->deleteDirectory("psm/{$psmId}");
            $psm->delete();

            if ($loo) {
                $this->state->log($loo, $actor, 'psm_deleted', [], [
                    'psm_id' => $psmId,
                    'psm_number' => $psmNumber,
                ]);
            }
        });
    }

    public function createAddendum(
        PsmContract $psm,
        array $data,
        User $actor,
        ?UploadedFile $draft = null,
        ?UploadedFile $signed = null,
        array $legalDocFiles = [],
        array $removeLegalDocs = [],
    ): PsmAddendum {
        return DB::transaction(function () use ($psm, $data, $actor, $draft, $signed, $legalDocFiles, $removeLegalDocs) {
            // Kunci baris induk agar nomor urut Adendum I, II, III tidak bertabrakan.
            $lockedPsm = PsmContract::whereKey($psm->id)->lockForUpdate()->firstOrFail();
            abort_unless(
                $lockedPsm->canAcceptAddendum(),
                422,
                'Adendum hanya dapat dibuat setelah PSM Induk berstatus Ditandatangani. Untuk perubahan sebelum TTD, perbarui Draft PSM.'
            );
            $openAddendum = $lockedPsm->addendums()
                ->whereIn('status', PsmAddendum::OPEN_STATUSES)
                ->orderBy('sequence_no')
                ->first();
            abort_if(
                $openAddendum !== null,
                422,
                "Masih ada Adendum {$openAddendum?->roman_sequence} ({$openAddendum?->statusLabel()}) yang belum selesai. Tandatangani atau batalkan terlebih dahulu sebelum membuat Adendum baru."
            );
            $sequenceNo = (int) ($lockedPsm->addendums()->max('sequence_no') ?? 0) + 1;

            $status = $data['status'] ?? 'draft';
            $addendumNumber = trim((string) ($data['addendum_number'] ?? ''));
            if ($addendumNumber === '') {
                $addendumNumber = $this->numbers->nextAddendumNumber($lockedPsm, $sequenceNo);
            }

            $signedDate = $data['signed_date'] ?? null;
            if ($status === 'signed' && empty($signedDate)) {
                $signedDate = now()->timezone('Asia/Makassar')->toDateString();
            }

            $addendum = PsmAddendum::create([
                'psm_contract_id' => $lockedPsm->id,
                'sequence_no' => $sequenceNo,
                'addendum_number' => $addendumNumber,
                'change_type' => $data['change_type'] ?? 'perubahan_pasal_lainnya',
                'title' => $data['title'],
                'summary' => $data['summary'],
                'clause_details' => $data['clause_details'] ?? null,
                'status' => $status,
                'effective_date' => $data['effective_date'] ?? null,
                'signed_date' => $signedDate,
                'archive_location' => $data['archive_location'] ?? null,
                'notes' => $data['notes'] ?? null,
                'created_by' => $actor->id,
                'updated_by' => $actor->id,
                'signed_recorded_by' => $status === 'signed' ? $actor->id : null,
            ]);

            $fileUpdates = [];
            $baseDir = "psm/{$lockedPsm->id}/addendums/{$addendum->id}";
            if ($draft) {
                $fileUpdates = array_merge($fileUpdates, $this->storePrivateFile($draft, "{$baseDir}/draft", 'draft', $actor));
            }
            if ($signed) {
                $fileUpdates = array_merge($fileUpdates, $this->storePrivateFile($signed, "{$baseDir}/signed", 'signed', $actor));
            }
            $changePayload = $this->buildChangePayload($addendum, $data);
            if ($changePayload !== null) {
                $fileUpdates['change_payload'] = $changePayload;
            }
            $profileChanges = $this->buildProfileChangesPayload($lockedPsm, $addendum, $data, $legalDocFiles, $removeLegalDocs, $actor, true);
            if ($profileChanges !== null) {
                $fileUpdates['profile_changes'] = $profileChanges;
            }
            if ($fileUpdates !== []) {
                $addendum->forceFill($fileUpdates)->save();
            }

            $this->applySignedAddendumEffects($addendum, $lockedPsm, $actor);

            if ($lockedPsm->loo_id && ($loo = $lockedPsm->loo)) {
                $this->state->log($loo, $actor, 'psm_addendum_created', [], [
                    'psm_id' => $lockedPsm->id,
                    'addendum_id' => $addendum->id,
                    'sequence_roman' => $addendum->roman_sequence,
                    'addendum_number' => $addendum->addendum_number,
                    'title' => $addendum->title,
                ]);
                if ($status === 'signed') {
                    $this->state->log($loo, $actor, 'psm_addendum_signed', [], [
                        'psm_id' => $lockedPsm->id,
                        'addendum_id' => $addendum->id,
                        'sequence_roman' => $addendum->roman_sequence,
                        'addendum_number' => $addendum->addendum_number,
                    ]);
                }
            }

            return $addendum->fresh();
        });
    }

    public function updateAddendum(
        PsmAddendum $addendum,
        array $data,
        User $actor,
        ?UploadedFile $draft = null,
        ?UploadedFile $signed = null,
        bool $removeDraft = false,
        bool $removeSigned = false,
        array $legalDocFiles = [],
        array $removeLegalDocs = [],
    ): PsmAddendum {
        return DB::transaction(function () use ($addendum, $data, $actor, $draft, $signed, $removeDraft, $removeSigned, $legalDocFiles, $removeLegalDocs) {
            $psm = PsmContract::whereKey($addendum->psm_contract_id)->lockForUpdate()->firstOrFail();
            $addendum = PsmAddendum::whereKey($addendum->id)->lockForUpdate()->firstOrFail();
            $oldStatus = $addendum->status;
            $baseDir = "psm/{$psm->id}/addendums/{$addendum->id}";

            if ($addendum->isSubstanceLocked()) {
                $adminAttributes = [
                    'archive_location' => array_key_exists('archive_location', $data) ? $data['archive_location'] : $addendum->archive_location,
                    'notes' => array_key_exists('notes', $data) ? $data['notes'] : $addendum->notes,
                    'updated_by' => $actor->id,
                ];

                if ($signed && empty($addendum->signed_file_path)) {
                    $adminAttributes = array_merge($adminAttributes, $this->storePrivateFile($signed, "{$baseDir}/signed", 'signed', $actor));
                }

                $addendum->forceFill($adminAttributes)->save();

                if ($psm->loo_id && ($loo = $psm->loo)) {
                    $this->state->log($loo, $actor, 'psm_addendum_updated', [
                        'from_status' => $oldStatus,
                        'to_status' => $oldStatus,
                    ], [
                        'psm_id' => $psm->id,
                        'addendum_id' => $addendum->id,
                        'sequence_roman' => $addendum->roman_sequence,
                        'addendum_number' => $addendum->addendum_number,
                    ]);
                }

                return $addendum->fresh();
            }

            $newStatus = $data['status'] ?? $oldStatus;

            if ($oldStatus === 'cancelled' && $newStatus !== 'cancelled') {
                abort_unless(
                    $psm->canAcceptAddendum(),
                    422,
                    'PSM Induk tidak lagi berstatus Ditandatangani sehingga Adendum yang dibatalkan tidak dapat diaktifkan kembali.'
                );
                $otherOpen = $psm->addendums()
                    ->where('id', '!=', $addendum->id)
                    ->whereIn('status', PsmAddendum::OPEN_STATUSES)
                    ->orderBy('sequence_no')
                    ->first();
                abort_if(
                    $otherOpen !== null,
                    422,
                    "Masih ada Adendum {$otherOpen?->roman_sequence} ({$otherOpen?->statusLabel()}) yang belum selesai."
                );
            }

            $addendumNumber = trim((string) ($data['addendum_number'] ?? $addendum->addendum_number ?? ''));
            if ($addendumNumber === '') {
                $addendumNumber = $this->numbers->nextAddendumNumber($psm, (int) $addendum->sequence_no);
            }

            $signedDate = array_key_exists('signed_date', $data) ? $data['signed_date'] : $addendum->signed_date;
            if ($newStatus === 'signed' && empty($signedDate)) {
                $signedDate = now()->timezone('Asia/Makassar')->toDateString();
            }

            $attributes = [
                'addendum_number' => $addendumNumber,
                'change_type' => $data['change_type'] ?? $addendum->change_type,
                'title' => $data['title'] ?? $addendum->title,
                'summary' => $data['summary'] ?? $addendum->summary,
                'clause_details' => array_key_exists('clause_details', $data) ? $data['clause_details'] : $addendum->clause_details,
                'status' => $newStatus,
                'effective_date' => array_key_exists('effective_date', $data) ? $data['effective_date'] : $addendum->effective_date,
                'signed_date' => $signedDate,
                'archive_location' => array_key_exists('archive_location', $data) ? $data['archive_location'] : $addendum->archive_location,
                'notes' => array_key_exists('notes', $data) ? $data['notes'] : $addendum->notes,
                'updated_by' => $actor->id,
            ];

            if ($newStatus === 'signed' && ($oldStatus !== 'signed' || ! $addendum->signed_recorded_by)) {
                $attributes['signed_recorded_by'] = $actor->id;
            } elseif ($newStatus !== 'signed' && $oldStatus === 'signed') {
                $attributes['signed_recorded_by'] = null;
            }

            if ($draft) {
                $this->deletePrivatePath($addendum->draft_file_path);
                $attributes = array_merge($attributes, $this->storePrivateFile($draft, "{$baseDir}/draft", 'draft', $actor));
            } elseif ($removeDraft) {
                $this->deletePrivatePath($addendum->draft_file_path);
                $attributes = array_merge($attributes, $this->emptyFileMeta('draft'));
            }

            if ($signed) {
                $this->deletePrivatePath($addendum->signed_file_path);
                $attributes = array_merge($attributes, $this->storePrivateFile($signed, "{$baseDir}/signed", 'signed', $actor));
            } elseif ($removeSigned) {
                $this->deletePrivatePath($addendum->signed_file_path);
                $attributes = array_merge($attributes, $this->emptyFileMeta('signed'));
            }

            $attributes['change_payload'] = $this->buildChangePayload($addendum, $data);
            $attributes['profile_changes'] = $this->buildProfileChangesPayload(
                $psm,
                $addendum,
                $data,
                $legalDocFiles,
                $removeLegalDocs,
                $actor,
                $oldStatus !== 'signed'
            );

            $addendum->forceFill($attributes)->save();

            $this->applySignedAddendumEffects($addendum, $psm, $actor);

            if ($psm->loo_id && ($loo = $psm->loo)) {
                $action = ($newStatus === 'signed' && $oldStatus !== 'signed') ? 'psm_addendum_signed' : 'psm_addendum_updated';
                $this->state->log($loo, $actor, $action, [
                    'from_status' => $oldStatus,
                    'to_status' => $newStatus,
                ], [
                    'psm_id' => $psm->id,
                    'addendum_id' => $addendum->id,
                    'sequence_roman' => $addendum->roman_sequence,
                    'addendum_number' => $addendum->addendum_number,
                ]);
            }

            return $addendum->fresh();
        });
    }

    public function deleteAddendum(PsmAddendum $addendum, User $actor): void
    {
        abort_unless(
            in_array($addendum->status, ['draft', 'cancelled'], true),
            422,
            'Hanya Adendum berstatus Draft atau Dibatalkan yang dapat dihapus.'
        );

        DB::transaction(function () use ($addendum, $actor) {
            $psm = $addendum->contract;
            $loo = $psm?->loo;
            $meta = [
                'psm_id' => $psm?->id,
                'addendum_id' => $addendum->id,
                'sequence_roman' => $addendum->roman_sequence,
                'addendum_number' => $addendum->addendum_number,
            ];

            Storage::disk('local')->deleteDirectory("psm/{$addendum->psm_contract_id}/addendums/{$addendum->id}");
            $addendum->delete();

            if ($loo) {
                $this->state->log($loo, $actor, 'psm_addendum_deleted', [], $meta);
            }
        });
    }

    /**
     * Gerbang serialisasi tunggal: menyaring seluruh detail, catatan, dan URL
     * dokumen bagi role yang tidak memegang `psm.view_documents` / `psm.manage`.
     */
    public function serializeForUser(?PsmContract $psm, User $user): ?array
    {
        if (! $psm) {
            return null;
        }

        if (! ($user->can('psm.manage') || $user->can('psm.view_documents'))) {
            return $psm->toPublicSummary();
        }

        $psm->loadMissing([
            'branch:id,name,code',
            'loo:id,loo_number,prospective_tenant_name,status,tenant_id',
            'loo.tenant:id,name,trade_name,legal_entity_name,entity_type,akta_pendirian_date,akta_date,akta_perubahan_date,sk_akta_perubahan_date,legal_pic_name,legal_pic_phone,legal_pic_email,company_address',
            'tenant:id,name,trade_name,legal_entity_name,entity_type,akta_pendirian_date,akta_date,akta_perubahan_date,sk_akta_perubahan_date,legal_pic_name,legal_pic_phone,legal_pic_email,company_address',
            'creator:id,name',
            'updater:id,name',
            'signedRecorder:id,name',
            'draftUploader:id,name',
            'signedUploader:id,name',
            'addendums.creator:id,name',
            'addendums.signedRecorder:id,name',
            'addendums.draftUploader:id,name',
            'addendums.signedUploader:id,name',
        ]);

        $openAddendum = $psm->addendums->first(fn (PsmAddendum $a) => $a->isOpen());
        $signedAddendums = $psm->addendums->where('status', 'signed')->sortBy('sequence_no')->values();
        $latestSigned = $signedAddendums->last();
        $terminatingAddendum = $signedAddendums->firstWhere('change_type', 'pemberhentian_tenant');
        $baseline = $this->resolveContractBaseline($psm, $signedAddendums);

        return [
            'exists' => true,
            'restricted' => false,
            'id' => $psm->id,
            'branch_id' => $psm->branch_id,
            'branch' => $psm->branch ? [
                'id' => $psm->branch->id,
                'name' => $psm->branch->name,
                'code' => $psm->branch->code,
            ] : null,
            'loo_id' => $psm->loo_id,
            'loo' => $psm->loo ? [
                'id' => $psm->loo->id,
                'loo_number' => $psm->loo->loo_number,
                'status' => $psm->loo->status,
                'tenant_name' => $psm->tenant?->name ?? $psm->loo->prospective_tenant_name,
            ] : null,
            'tenant_id' => $psm->tenant_id,
            'tenant' => $psm->tenant ? [
                'id' => $psm->tenant->id,
                'name' => $psm->tenant->name,
                'legal_entity_name' => $psm->tenant->legal_entity_name,
            ] : null,
            'psm_number' => $psm->psm_number,
            'title' => $psm->title,
            'status' => $psm->status,
            'status_label' => $psm->statusLabel(),
            'is_substance_locked' => $psm->isSubstanceLocked(),
            'can_add_addendum' => $psm->canAcceptAddendum() && $openAddendum === null,
            'open_addendum' => $openAddendum ? [
                'id' => $openAddendum->id,
                'sequence_no' => $openAddendum->sequence_no,
                'roman_sequence' => $openAddendum->roman_sequence,
                'title' => $openAddendum->title,
                'status' => $openAddendum->status,
                'status_label' => $openAddendum->statusLabel(),
            ] : null,
            'latest_signed_addendum' => $latestSigned ? [
                'id' => $latestSigned->id,
                'sequence_no' => $latestSigned->sequence_no,
                'roman_sequence' => $latestSigned->roman_sequence,
                'change_type' => $latestSigned->change_type,
                'change_type_label' => $latestSigned->changeTypeLabel(),
                'signed_date' => $latestSigned->signed_date?->toDateString(),
            ] : null,
            'terminating_addendum' => $terminatingAddendum ? [
                'id' => $terminatingAddendum->id,
                'roman_sequence' => $terminatingAddendum->roman_sequence,
                'addendum_number' => $terminatingAddendum->addendum_number,
                'effective_date' => $terminatingAddendum->effective_date?->toDateString(),
            ] : null,
            'baseline' => $baseline,
            'allowed_statuses' => $psm->allowedNextStatuses(),
            'drafted_at' => $psm->drafted_at?->toDateString(),
            'sent_to_tenant_at' => $psm->sent_to_tenant_at?->toDateString(),
            'signed_date' => $psm->signed_date?->toDateString(),
            'effective_start_date' => $psm->effective_start_date?->toDateString(),
            'effective_end_date' => $psm->effective_end_date?->toDateString(),
            'signing_city' => $psm->signing_city,
            'first_party_company' => $psm->first_party_company,
            'first_party_name' => $psm->first_party_name,
            'first_party_position' => $psm->first_party_position,
            'first_party_address' => $psm->first_party_address,
            'second_party_entity' => $psm->second_party_entity,
            'second_party_name' => $psm->second_party_name,
            'second_party_position' => $psm->second_party_position,
            'second_party_address' => $psm->second_party_address,
            'archive_location' => $psm->archive_location,
            'special_clauses' => $psm->special_clauses,
            'notes' => $psm->notes,
            'draft_file' => $this->fileDescriptor(
                $psm->draft_file_path,
                $psm->draft_original_name,
                $psm->draft_mime,
                $psm->draft_uploaded_at?->toISOString(),
                $psm->draftUploader?->name,
                "/psm-contracts/{$psm->id}/files/draft",
            ),
            'signed_file' => $this->fileDescriptor(
                $psm->signed_file_path,
                $psm->signed_original_name,
                $psm->signed_mime,
                $psm->signed_uploaded_at?->toISOString(),
                $psm->signedUploader?->name,
                "/psm-contracts/{$psm->id}/files/signed",
            ),
            'generate_docx_url' => "/psm-contracts/{$psm->id}/generate/docx",
            'generate_pdf_url' => "/psm-contracts/{$psm->id}/generate/pdf",
            'detail_url' => "/psm-contracts/{$psm->id}",
            'created_by_name' => $psm->creator?->name,
            'updated_by_name' => $psm->updater?->name,
            'signed_recorded_by_name' => $psm->signedRecorder?->name,
            'created_at' => $psm->created_at?->toISOString(),
            'updated_at' => $psm->updated_at?->toISOString(),
            'addendum_count' => $psm->addendums->count(),
            'signed_addendum_count' => $psm->addendums->where('status', 'signed')->count(),
            'addendums' => $psm->addendums->map(fn (PsmAddendum $a) => $this->serializeAddendum($psm, $a))->values()->all(),
        ];
    }

    public function serializeAddendum(PsmContract $psm, PsmAddendum $a): array
    {
        $tenant = $psm->tenant ?? $psm->loo?->tenant;

        return [
            'id' => $a->id,
            'psm_contract_id' => $a->psm_contract_id,
            'sequence_no' => $a->sequence_no,
            'roman_sequence' => $a->roman_sequence,
            'addendum_number' => $a->addendum_number,
            'change_type' => $a->change_type,
            'change_type_label' => $a->changeTypeLabel(),
            'title' => $a->title,
            'summary' => $a->summary,
            'clause_details' => $a->clause_details,
            'status' => $a->status,
            'status_label' => $a->statusLabel(),
            'is_substance_locked' => $a->isSubstanceLocked(),
            'is_applied' => $a->isApplied(),
            'effective_date' => $a->effective_date?->toDateString(),
            'signed_date' => $a->signed_date?->toDateString(),
            'archive_location' => $a->archive_location,
            'notes' => $a->notes,
            'applied_at' => $a->applied_at?->toISOString(),
            'profile_applied_at' => $a->profile_applied_at?->toISOString(),
            'change_payload' => $a->change_payload,
            'before_snapshot' => $a->before_snapshot,
            'termination_reason_label' => $a->terminationReasonLabel(),
            'transfer_type_label' => $a->transferTypeLabel(),
            'diffs' => $a->resolveDiffs($psm, $tenant),
            'has_profile_changes' => $a->hasProfileChanges(),
            'profile_changes' => $this->serializeAddendumProfileChanges($psm, $a),
            'draft_file' => $this->fileDescriptor(
                $a->draft_file_path,
                $a->draft_original_name,
                $a->draft_mime,
                $a->draft_uploaded_at?->toISOString(),
                $a->draftUploader?->name,
                "/psm-contracts/{$psm->id}/addendums/{$a->id}/files/draft",
            ),
            'signed_file' => $this->fileDescriptor(
                $a->signed_file_path,
                $a->signed_original_name,
                $a->signed_mime,
                $a->signed_uploaded_at?->toISOString(),
                $a->signedUploader?->name,
                "/psm-contracts/{$psm->id}/addendums/{$a->id}/files/signed",
            ),
            'generate_docx_url' => "/psm-contracts/{$psm->id}/addendums/{$a->id}/generate/docx",
            'generate_pdf_url' => "/psm-contracts/{$psm->id}/addendums/{$a->id}/generate/pdf",
            'created_by_name' => $a->creator?->name,
            'signed_recorded_by_name' => $a->signedRecorder?->name,
            'created_at' => $a->created_at?->toISOString(),
            'updated_at' => $a->updated_at?->toISOString(),
        ];
    }

    private function fileDescriptor(
        ?string $path,
        ?string $originalName,
        ?string $mime,
        ?string $uploadedAt,
        ?string $uploaderName,
        string $baseUrl,
    ): ?array {
        if (! $path) {
            return null;
        }

        $isPdf = $mime === 'application/pdf' || Str::endsWith(strtolower($path), '.pdf');

        return [
            'name' => $originalName ?: basename($path),
            'mime' => $mime,
            'type' => $isPdf ? 'pdf' : 'docx',
            'is_pdf' => $isPdf,
            'url' => $baseUrl,
            'download_url' => $baseUrl.'?download=1',
            'uploaded_at' => $uploadedAt,
            'uploader' => $uploaderName,
        ];
    }

    private function storePrivateFile(UploadedFile $file, string $dir, string $prefix, User $actor): array
    {
        $path = $file->store($dir, 'local');

        return [
            "{$prefix}_file_path" => $path,
            "{$prefix}_original_name" => $file->getClientOriginalName(),
            "{$prefix}_mime" => $file->getClientMimeType(),
            "{$prefix}_uploaded_at" => now(),
            "{$prefix}_uploaded_by" => $actor->id,
        ];
    }

    private function emptyFileMeta(string $prefix): array
    {
        return [
            "{$prefix}_file_path" => null,
            "{$prefix}_original_name" => null,
            "{$prefix}_mime" => null,
            "{$prefix}_uploaded_at" => null,
            "{$prefix}_uploaded_by" => null,
        ];
    }

    private function deletePrivatePath(?string $path): void
    {
        if ($path && Storage::disk('local')->exists($path)) {
            Storage::disk('local')->delete($path);
        }
    }

    private function buildChangePayload(PsmAddendum $addendum, array $data): ?array
    {
        $changeType = $data['change_type'] ?? $addendum->change_type;
        $allowedKeys = match ($changeType) {
            'perpanjangan_sewa' => ['new_end_date', 'duration_label', 'rent_notes'],
            'perubahan_badan_hukum' => ['transfer_type'],
            'pemberhentian_tenant' => ['termination_reason', 'handover_notes'],
            default => [],
        };

        if ($allowedKeys === []) {
            return null;
        }

        $existing = is_array($addendum->change_payload) ? $addendum->change_payload : [];
        $incoming = array_key_exists('change_payload', $data) && is_array($data['change_payload'])
            ? $data['change_payload']
            : null;

        $payload = [];
        foreach ($allowedKeys as $key) {
            $raw = $incoming !== null
                ? ($incoming[$key] ?? null)
                : ($changeType === $addendum->change_type ? ($existing[$key] ?? null) : null);
            $val = trim((string) ($raw ?? ''));
            if ($val !== '') {
                $payload[$key] = $val;
            }
        }

        return $payload === [] ? null : $payload;
    }

    private function buildProfileChangesPayload(
        PsmContract $psm,
        PsmAddendum $addendum,
        array $data,
        array $legalDocFiles,
        array $removeLegalDocs,
        User $actor,
        bool $canMutateLegalDocs,
    ): ?array {
        $existing = is_array($addendum->profile_changes) ? $addendum->profile_changes : [];
        $changeType = $data['change_type'] ?? $addendum->change_type;

        if ($changeType !== 'perubahan_badan_hukum') {
            foreach (($existing['legal_docs'] ?? []) as $doc) {
                if (is_array($doc) && ! empty($doc['path'])) {
                    $this->deletePrivatePath($doc['path']);
                }
            }

            return null;
        }

        $payload = [];
        $incomingChanges = array_key_exists('profile_changes', $data) && is_array($data['profile_changes'])
            ? $data['profile_changes']
            : null;

        foreach (PsmAddendum::PROFILE_SCALAR_KEYS as $key) {
            $raw = $incomingChanges !== null
                ? ($incomingChanges[$key] ?? null)
                : ($existing[$key] ?? null);
            $val = trim((string) ($raw ?? ''));
            if ($val !== '') {
                $payload[$key] = $val;
            }
        }

        $docs = is_array($existing['legal_docs'] ?? null) ? $existing['legal_docs'] : [];

        if ($canMutateLegalDocs) {
            foreach ($removeLegalDocs as $docKey) {
                if (! in_array($docKey, PsmAddendum::LEGAL_DOC_KEYS, true)) {
                    continue;
                }
                if (! empty($docs[$docKey]['path'])) {
                    $this->deletePrivatePath($docs[$docKey]['path']);
                }
                unset($docs[$docKey]);
            }

            foreach ($legalDocFiles as $docKey => $file) {
                if (! in_array($docKey, PsmAddendum::LEGAL_DOC_KEYS, true) || ! $file instanceof UploadedFile) {
                    continue;
                }
                if (! empty($docs[$docKey]['path'])) {
                    $this->deletePrivatePath($docs[$docKey]['path']);
                }
                $storedPath = $file->store("psm/{$psm->id}/addendums/{$addendum->id}/legal", 'local');
                $docs[$docKey] = [
                    'path' => $storedPath,
                    'original_name' => $file->getClientOriginalName(),
                    'mime' => $file->getClientMimeType(),
                    'uploaded_at' => now()->toISOString(),
                    'uploaded_by' => $actor->id,
                ];
            }
        }

        if ($docs !== []) {
            $payload['legal_docs'] = $docs;
        }

        return $payload === [] ? null : $payload;
    }

    private function applySignedAddendumEffects(PsmAddendum $addendum, PsmContract $psm, User $actor): void
    {
        if ($addendum->status !== 'signed' || $addendum->applied_at !== null) {
            return;
        }

        if ($addendum->change_type === 'perpanjangan_sewa') {
            $newEndDate = trim((string) ($addendum->change_payload['new_end_date'] ?? ''));
            if ($newEndDate === '') {
                return;
            }

            $oldEndDate = $psm->effective_end_date?->toDateString();

            $psm->forceFill([
                'effective_end_date' => $newEndDate,
                'updated_by' => $actor->id,
            ])->save();

            $this->syncTenanciesFromPsm($psm->fresh());

            $addendum->forceFill([
                'before_snapshot' => ['effective_end_date' => $oldEndDate],
                'applied_at' => now(),
            ])->saveQuietly();

            if ($psm->loo_id && ($loo = $psm->loo)) {
                $this->state->log($loo, $actor, 'psm_addendum_extended', [], [
                    'psm_id' => $psm->id,
                    'addendum_id' => $addendum->id,
                    'sequence_roman' => $addendum->roman_sequence,
                    'old_end_date' => $oldEndDate,
                    'new_end_date' => $newEndDate,
                ]);
            }

            return;
        }

        if ($addendum->change_type === 'perubahan_badan_hukum') {
            $this->applyLegalEntityAddendum($addendum, $psm, $actor);

            return;
        }

        if ($addendum->change_type === 'pemberhentian_tenant') {
            $terminationDate = $addendum->effective_date?->toDateString()
                ?: ($addendum->signed_date?->toDateString() ?: now()->timezone('Asia/Makassar')->toDateString());

            $beforeSnapshot = [
                'status' => $psm->status,
                'effective_end_date' => $psm->effective_end_date?->toDateString(),
            ];

            $psm->forceFill([
                'status' => 'terminated',
                'effective_end_date' => $terminationDate,
                'updated_by' => $actor->id,
            ])->save();

            $this->syncTenanciesFromPsm($psm->fresh(), $terminationDate);

            $addendum->forceFill([
                'before_snapshot' => $beforeSnapshot,
                'applied_at' => now(),
            ])->saveQuietly();

            if ($psm->loo_id && ($loo = $psm->loo)) {
                $this->state->log($loo, $actor, 'psm_addendum_terminated', [], [
                    'psm_id' => $psm->id,
                    'addendum_id' => $addendum->id,
                    'sequence_roman' => $addendum->roman_sequence,
                    'termination_date' => $terminationDate,
                    'termination_reason' => $addendum->change_payload['termination_reason'] ?? null,
                ]);
            }
        }
    }

    private function applyLegalEntityAddendum(PsmAddendum $addendum, PsmContract $psm, User $actor): void
    {
        if ($addendum->profile_applied_at !== null || ! $addendum->hasProfileChanges()) {
            return;
        }

        $tenant = $psm->tenant ?? $psm->loo?->tenant;
        if ($tenant && ! $psm->tenant_id) {
            $psm->forceFill(['tenant_id' => $tenant->id])->saveQuietly();
        }

        $changes = $addendum->profile_changes ?? [];
        $tenantScalarMap = [
            'brand_name' => 'name',
            'trade_name' => 'trade_name',
            'legal_entity_name' => 'legal_entity_name',
            'entity_type' => 'entity_type',
            'akta_pendirian_date' => 'akta_pendirian_date',
            'akta_date' => 'akta_date',
            'akta_perubahan_date' => 'akta_perubahan_date',
            'sk_akta_perubahan_date' => 'sk_akta_perubahan_date',
            'legal_pic_name' => 'legal_pic_name',
            'legal_pic_phone' => 'legal_pic_phone',
            'legal_pic_email' => 'legal_pic_email',
            'second_party_address' => 'company_address',
        ];
        $psmScalarMap = [
            'legal_entity_name' => 'second_party_entity',
            'second_party_name' => 'second_party_name',
            'second_party_position' => 'second_party_position',
            'second_party_address' => 'second_party_address',
        ];

        $tenantUpdates = [];
        $psmUpdates = [];
        $beforeSnapshot = [];

        foreach ($tenantScalarMap as $changeKey => $tenantCol) {
            $val = trim((string) ($changes[$changeKey] ?? ''));
            if ($val === '') {
                continue;
            }
            if ($tenant) {
                $tenantUpdates[$tenantCol] = $val;
                $rawBefore = $tenant->{$tenantCol};
                $beforeSnapshot[$changeKey] = $rawBefore instanceof CarbonInterface
                    ? $rawBefore->toDateString()
                    : (trim((string) ($rawBefore ?? '')) ?: null);
            }
        }

        foreach ($psmScalarMap as $changeKey => $psmCol) {
            $val = trim((string) ($changes[$changeKey] ?? ''));
            if ($val === '') {
                continue;
            }
            $psmUpdates[$psmCol] = $val;
            $rawBefore = $psm->{$psmCol};
            $beforeVal = trim((string) ($rawBefore ?? '')) ?: null;
            $beforeSnapshot[$psmCol] = $beforeVal;
            if (! array_key_exists($changeKey, $beforeSnapshot)) {
                $beforeSnapshot[$changeKey] = $beforeVal;
            }
        }

        $replacedDocs = [];
        foreach (($changes['legal_docs'] ?? []) as $docKey => $meta) {
            $def = PsmAddendum::LEGAL_DOC_DEFINITIONS[$docKey] ?? null;
            if ($def && is_array($meta) && ! empty($meta['path'])) {
                if ($tenant) {
                    $oldPath = $tenant->{$def['tenant_column']};
                    $replacedDocs[$docKey] = $oldPath ? basename((string) $oldPath) : null;
                    $tenantUpdates[$def['tenant_column']] = $meta['path'];
                }
            }
        }
        if ($replacedDocs !== []) {
            $beforeSnapshot['legal_docs'] = $replacedDocs;
        }

        if ($tenantUpdates === [] && $psmUpdates === []) {
            return;
        }

        if ($tenant && $tenantUpdates !== []) {
            $tenant->forceFill([
                ...$tenantUpdates,
                'last_legal_addendum_id' => $addendum->id,
            ])->save();
        }

        if ($psmUpdates !== []) {
            $psm->forceFill([
                ...$psmUpdates,
                'updated_by' => $actor->id,
            ])->save();
        }

        $now = now();
        $addendum->forceFill([
            'before_snapshot' => $beforeSnapshot !== [] ? $beforeSnapshot : null,
            'applied_at' => $now,
            'profile_applied_at' => ($tenant && $tenantUpdates !== []) ? $now : $addendum->profile_applied_at,
        ])->saveQuietly();

        if ($psm->loo_id && ($loo = $psm->loo)) {
            $this->state->log($loo, $actor, 'psm_addendum_profile_applied', [], [
                'psm_id' => $psm->id,
                'addendum_id' => $addendum->id,
                'sequence_roman' => $addendum->roman_sequence,
                'applied_fields' => array_values(array_unique(array_merge(array_keys($tenantUpdates), array_keys($psmUpdates)))),
            ]);
        }
    }

    /**
     * @param  Collection<int, PsmAddendum>  $signedAddendums
     * @return array{effective_start_date: ?string, effective_end_date: ?string, second_party_entity: ?string, second_party_name: ?string}
     */
    private function resolveContractBaseline(PsmContract $psm, Collection $signedAddendums): array
    {
        $baselineEndDate = $psm->effective_end_date?->toDateString();
        foreach ($signedAddendums as $add) {
            $snap = is_array($add->before_snapshot) ? $add->before_snapshot : [];
            if (array_key_exists('effective_end_date', $snap)) {
                $baselineEndDate = $snap['effective_end_date'] ?: null;
                break;
            }
        }

        $baselineEntity = $psm->second_party_entity;
        foreach ($signedAddendums as $add) {
            $snap = is_array($add->before_snapshot) ? $add->before_snapshot : [];
            if (array_key_exists('second_party_entity', $snap) || array_key_exists('legal_entity_name', $snap)) {
                $baselineEntity = ($snap['second_party_entity'] ?? $snap['legal_entity_name'] ?? null) ?: null;
                break;
            }
        }

        $baselinePartyName = $psm->second_party_name;
        foreach ($signedAddendums as $add) {
            $snap = is_array($add->before_snapshot) ? $add->before_snapshot : [];
            if (array_key_exists('second_party_name', $snap)) {
                $baselinePartyName = $snap['second_party_name'] ?: null;
                break;
            }
        }

        return [
            'effective_start_date' => $psm->effective_start_date?->toDateString(),
            'effective_end_date' => $baselineEndDate,
            'second_party_entity' => $baselineEntity,
            'second_party_name' => $baselinePartyName,
        ];
    }

    private function serializeAddendumProfileChanges(PsmContract $psm, PsmAddendum $addendum): ?array
    {
        if (! $addendum->hasProfileChanges()) {
            return null;
        }

        $changes = $addendum->profile_changes ?? [];

        $out = [];
        foreach (PsmAddendum::PROFILE_SCALAR_KEYS as $key) {
            $val = trim((string) ($changes[$key] ?? ''));
            $out[$key] = $val !== '' ? $val : null;
        }

        $legalDocs = [];
        foreach (($changes['legal_docs'] ?? []) as $docKey => $meta) {
            $def = PsmAddendum::LEGAL_DOC_DEFINITIONS[$docKey] ?? null;
            if (! $def || ! is_array($meta) || empty($meta['path'])) {
                continue;
            }

            $path = (string) $meta['path'];
            $mime = $meta['mime'] ?? null;
            $isPdf = $mime === 'application/pdf' || Str::endsWith(strtolower($path), '.pdf');
            $url = "/psm-contracts/{$psm->id}/addendums/{$addendum->id}/legal-docs/{$docKey}";

            $legalDocs[$docKey] = [
                'key' => $docKey,
                'label' => $def['label'],
                'name' => $meta['original_name'] ?: basename($path),
                'is_pdf' => $isPdf,
                'url' => $url,
                'download_url' => $url.'?download=1',
            ];
        }

        $out['legal_docs'] = $legalDocs;

        return $out;
    }

    /**
     * Sinkronkan nomor kontrak, tanggal berlaku, atau pengakhiran hunian pada `tenancies`
     * ketika PSM induk mencapai status `signed`, `expired`, atau `terminated`.
     */
    private function syncTenanciesFromPsm(PsmContract $psm, ?string $terminationDate = null): void
    {
        $psm->loadMissing('loo');

        if (! $psm->tenant_id && $psm->loo?->tenant_id) {
            $psm->forceFill(['tenant_id' => $psm->loo->tenant_id])->saveQuietly();
        }

        if (! in_array($psm->status, ['signed', 'expired', 'terminated'], true)) {
            return;
        }

        $targets = $this->resolveTargetTenancies($psm);
        if ($targets->isEmpty()) {
            return;
        }

        $today = now()->timezone('Asia/Makassar')->toDateString();

        if ($psm->status === 'signed') {
            foreach ($targets as $tenancy) {
                if (! in_array($tenancy->status, ['active', 'draft'], true)) {
                    continue;
                }

                $patch = [];
                if (trim((string) $psm->psm_number) !== '') {
                    $patch['contract_number'] = $psm->psm_number;
                }
                if ($psm->signed_date) {
                    $patch['signed_date'] = $psm->signed_date->toDateString();
                }
                if ($psm->effective_start_date) {
                    $patch['start_date'] = $psm->effective_start_date->toDateString();
                }
                if ($psm->effective_end_date) {
                    $patch['end_date'] = $psm->effective_end_date->toDateString();
                }

                if ($patch !== []) {
                    $tenancy->forceFill($patch)->save();
                }
            }

            return;
        }

        if ($psm->status === 'expired') {
            foreach ($targets as $tenancy) {
                if ($tenancy->status !== 'active') {
                    continue;
                }

                $patch = ['status' => 'ended'];
                if (! $tenancy->end_date) {
                    $patch['end_date'] = $psm->effective_end_date?->toDateString() ?? $today;
                }

                $tenancy->forceFill($patch)->save();
            }

            return;
        }

        // status === 'terminated'
        foreach ($targets as $tenancy) {
            if (! in_array($tenancy->status, ['active', 'draft'], true)) {
                continue;
            }

            $patch = ['status' => 'terminated'];
            if ($terminationDate !== null && $terminationDate !== '') {
                $patch['end_date'] = $terminationDate;
            } elseif (! $tenancy->end_date || $tenancy->end_date->toDateString() > $today) {
                $patch['end_date'] = $today;
            }

            $tenancy->forceFill($patch)->save();
        }
    }

    /**
     * Tentukan record `tenancies` yang terkait langsung dengan PSM induk ini
     * tanpa menyentuh hunian unit lain pada tenant multi-unit.
     *
     * @return Collection<int, Tenancy>
     */
    private function resolveTargetTenancies(PsmContract $psm): Collection
    {
        $psm->loadMissing('loo');
        $tenantId = $psm->tenant_id ?? $psm->loo?->tenant_id;
        if (! $tenantId) {
            return collect();
        }

        $numbers = array_values(array_unique(array_filter([
            trim((string) $psm->psm_number),
            trim((string) ($psm->loo?->loo_number ?? '')),
        ])));
        $looNumber = trim((string) ($psm->loo?->loo_number ?? ''));

        if ($numbers !== [] || $looNumber !== '') {
            $matched = Tenancy::query()
                ->where('tenant_id', $tenantId)
                ->where(function ($q) use ($numbers, $looNumber) {
                    if ($numbers !== []) {
                        $q->whereIn('contract_number', $numbers);
                    }
                    if ($looNumber !== '') {
                        if ($numbers !== []) {
                            $q->orWhere('sp_number', $looNumber);
                        } else {
                            $q->where('sp_number', $looNumber);
                        }
                    }
                })
                ->get();

            if ($matched->isNotEmpty()) {
                return $matched;
            }
        }

        if ($psm->loo) {
            $mgmtSection = $psm->loo->sections()
                ->where('section_key', 'manajemen_tenant')
                ->first();
            $mgmt = is_array($mgmtSection?->data) ? $mgmtSection->data : [];
            $unitIds = LooSectionService::decodeList($mgmt['unit_ids'] ?? ($mgmt['unit_id'] ?? []));
            if ($psm->loo->unit_id) {
                $unitIds[] = $psm->loo->unit_id;
            }
            $unitIds = array_values(array_unique(array_filter(array_map('intval', $unitIds))));

            if ($unitIds !== []) {
                $byUnit = Tenancy::query()
                    ->where('tenant_id', $tenantId)
                    ->whereIn('unit_id', $unitIds)
                    ->where('status', 'active')
                    ->get();

                if ($byUnit->isNotEmpty()) {
                    return $byUnit;
                }
            }
        }

        if (! $psm->loo_id) {
            $candidates = Tenancy::query()
                ->where('tenant_id', $tenantId)
                ->where('status', 'active')
                ->get();

            if ($candidates->count() === 1) {
                return $candidates;
            }
        }

        return collect();
    }
}

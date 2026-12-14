<?php

namespace App\Models;

use App\Services\PsmNumberService;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Model;

class PsmAddendum extends Model
{
    public const OPEN_STATUSES = ['draft', 'review', 'ready_to_sign'];

    public const SUBSTANCE_LOCKED_STATUSES = ['signed'];

    public const PROFILE_SCALAR_KEYS = [
        'brand_name',
        'trade_name',
        'legal_entity_name',
        'entity_type',
        'akta_pendirian_date',
        'akta_date',
        'akta_perubahan_date',
        'sk_akta_perubahan_date',
        'legal_pic_name',
        'legal_pic_phone',
        'legal_pic_email',
        'second_party_name',
        'second_party_position',
        'second_party_address',
    ];

    public const LEGAL_DOC_DEFINITIONS = [
        'npwp' => ['label' => 'NPWP', 'tenant_column' => 'npwp_file_path', 'date_key' => null],
        'nib' => ['label' => 'NIB', 'tenant_column' => 'nib_file_path', 'date_key' => null],
        'akta_pendirian' => ['label' => 'Akta Pendirian', 'tenant_column' => 'akta_pendirian_file_path', 'date_key' => 'tgl_akta_pendirian', 'tenant_date_column' => 'akta_pendirian_date'],
        'sk_pendirian' => ['label' => 'SK Pendirian', 'tenant_column' => 'akta_file_path', 'date_key' => 'tgl_sk_pendirian', 'tenant_date_column' => 'akta_date'],
        'akta_perubahan_terakhir' => ['label' => 'Akta Perubahan Terakhir', 'tenant_column' => 'akta_perubahan_file_path', 'date_key' => 'tgl_akta_terakhir', 'tenant_date_column' => 'akta_perubahan_date'],
        'sk_akta_perubahan' => ['label' => 'SK Akta Perubahan', 'tenant_column' => 'sk_akta_perubahan_file_path', 'date_key' => 'tgl_sk_akta_perubahan', 'tenant_date_column' => 'sk_akta_perubahan_date'],
        'ktp' => ['label' => 'KTP', 'tenant_column' => 'ktp_file_path', 'date_key' => null],
        'surat_kuasa' => ['label' => 'Surat Kuasa', 'tenant_column' => 'power_of_attorney_file_path', 'date_key' => null],
        'ktp_badan_hukum' => ['label' => 'KTP Penerima Kuasa', 'tenant_column' => 'ktp_badan_hukum_file_path', 'date_key' => null],
    ];

    public const LEGAL_DOC_KEYS = [
        'npwp',
        'nib',
        'akta_pendirian',
        'sk_pendirian',
        'akta_perubahan_terakhir',
        'sk_akta_perubahan',
        'ktp',
        'surat_kuasa',
        'ktp_badan_hukum',
    ];

    protected $fillable = [
        'psm_contract_id',
        'sequence_no',
        'addendum_number',
        'change_type',
        'title',
        'summary',
        'clause_details',
        'change_payload',
        'profile_changes',
        'before_snapshot',
        'status',
        'effective_date',
        'signed_date',
        'archive_location',
        'notes',
        'draft_file_path',
        'draft_original_name',
        'draft_mime',
        'draft_uploaded_at',
        'draft_uploaded_by',
        'signed_file_path',
        'signed_original_name',
        'signed_mime',
        'signed_uploaded_at',
        'signed_uploaded_by',
        'created_by',
        'updated_by',
        'signed_recorded_by',
        'profile_applied_at',
        'applied_at',
    ];

    protected $casts = [
        'sequence_no' => 'integer',
        'change_payload' => 'array',
        'profile_changes' => 'array',
        'before_snapshot' => 'array',
        'effective_date' => 'date',
        'signed_date' => 'date',
        'draft_uploaded_at' => 'datetime',
        'signed_uploaded_at' => 'datetime',
        'profile_applied_at' => 'datetime',
        'applied_at' => 'datetime',
    ];

    public function contract()
    {
        return $this->belongsTo(PsmContract::class, 'psm_contract_id');
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater()
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    public function signedRecorder()
    {
        return $this->belongsTo(User::class, 'signed_recorded_by');
    }

    public function draftUploader()
    {
        return $this->belongsTo(User::class, 'draft_uploaded_by');
    }

    public function signedUploader()
    {
        return $this->belongsTo(User::class, 'signed_uploaded_by');
    }

    public function getRomanSequenceAttribute(): string
    {
        return PsmNumberService::toRoman((int) $this->sequence_no);
    }

    public function isOpen(): bool
    {
        return in_array($this->status, self::OPEN_STATUSES, true);
    }

    public function isSubstanceLocked(): bool
    {
        return in_array($this->status, self::SUBSTANCE_LOCKED_STATUSES, true);
    }

    public function isApplied(): bool
    {
        return $this->applied_at !== null || $this->profile_applied_at !== null;
    }

    public function changeTypeLabel(): string
    {
        $label = config("psm.change_types.{$this->change_type}")
            ?? config("psm.legacy_change_type_labels.{$this->change_type}");

        return $label ?: ucfirst(str_replace('_', ' ', (string) $this->change_type));
    }

    public function statusLabel(): string
    {
        return config("psm.addendum_statuses.{$this->status}.label", ucfirst(str_replace('_', ' ', (string) $this->status)));
    }

    public function terminationReasonLabel(): ?string
    {
        $key = trim((string) ($this->change_payload['termination_reason'] ?? ''));
        if ($key === '') {
            return null;
        }

        return config("psm.termination_reasons.{$key}", ucfirst(str_replace('_', ' ', $key)));
    }

    public function transferTypeLabel(): ?string
    {
        $key = trim((string) ($this->change_payload['transfer_type'] ?? ''));
        if ($key === '') {
            return null;
        }

        return config("psm.transfer_types.{$key}", ucfirst(str_replace('_', ' ', $key)));
    }

    public function hasProfileChanges(): bool
    {
        $changes = $this->profile_changes;
        if (! is_array($changes) || $changes === []) {
            return false;
        }

        foreach (self::PROFILE_SCALAR_KEYS as $key) {
            if (trim((string) ($changes[$key] ?? '')) !== '') {
                return true;
            }
        }

        foreach (($changes['legal_docs'] ?? []) as $doc) {
            if (is_array($doc) && trim((string) ($doc['path'] ?? '')) !== '') {
                return true;
            }
        }

        return false;
    }

    /**
     * Daftar perubahan sebelum → sesudah secara murni tanpa query DB tambahan.
     *
     * @return array<int, array{key: string, label: string, before: ?string, after: ?string, is_date: bool}>
     */
    public function resolveDiffs(PsmContract $psm, ?Tenant $tenant = null): array
    {
        $applied = $this->isApplied();
        $snapshot = is_array($this->before_snapshot) ? $this->before_snapshot : [];
        $payload = is_array($this->change_payload) ? $this->change_payload : [];
        $profile = is_array($this->profile_changes) ? $this->profile_changes : [];
        $diffs = [];

        if ($this->change_type === 'perpanjangan_sewa') {
            $newEndDate = trim((string) ($payload['new_end_date'] ?? ''));
            if ($newEndDate !== '') {
                $before = $applied
                    ? $this->normalizeDiffValue($snapshot['effective_end_date'] ?? null)
                    : $this->normalizeDiffValue($psm->effective_end_date);

                $diffs[] = [
                    'key' => 'effective_end_date',
                    'label' => 'Masa Berakhir',
                    'before' => $before,
                    'after' => $newEndDate,
                    'is_date' => true,
                ];
            }

            return $diffs;
        }

        if ($this->change_type === 'perubahan_badan_hukum') {
            $metaMap = [
                'brand_name' => ['label' => 'Brand', 'is_date' => false, 'live' => fn () => $tenant?->name],
                'trade_name' => ['label' => 'Nama Dagang', 'is_date' => false, 'live' => fn () => $tenant?->trade_name],
                'legal_entity_name' => ['label' => 'Badan Hukum', 'is_date' => false, 'live' => fn () => $tenant?->legal_entity_name ?? $psm->second_party_entity],
                'entity_type' => ['label' => 'Jenis Badan Hukum', 'is_date' => false, 'live' => fn () => $tenant?->entity_type],
                'akta_pendirian_date' => ['label' => 'Tgl Akta Pendirian', 'is_date' => true, 'live' => fn () => $tenant?->akta_pendirian_date],
                'akta_date' => ['label' => 'Tgl SK Pendirian', 'is_date' => true, 'live' => fn () => $tenant?->akta_date],
                'akta_perubahan_date' => ['label' => 'Tgl Akta Perubahan', 'is_date' => true, 'live' => fn () => $tenant?->akta_perubahan_date],
                'sk_akta_perubahan_date' => ['label' => 'Tgl SK Akta Perubahan', 'is_date' => true, 'live' => fn () => $tenant?->sk_akta_perubahan_date],
                'legal_pic_name' => ['label' => 'PIC Legal', 'is_date' => false, 'live' => fn () => $tenant?->legal_pic_name],
                'legal_pic_phone' => ['label' => 'Telp PIC Legal', 'is_date' => false, 'live' => fn () => $tenant?->legal_pic_phone],
                'legal_pic_email' => ['label' => 'Email PIC Legal', 'is_date' => false, 'live' => fn () => $tenant?->legal_pic_email],
                'second_party_name' => ['label' => 'Pemilik / Penandatangan', 'is_date' => false, 'live' => fn () => $psm->second_party_name],
                'second_party_position' => ['label' => 'Jabatan Pihak II', 'is_date' => false, 'live' => fn () => $psm->second_party_position],
                'second_party_address' => ['label' => 'Alamat Perusahaan', 'is_date' => false, 'live' => fn () => $psm->second_party_address ?? $tenant?->company_address],
            ];

            foreach (self::PROFILE_SCALAR_KEYS as $key) {
                $after = trim((string) ($profile[$key] ?? ''));
                if ($after === '') {
                    continue;
                }

                $cfg = $metaMap[$key];
                $before = $applied
                    ? $this->normalizeDiffValue($snapshot[$key] ?? null)
                    : $this->normalizeDiffValue(($cfg['live'])());

                $diffs[] = [
                    'key' => $key,
                    'label' => $cfg['label'],
                    'before' => $before,
                    'after' => $after,
                    'is_date' => $cfg['is_date'],
                ];
            }

            return $diffs;
        }

        if ($this->change_type === 'pemberhentian_tenant') {
            $beforeStatusKey = $applied
                ? ($snapshot['status'] ?? 'signed')
                : ($psm->status ?: 'signed');
            $beforeStatusLabel = config("psm.statuses.{$beforeStatusKey}.label", ucfirst((string) $beforeStatusKey));

            $diffs[] = [
                'key' => 'status',
                'label' => 'Status Kontrak',
                'before' => $beforeStatusLabel,
                'after' => config('psm.statuses.terminated.label', 'Diakhiri'),
                'is_date' => false,
            ];

            if ($this->effective_date) {
                $beforeEndDate = $applied
                    ? $this->normalizeDiffValue($snapshot['effective_end_date'] ?? null)
                    : $this->normalizeDiffValue($psm->effective_end_date);

                $diffs[] = [
                    'key' => 'effective_end_date',
                    'label' => 'Tanggal Berakhir',
                    'before' => $beforeEndDate,
                    'after' => $this->effective_date->toDateString(),
                    'is_date' => true,
                ];
            }

            return $diffs;
        }

        return $diffs;
    }

    private function normalizeDiffValue(mixed $value): ?string
    {
        if ($value instanceof CarbonInterface) {
            return $value->toDateString();
        }

        $trimmed = trim((string) ($value ?? ''));

        return $trimmed !== '' ? $trimmed : null;
    }
}

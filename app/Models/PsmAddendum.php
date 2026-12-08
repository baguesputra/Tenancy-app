<?php

namespace App\Models;

use App\Services\PsmNumberService;
use Illuminate\Database\Eloquent\Model;

class PsmAddendum extends Model
{
    public const LEGAL_DOC_DEFINITIONS = [
        'npwp' => ['label' => 'NPWP', 'tenant_column' => 'npwp_file_path', 'date_key' => null],
        'nib' => ['label' => 'NIB', 'tenant_column' => 'nib_file_path', 'date_key' => null],
        'sk_pendirian' => ['label' => 'SK Pendirian', 'tenant_column' => 'akta_file_path', 'date_key' => 'tgl_sk_pendirian', 'tenant_date_column' => 'akta_date'],
        'akta_perubahan_terakhir' => ['label' => 'Akta Perubahan Terakhir', 'tenant_column' => 'akta_perubahan_file_path', 'date_key' => 'tgl_akta_terakhir', 'tenant_date_column' => 'akta_perubahan_date'],
        'surat_kuasa' => ['label' => 'Surat Kuasa', 'tenant_column' => 'power_of_attorney_file_path', 'date_key' => null],
        'ktp' => ['label' => 'KTP', 'tenant_column' => 'ktp_file_path', 'date_key' => null],
        'ktp_badan_hukum' => ['label' => 'KTP Penerima Kuasa', 'tenant_column' => 'ktp_badan_hukum_file_path', 'date_key' => null],
    ];

    public const LEGAL_DOC_KEYS = ['npwp', 'nib', 'sk_pendirian', 'akta_perubahan_terakhir', 'surat_kuasa', 'ktp', 'ktp_badan_hukum'];

    protected $fillable = [
        'psm_contract_id',
        'sequence_no',
        'addendum_number',
        'change_type',
        'title',
        'summary',
        'clause_details',
        'profile_changes',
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
    ];

    protected $casts = [
        'sequence_no' => 'integer',
        'profile_changes' => 'array',
        'effective_date' => 'date',
        'signed_date' => 'date',
        'draft_uploaded_at' => 'datetime',
        'signed_uploaded_at' => 'datetime',
        'profile_applied_at' => 'datetime',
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

    public function changeTypeLabel(): string
    {
        return config("psm.change_types.{$this->change_type}", ucfirst(str_replace('_', ' ', (string) $this->change_type)));
    }

    public function statusLabel(): string
    {
        return config("psm.addendum_statuses.{$this->status}.label", ucfirst(str_replace('_', ' ', (string) $this->status)));
    }

    public function hasProfileChanges(): bool
    {
        $changes = $this->profile_changes;
        if (! is_array($changes) || $changes === []) {
            return false;
        }

        $scalarKeys = [
            'brand_name',
            'trade_name',
            'legal_entity_name',
            'entity_type',
            'akta_date',
            'akta_perubahan_date',
            'legal_pic_name',
            'legal_pic_phone',
            'legal_pic_email',
        ];

        foreach ($scalarKeys as $key) {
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
}

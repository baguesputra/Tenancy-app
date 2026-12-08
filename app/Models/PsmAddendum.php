<?php

namespace App\Models;

use App\Services\PsmNumberService;
use Illuminate\Database\Eloquent\Model;

class PsmAddendum extends Model
{
    protected $fillable = [
        'psm_contract_id',
        'sequence_no',
        'addendum_number',
        'change_type',
        'title',
        'summary',
        'clause_details',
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
    ];

    protected $casts = [
        'sequence_no' => 'integer',
        'effective_date' => 'date',
        'signed_date' => 'date',
        'draft_uploaded_at' => 'datetime',
        'signed_uploaded_at' => 'datetime',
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
}

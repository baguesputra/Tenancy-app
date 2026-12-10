<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PsmContract extends Model
{
    public const SUBSTANCE_LOCKED_STATUSES = ['signed', 'expired', 'terminated'];

    protected $fillable = [
        'branch_id',
        'loo_id',
        'tenant_id',
        'psm_number',
        'title',
        'status',
        'drafted_at',
        'sent_to_tenant_at',
        'signed_date',
        'effective_start_date',
        'effective_end_date',
        'signing_city',
        'first_party_company',
        'first_party_name',
        'first_party_position',
        'first_party_address',
        'second_party_entity',
        'second_party_name',
        'second_party_position',
        'second_party_address',
        'archive_location',
        'special_clauses',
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
        'drafted_at' => 'date',
        'sent_to_tenant_at' => 'date',
        'signed_date' => 'date',
        'effective_start_date' => 'date',
        'effective_end_date' => 'date',
        'draft_uploaded_at' => 'datetime',
        'signed_uploaded_at' => 'datetime',
    ];

    public function branch()
    {
        return $this->belongsTo(Branch::class);
    }

    public function loo()
    {
        return $this->belongsTo(Loo::class);
    }

    public function tenant()
    {
        return $this->belongsTo(Tenant::class);
    }

    public function addendums()
    {
        return $this->hasMany(PsmAddendum::class)->orderBy('sequence_no');
    }

    public function latestAddendum()
    {
        return $this->hasOne(PsmAddendum::class)->latestOfMany('sequence_no');
    }

    public function openAddendum(): ?PsmAddendum
    {
        if ($this->relationLoaded('addendums')) {
            return $this->addendums->first(fn (PsmAddendum $a) => $a->isOpen());
        }

        return $this->addendums()
            ->whereIn('status', PsmAddendum::OPEN_STATUSES)
            ->orderBy('sequence_no')
            ->first();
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

    public function statusLabel(): string
    {
        return config("psm.statuses.{$this->status}.label", ucfirst(str_replace('_', ' ', (string) $this->status)));
    }

    public function isSubstanceLocked(): bool
    {
        return in_array($this->status, self::SUBSTANCE_LOCKED_STATUSES, true);
    }

    public function canAcceptAddendum(): bool
    {
        return $this->status === 'signed';
    }

    /**
     * @return array<int, string>
     */
    public function allowedNextStatuses(): array
    {
        return match ($this->status) {
            'signed' => ['signed', 'expired', 'terminated'],
            'expired' => ['expired', 'terminated'],
            'terminated' => ['terminated'],
            default => array_keys(config('psm.statuses', [])),
        };
    }

    /**
     * Ringkasan non-dokumen yang aman dikirim ke role tanpa akses berkas kontrak
     * (tenancy_staff, tenant_mgmt, marketing): tanpa URL berkas, klausul, catatan, atau nominal.
     */
    public function toPublicSummary(): array
    {
        $addendums = $this->relationLoaded('addendums')
            ? $this->addendums
            : $this->addendums()->get(['id', 'psm_contract_id', 'status']);

        return [
            'exists' => true,
            'restricted' => true,
            'id' => $this->id,
            'psm_number' => $this->psm_number,
            'status' => $this->status,
            'status_label' => $this->statusLabel(),
            'signed_date' => $this->signed_date?->toDateString(),
            'effective_start_date' => $this->effective_start_date?->toDateString(),
            'effective_end_date' => $this->effective_end_date?->toDateString(),
            'has_signed_file' => ! empty($this->signed_file_path),
            'addendum_count' => $addendums->count(),
            'signed_addendum_count' => $addendums->where('status', 'signed')->count(),
        ];
    }
}

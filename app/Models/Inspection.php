<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class Inspection extends Model
{
    use HasUuids;

    public $incrementing = false;
    protected $keyType = 'string';

    protected $appends = ['inspector_name', 'completed_by_name'];

    protected $fillable = [
        'id',
        'inspection_session_id',
        'tenant_id',
        'inspected_by',
        'inspector_name_snapshot',
        'added_via',
        'completed_by',
        'completed_by_name_snapshot',
        'checklist_template_id',
        'checklist_snapshot',
        'notes',
        'other_notes',
        'status',
        'completed_at',
        'is_flagged',
        'synced_at',
    ];

    protected function casts(): array
    {
        return [
            'checklist_snapshot' => 'array',
            'is_flagged' => 'boolean',
            'completed_at' => 'datetime',
            'synced_at' => 'datetime',
        ];
    }

    public function session()
    {
        return $this->belongsTo(InspectionSession::class, 'inspection_session_id');
    }

    public function inspector()
    {
        return $this->belongsTo(User::class, 'inspected_by');
    }

    public function completedBy()
    {
        return $this->belongsTo(User::class, 'completed_by');
    }

    public function getInspectorNameAttribute(): ?string
    {
        if ($this->inspector_name_snapshot !== null) {
            return $this->inspector_name_snapshot;
        }

        return $this->relationLoaded('inspector') ? $this->inspector?->name : null;
    }

    public function getCompletedByNameAttribute(): ?string
    {
        if ($this->completed_by_name_snapshot !== null) {
            return $this->completed_by_name_snapshot;
        }

        return $this->relationLoaded('completedBy') ? $this->completedBy?->name : null;
    }

    public function tenant()
    {
        return $this->belongsTo(Tenant::class);
    }

    public function template()
    {
        return $this->belongsTo(ChecklistTemplate::class, 'checklist_template_id');
    }

    public function answers()
    {
        return $this->hasMany(InspectionAnswer::class);
    }

    public function extraPhotos()
    {
        return $this->hasMany(InspectionExtraPhoto::class)->orderBy('created_at');
    }

    public function findings()
    {
        return $this->hasMany(InspectionFinding::class);
    }

    public function warningLetter()
    {
        return $this->hasOne(InspectionWarningLetter::class)->latestOfMany('warning_level');
    }

    public function warningLetters()
    {
        return $this->hasMany(InspectionWarningLetter::class)->orderBy('warning_level');
    }

    public function scannableCode()
    {
        return $this->morphOne(ScannableCode::class, 'scannable');
    }

    public function getScanUrlAttribute(): string
    {
        $token = $this->scannableCode?->token;

        return $token ? route('scan.resolve', $token) : '';
    }
}
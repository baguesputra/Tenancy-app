<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class InspectionWarningLetter extends Model
{
    use HasUuids;

    public $incrementing = false;

    protected $keyType = 'string';

    public const ROMAN_LEVELS = [
        1 => 'I',
        2 => 'II',
        3 => 'III',
    ];

    protected $fillable = [
        'id',
        'inspection_id',
        'parent_letter_id',
        'tenant_id',
        'branch_id',
        'created_by',
        'updated_by',
        'letter_number',
        'subject',
        'warning_level',
        'issued_date',
        'due_date',
        'previous_letter_number',
        'previous_letter_date',
        'previous_letter_subject',
        'city',
        'mall_name',
        'tenant_name_snapshot',
        'tenant_category_label',
        'unit_location_snapshot',
        'office_phone',
        'signer_left_name',
        'signer_left_position',
        'signer_right_name',
        'signer_right_position',
        'cc_list',
        'letterhead_mode',
        'items',
        'sync_capa_due_date',
    ];

    protected $appends = ['warning_level_roman'];

    protected function casts(): array
    {
        return [
            'issued_date' => 'date',
            'due_date' => 'date',
            'previous_letter_date' => 'date',
            'warning_level' => 'integer',
            'cc_list' => 'array',
            'items' => 'array',
            'sync_capa_due_date' => 'boolean',
        ];
    }

    public function getWarningLevelRomanAttribute(): string
    {
        return self::ROMAN_LEVELS[(int) $this->warning_level] ?? 'I';
    }

    public function getResolvedSubjectAttribute(): string
    {
        $custom = trim((string) ($this->subject ?? ''));
        if ($custom !== '') {
            return $custom;
        }

        if ((int) $this->warning_level === 2) {
            return 'Teguran Ke-II Tindak Lanjut Hasil Sidak Tenant '.$this->tenant_name_snapshot;
        }

        $category = trim((string) ($this->tenant_category_label ?? ''));

        return 'Teguran Sidak Ke- '.$this->warning_level_roman.' Tenant'.($category !== '' ? ' '.$category : '');
    }

    public function parentLetter()
    {
        return $this->belongsTo(self::class, 'parent_letter_id');
    }

    public function childLetter()
    {
        return $this->hasOne(self::class, 'parent_letter_id');
    }

    public function inspection()
    {
        return $this->belongsTo(Inspection::class);
    }

    public function tenant()
    {
        return $this->belongsTo(Tenant::class);
    }

    public function branch()
    {
        return $this->belongsTo(Branch::class);
    }

    public function creator()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater()
    {
        return $this->belongsTo(User::class, 'updated_by');
    }
}

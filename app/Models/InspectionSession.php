<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class InspectionSession extends Model
{
    use HasUuids;

    public $incrementing = false;
    protected $keyType = 'string';

    protected $appends = ['pic_name', 'creator_name', 'completed_by_name'];

    protected $fillable = [
        'id', // penting: tetap fillable supaya UUID dari mobile bisa masuk lewat updateOrCreate
        'branch_id',
        'user_id',
        'creator_name_snapshot',
        'started_at',
        'ended_at',
        'status',
        'notes',
        'completed_by',
        'completed_by_name_snapshot',
    ];

    protected function casts(): array
    {
        return [
            'started_at' => 'datetime',
            'ended_at' => 'datetime',
        ];
    }

    public function branch()
    {
        return $this->belongsTo(Branch::class);
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function completedBy()
    {
        return $this->belongsTo(User::class, 'completed_by');
    }

    public function participants()
    {
        return $this->hasMany(InspectionSessionParticipant::class);
    }

    public function getCreatorNameAttribute(): ?string
    {
        if ($this->creator_name_snapshot !== null) {
            return $this->creator_name_snapshot;
        }

        return $this->relationLoaded('user') ? $this->user?->name : null;
    }

    public function getCompletedByNameAttribute(): ?string
    {
        if ($this->completed_by_name_snapshot !== null) {
            return $this->completed_by_name_snapshot;
        }

        return $this->relationLoaded('completedBy') ? $this->completedBy?->name : null;
    }

    /**
     * Alias lama demi kompatibilitas mobile API & test lama.
     */
    public function getPicNameAttribute(): ?string
    {
        return $this->creator_name;
    }

    public function inspections()
    {
        return $this->hasMany(Inspection::class);
    }
}
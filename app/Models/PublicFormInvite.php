<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;

class PublicFormInvite extends Model
{
    use HasUuids;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id',
        'token',
        'branch_id',
        'form_type',
        'tenant_id',
        'label',
        'max_uses',
        'used_count',
        'expires_at',
        'revoked_at',
        'created_by',
        'last_used_at',
    ];

    protected function casts(): array
    {
        return [
            'max_uses' => 'integer',
            'used_count' => 'integer',
            'expires_at' => 'datetime',
            'revoked_at' => 'datetime',
            'last_used_at' => 'datetime',
        ];
    }

    public function branch()
    {
        return $this->belongsTo(Branch::class);
    }

    public function tenant()
    {
        return $this->belongsTo(Tenant::class);
    }

    public function createdBy()
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function permitRequests()
    {
        return $this->hasMany(PermitRequest::class, 'public_invite_id');
    }

    public function statusKey(): string
    {
        if ($this->revoked_at !== null) {
            return 'revoked';
        }

        if ($this->used_count >= $this->max_uses) {
            return 'exhausted';
        }

        if ($this->expires_at && $this->expires_at->isPast()) {
            return 'expired';
        }

        return 'active';
    }

    public function isUsable(): bool
    {
        return $this->statusKey() === 'active';
    }

    public static function generateToken(): string
    {
        return bin2hex(random_bytes(32));
    }
}

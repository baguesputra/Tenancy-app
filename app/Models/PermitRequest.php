<?php

namespace App\Models;

use Carbon\Carbon;
use Illuminate\Database\Eloquent\Concerns\HasUuids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Str;

class PermitRequest extends Model
{
    use HasUuids;

    public $incrementing = false;

    protected $keyType = 'string';

    protected $fillable = [
        'id', 'permit_number', 'activity_types', 'request_date',
        'parent_permit_id', 'root_permit_id', 'extension_number', 'extension_note',
        'tenant_id', 'branch_id', 'store_name_snapshot', 'floor_snapshot', 'block_snapshot', 'unit_number_snapshot',
        'pic_name', 'pic_phone',
        'is_external', 'contractor_company', 'contractor_pic', 'contractor_address', 'contractor_phone',
        'job_type', 'work_start_date', 'work_end_date', 'work_start_time', 'work_end_time',
        'access_route', 'notes', 'worker_count', 'needs_manager_approval',
        'event_name', 'event_area',
        'vehicle_plate', 'vehicle_type', 'applicant_name', 'applicant_position',
        'requested_by_type', 'requested_by_id',
        'submission_source', 'public_invite_id', 'submitted_ip', 'submitted_user_agent',
        'status', 'expired_at', 'closed_by', 'closed_at', 'closed_reason',
        'barcode_token',
        'is_flagged',
        'customer_form_data',
    ];

    protected function casts(): array
    {
        return [
            'activity_types' => 'array',
            'customer_form_data' => 'array',
            'request_date' => 'date',
            'is_external' => 'boolean',
            'is_flagged' => 'boolean',
            'needs_manager_approval' => 'boolean',
            'work_start_date' => 'date',
            'work_end_date' => 'date',
            'work_start_time' => 'datetime:H:i',
            'work_end_time' => 'datetime:H:i',
            'extension_number' => 'integer',
            'expired_at' => 'datetime',
            'closed_at' => 'datetime',
        ];
    }

    public const SPECIAL_DURATION_TYPES = [
        'pameran',
        'event',
        'meeting_internal',
        'stock_opname',
        'training',
        'langganan_parkir',
        'customer_form',
    ];

    public static function durationRuleForTypes(?array $activityTypes): array
    {
        $types = array_values(array_filter(array_map('strval', $activityTypes ?? [])));

        if (in_array('fit_out', $types, true)) {
            return ['default_days' => 30, 'max_days' => null];
        }

        if (in_array('pull_out', $types, true)) {
            return ['default_days' => 14, 'max_days' => null];
        }

        if (! empty(array_intersect(self::SPECIAL_DURATION_TYPES, $types))) {
            return ['default_days' => 7, 'max_days' => null];
        }

        return ['default_days' => 7, 'max_days' => 7];
    }

    public function durationRule(): array
    {
        return self::durationRuleForTypes($this->activity_types);
    }

    public function tenant()
    {
        return $this->belongsTo(Tenant::class);
    }

    public function requestedBy()
    {
        return $this->morphTo(__FUNCTION__, 'requested_by_type', 'requested_by_id');
    }

    public function publicInvite()
    {
        return $this->belongsTo(PublicFormInvite::class, 'public_invite_id');
    }

    public function workers()
    {
        return $this->hasMany(PermitWorker::class)->orderBy('order');
    }

    public function ktpPhotos()
    {
        return $this->hasMany(PermitKtpPhoto::class);
    }

    public function goods()
    {
        return $this->hasMany(PermitGood::class);
    }

    public function accompanyingDepartments()
    {
        return $this->belongsToMany(Department::class, 'permit_request_departments');
    }

    public function approvals()
    {
        return $this->morphMany(Approval::class, 'approvable')->orderBy('order');
    }

    public function revisions()
    {
        return $this->hasMany(PermitRevision::class)->orderByDesc('revision_no');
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

    public function getExpiresAtAttribute(): ?Carbon
    {
        if (! $this->work_end_date) {
            return null;
        }
        $time = $this->work_end_time?->format('H:i') ?? '23:59';

        return Carbon::parse($this->work_end_date->format('Y-m-d').' '.$time);
    }

    public function getIsExpiredAttribute(): bool
    {
        return $this->expires_at ? now()->greaterThan($this->expires_at) : false;
    }

    public function getIsGoodsPermitAttribute(): bool
    {
        $types = $this->activity_types ?? [];

        return (bool) array_intersect($types, ['masuk_keluar_barang', 'masuk_barang', 'keluar_barang']);
    }

    public function getIsKegiatanAttribute(): bool
    {
        return ! empty(array_intersect(
            ['event', 'meeting_internal', 'stock_opname', 'training'],
            $this->activity_types ?? []
        ));
    }

    /** Permit dari form Umum/Kerja — QR-nya terikat jendela jam akses. */
    public function isScanWindowLimited(): bool
    {
        return empty(array_intersect(
            ['pameran', 'event', 'meeting_internal', 'stock_opname', 'training', 'langganan_parkir', 'customer_form'],
            $this->activity_types ?? []
        ));
    }

    public function branch()
    {
        return $this->belongsTo(Branch::class);
    }

    public function parentPermit()
    {
        return $this->belongsTo(self::class, 'parent_permit_id');
    }

    public function rootPermit()
    {
        return $this->belongsTo(self::class, 'root_permit_id');
    }

    public function childExtensions()
    {
        return $this->hasMany(self::class, 'parent_permit_id')->orderBy('extension_number');
    }

    public function closedBy()
    {
        return $this->belongsTo(User::class, 'closed_by');
    }

    public function isExtendableType(): bool
    {
        $types = $this->activity_types ?? [];
        if ($types === []) {
            return false;
        }

        return empty(array_intersect(
            ['event', 'meeting_internal', 'stock_opname', 'training', 'langganan_parkir', 'customer_form'],
            $types
        ));
    }

    public function isAwaitingSecurityOnly(): bool
    {
        if ($this->status !== 'pending') {
            return false;
        }

        $approvals = $this->relationLoaded('approvals')
            ? $this->approvals->sortBy('order')->values()
            : $this->approvals()->orderBy('order')->get();

        if ($approvals->contains(fn ($a) => $a->status === 'rejected')) {
            return false;
        }

        $currentStep = $approvals->firstWhere('status', 'pending');

        return $currentStep !== null && $currentStep->step_key === 'security';
    }

    public function isExpiredAtSecurity(): bool
    {
        return $this->isAwaitingSecurityOnly() && $this->is_expired;
    }

    public function extensionChain(): \Illuminate\Support\Collection
    {
        $rootId = $this->root_permit_id ?? $this->id;

        return self::query()
            ->where(fn ($q) => $q->where('id', $rootId)->orWhere('root_permit_id', $rootId))
            ->orderBy('extension_number')
            ->orderBy('created_at')
            ->get([
                'id',
                'permit_number',
                'status',
                'extension_number',
                'work_start_date',
                'work_end_date',
                'parent_permit_id',
                'extension_note',
            ]);
    }

    protected static function booted(): void
    {
        static::created(function (PermitRequest $permit) {
            if (! $permit->scannableCode()->exists()) {
                $code = ScannableCode::create([
                    'token' => (string) Str::uuid(),
                    'scannable_type' => static::class,
                    'scannable_id' => $permit->id,
                ]);
                $permit->setRelation('scannableCode', $code);
                // Optionally sync barcode_token
                // $permit->update(['barcode_token' => $permit->scannableCode->token]);
            }
        });
    }
}

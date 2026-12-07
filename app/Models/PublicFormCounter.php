<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class PublicFormCounter extends Model
{
    private const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

    protected $fillable = [
        'branch_id',
        'public_token',
        'counter_code',
        'code_date',
        'is_enabled',
        'rotated_by',
        'rotated_at',
    ];

    protected function casts(): array
    {
        return [
            'code_date' => 'date',
            'is_enabled' => 'boolean',
            'rotated_at' => 'datetime',
        ];
    }

    public function branch()
    {
        return $this->belongsTo(Branch::class);
    }

    public function rotatedBy()
    {
        return $this->belongsTo(User::class, 'rotated_by');
    }

    public static function generateCode(int $length = 6): string
    {
        $max = strlen(self::CODE_ALPHABET) - 1;
        $code = '';

        for ($i = 0; $i < $length; $i++) {
            $code .= self::CODE_ALPHABET[random_int(0, $max)];
        }

        return $code;
    }

    public static function forBranch(int $branchId): self
    {
        $today = now('Asia/Makassar')->toDateString();

        $counter = static::firstOrCreate(
            ['branch_id' => $branchId],
            [
                'public_token' => bin2hex(random_bytes(32)),
                'counter_code' => self::generateCode(),
                'code_date' => $today,
                'is_enabled' => true,
                'rotated_at' => now(),
            ]
        );

        return $counter->ensureFreshDailyCode();
    }

    public function ensureFreshDailyCode(): self
    {
        $today = now('Asia/Makassar')->toDateString();
        $currentDate = $this->code_date?->toDateString();

        if ($currentDate !== $today) {
            $this->update([
                'counter_code' => self::generateCode(),
                'code_date' => $today,
                'rotated_by' => null,
                'rotated_at' => now(),
            ]);
            $this->refresh();
        }

        return $this;
    }

    public function rotate(?int $userId = null): self
    {
        $this->update([
            'counter_code' => self::generateCode(),
            'code_date' => now('Asia/Makassar')->toDateString(),
            'rotated_by' => $userId,
            'rotated_at' => now(),
        ]);

        return $this->fresh(['rotatedBy']);
    }

    public function verifyCode(string $input): bool
    {
        $this->ensureFreshDailyCode();
        $normalized = strtoupper((string) preg_replace('/[\s-]+/', '', trim($input)));

        if ($normalized === '' || ! $this->counter_code) {
            return false;
        }

        return hash_equals(strtoupper($this->counter_code), $normalized);
    }
}

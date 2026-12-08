<?php

namespace App\Services;

use App\Models\PsmAddendum;
use App\Models\PsmContract;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Generator nomor otomatis PSM Induk (`001 / PSM / XII / 26`) dan
 * Adendum PSM (`001 / ADD-I / PSM / XII / 26`) per cabang per bulan.
 */
class PsmNumberService
{
    private const MONTH_ROMAN = [
        1 => 'I', 'II', 'III', 'IV', 'V', 'VI',
        'VII', 'VIII', 'IX', 'X', 'XI', 'XII',
    ];

    public static function toRoman(int $number): string
    {
        if ($number <= 0) {
            return 'I';
        }

        $map = [
            100 => 'C',
            90 => 'XC',
            50 => 'L',
            40 => 'XL',
            10 => 'X',
            9 => 'IX',
            5 => 'V',
            4 => 'IV',
            1 => 'I',
        ];

        $result = '';
        $value = $number;

        foreach ($map as $arabic => $roman) {
            while ($value >= $arabic) {
                $result .= $roman;
                $value -= $arabic;
            }
        }

        return $result;
    }

    public function nextPsmNumber(int $branchId, ?Carbon $date = null): string
    {
        $date ??= now()->timezone('Asia/Makassar');
        $counterCode = 'PSM_B'.$branchId;
        $period = $date->format('Y-m');
        $month = (int) $date->format('n');
        $roman = self::MONTH_ROMAN[$month];
        $yy = $date->format('y');

        return DB::transaction(function () use ($branchId, $counterCode, $period, $roman, $yy) {
            $counter = DB::table('permit_number_counters')
                ->where('code', $counterCode)
                ->where('period', $period)
                ->lockForUpdate()
                ->first();

            $next = ($counter->last_number ?? 0) + 1;

            $maxExisting = $this->maxExistingPsmSequence($branchId, $roman, $yy);
            if ($maxExisting >= $next) {
                $next = $maxExisting + 1;
            }

            if ($counter) {
                DB::table('permit_number_counters')
                    ->where('id', $counter->id)
                    ->update([
                        'last_number' => $next,
                        'updated_at' => now(),
                    ]);
            } else {
                DB::table('permit_number_counters')->insert([
                    'code' => $counterCode,
                    'period' => $period,
                    'last_number' => $next,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            return sprintf('%03d / PSM / %s / %s', $next, $roman, $yy);
        });
    }

    public function nextAddendumNumber(PsmContract $psm, int $sequenceNo, ?Carbon $date = null): string
    {
        $date ??= now()->timezone('Asia/Makassar');
        $branchId = (int) $psm->branch_id;
        $counterCode = 'PSM_ADD_B'.$branchId;
        $period = $date->format('Y-m');
        $month = (int) $date->format('n');
        $romanMonth = self::MONTH_ROMAN[$month];
        $romanSeq = self::toRoman($sequenceNo);
        $yy = $date->format('y');

        return DB::transaction(function () use ($branchId, $counterCode, $period, $romanMonth, $romanSeq, $yy) {
            $counter = DB::table('permit_number_counters')
                ->where('code', $counterCode)
                ->where('period', $period)
                ->lockForUpdate()
                ->first();

            $next = ($counter->last_number ?? 0) + 1;

            $maxExisting = $this->maxExistingAddendumSequence($branchId, $romanMonth, $yy);
            if ($maxExisting >= $next) {
                $next = $maxExisting + 1;
            }

            if ($counter) {
                DB::table('permit_number_counters')
                    ->where('id', $counter->id)
                    ->update([
                        'last_number' => $next,
                        'updated_at' => now(),
                    ]);
            } else {
                DB::table('permit_number_counters')->insert([
                    'code' => $counterCode,
                    'period' => $period,
                    'last_number' => $next,
                    'created_at' => now(),
                    'updated_at' => now(),
                ]);
            }

            return sprintf('%03d / ADD-%s / PSM / %s / %s', $next, $romanSeq, $romanMonth, $yy);
        });
    }

    private function maxExistingPsmSequence(int $branchId, string $romanMonth, string $yy): int
    {
        $pattern = '/^(\d+)\s*\/\s*PSM\s*\/\s*'.preg_quote($romanMonth, '/').'\s*\/\s*'.preg_quote($yy, '/').'$/i';

        $numbers = PsmContract::query()
            ->where('branch_id', $branchId)
            ->whereNotNull('psm_number')
            ->pluck('psm_number');

        $max = 0;
        foreach ($numbers as $val) {
            if (preg_match($pattern, trim((string) $val), $m)) {
                $max = max($max, (int) $m[1]);
            }
        }

        return $max;
    }

    private function maxExistingAddendumSequence(int $branchId, string $romanMonth, string $yy): int
    {
        $pattern = '/^(\d+)\s*\/\s*ADD-[A-Z]+\s*\/\s*PSM\s*\/\s*'.preg_quote($romanMonth, '/').'\s*\/\s*'.preg_quote($yy, '/').'$/i';

        $numbers = PsmAddendum::query()
            ->whereHas('contract', fn ($q) => $q->where('branch_id', $branchId))
            ->whereNotNull('addendum_number')
            ->pluck('addendum_number');

        $max = 0;
        foreach ($numbers as $val) {
            if (preg_match($pattern, trim((string) $val), $m)) {
                $max = max($max, (int) $m[1]);
            }
        }

        return $max;
    }
}

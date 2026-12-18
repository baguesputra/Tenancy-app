<?php

namespace App\Services;

use App\Models\InspectionWarningLetter;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Generator nomor otomatis Surat Teguran Sidak dengan format `001 / TC / XII / 26`
 * per cabang per bulan, dengan dukungan koreksi terhadap nomor manual yang pernah diinput.
 */
class InspectionWarningNumberService
{
    private const ROMAN = [
        1 => 'I', 'II', 'III', 'IV', 'V', 'VI',
        'VII', 'VIII', 'IX', 'X', 'XI', 'XII',
    ];

    public function previewNext(int $branchId, ?Carbon $date = null): string
    {
        $date ??= now()->timezone('Asia/Makassar');
        $counterCode = 'TEGURAN_SIDAK_B'.$branchId;
        $period = $date->format('Y-m');
        $month = (int) $date->format('n');
        $roman = self::ROMAN[$month];
        $yy = $date->format('y');

        $counter = DB::table('permit_number_counters')
            ->where('code', $counterCode)
            ->where('period', $period)
            ->first();

        $next = ($counter->last_number ?? 0) + 1;
        $maxExisting = $this->maxExistingSequence($branchId, $month, $yy);
        if ($maxExisting >= $next) {
            $next = $maxExisting + 1;
        }

        return sprintf('%03d / TC / %s / %s', $next, $roman, $yy);
    }

    public function next(int $branchId, ?Carbon $date = null): string
    {
        $date ??= now()->timezone('Asia/Makassar');
        $counterCode = 'TEGURAN_SIDAK_B'.$branchId;
        $period = $date->format('Y-m');
        $month = (int) $date->format('n');
        $roman = self::ROMAN[$month];
        $yy = $date->format('y');

        return DB::transaction(function () use ($branchId, $counterCode, $period, $month, $roman, $yy) {
            $counter = DB::table('permit_number_counters')
                ->where('code', $counterCode)
                ->where('period', $period)
                ->lockForUpdate()
                ->first();

            $next = ($counter->last_number ?? 0) + 1;
            $maxExisting = $this->maxExistingSequence($branchId, $month, $yy);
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

            return sprintf('%03d / TC / %s / %s', $next, $roman, $yy);
        });
    }

    private function maxExistingSequence(int $branchId, int $month, string $yy): int
    {
        $roman = self::ROMAN[$month];
        $pattern = '/^(\d+)\s*\/\s*TC\s*\/\s*'.preg_quote($roman, '/').'\s*\/\s*'.preg_quote($yy, '/').'$/i';

        $numbers = InspectionWarningLetter::query()
            ->where('branch_id', $branchId)
            ->pluck('letter_number');

        $max = 0;
        foreach ($numbers as $val) {
            $trimmed = trim((string) $val);
            if ($trimmed !== '' && preg_match($pattern, $trimmed, $m)) {
                $max = max($max, (int) $m[1]);
            }
        }

        return $max;
    }
}

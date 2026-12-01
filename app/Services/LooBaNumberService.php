<?php

namespace App\Services;

use App\Models\Loo;
use App\Models\LooSection;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

/**
 * Generator nomor otomatis Berita Acara Pengukuran Ruang & Serah Terima Ruang
 * dengan format resmi `001 / TC / XII / 26` (reset per bulan per cabang).
 */
class LooBaNumberService
{
    private const ROMAN = [
        1 => 'I', 'II', 'III', 'IV', 'V', 'VI',
        'VII', 'VIII', 'IX', 'X', 'XI', 'XII',
    ];

    public function formatPattern(?Carbon $date = null): string
    {
        $date ??= now()->timezone('Asia/Makassar');
        $roman = self::ROMAN[(int) $date->format('n')];
        $yy = $date->format('y');

        return "… / TC / {$roman} / {$yy}";
    }

    public function next(Loo $loo, ?Carbon $date = null): string
    {
        $date ??= now()->timezone('Asia/Makassar');
        $branchId = (int) $loo->branch_id;
        $counterCode = 'BA_TC_B'.$branchId;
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

    /**
     * Tetapkan nomor BA otomatis sekali saja (immutable setelah terbuat).
     */
    public function ensureNumbers(Loo $loo, array $data, array $existing = []): array
    {
        $existingMeasurement = trim((string) ($existing['ba_measurement_number'] ?? ''));
        $existingHandover = trim((string) ($existing['ba_handover_number'] ?? ''));

        if ($existingMeasurement !== '') {
            $data['ba_measurement_number'] = $existingMeasurement;
        } else {
            $measDate = $this->parseDate($data['measurement_date'] ?? null);
            $data['ba_measurement_number'] = $this->next($loo, $measDate);
        }

        if ($existingHandover !== '') {
            $data['ba_handover_number'] = $existingHandover;
        } else {
            $handoverDate = $this->parseDate($data['handover_signed_date'] ?? ($data['measurement_date'] ?? null));
            $data['ba_handover_number'] = $this->next($loo, $handoverDate);
        }

        return $data;
    }

    private function maxExistingSequence(int $branchId, int $month, string $yy): int
    {
        $roman = self::ROMAN[$month];
        $pattern = '/^(\d+)\s*\/\s*TC\s*\/\s*'.preg_quote($roman, '/').'\s*\/\s*'.preg_quote($yy, '/').'$/i';

        $rows = LooSection::query()
            ->where('section_key', 'pre_handover')
            ->whereHas('loo', fn ($q) => $q->where('branch_id', $branchId))
            ->pluck('data');

        $max = 0;
        foreach ($rows as $rowData) {
            if (! is_array($rowData)) {
                continue;
            }
            foreach (['ba_measurement_number', 'ba_handover_number'] as $field) {
                $val = trim((string) ($rowData[$field] ?? ''));
                if ($val !== '' && preg_match($pattern, $val, $m)) {
                    $max = max($max, (int) $m[1]);
                }
            }
        }

        return $max;
    }

    private function parseDate(mixed $raw): Carbon
    {
        if (is_string($raw) && trim($raw) !== '') {
            try {
                return Carbon::parse($raw, 'Asia/Makassar');
            } catch (\Throwable) {
                // Fallback ke tanggal saat ini jika format tanggal tidak valid.
            }
        }

        return now()->timezone('Asia/Makassar');
    }
}

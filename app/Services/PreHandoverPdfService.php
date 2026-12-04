<?php

namespace App\Services;

use App\Models\Loo;
use Barryvdh\DomPDF\Facade\Pdf;
use Barryvdh\DomPDF\PDF as DompdfWrapper;
use Carbon\Carbon;
use Illuminate\Support\Facades\Storage;

/**
 * Generator PDF resmi Berita Acara Pengukuran Ruang dan Berita Acara Serah Terima Ruang
 * (beserta halaman 2 lampiran foto dokumentasi ruang) via DomPDF untuk preview inline & unduhan.
 */
class PreHandoverPdfService
{
    private const DAYS_ID = [
        0 => 'Minggu',
        1 => 'Senin',
        2 => 'Selasa',
        3 => 'Rabu',
        4 => 'Kamis',
        5 => 'Jumat',
        6 => 'Sabtu',
    ];

    private const MONTHS_ID = [
        1 => 'Januari',
        2 => 'Februari',
        3 => 'Maret',
        4 => 'April',
        5 => 'Mei',
        6 => 'Juni',
        7 => 'Juli',
        8 => 'Agustus',
        9 => 'September',
        10 => 'Oktober',
        11 => 'November',
        12 => 'Desember',
    ];

    public function buildMeasurementPdf(Loo $loo, array $data): DompdfWrapper
    {
        return Pdf::loadView('pdf.loo-ba-pengukuran-ruang', [
            'loo' => $loo,
            'baNumber' => $this->val($data, 'ba_measurement_number', '—'),
            'fullDate' => $this->formatFullDateId($data['measurement_date'] ?? null),
            'firstParty' => [
                'name' => $this->val($data, 'first_party_name'),
                'position' => $this->val($data, 'first_party_position'),
                'address' => $this->val($data, 'first_party_address'),
                'phone' => $this->val($data, 'first_party_phone'),
            ],
            'secondParty' => [
                'name' => $this->val($data, 'second_party_name'),
                'store_name' => $this->val($data, 'second_party_store_name'),
                'position' => $this->val($data, 'second_party_position'),
                'phone' => $this->val($data, 'second_party_phone'),
                'unit_location' => $this->val($data, 'unit_location'),
                'measured_area' => $this->formatAreaNumber($data['measured_area_sqm'] ?? null),
            ],
        ])->setPaper('a4', 'portrait');
    }

    public function buildHandoverPdf(Loo $loo, array $data): DompdfWrapper
    {
        $photos = array_values(array_filter(
            is_array($data['room_photos'] ?? null) ? $data['room_photos'] : [],
            fn ($p) => is_string($p) && $p !== ''
        ));

        $kwhRaw = trim((string) ($data['electric_kwh'] ?? ''));
        $kwh = $kwhRaw === ''
            ? '- Kwh'
            : (stripos($kwhRaw, 'kwh') !== false ? $kwhRaw : "{$kwhRaw} Kwh");

        $docNoteRaw = trim((string) ($data['documentation_note'] ?? ''));
        $docNote = $docNoteRaw !== '' ? $docNoteRaw : ($photos !== [] ? 'Terlampir' : '-');

        $checklistRows = [
            ['1.', 'Lokasi Unit', '', ''],
            ['', '- Lantai', ':', $this->val($data, 'unit_floor')],
            ['', '- Blok', ':', $this->val($data, 'unit_block')],
            ['', '- Nomor', ':', $this->val($data, 'unit_number')],
            ['2.', 'Kondisi Plafond', ':', $this->val($data, 'condition_ceiling')],
            ['3.', 'Kondisi Lantai', ':', $this->val($data, 'condition_floor')],
            ['4.', 'Kondisi Dinding', ':', $this->val($data, 'condition_wall')],
            ['5.', 'Kondisi Pintu', ':', $this->val($data, 'condition_door')],
            ['6.', 'Kondisi Listrik', '', ''],
            ['', '- Meter Listrik', ':', $this->val($data, 'electric_meter')],
            ['', '- Angka Kwh Meter', ':', $kwh],
            ['', '- Sakelar', ':', $this->val($data, 'electric_switch')],
            ['', '- MCB', ':', $this->val($data, 'electric_mcb')],
            ['7.', 'Kondisi Mekanikal', '', ''],
            ['', '- Ducting', ':', $this->val($data, 'mech_ducting')],
            ['', '- Sprinkler', ':', $this->val($data, 'mech_sprinkler')],
            ['', '- Smoke Detector', ':', $this->val($data, 'mech_smoke_detector')],
            ['8.', 'Kondisi Shopfront', ':', $this->val($data, 'condition_shopfront')],
            ['9.', 'Kunci', ':', $this->val($data, 'keys_condition')],
            ['10.', 'Dokumentasi', ':', $docNote],
        ];

        $city = trim((string) ($data['handover_city'] ?? '')) ?: ($loo->branch?->name ?? 'Banjarmasin');
        $signedDate = $this->formatDateId($data['handover_signed_date'] ?? ($data['measurement_date'] ?? null));

        $locationUpper = mb_strtoupper(trim((string) ($data['unit_location'] ?? '')), 'UTF-8');
        $docHeading = $locationUpper !== ''
            ? "DOKUMENTASI RUANG {$locationUpper}"
            : 'DOKUMENTASI RUANG';

        return Pdf::loadView('pdf.loo-ba-serah-terima-ruang', [
            'loo' => $loo,
            'baNumber' => $this->val($data, 'ba_handover_number', '—'),
            'fullDate' => $this->formatFullDateId($data['measurement_date'] ?? null),
            'cityDate' => "{$city}, {$signedDate}",
            'firstParty' => [
                'name' => $this->val($data, 'first_party_name'),
                'position' => $this->val($data, 'first_party_position'),
                'address' => $this->val($data, 'first_party_address'),
                'phone' => $this->val($data, 'first_party_phone'),
            ],
            'secondParty' => [
                'name' => $this->val($data, 'second_party_name'),
                'store_name' => $this->val($data, 'second_party_store_name'),
                'position' => $this->val($data, 'second_party_position'),
                'unit_location' => $this->val($data, 'unit_location'),
                'measured_area' => $this->formatAreaNumber($data['measured_area_sqm'] ?? null),
                'phone' => $this->val($data, 'second_party_phone'),
            ],
            'checklistRows' => $checklistRows,
            'docHeading' => $docHeading,
            'photoDataUris' => $this->preparePhotoDataUris($photos),
        ])->setPaper('a4', 'portrait');
    }

    /**
     * Konversi foto ruang tersimpan di disk public ke data URI base64 agar DomPDF selalu
     * dapat merender gambar (termasuk foto WebP dari kamera HP yang dikonversi ke JPEG).
     *
     * @return array<int, string>
     */
    private function preparePhotoDataUris(array $paths): array
    {
        $uris = [];
        $disk = Storage::disk('public');

        foreach ($paths as $path) {
            if (! $disk->exists($path)) {
                continue;
            }

            $absPath = $disk->path($path);
            $ext = strtolower(pathinfo($absPath, PATHINFO_EXTENSION));

            if ($ext === 'webp' && function_exists('imagecreatefromwebp')) {
                $im = @imagecreatefromwebp($absPath);
                if (! $im) {
                    continue;
                }
                ob_start();
                imagejpeg($im, null, 85);
                $bytes = ob_get_clean();
                imagedestroy($im);
                if (is_string($bytes) && $bytes !== '') {
                    $uris[] = 'data:image/jpeg;base64,'.base64_encode($bytes);
                }
                continue;
            }

            $info = @getimagesize($absPath);
            if (! $info || empty($info['mime'])) {
                continue;
            }

            $raw = @file_get_contents($absPath);
            if (is_string($raw) && $raw !== '') {
                $uris[] = 'data:'.$info['mime'].';base64,'.base64_encode($raw);
            }
        }

        return $uris;
    }

    private function formatFullDateId(?string $raw): string
    {
        if (! $raw) {
            return '—';
        }

        try {
            $date = Carbon::parse($raw);
        } catch (\Throwable) {
            return (string) $raw;
        }

        $dayName = self::DAYS_ID[(int) $date->dayOfWeek] ?? '';
        $monthName = self::MONTHS_ID[(int) $date->month] ?? '';

        return trim("{$dayName}, {$date->format('d')} {$monthName} {$date->year}");
    }

    private function formatDateId(?string $raw): string
    {
        if (! $raw) {
            return '—';
        }

        try {
            $date = Carbon::parse($raw);
        } catch (\Throwable) {
            return (string) $raw;
        }

        $monthName = self::MONTHS_ID[(int) $date->month] ?? '';

        return trim("{$date->format('d')} {$monthName} {$date->year}");
    }

    private function formatAreaNumber(mixed $value): string
    {
        if ($value === null || $value === '' || ! is_numeric($value)) {
            return '—';
        }

        $num = round((float) $value, 2);
        if (abs($num - round($num)) < 0.005) {
            return (string) (int) round($num);
        }

        return str_replace('.', ',', rtrim(rtrim(number_format($num, 2, '.', ''), '0'), '.'));
    }

    private function val(array $data, string $key, string $fallback = '-'): string
    {
        $v = trim((string) ($data[$key] ?? ''));

        return $v !== '' ? $v : $fallback;
    }
}

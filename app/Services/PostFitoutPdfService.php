<?php

namespace App\Services;

use App\Models\Loo;
use Barryvdh\DomPDF\Facade\Pdf;
use Barryvdh\DomPDF\PDF as DompdfWrapper;
use Carbon\Carbon;
use Illuminate\Support\Facades\Storage;

/**
 * Generator PDF resmi "CHECK LIST TOKO — SETELAH SELESAI FIT OUT"
 * beserta lampiran galeri foto dokumentasi (maks. 20 foto, 6 foto/halaman A4)
 * dan stempel pengesahan digital tiap departemen + Mengetahui.
 */
class PostFitoutPdfService
{
    public const MAX_PHOTOS = 20;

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

    public function __construct(
        private LooPreHandoverService $preHandover,
    ) {}

    /**
     * Cek kesiapan unduh dokumen Setelah Fitout:
     * seluruh divisi harus terisi lengkap (Ok/Tidak) dan minimal 1 foto dokumentasi tersimpan.
     */
    public function readiness(array $sectionData, array $config): array
    {
        $checklistField = collect($config['fields'] ?? [])->firstWhere('type', 'checklist_table');
        $departments = $checklistField['departments'] ?? [];
        $checklist = is_array($sectionData['checklist'] ?? null) ? $sectionData['checklist'] : [];

        $totalDepts = count($departments);
        $completedDepts = 0;
        $signedDepts = 0;
        $incompleteLabels = [];

        foreach ($departments as $dept) {
            $deptKey = $dept['key'];
            $itemsConfig = $dept['items'] ?? [];
            $savedItems = $checklist[$deptKey]['items'] ?? [];

            $totalItems = count($itemsConfig);
            $filledItems = 0;
            foreach (array_keys($itemsConfig) as $itemKey) {
                if (in_array($savedItems[$itemKey]['status'] ?? null, ['Ok', 'Tidak'], true)) {
                    $filledItems++;
                }
            }

            if ($totalItems > 0 && $filledItems >= $totalItems) {
                $completedDepts++;
            } else {
                $incompleteLabels[] = $dept['label'];
            }

            if (! empty($checklist[$deptKey]['signoff']['signed'])) {
                $signedDepts++;
            }
        }

        $photos = $this->extractPhotoPaths($sectionData);
        $photoCount = count($photos);
        $allDeptsFilled = $totalDepts > 0 && $completedDepts >= $totalDepts;
        $hasPhotos = $photoCount >= 1;

        return [
            'ready' => $allDeptsFilled && $hasPhotos,
            'all_departments_filled' => $allDeptsFilled,
            'completed_departments' => $completedDepts,
            'total_departments' => $totalDepts,
            'incomplete_departments' => $incompleteLabels,
            'signed_departments' => $signedDepts,
            'photo_count' => $photoCount,
            'max_photos' => self::MAX_PHOTOS,
            'has_photos' => $hasPhotos,
        ];
    }

    public function buildPdf(Loo $loo, array $sectionData, array $config): DompdfWrapper
    {
        $loo->loadMissing(['branch', 'tenant', 'unit', 'sections']);

        $sectionsByKey = $loo->sections->keyBy('section_key');
        $preData = $sectionsByKey->get('pre_handover')?->data ?? [];
        $acctData = $sectionsByKey->get('biaya_termin')?->data ?? [];
        $ctx = $this->preHandover->buildContext($loo);

        $storeName = trim((string) ($preData['second_party_store_name'] ?? ''))
            ?: ($loo->tenant?->name ?? $loo->prospective_tenant_name ?? '-');

        $unitLocation = trim((string) ($preData['unit_location'] ?? ''))
            ?: ($ctx['tenant_division']['formatted_location'] ?? '')
            ?: ($loo->unit?->unit_code ?? '-');

        $rawArea = $preData['measured_area_sqm'] ?? ($acctData['area_sqm_loo'] ?? null);
        $areaText = $this->formatAreaNumber($rawArea);

        $city = trim((string) ($preData['handover_city'] ?? ''))
            ?: ($loo->branch?->name ?? 'Banjarmasin');

        $checklistField = collect($config['fields'] ?? [])->firstWhere('type', 'checklist_table');
        $departmentsConfig = $checklistField['departments'] ?? [];
        $checklistData = is_array($sectionData['checklist'] ?? null) ? $sectionData['checklist'] : [];

        $departments = [];
        foreach ($departmentsConfig as $index => $dept) {
            $deptKey = $dept['key'];
            $savedDept = $checklistData[$deptKey] ?? [];
            $savedItems = $savedDept['items'] ?? [];
            $signoff = is_array($savedDept['signoff'] ?? null) ? $savedDept['signoff'] : [];

            $rows = [];
            foreach ($dept['items'] ?? [] as $itemKey => $itemLabel) {
                $item = $savedItems[$itemKey] ?? [];
                $rows[] = [
                    'label' => $itemLabel,
                    'status' => $item['status'] ?? null,
                    'keterangan' => trim((string) ($item['keterangan'] ?? '')),
                ];
            }

            $signedAtWita = $this->formatDateTimeWita($signoff['signed_at'] ?? null);
            $departments[] = [
                'number' => $index + 1,
                'key' => $deptKey,
                'label' => $dept['label'],
                'rows' => $rows,
                'signoff' => [
                    'signed' => ! empty($signoff['signed']),
                    'name' => trim((string) ($signoff['name'] ?? '')),
                    'position' => trim((string) ($signoff['position'] ?? '')) ?: $dept['label'],
                    'day' => trim((string) ($signoff['day'] ?? '')),
                    'date_formatted' => $this->formatDateId($signoff['date'] ?? null),
                    'signed_at_wita' => $signedAtWita,
                    'verification_code' => trim((string) ($signoff['verification_code'] ?? '')),
                ],
            ];
        }

        $footerRaw = is_array($checklistData['footer'] ?? null) ? $checklistData['footer'] : [];
        $footerDate = $footerRaw['date']
            ?? (! empty($footerRaw['gm_approved_at']) ? substr((string) $footerRaw['gm_approved_at'], 0, 10) : null)
            ?? now('Asia/Makassar')->format('Y-m-d');

        $footer = [
            'city_date' => "{$city}, ".$this->formatDateId($footerDate),
            'tenant_signed' => ! empty($footerRaw['tenant_signed']),
            'tenant_name' => trim((string) ($footerRaw['tenant_name'] ?? '')) ?: $storeName,
            'tenant_signed_at_wita' => $this->formatDateTimeWita($footerRaw['tenant_signed_at'] ?? null),
            'tenant_recorded_by_name' => trim((string) ($footerRaw['tenant_recorded_by_name'] ?? '')),
            'tenant_verification_code' => trim((string) ($footerRaw['tenant_verification_code'] ?? '')),
            'gm_approved' => ! empty($footerRaw['gm_approved']),
            'gm_name' => trim((string) ($footerRaw['gm_name'] ?? '')),
            'gm_position' => trim((string) ($footerRaw['gm_position'] ?? '')) ?: 'Deputy General Manager',
            'gm_approved_at_wita' => $this->formatDateTimeWita($footerRaw['gm_approved_at'] ?? null),
            'gm_verification_code' => trim((string) ($footerRaw['gm_verification_code'] ?? '')),
        ];

        $photos = array_slice($this->extractPhotoPaths($sectionData), 0, self::MAX_PHOTOS);
        $photoDataUris = $this->preparePhotoDataUris($photos);

        return Pdf::loadView('pdf.loo-checklist-setelah-fitout', [
            'loo' => $loo,
            'logoData' => $this->loadLogoDataUri(),
            'branchName' => $loo->branch?->company_name ?: ($loo->branch?->name ?? 'Duta Mall'),
            'storeName' => $storeName,
            'unitLocation' => $unitLocation,
            'unitLocationUpper' => mb_strtoupper($unitLocation, 'UTF-8'),
            'areaText' => $areaText,
            'departments' => $departments,
            'notes' => trim((string) ($sectionData['notes'] ?? '')),
            'footer' => $footer,
            'photoPages' => array_chunk($photoDataUris, 6),
            'totalPhotos' => count($photoDataUris),
            'printedAt' => now('Asia/Makassar')->format('d/m/Y H:i').' WITA',
        ])->setPaper('a4', 'portrait');
    }

    /**
     * @return array<int, string>
     */
    private function extractPhotoPaths(array $sectionData): array
    {
        return array_values(array_filter(
            is_array($sectionData['fitout_photos'] ?? null) ? $sectionData['fitout_photos'] : [],
            fn ($p) => is_string($p) && $p !== ''
        ));
    }

    /**
     * Optimalkan foto dokumentasi (resize max 1000px + JPEG q78 via GD) agar
     * 20 foto tetap ringan, tajam, dan cepat dirender oleh DomPDF.
     *
     * @return array<int, array{index: int, uri: string}>
     */
    private function preparePhotoDataUris(array $paths): array
    {
        $items = [];
        $disk = Storage::disk('public');
        $idx = 1;

        foreach ($paths as $path) {
            if (! $disk->exists($path)) {
                continue;
            }

            $absPath = $disk->path($path);
            $uri = $this->encodeResizedImage($absPath, 1000, 78);
            if ($uri !== null) {
                $items[] = [
                    'index' => $idx++,
                    'uri' => $uri,
                ];
            }
        }

        return $items;
    }

    private function encodeResizedImage(string $absPath, int $maxSide, int $quality): ?string
    {
        $info = @getimagesize($absPath);
        if (! $info || empty($info['mime'])) {
            return null;
        }

        $mime = strtolower((string) $info['mime']);
        $src = match ($mime) {
            'image/jpeg', 'image/jpg' => function_exists('imagecreatefromjpeg') ? @imagecreatefromjpeg($absPath) : false,
            'image/png' => function_exists('imagecreatefrompng') ? @imagecreatefrompng($absPath) : false,
            'image/webp' => function_exists('imagecreatefromwebp') ? @imagecreatefromwebp($absPath) : false,
            default => false,
        };

        if ($src) {
            $w = imagesx($src);
            $h = imagesy($src);
            $scale = ($w > 0 && $h > 0) ? min(1.0, $maxSide / max($w, $h)) : 1.0;
            $newW = max(1, (int) round($w * $scale));
            $newH = max(1, (int) round($h * $scale));

            $canvas = imagecreatetruecolor($newW, $newH);
            $white = imagecolorallocate($canvas, 255, 255, 255);
            imagefill($canvas, 0, 0, $white);
            imagecopyresampled($canvas, $src, 0, 0, 0, 0, $newW, $newH, $w, $h);
            imagedestroy($src);

            ob_start();
            imagejpeg($canvas, null, $quality);
            $bytes = ob_get_clean();
            imagedestroy($canvas);

            if (is_string($bytes) && $bytes !== '') {
                return 'data:image/jpeg;base64,'.base64_encode($bytes);
            }
        }

        if ($mime === 'image/webp') {
            return null;
        }

        $raw = @file_get_contents($absPath);

        return is_string($raw) && $raw !== ''
            ? 'data:'.$mime.';base64,'.base64_encode($raw)
            : null;
    }

    private function loadLogoDataUri(): ?string
    {
        $logoPath = public_path('images/logo.png');
        if (! is_file($logoPath)) {
            return null;
        }

        $raw = @file_get_contents($logoPath);

        return is_string($raw) && $raw !== ''
            ? 'data:image/png;base64,'.base64_encode($raw)
            : null;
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

        $month = self::MONTHS_ID[(int) $date->month] ?? '';

        return trim("{$date->format('d')} {$month} {$date->year}");
    }

    private function formatDateTimeWita(?string $raw): ?string
    {
        if (! $raw) {
            return null;
        }

        try {
            return Carbon::parse($raw)->timezone('Asia/Makassar')->format('d/m/Y H:i').' WITA';
        } catch (\Throwable) {
            return null;
        }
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
}

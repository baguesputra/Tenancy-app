<?php

namespace App\Services;

use App\Models\Loo;
use Carbon\Carbon;
use Illuminate\Support\Facades\Storage;
use PhpOffice\PhpWord\ComplexType\TblWidth;
use PhpOffice\PhpWord\IOFactory;
use PhpOffice\PhpWord\PhpWord;
use PhpOffice\PhpWord\Settings;
use PhpOffice\PhpWord\SimpleType\Jc;
use PhpOffice\PhpWord\SimpleType\JcTable;

class PreHandoverWordService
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

    private const NO_BORDER_TABLE = [
        'borderTopSize' => 0,
        'borderTopColor' => 'FFFFFF',
        'borderBottomSize' => 0,
        'borderBottomColor' => 'FFFFFF',
        'borderLeftSize' => 0,
        'borderLeftColor' => 'FFFFFF',
        'borderRightSize' => 0,
        'borderRightColor' => 'FFFFFF',
        'borderInsideHSize' => 0,
        'borderInsideHColor' => 'FFFFFF',
        'borderInsideVSize' => 0,
        'borderInsideVColor' => 'FFFFFF',
    ];

    public function generateMeasurementDoc(Loo $loo, array $data): string
    {
        Settings::setOutputEscapingEnabled(true);

        $phpWord = new PhpWord;
        $phpWord->setDefaultFontName('Tahoma');
        $phpWord->setDefaultFontSize(11);

        $section = $phpWord->addSection([
            'paperSize' => 'A4',
            'marginTop' => 2000,
            'marginBottom' => 1134,
            'marginLeft' => 1701,
            'marginRight' => 1417,
        ]);

        $centerTight = ['alignment' => Jc::CENTER, 'spaceBefore' => 0, 'spaceAfter' => 0];
        $section->addText('BERITA ACARA', ['bold' => true, 'size' => 20], $centerTight);
        $section->addText('PENGUKURAN RUANG', ['bold' => true, 'size' => 20], $centerTight);
        $section->addText(
            'No. '.$this->val($data, 'ba_measurement_number', '—'),
            ['bold' => true, 'size' => 11],
            ['alignment' => Jc::CENTER, 'spaceBefore' => 40, 'spaceAfter' => 240]
        );

        $bodyPara = ['alignment' => Jc::BOTH, 'spaceBefore' => 0, 'spaceAfter' => 120, 'lineHeight' => 1.15];
        $openRun = $section->addTextRun($bodyPara);
        $openRun->addText('Pada hari ');
        $openRun->addText($this->formatFullDateId($data['measurement_date'] ?? null), ['bold' => true]);
        $openRun->addText(' kami yang bertanda tangan di bawah ini:');

        $this->addPartyTable($section, [
            ['Nama', $this->val($data, 'first_party_name')],
            ['Jabatan', $this->val($data, 'first_party_position')],
            ['Alamat', $this->val($data, 'first_party_address')],
            ['Telp & Fax', $this->val($data, 'first_party_phone')],
        ], [1900, 260, 6600], 11);

        $p1Run = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceBefore' => 80, 'spaceAfter' => 140]);
        $p1Run->addText('Selanjutnya disebut ');
        $p1Run->addText('PIHAK PERTAMA', ['bold' => true]);
        $p1Run->addText('.');

        $this->addPartyTable($section, [
            ['Nama', $this->val($data, 'second_party_name')],
            ['Nama Toko', $this->val($data, 'second_party_store_name')],
            ['Jabatan', $this->val($data, 'second_party_position')],
            ['Telp & Fax', $this->val($data, 'second_party_phone')],
            ['Lokasi Unit', $this->val($data, 'unit_location')],
            ['Luas Area', ['__area__' => $data['measured_area_sqm'] ?? null]],
        ], [1900, 260, 6600], 11);

        $p2Run = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceBefore' => 80, 'spaceAfter' => 180]);
        $p2Run->addText('Selanjutnya disebut ');
        $p2Run->addText('PIHAK KEDUA', ['bold' => true]);
        $p2Run->addText('.');

        $stmt1 = $section->addTextRun($bodyPara);
        $stmt1->addText('PIHAK PERTAMA', ['bold' => true]);
        $stmt1->addText(' telah melakukan pengukuran ulang ruang bersama seperti yang tersebut di atas kepada ');
        $stmt1->addText('PIHAK KEDUA', ['bold' => true]);
        $stmt1->addText('. Dan ');
        $stmt1->addText('PIHAK KEDUA', ['bold' => true]);
        $stmt1->addText(' menyetujui hasil pengukuran ulang tersebut diatas.');

        $stmt2 = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceBefore' => 40, 'spaceAfter' => 360, 'lineHeight' => 1.15]);
        $stmt2->addText('Demikian berita acara pengukuran ruang ini dibuat oleh ');
        $stmt2->addText('PIHAK PERTAMA', ['bold' => true]);
        $stmt2->addText(' dan ');
        $stmt2->addText('PIHAK KEDUA', ['bold' => true]);
        $stmt2->addText(' untuk dapat dipergunakan sebagaimana mestinya.');

        $this->addSignatureBlock($section, $data, 11);

        return $this->writeTempDocx($phpWord, "ba-pengukuran-{$loo->id}");
    }

    public function generateHandoverDoc(Loo $loo, array $data): string
    {
        Settings::setOutputEscapingEnabled(true);

        $phpWord = new PhpWord;
        $phpWord->setDefaultFontName('Tahoma');
        $phpWord->setDefaultFontSize(10);

        $section = $phpWord->addSection([
            'paperSize' => 'A4',
            'marginTop' => 1500,
            'marginBottom' => 1050,
            'marginLeft' => 1700,
            'marginRight' => 1500,
        ]);

        $centerTight = ['alignment' => Jc::CENTER, 'spaceBefore' => 0, 'spaceAfter' => 0];
        $section->addText('BERITA ACARA', ['bold' => true, 'size' => 18], $centerTight);
        $section->addText('SERAH TERIMA RUANG', ['bold' => true, 'size' => 18], $centerTight);
        $section->addText(
            'No. '.$this->val($data, 'ba_handover_number', '—'),
            ['bold' => true, 'size' => 10.5],
            ['alignment' => Jc::CENTER, 'spaceBefore' => 20, 'spaceAfter' => 140]
        );

        $openRun = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceBefore' => 0, 'spaceAfter' => 80]);
        $openRun->addText('Pada hari ');
        $openRun->addText($this->formatFullDateId($data['measurement_date'] ?? null), ['bold' => true]);
        $openRun->addText(' Yang bertanda tangan di bawah ini:');

        $this->addPartyTable($section, [
            ['Nama', $this->val($data, 'first_party_name')],
            ['Jabatan/Pekerjaan', $this->val($data, 'first_party_position')],
            ['Alamat', $this->val($data, 'first_party_address')],
            ['Telp & Fax', $this->val($data, 'first_party_phone')],
        ], [2350, 240, 6100], 10);

        $p1Run = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceBefore' => 60, 'spaceAfter' => 80]);
        $p1Run->addText('Selanjutnya disebut ');
        $p1Run->addText('“PIHAK PERTAMA”', ['bold' => true]);
        $p1Run->addText(' (yang menyerahkan).');

        $section->addText(
            'Telah melaksanakan penyerahan/serah terima ruang kepada:',
            ['bold' => true, 'size' => 10],
            ['alignment' => Jc::BOTH, 'spaceBefore' => 20, 'spaceAfter' => 60]
        );

        $this->addPartyTable($section, [
            ['Nama', $this->val($data, 'second_party_name')],
            ['Nama Tenant', $this->val($data, 'second_party_store_name')],
            ['Jabatan/Pekerjaan', $this->val($data, 'second_party_position')],
            ['Lokasi Toko', $this->val($data, 'unit_location')],
            ['Luas', ['__area__' => $data['measured_area_sqm'] ?? null]],
            ['Telp & Fax', $this->val($data, 'second_party_phone')],
        ], [2350, 240, 6100], 10);

        $p2Run = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceBefore' => 60, 'spaceAfter' => 90]);
        $p2Run->addText('Selanjutnya disebut “');
        $p2Run->addText('PIHAK KEDUA', ['bold' => true]);
        $p2Run->addText('” (yang menerima).');

        $stmt1 = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceBefore' => 0, 'spaceAfter' => 70]);
        $stmt1->addText('“PIHAK PERTAMA”', ['bold' => true]);
        $stmt1->addText(' telah melakukan serah terima ruang seperti yang tersebut di atas kepada “');
        $stmt1->addText('PIHAK KEDUA', ['bold' => true]);
        $stmt1->addText('”');

        $stmt2 = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceBefore' => 0, 'spaceAfter' => 110]);
        $stmt2->addText('“PIHAK KEDUA”', ['bold' => true]);
        $stmt2->addText(' wajib mengosongkan daerah tersebut, membersihkannya, dan melakukan pengembalian setelah selesai masa sewa.');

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

        $table = $section->addTable(array_merge(self::NO_BORDER_TABLE, [
            'cellMarginTop' => 18,
            'cellMarginBottom' => 18,
            'cellMarginLeft' => 40,
            'cellMarginRight' => 40,
        ]));
        $cellTight = ['spaceBefore' => 0, 'spaceAfter' => 0, 'lineHeight' => 1.1];
        $font10 = ['size' => 10];
        foreach ($checklistRows as [$num, $label, $colon, $value]) {
            $row = $table->addRow();
            $row->addCell(420)->addText($num, $font10, $cellTight);
            $row->addCell(2750)->addText($label, $font10, $cellTight);
            $row->addCell(220)->addText($colon, $font10, $cellTight);
            $row->addCell(5300)->addText($value, $font10, $cellTight);
        }

        $section->addText(
            'Demikian berita acara serah terima ini dibuat oleh yang bersangkutan dan yang berkepentingan agar dapat dipergunakan sebagaimana mestinya. Segala hal yang terjadi setelah berita acara ini dibuat adalah di luar tanggung jawab “PIHAK PERTAMA”.',
            ['size' => 10],
            ['alignment' => Jc::BOTH, 'spaceBefore' => 120, 'spaceAfter' => 120, 'lineHeight' => 1.15]
        );

        $city = trim((string) ($data['handover_city'] ?? '')) ?: ($loo->branch?->name ?? 'Banjarmasin');
        $signedDate = $this->formatDateId($data['handover_signed_date'] ?? ($data['measurement_date'] ?? null));
        $section->addText("{$city}, {$signedDate}", ['size' => 10], ['spaceBefore' => 20, 'spaceAfter' => 140]);

        $this->addSignatureBlock($section, $data, 10, 3);

        // Halaman 2: Lampiran Dokumentasi Foto Ruang
        $section->addPageBreak();

        $locationUpper = mb_strtoupper(trim((string) ($data['unit_location'] ?? '')), 'UTF-8');
        $docHeading = $locationUpper !== ''
            ? "DOKUMENTASI RUANG {$locationUpper}"
            : 'DOKUMENTASI RUANG';

        $section->addText(
            $docHeading,
            ['bold' => true, 'underline' => 'single', 'size' => 13],
            ['alignment' => Jc::CENTER, 'spaceBefore' => 0, 'spaceAfter' => 240]
        );

        $tempImages = [];
        try {
            $resolvedImages = $this->prepareImagesForWord($photos, $tempImages);

            if ($resolvedImages === []) {
                $section->addText(
                    'Belum ada foto dokumentasi ruang yang diunggah.',
                    ['italic' => true, 'size' => 10, 'color' => '666666'],
                    ['alignment' => Jc::CENTER, 'spaceBefore' => 240]
                );
            } elseif (count($resolvedImages) === 1) {
                $img = $resolvedImages[0];
                $dims = $this->fitImageDimensions($img['path'], 360, 270);
                $section->addImage($img['path'], array_merge($dims, ['alignment' => Jc::CENTER]));
            } else {
                $imgTable = $section->addTable(array_merge(self::NO_BORDER_TABLE, [
                    'alignment' => JcTable::CENTER,
                    'cellMarginTop' => 80,
                    'cellMarginBottom' => 80,
                    'cellMarginLeft' => 80,
                    'cellMarginRight' => 80,
                ]));

                foreach (array_chunk($resolvedImages, 2) as $pair) {
                    $row = $imgTable->addRow();
                    foreach ($pair as $img) {
                        $cell = $row->addCell(4350);
                        $dims = $this->fitImageDimensions($img['path'], 210, 158);
                        $cell->addImage($img['path'], array_merge($dims, ['alignment' => Jc::CENTER]));
                    }
                    if (count($pair) === 1) {
                        $row->addCell(4350)->addText('');
                    }
                }
            }

            return $this->writeTempDocx($phpWord, "ba-serah-terima-{$loo->id}");
        } finally {
            foreach ($tempImages as $tmp) {
                if (is_file($tmp)) {
                    @unlink($tmp);
                }
            }
        }
    }

    private function addPartyTable($section, array $rows, array $widths, int $fontSize): void
    {
        $table = $section->addTable(array_merge(self::NO_BORDER_TABLE, [
            'indent' => new TblWidth(240),
            'cellMarginTop' => 25,
            'cellMarginBottom' => 25,
            'cellMarginLeft' => 40,
            'cellMarginRight' => 40,
        ]));
        $pStyle = ['spaceBefore' => 0, 'spaceAfter' => 0, 'lineHeight' => 1.15];
        $font = ['size' => $fontSize];

        foreach ($rows as [$label, $value]) {
            $row = $table->addRow();
            $row->addCell($widths[0])->addText($label, $font, $pStyle);
            $row->addCell($widths[1])->addText(':', $font, $pStyle);
            $valCell = $row->addCell($widths[2]);

            if (is_array($value) && array_key_exists('__area__', $value)) {
                $run = $valCell->addTextRun($pStyle);
                $run->addText($this->formatAreaNumber($value['__area__']).' m', $font);
                $run->addText('2', ['size' => $fontSize, 'superScript' => true]);
            } else {
                $valCell->addText((string) $value, $font, $pStyle);
            }
        }
    }

    private function addSignatureBlock($section, array $data, int $fontSize, int $blankLines = 4): void
    {
        $table = $section->addTable(array_merge(self::NO_BORDER_TABLE, [
            'cellMarginTop' => 20,
            'cellMarginBottom' => 20,
            'cellMarginLeft' => 40,
            'cellMarginRight' => 40,
        ]));

        $leftStyle = ['alignment' => Jc::LEFT, 'spaceBefore' => 0, 'spaceAfter' => 0];
        $rightStyle = ['alignment' => Jc::LEFT, 'spaceBefore' => 0, 'spaceAfter' => 0];

        $head = $table->addRow();
        $head->addCell(4600)->addText('PIHAK PERTAMA', ['size' => $fontSize], $leftStyle);
        $head->addCell(4100)->addText('PIHAK KEDUA', ['size' => $fontSize], $rightStyle);

        for ($i = 0; $i < $blankLines; $i++) {
            $spacer = $table->addRow();
            $spacer->addCell(4600)->addText(' ', ['size' => $fontSize], $leftStyle);
            $spacer->addCell(4100)->addText(' ', ['size' => $fontSize], $rightStyle);
        }

        $names = $table->addRow();
        $c1 = $names->addCell(4600);
        $c1->addText($this->val($data, 'first_party_name'), ['bold' => true, 'underline' => 'single', 'size' => $fontSize], $leftStyle);
        $c1->addText($this->val($data, 'first_party_position'), ['size' => $fontSize], $leftStyle);

        $c2 = $names->addCell(4100);
        $c2->addText($this->val($data, 'second_party_name'), ['bold' => true, 'underline' => 'single', 'size' => $fontSize], $rightStyle);
        $c2->addText($this->val($data, 'second_party_position'), ['size' => $fontSize], $rightStyle);
    }

    private function prepareImagesForWord(array $paths, array &$tempImages): array
    {
        $resolved = [];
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
                $tmpJpg = tempnam(sys_get_temp_dir(), 'ba_img_').'.jpg';
                imagejpeg($im, $tmpJpg, 88);
                imagedestroy($im);
                $tempImages[] = $tmpJpg;
                $resolved[] = ['path' => $tmpJpg];
                continue;
            }

            if (@getimagesize($absPath)) {
                $resolved[] = ['path' => $absPath];
            }
        }

        return $resolved;
    }

    private function fitImageDimensions(string $absPath, int $maxWidthPt, int $maxHeightPt): array
    {
        $info = @getimagesize($absPath);
        if (! $info || $info[0] <= 0 || $info[1] <= 0) {
            return ['width' => $maxWidthPt];
        }

        $ratio = $info[0] / $info[1];
        $width = $maxWidthPt;
        $height = (int) round($width / $ratio);

        if ($height > $maxHeightPt) {
            $height = $maxHeightPt;
            $width = (int) round($height * $ratio);
        }

        return ['width' => $width, 'height' => $height];
    }

    private function writeTempDocx(PhpWord $phpWord, string $prefix): string
    {
        $tempBase = tempnam(sys_get_temp_dir(), $prefix.'_');
        $docxPath = $tempBase.'.docx';
        @unlink($tempBase);

        IOFactory::createWriter($phpWord, 'Word2007')->save($docxPath);

        return $docxPath;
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

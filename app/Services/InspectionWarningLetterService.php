<?php

namespace App\Services;

use App\Models\Inspection;
use App\Models\InspectionFinding;
use App\Models\InspectionWarningLetter;
use App\Models\Tenant;
use App\Models\Unit;
use App\Models\User;
use Barryvdh\DomPDF\Facade\Pdf;
use Barryvdh\DomPDF\PDF as DompdfWrapper;
use Carbon\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use PhpOffice\PhpWord\IOFactory;
use PhpOffice\PhpWord\PhpWord;
use PhpOffice\PhpWord\Settings;
use PhpOffice\PhpWord\SimpleType\Jc;

/**
 * Layanan pembuatan, penyimpanan, PDF, dan Word (.docx) Surat Teguran Sidak
 * berdasarkan format resmi `docs/Teguran Sidak.docx`.
 */
class InspectionWarningLetterService
{
    private const MONTHS_ID = [
        1 => 'Januari', 2 => 'Februari', 3 => 'Maret', 4 => 'April',
        5 => 'Mei', 6 => 'Juni', 7 => 'Juli', 8 => 'Agustus',
        9 => 'September', 10 => 'Oktober', 11 => 'November', 12 => 'Desember',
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

    public function __construct(
        private InspectionWarningNumberService $numberService,
    ) {}

    public function buildUnitLocation(?Tenant $tenant): string
    {
        if (! $tenant) {
            return '';
        }

        $tenancy = $tenant->activeTenancy;
        if (! $tenancy) {
            return '';
        }

        $groupUnits = $tenancy->unitGroup?->units ?? collect();
        if ($groupUnits->isNotEmpty()) {
            return $this->formatGroupedUnits($groupUnits);
        }

        if ($tenancy->unit) {
            return $this->formatGroupedUnits(collect([$tenancy->unit]));
        }

        return '';
    }

    /**
     * Format daftar unit seperti: "Lantai 1 Blok B No. 009, 010 dan Blok T No. 022, 023".
     *
     * @param  Collection<int, Unit>  $units
     */
    private function formatGroupedUnits(Collection $units): string
    {
        $byFloor = $units
            ->sortBy(fn (Unit $u) => [
                (string) ($u->floor ?? ''),
                (string) ($u->block ?? ''),
                (string) ($u->unit_number ?? $u->unit_code),
            ])
            ->groupBy(fn (Unit $u) => trim((string) ($u->floor ?? '')));

        $floorParts = [];
        foreach ($byFloor as $floor => $floorUnits) {
            $byBlock = $floorUnits->groupBy(fn (Unit $u) => trim((string) ($u->block ?? '')));
            $blockParts = [];

            foreach ($byBlock as $block => $blockUnits) {
                $numbers = $blockUnits
                    ->map(fn (Unit $u) => trim((string) ($u->unit_number ?: $u->unit_code)))
                    ->filter()
                    ->unique()
                    ->values()
                    ->all();

                $part = [];
                if ($block !== '') {
                    $part[] = "Blok {$block}";
                }
                if ($numbers !== []) {
                    $part[] = 'No. '.implode(', ', $numbers);
                }

                $joined = trim(implode(' ', $part));
                if ($joined !== '') {
                    $blockParts[] = $joined;
                }
            }

            $blocksText = $this->joinWithDan($blockParts);
            $floorLabel = $this->formatFloorLabel((string) $floor);

            $combined = trim(implode(' ', array_filter([$floorLabel, $blocksText])));
            if ($combined !== '') {
                $floorParts[] = $combined;
            }
        }

        return implode('; ', $floorParts);
    }

    private function formatFloorLabel(string $floor): string
    {
        $floor = trim($floor);
        if ($floor === '') {
            return '';
        }

        if (preg_match('/^(Lantai|Lt\.?)\s+/i', $floor)) {
            return $floor;
        }

        return "Lantai {$floor}";
    }

    /**
     * @param  array<int, string>  $parts
     */
    private function joinWithDan(array $parts): string
    {
        $count = count($parts);
        if ($count === 0) {
            return '';
        }
        if ($count === 1) {
            return $parts[0];
        }
        if ($count === 2) {
            return "{$parts[0]} dan {$parts[1]}";
        }

        $last = array_pop($parts);

        return implode(', ', $parts).' dan '.$last;
    }

    /**
     * Daftar seluruh foto yang dimiliki sidak ini (checklist + foto lain-lain)
     * agar staf dapat memilih ulang atau memindahkan foto antar poin surat teguran.
     *
     * @return array<int, array<string, mixed>>
     */
    public function availablePhotos(Inspection $inspection): array
    {
        $inspection->loadMissing(['answers.photos', 'extraPhotos']);

        $itemLabels = [];
        foreach ($inspection->checklist_snapshot['sections'] ?? [] as $section) {
            foreach ($section['items'] ?? [] as $item) {
                $itemLabels[(string) ($item['id'] ?? '')] = $item['label'] ?? $item['question'] ?? 'Item Checklist';
            }
        }

        $photos = [];
        foreach ($inspection->answers as $answer) {
            $label = $itemLabels[(string) $answer->checklist_item_id] ?? 'Temuan Checklist';
            foreach ($answer->photos as $photo) {
                $photos[] = [
                    'path' => $photo->path,
                    'url' => '/storage/'.ltrim($photo->path, '/'),
                    'label' => $label,
                    'source_type' => 'answer',
                    'source_id' => (string) $answer->id,
                ];
            }
        }

        foreach ($inspection->extraPhotos as $extra) {
            $photos[] = [
                'path' => $extra->path,
                'url' => '/storage/'.ltrim($extra->path, '/'),
                'label' => trim((string) $extra->description) ?: 'Foto Lain-lain',
                'source_type' => 'extra_photo',
                'source_id' => (string) $extra->id,
            ];
        }

        return $photos;
    }

    /**
     * Data awal (pre-fill) surat teguran dari hasil sidak + default cabang.
     *
     * @return array<string, mixed>
     */
    public function buildDraft(Inspection $inspection): array
    {
        $inspection->loadMissing([
            'tenant.productCategory',
            'tenant.branch',
            'tenant.activeTenancy.unit',
            'tenant.activeTenancy.unitGroup.units',
            'session.branch',
            'answers.photos',
            'extraPhotos',
            'findings',
        ]);

        $tenant = $inspection->tenant;
        $branch = $tenant?->branch ?? $inspection->session?->branch;
        $branchId = (int) ($branch?->id ?? $inspection->session?->branch_id ?? 1);
        $branchCode = strtoupper((string) ($branch?->code ?? ''));
        $defaults = config("inspection_warning.branch_defaults.{$branchCode}", config('inspection_warning.branch_defaults.default'));

        $today = now('Asia/Makassar');
        $due = $today->copy()->addDays(14);
        $city = trim((string) ($defaults['city'] ?: ($branch?->name ?? '')));
        $mallName = trim((string) ($branch?->company_name ?: ($defaults['mall_name'] ?? 'Duta Mall')));

        $items = $this->extractDraftItems($inspection);
        $categoryLabel = trim((string) ($tenant?->productCategory?->name ?? ''));
        $subject = 'Teguran Sidak Ke- I Tenant'.($categoryLabel !== '' ? ' '.$categoryLabel : '');

        return [
            'letter_number' => $this->numberService->previewNext($branchId, $today),
            'subject' => $subject,
            'warning_level' => 1,
            'issued_date' => $today->toDateString(),
            'due_date' => $due->toDateString(),
            'previous_letter_number' => '',
            'previous_letter_date' => '',
            'previous_letter_subject' => '',
            'city' => $city,
            'mall_name' => $mallName,
            'tenant_name_snapshot' => $tenant?->name ?? 'Tenant',
            'tenant_category_label' => $categoryLabel,
            'unit_location_snapshot' => $this->buildUnitLocation($tenant),
            'office_phone' => $defaults['office_phone'] ?? '',
            'signer_left_name' => $defaults['signer_left_name'] ?? '',
            'signer_left_position' => $defaults['signer_left_position'] ?? 'Spv. Tenancy & FO Department',
            'signer_right_name' => $defaults['signer_right_name'] ?? '',
            'signer_right_position' => $defaults['signer_right_position'] ?? 'Deputy General Manager',
            'cc_list' => array_values($defaults['cc_list'] ?? []),
            'letterhead_mode' => 'preprinted',
            'sync_capa_due_date' => true,
            'items' => $items,
        ];
    }

    /**
     * Data awal (pre-fill) eskalasi Surat Teguran Ke-II dari Surat Teguran Ke-I.
     *
     * @return array<string, mixed>
     */
    public function buildEscalationDraft(Inspection $inspection, InspectionWarningLetter $level1): array
    {
        $inspection->loadMissing([
            'tenant.branch',
            'session.branch',
            'findings',
        ]);

        $branch = $inspection->tenant?->branch ?? $inspection->session?->branch;
        $branchId = (int) ($branch?->id ?? $level1->branch_id ?? $inspection->session?->branch_id ?? 1);
        $branchCode = strtoupper((string) ($branch?->code ?? ''));
        $defaults = config("inspection_warning.branch_defaults.{$branchCode}", config('inspection_warning.branch_defaults.default'));

        $today = now('Asia/Makassar');
        $due = $today->copy()->addDays(7);

        $ccLevel2 = $defaults['cc_list_level_2'] ?? ['Direksi'];
        $verifiedFindingIds = $inspection->findings
            ->where('status', 'verified')
            ->pluck('id')
            ->map(fn ($id) => (string) $id)
            ->all();

        $level1Items = is_array($level1->items) ? $level1->items : [];
        $allWithPhotos = array_values(array_filter(
            $level1Items,
            fn ($row) => is_array($row) && count(array_filter($row['photo_paths'] ?? [])) > 0
        ));

        $unresolvedWithPhotos = array_values(array_filter($allWithPhotos, function ($row) use ($verifiedFindingIds) {
            if (($row['source_type'] ?? '') === 'finding' && ! empty($row['source_id'])) {
                return ! in_array((string) $row['source_id'], $verifiedFindingIds, true);
            }

            return true;
        }));

        $selectedGroups = $unresolvedWithPhotos !== [] ? $unresolvedWithPhotos : $allWithPhotos;
        $draftItems = array_map(fn ($row) => [
            'text' => trim((string) ($row['photo_title'] ?? '')) ?: trim((string) ($row['text'] ?? 'Kondisi Temuan')),
            'photo_title' => trim((string) ($row['photo_title'] ?? '')) ?: Str::limit(trim((string) ($row['text'] ?? 'Kondisi Temuan')), 65, ''),
            'source_type' => (string) ($row['source_type'] ?? 'manual'),
            'source_id' => isset($row['source_id']) && $row['source_id'] !== '' ? (string) $row['source_id'] : null,
            'photo_paths' => array_values(array_filter($row['photo_paths'] ?? [])),
        ], $selectedGroups);

        $tenantName = $level1->tenant_name_snapshot;

        return [
            'letter_number' => $this->numberService->previewNext($branchId, $today),
            'subject' => "Teguran Ke-II Tindak Lanjut Hasil Sidak Tenant {$tenantName}",
            'warning_level' => 2,
            'issued_date' => $today->toDateString(),
            'due_date' => $due->toDateString(),
            'previous_letter_number' => $level1->letter_number,
            'previous_letter_date' => $level1->issued_date?->toDateString() ?? '',
            'previous_letter_subject' => $level1->resolved_subject,
            'city' => $level1->city,
            'mall_name' => $level1->mall_name,
            'tenant_name_snapshot' => $tenantName,
            'tenant_category_label' => $level1->tenant_category_label ?? '',
            'unit_location_snapshot' => $level1->unit_location_snapshot ?? '',
            'office_phone' => $level1->office_phone ?? '',
            'signer_left_name' => $level1->signer_left_name,
            'signer_left_position' => $level1->signer_left_position,
            'signer_right_name' => $level1->signer_right_name,
            'signer_right_position' => $level1->signer_right_position,
            'cc_list' => array_values($ccLevel2),
            'letterhead_mode' => $level1->letterhead_mode ?: 'preprinted',
            'sync_capa_due_date' => true,
            'items' => $draftItems,
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function extractDraftItems(Inspection $inspection): array
    {
        $answersByItem = $inspection->answers->keyBy('checklist_item_id');
        $findingsByItem = $inspection->findings->keyBy('checklist_item_id');
        $items = [];

        foreach ($inspection->checklist_snapshot['sections'] ?? [] as $section) {
            foreach ($section['items'] ?? [] as $cfg) {
                if (($cfg['type'] ?? null) !== 'binary_choice') {
                    continue;
                }
                $neg = $cfg['option_negative'] ?? null;
                $answer = $answersByItem->get($cfg['id'] ?? null);
                if (! $answer || $neg === null || $neg === '' || $answer->value !== $neg) {
                    continue;
                }

                $itemLabel = trim((string) ($cfg['label'] ?? $cfg['question'] ?? 'Item Temuan'));
                $finding = $findingsByItem->get($cfg['id'] ?? null);
                $note = trim((string) ($finding?->finding_note ?: $answer->note));
                $action = trim((string) ($finding?->action_required ?? ''));

                if ($note !== '' && $action !== '') {
                    $text = "{$itemLabel}: {$note} ({$action})";
                } elseif ($note !== '') {
                    $text = "{$itemLabel}: {$note}";
                } elseif ($action !== '') {
                    $text = "{$itemLabel} — {$action}";
                } else {
                    $text = "{$itemLabel} perlu perbaikan dan penyesuaian standar";
                }

                $items[] = [
                    'text' => $text,
                    'photo_title' => $this->defaultPhotoTitle($itemLabel),
                    'source_type' => 'finding',
                    'source_id' => (string) ($finding?->id ?? $answer->id),
                    'photo_paths' => $answer->photos->pluck('path')->values()->all(),
                ];
            }
        }

        foreach ($inspection->extraPhotos as $extra) {
            $desc = trim((string) $extra->description);
            $text = $desc !== '' ? $desc : 'Temuan tambahan pada unit tenant yang perlu ditindaklanjuti';
            $items[] = [
                'text' => $text,
                'photo_title' => $this->defaultPhotoTitle($desc !== '' ? Str::limit($desc, 55, '') : 'Temuan Tambahan'),
                'source_type' => 'extra_photo',
                'source_id' => (string) $extra->id,
                'photo_paths' => [$extra->path],
            ];
        }

        if ($items === [] && trim((string) $inspection->other_notes) !== '') {
            $items[] = [
                'text' => trim((string) $inspection->other_notes),
                'photo_title' => '',
                'source_type' => 'manual',
                'source_id' => null,
                'photo_paths' => [],
            ];
        }

        return $items;
    }

    private function defaultPhotoTitle(string $label): string
    {
        $clean = trim($label);
        if ($clean === '') {
            return '';
        }

        return preg_match('/^kondisi\b/i', $clean) ? $clean : "Kondisi {$clean}";
    }

    public function save(Inspection $inspection, array $data, User $user): InspectionWarningLetter
    {
        $inspection->loadMissing(['session', 'tenant']);

        $isCompleted = $inspection->status === 'completed'
            || ($inspection->session && $inspection->session->status === 'completed');

        if (! $isCompleted) {
            throw ValidationException::withMessages([
                'inspection' => 'Surat teguran sidak hanya dapat dibuat setelah sidak selesai.',
            ]);
        }

        $level = (int) ($data['warning_level'] ?? 1);
        if (! in_array($level, [1, 2], true)) {
            throw ValidationException::withMessages([
                'warning_level' => 'Tingkat surat teguran sidak hanya mendukung Ke-I dan Ke-II.',
            ]);
        }

        $allowedPhotoSet = array_flip(array_column($this->availablePhotos($inspection), 'path'));
        $normalizedItems = [];

        foreach ($data['items'] ?? [] as $row) {
            $paths = [];
            foreach ($row['photo_paths'] ?? [] as $path) {
                if (is_string($path) && isset($allowedPhotoSet[$path]) && ! in_array($path, $paths, true)) {
                    $paths[] = $path;
                }
            }

            $text = trim((string) ($row['text'] ?? ''));
            $photoTitle = trim((string) ($row['photo_title'] ?? ''));

            if ($level === 1) {
                if ($text === '') {
                    continue;
                }
            } else {
                // Surat Teguran II (1B): items digunakan khusus untuk pengelompokan Lampiran Foto.
                if ($paths === []) {
                    continue;
                }
                if ($text === '') {
                    $text = $photoTitle !== '' ? $photoTitle : 'Kondisi Temuan';
                }
            }

            $normalizedItems[] = [
                'text' => $text,
                'photo_title' => $photoTitle,
                'source_type' => (string) ($row['source_type'] ?? 'manual'),
                'source_id' => isset($row['source_id']) && $row['source_id'] !== '' ? (string) $row['source_id'] : null,
                'photo_paths' => $paths,
            ];
        }

        if ($level === 1 && $normalizedItems === []) {
            throw ValidationException::withMessages([
                'items' => 'Minimal harus ada 1 poin temuan di surat teguran.',
            ]);
        }

        $ccList = array_values(array_filter(array_map(
            fn ($line) => trim((string) $line),
            $data['cc_list'] ?? []
        ), fn ($line) => $line !== ''));

        $branchId = (int) ($inspection->tenant?->branch_id ?? $inspection->session?->branch_id);
        $issuedDate = Carbon::parse($data['issued_date'], 'Asia/Makassar');
        $dueDate = Carbon::parse($data['due_date'], 'Asia/Makassar');
        $syncCapa = (bool) ($data['sync_capa_due_date'] ?? true);

        return DB::transaction(function () use ($inspection, $data, $user, $branchId, $level, $issuedDate, $dueDate, $ccList, $normalizedItems, $syncCapa) {
            $existingByLevel = InspectionWarningLetter::query()
                ->where('inspection_id', $inspection->id)
                ->lockForUpdate()
                ->get()
                ->keyBy('warning_level');

            $level1 = $existingByLevel->get(1);
            $level2 = $existingByLevel->get(2);

            if ($level === 1 && $level2 !== null) {
                throw ValidationException::withMessages([
                    'warning_level' => 'Surat Teguran Ke-I sudah terkunci sebagai arsip karena Teguran Ke-II telah diterbitkan.',
                ]);
            }

            if ($level === 2 && $level1 === null) {
                throw ValidationException::withMessages([
                    'warning_level' => 'Surat Teguran Ke-I harus diterbitkan terlebih dahulu sebelum eskalasi ke Teguran Ke-II.',
                ]);
            }

            $existing = $existingByLevel->get($level);

            $requestedNumber = trim((string) ($data['letter_number'] ?? ''));
            if (! $existing) {
                $preview = $this->numberService->previewNext($branchId, $issuedDate);
                if ($requestedNumber === '' || $requestedNumber === $preview) {
                    $letterNumber = $this->numberService->next($branchId, $issuedDate);
                } else {
                    $letterNumber = $requestedNumber;
                }
            } else {
                $letterNumber = $requestedNumber !== '' ? $requestedNumber : $existing->letter_number;
            }

            $tenantName = trim((string) $data['tenant_name_snapshot']);
            $cat = trim((string) ($data['tenant_category_label'] ?? ''));
            $requestedSubject = trim((string) ($data['subject'] ?? ''));
            $defaultSubject = $level === 2
                ? "Teguran Ke-II Tindak Lanjut Hasil Sidak Tenant {$tenantName}"
                : 'Teguran Sidak Ke- I Tenant'.($cat !== '' ? ' '.$cat : '');

            $prevNumber = null;
            $prevDate = null;
            $prevSubject = null;
            if ($level === 2 && $level1 !== null) {
                $prevNumber = trim((string) ($data['previous_letter_number'] ?? '')) ?: $level1->letter_number;
                $rawPrevDate = trim((string) ($data['previous_letter_date'] ?? ''));
                $prevDate = $rawPrevDate !== ''
                    ? Carbon::parse($rawPrevDate, 'Asia/Makassar')->toDateString()
                    : $level1->issued_date?->toDateString();
                $prevSubject = trim((string) ($data['previous_letter_subject'] ?? '')) ?: $level1->resolved_subject;
            }

            $payload = [
                'parent_letter_id' => $level === 2 ? $level1?->id : null,
                'tenant_id' => $inspection->tenant_id,
                'branch_id' => $branchId,
                'updated_by' => $user->id,
                'letter_number' => $letterNumber,
                'subject' => $requestedSubject !== '' ? $requestedSubject : $defaultSubject,
                'warning_level' => $level,
                'issued_date' => $issuedDate->toDateString(),
                'due_date' => $dueDate->toDateString(),
                'previous_letter_number' => $prevNumber,
                'previous_letter_date' => $prevDate,
                'previous_letter_subject' => $prevSubject,
                'city' => trim((string) $data['city']),
                'mall_name' => trim((string) $data['mall_name']),
                'tenant_name_snapshot' => $tenantName,
                'tenant_category_label' => $cat !== '' ? $cat : null,
                'unit_location_snapshot' => ($loc = trim((string) ($data['unit_location_snapshot'] ?? ''))) !== '' ? $loc : null,
                'office_phone' => ($phone = trim((string) ($data['office_phone'] ?? ''))) !== '' ? $phone : null,
                'signer_left_name' => trim((string) $data['signer_left_name']),
                'signer_left_position' => trim((string) $data['signer_left_position']),
                'signer_right_name' => trim((string) $data['signer_right_name']),
                'signer_right_position' => trim((string) $data['signer_right_position']),
                'cc_list' => $ccList,
                'letterhead_mode' => $data['letterhead_mode'] === 'digital' ? 'digital' : 'preprinted',
                'items' => $normalizedItems,
                'sync_capa_due_date' => $syncCapa,
            ];

            if ($existing) {
                $existing->update($payload);
                $letter = $existing->fresh();
            } else {
                $letter = InspectionWarningLetter::create(array_merge($payload, [
                    'inspection_id' => $inspection->id,
                    'created_by' => $user->id,
                ]));
            }

            if ($syncCapa) {
                InspectionFinding::where('inspection_id', $inspection->id)
                    ->where('status', '!=', 'verified')
                    ->update(['due_date' => $dueDate->toDateString()]);
            }

            return $letter;
        });
    }

    /**
     * @return array<string, mixed>
     */
    public function serialize(InspectionWarningLetter $letter, bool $isLocked = false): array
    {
        $items = array_map(function ($row) {
            $paths = is_array($row['photo_paths'] ?? null) ? $row['photo_paths'] : [];

            return [
                'text' => (string) ($row['text'] ?? ''),
                'photo_title' => (string) ($row['photo_title'] ?? ''),
                'source_type' => (string) ($row['source_type'] ?? 'manual'),
                'source_id' => $row['source_id'] ?? null,
                'photo_paths' => $paths,
                'photos' => array_map(fn ($p) => [
                    'path' => $p,
                    'url' => '/storage/'.ltrim($p, '/'),
                ], $paths),
            ];
        }, is_array($letter->items) ? $letter->items : []);

        $totalPhotos = collect($items)->sum(fn ($i) => count($i['photo_paths']));
        $todayStart = now('Asia/Makassar')->startOfDay();

        return [
            'id' => $letter->id,
            'inspection_id' => $letter->inspection_id,
            'parent_letter_id' => $letter->parent_letter_id,
            'letter_number' => $letter->letter_number,
            'subject' => $letter->resolved_subject,
            'warning_level' => (int) $letter->warning_level,
            'warning_level_roman' => $letter->warning_level_roman,
            'issued_date' => $letter->issued_date?->toDateString(),
            'due_date' => $letter->due_date?->toDateString(),
            'issued_date_formatted' => $this->formatDateId($letter->issued_date),
            'due_date_formatted' => $this->formatDateId($letter->due_date),
            'previous_letter_number' => $letter->previous_letter_number ?? '',
            'previous_letter_date' => $letter->previous_letter_date?->toDateString() ?? '',
            'previous_letter_date_formatted' => $letter->previous_letter_date ? $this->formatDateId($letter->previous_letter_date) : '',
            'previous_letter_subject' => $letter->previous_letter_subject ?? '',
            'is_locked' => $isLocked,
            'is_overdue' => ! $isLocked && $letter->due_date !== null && $letter->due_date->copy()->startOfDay()->lt($todayStart),
            'city' => $letter->city,
            'mall_name' => $letter->mall_name,
            'tenant_name_snapshot' => $letter->tenant_name_snapshot,
            'tenant_category_label' => $letter->tenant_category_label ?? '',
            'unit_location_snapshot' => $letter->unit_location_snapshot ?? '',
            'office_phone' => $letter->office_phone ?? '',
            'signer_left_name' => $letter->signer_left_name,
            'signer_left_position' => $letter->signer_left_position,
            'signer_right_name' => $letter->signer_right_name,
            'signer_right_position' => $letter->signer_right_position,
            'cc_list' => is_array($letter->cc_list) ? array_values($letter->cc_list) : [],
            'letterhead_mode' => $letter->letterhead_mode,
            'sync_capa_due_date' => (bool) $letter->sync_capa_due_date,
            'items' => $items,
            'items_count' => count($items),
            'photos_count' => $totalPhotos,
            'pdf_url' => "/inspections/{$letter->inspection_id}/warning-letters/{$letter->id}/pdf",
            'docx_url' => "/inspections/{$letter->inspection_id}/warning-letters/{$letter->id}/docx",
            'updated_at' => $letter->updated_at?->toISOString(),
        ];
    }

    public function buildPdf(InspectionWarningLetter $letter): DompdfWrapper
    {
        $logoData = null;
        if ($letter->letterhead_mode === 'digital') {
            $logoPath = public_path('images/logo.png');
            if (is_file($logoPath)) {
                $logoData = 'data:image/png;base64,'.base64_encode((string) file_get_contents($logoPath));
            }
        }

        $attachments = [];
        foreach ($letter->items ?? [] as $item) {
            $encodedPhotos = [];
            foreach ($item['photo_paths'] ?? [] as $path) {
                $dataUri = $this->photoToDataUri((string) $path);
                if ($dataUri !== null) {
                    $encodedPhotos[] = $dataUri;
                }
            }

            if ($encodedPhotos !== []) {
                $title = trim((string) ($item['photo_title'] ?? ''));
                $attachments[] = [
                    'title' => $title !== '' ? $title : Str::limit((string) ($item['text'] ?? 'Dokumentasi Temuan'), 65),
                    'photos' => $encodedPhotos,
                ];
            }
        }

        $isLevelTwo = (int) $letter->warning_level === 2;

        return Pdf::loadView('pdf.inspection-warning-letter', [
            'letter' => $letter,
            'issuedDateLabel' => $this->formatDateId($letter->issued_date),
            'dueDateLabel' => $this->formatDateId($letter->due_date),
            'previousDateLabel' => $letter->previous_letter_date ? $this->formatDateId($letter->previous_letter_date) : '—',
            'subjectLabel' => $letter->resolved_subject,
            'isLevelTwo' => $isLevelTwo,
            'levelRoman' => $letter->warning_level_roman,
            'logoData' => $logoData,
            'attachments' => $attachments,
        ])->setPaper('a4', 'portrait');
    }

    public function buildDocx(InspectionWarningLetter $letter): string
    {
        Settings::setOutputEscapingEnabled(true);

        $phpWord = new PhpWord();
        $phpWord->setDefaultFontName('Calibri');
        $phpWord->setDefaultFontSize(11);
        $phpWord->setDefaultParagraphStyle([
            'spaceBefore' => 0,
            'spaceAfter' => 80,
            'lineHeight' => 1.15,
        ]);

        $fontNormal = ['name' => 'Calibri', 'size' => 11, 'color' => '0F172A'];
        $fontBold = ['name' => 'Calibri', 'size' => 11, 'bold' => true, 'color' => '0F172A'];
        $fontSmall = ['name' => 'Calibri', 'size' => 10, 'color' => '334155'];
        $fontSmallBold = ['name' => 'Calibri', 'size' => 10, 'bold' => true, 'color' => '0F172A'];

        $isDigital = $letter->letterhead_mode === 'digital';
        $section = $phpWord->addSection([
            'paperSize' => 'A4',
            'marginTop' => $isDigital ? 850 : 2410,
            'marginBottom' => 720,
            'marginLeft' => 1440,
            'marginRight' => 1440,
        ]);

        $tempImages = [];

        try {
            if ($isDigital) {
                $logoPath = public_path('images/logo.png');
                $kopTable = $section->addTable(array_merge(self::NO_BORDER_TABLE, ['width' => 5000, 'unit' => 'pct']));
                $kopRow = $kopTable->addRow();
                $logoCell = $kopRow->addCell(2200, ['borderBottomSize' => 12, 'borderBottomColor' => '1B365D']);
                if (is_file($logoPath)) {
                    $logoCell->addImage($logoPath, ['height' => 36]);
                }
                $titleCell = $kopRow->addCell(6800, ['borderBottomSize' => 12, 'borderBottomColor' => '1B365D']);
                $titleCell->addText(
                    strtoupper((string) $letter->mall_name),
                    ['name' => 'Calibri', 'size' => 12, 'bold' => true, 'color' => '1B365D'],
                    ['alignment' => Jc::END, 'spaceAfter' => 20]
                );
                $titleCell->addText(
                    'Tenancy & FO Department · Manajemen Pengelola',
                    ['name' => 'Calibri', 'size' => 9, 'color' => '475569'],
                    ['alignment' => Jc::END, 'spaceAfter' => 60]
                );
                $section->addTextBreak(1);
            }

            $issuedLabel = $this->formatDateId($letter->issued_date);
            $dueLabel = $this->formatDateId($letter->due_date);
            $categoryText = trim((string) ($letter->tenant_category_label ?? ''));
            $isLevelTwo = (int) $letter->warning_level === 2;
            $perihalText = $letter->resolved_subject;
            $unitText = trim((string) ($letter->unit_location_snapshot ?? ''));
            $tenantName = $letter->tenant_name_snapshot;
            $mallName = $letter->mall_name;
            $phone = trim((string) ($letter->office_phone ?? ''));

            $cityPrefix = trim((string) $letter->city);
            $section->addText(($cityPrefix !== '' ? "{$cityPrefix}, " : '').$issuedLabel, $fontNormal, ['spaceAfter' => 140]);
            $section->addText("No: {$letter->letter_number}", $fontNormal, ['spaceAfter' => 40]);

            $perihalRun = $section->addTextRun(['spaceAfter' => 180]);
            $perihalRun->addText('Perihal: ', $isLevelTwo ? $fontBold : $fontNormal);
            $perihalRun->addText($perihalText, $fontBold);

            $section->addText('Kepada Yth.', $fontNormal, ['spaceAfter' => 20]);
            $section->addText($tenantName, $fontBold, ['spaceAfter' => 20]);
            if ($unitText !== '') {
                $section->addText($unitText, $fontNormal, ['spaceAfter' => 20]);
            }
            $section->addText($mallName, $fontNormal, ['spaceAfter' => 180]);

            $section->addText('Dengan hormat,', $fontNormal, ['spaceAfter' => 120]);

            if ($isLevelTwo) {
                $prevDateLabel = $letter->previous_letter_date ? $this->formatDateId($letter->previous_letter_date) : '—';
                $prevNumber = trim((string) ($letter->previous_letter_number ?? ''));
                $prevSubject = trim((string) ($letter->previous_letter_subject ?? ''));

                $p1 = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceAfter' => 120]);
                $p1->addText('Salam hangat dan terima kasih atas kerjasama yang telah terjalin dengan baik selama ini dengan pihak ', $fontNormal);
                $p1->addText($tenantName, $fontBold);
                $p1->addText(" sebagai tenant dalam menjalankan usaha bisnis di {$mallName}.", $fontNormal);

                $p2 = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceAfter' => 120]);
                $p2->addText("Sehubungan dengan surat yang telah kami kirimkan sebelumnya pada tanggal {$prevDateLabel} dengan ", $fontNormal);
                $p2->addText("No. {$prevNumber}", $fontBold);
                $p2->addText(' perihal ', $fontNormal);
                $p2->addText("“{$prevSubject}”", $fontBold);
                $p2->addText(' dan hingga surat ini dikirimkan belum ada tindak lanjut mengenai hal tersebut, bersama ini kami meminta kerja sama kepada Tenant ', $fontNormal);
                $p2->addText("{$tenantName} untuk melakukan tindak lanjut", $fontBold);
                $p2->addText(' terhadap hasil review sidak tersebut guna tetap menjaga keamanan, kenyamanan dan brand image unit Tenant ', $fontNormal);
                $p2->addText($tenantName, $fontBold);
                $p2->addText(' dan mall.', $fontNormal);

                $p3 = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceAfter' => 120]);
                $p3->addText('Terkait proses perbaikan ini kami mohon kerjasamanya untuk diselesaikan paling lambat pada tanggal ', $fontNormal);
                $p3->addText("{$dueLabel}. ", $fontBold);
                $p3->addText('Apabila sampai dengan batas tempo yang telah ditentukan tersebut belum dilaksanakan perbaikan, maka ', $fontNormal);
                $p3->addText("Badan Pengelola {$mallName} akan mengambil tindakan yang dianggap perlu sesuai dengan aturan yang berlaku di {$mallName}.", $fontBold);

                $p4 = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceAfter' => 220]);
                $p4->addText('Demikian surat pemberitahuan ini kami sampaikan, apabila terdapat hal-hal yang dirasa kurang jelas dan perlu koordinasi lebih lanjut silahkan untuk menghubungi ', $fontNormal);
                $p4->addText('Tenancy & FO Department', $fontBold);
                if ($phone !== '') {
                    $p4->addText(' di nomor telepon kantor ', $fontNormal);
                    $p4->addText($phone, $fontBold);
                    $p4->addText('.', $fontNormal);
                } else {
                    $p4->addText(' di kantor manajemen.', $fontNormal);
                }
                $p4->addText(' Atas perhatian dan kerjasamanya kami mengucapkan terima kasih.', $fontNormal);
            } else {
                $p1 = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceAfter' => 120]);
                $p1->addText('Salam hangat dan terima kasih atas kerjasama yang telah terjalin dengan baik selama ini dengan Tenant ', $fontNormal);
                $p1->addText($tenantName, $fontBold);
                $p1->addText(" sebagai tenant dalam menjalankan usaha bisnis di {$mallName}.", $fontNormal);

                $p2 = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceAfter' => 100]);
                $sidakSubject = $categoryText !== '' ? "Tenant {$categoryText}" : 'Tenant';
                $p2->addText("Sebagaimana hasil dari pelaksanaan sidak {$sidakSubject} oleh Badan Pengelola {$mallName} terpantau beberapa temuan yang perlu diperhatikan dan dievaluasi pada unit Tenant ", $fontNormal);
                $p2->addText($tenantName, $fontBold);
                if ($unitText !== '') {
                    $p2->addText(" {$unitText}", $fontNormal);
                }
                $p2->addText(' dengan rincian sebagai berikut:', $fontNormal);

                $phpWord->addNumberingStyle('warningList', [
                    'type' => 'multilevel',
                    'levels' => [[
                        'format' => 'decimal',
                        'text' => '%1.',
                        'left' => 420,
                        'hanging' => 300,
                        'tabPos' => 420,
                        'font' => 'Calibri',
                        'fontSize' => 11,
                    ]],
                ]);

                foreach ($letter->items ?? [] as $item) {
                    $text = trim((string) ($item['text'] ?? ''));
                    if ($text === '') {
                        continue;
                    }
                    $section->addListItem($text, 0, $fontNormal, 'warningList', ['alignment' => Jc::BOTH, 'spaceAfter' => 50]);
                }

                $section->addTextBreak(0);

                $p3 = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceBefore' => 80, 'spaceAfter' => 120]);
                $p3->addText('Sehubungan hal tersebut demi menjaga keamanan, kenyamanan dan Brand Image unit Tenant ', $fontNormal);
                $p3->addText($tenantName, $fontBold);
                $p3->addText(', dengan ini kami meminta kepada ', $fontNormal);
                $p3->addText($tenantName, $fontBold);
                $p3->addText(' untuk segera melakukan perbaikan dan melengkapi komponen standar yang masih kurang.', $fontNormal);

                $p4 = $section->addTextRun(['alignment' => Jc::BOTH, 'spaceAfter' => 120]);
                $p4->addText('Terkait proses perbaikan ini kami mohon kerjasamanya untuk dapat diselesaikan paling lambat pada tanggal ', $fontNormal);
                $p4->addText($dueLabel, $fontBold);
                $p4->addText(". Apabila sampai dengan batas tempo yang telah ditentukan tersebut belum dilaksanakan perbaikan, dengan sangat menyesal kami akan mengambil tindakan yang dianggap perlu sesuai aturan yang berlaku di {$mallName}.", $fontNormal);

                $contactPhrase = $phone !== ''
                    ? "silahkan untuk dapat menghubungi Tenancy & FO Department di nomor telepon kantor {$phone}."
                    : 'silahkan untuk dapat menghubungi Tenancy & FO Department di kantor manajemen.';
                $section->addText(
                    "Demikian yang dapat kami sampaikan, apabila masih ada hal yang dirasa kurang jelas {$contactPhrase} Atas perhatian dan kerjasamanya kami ucapkan terima kasih.",
                    $fontNormal,
                    ['alignment' => Jc::BOTH, 'spaceAfter' => 220]
                );
            }

            $signTable = $section->addTable(array_merge(self::NO_BORDER_TABLE, ['width' => 5000, 'unit' => 'pct']));
            $rHead = $signTable->addRow();
            $rHead->addCell(2500)->addText('Hormat kami,', $fontNormal, ['spaceAfter' => 420]);
            $rHead->addCell(2500)->addText('Mengetahui,', $fontNormal, ['spaceAfter' => 420]);

            $rName = $signTable->addRow();
            $cLeft = $rName->addCell(2500);
            $cLeft->addText($letter->signer_left_name, array_merge($fontBold, ['underline' => 'single']), ['spaceAfter' => 20]);
            $cLeft->addText($letter->signer_left_position, $fontNormal, ['spaceAfter' => 80]);

            $cRight = $rName->addCell(2500);
            $cRight->addText($letter->signer_right_name, array_merge($fontBold, ['underline' => 'single']), ['spaceAfter' => 20]);
            $cRight->addText($letter->signer_right_position, $fontNormal, ['spaceAfter' => 80]);

            $ccList = is_array($letter->cc_list) ? array_values(array_filter($letter->cc_list)) : [];
            if ($ccList !== []) {
                $section->addTextBreak(1);
                foreach ($ccList as $idx => $ccItem) {
                    $prefix = $idx === 0 ? 'CC  :  - ' : '         - ';
                    $section->addText($prefix.$ccItem, $fontSmall, ['spaceAfter' => 20]);
                }
            }

            // Halaman Lampiran Foto Temuan (bila minimal 1 foto terpilih)
            $attachments = [];
            foreach ($letter->items ?? [] as $item) {
                $resolvedPaths = [];
                foreach ($item['photo_paths'] ?? [] as $path) {
                    $tmpImg = $this->prepareDocxTempImage((string) $path);
                    if ($tmpImg !== null) {
                        $resolvedPaths[] = $tmpImg;
                        $tempImages[] = $tmpImg;
                    }
                }
                if ($resolvedPaths !== []) {
                    $title = trim((string) ($item['photo_title'] ?? ''));
                    $attachments[] = [
                        'title' => $title !== '' ? $title : Str::limit((string) ($item['text'] ?? 'Dokumentasi Temuan'), 65),
                        'files' => $resolvedPaths,
                    ];
                }
            }

            if ($attachments !== []) {
                $attachSection = $phpWord->addSection([
                    'paperSize' => 'A4',
                    'marginTop' => 900,
                    'marginBottom' => 720,
                    'marginLeft' => 1200,
                    'marginRight' => 1200,
                ]);

                $attachSection->addText('LAMPIRAN', ['name' => 'Calibri', 'size' => 13, 'bold' => true, 'color' => '0F172A'], ['alignment' => Jc::CENTER, 'spaceAfter' => 40]);
                $attachSub = $isLevelTwo
                    ? 'Foto Kondisi Review Sidak di '.strtoupper((string) $tenantName)
                    : "Foto Kondisi Sidak di {$tenantName}";
                $attachSection->addText($attachSub, ['name' => 'Calibri', 'size' => 11, 'bold' => true, 'color' => '334155'], ['alignment' => Jc::CENTER, 'spaceAfter' => 200]);

                foreach ($attachments as $att) {
                    $attachSection->addText($att['title'], $fontSmallBold, ['alignment' => Jc::CENTER, 'spaceBefore' => 100, 'spaceAfter' => 80, 'keepNext' => true]);

                    $files = $att['files'];
                    $cols = count($files) === 1 ? 1 : (count($files) === 2 ? 2 : 3);
                    $widthPt = match ($cols) {
                        1 => 235,
                        2 => 200,
                        default => 145,
                    };

                    $table = $attachSection->addTable(array_merge(self::NO_BORDER_TABLE, [
                        'alignment' => Jc::CENTER,
                        'cellMarginTop' => 60,
                        'cellMarginBottom' => 80,
                        'cellMarginLeft' => 80,
                        'cellMarginRight' => 80,
                    ]));

                    foreach (array_chunk($files, $cols) as $chunk) {
                        $row = $table->addRow();
                        foreach ($chunk as $imgFile) {
                            $cell = $row->addCell((int) floor(9000 / $cols));
                            $cell->addImage($imgFile, [
                                'width' => $widthPt,
                                'alignment' => Jc::CENTER,
                            ]);
                        }
                        for ($pad = count($chunk); $pad < $cols; $pad++) {
                            $row->addCell((int) floor(9000 / $cols));
                        }
                    }
                }
            }

            $tmpDocx = tempnam(sys_get_temp_dir(), 'teguran_sidak_').'.docx';
            IOFactory::createWriter($phpWord, 'Word2007')->save($tmpDocx);

            return $tmpDocx;
        } finally {
            foreach ($tempImages as $tmpImg) {
                if (is_file($tmpImg)) {
                    @unlink($tmpImg);
                }
            }
        }
    }

    private function formatDateId(?Carbon $date): string
    {
        if (! $date) {
            return '—';
        }
        $day = $date->format('d');
        $month = self::MONTHS_ID[(int) $date->format('n')] ?? $date->format('F');
        $year = $date->format('Y');

        return "{$day} {$month} {$year}";
    }

    private function photoToDataUri(string $relativePath): ?string
    {
        $bytes = $this->readNormalizedJpegBytes($relativePath);
        if ($bytes === null) {
            return null;
        }

        return 'data:image/jpeg;base64,'.base64_encode($bytes);
    }

    private function prepareDocxTempImage(string $relativePath): ?string
    {
        $bytes = $this->readNormalizedJpegBytes($relativePath);
        if ($bytes === null) {
            return null;
        }

        $tmp = tempnam(sys_get_temp_dir(), 'sidak_img_').'.jpg';
        file_put_contents($tmp, $bytes);

        return $tmp;
    }

    private function readNormalizedJpegBytes(string $relativePath): ?string
    {
        $disk = Storage::disk('public');
        if ($relativePath === '' || ! $disk->exists($relativePath)) {
            return null;
        }

        $raw = $disk->get($relativePath);
        if (! is_string($raw) || $raw === '') {
            return null;
        }

        if (! extension_loaded('gd')) {
            return $raw;
        }

        $src = @imagecreatefromstring($raw);
        if (! $src) {
            return null;
        }

        $w = imagesx($src);
        $h = imagesy($src);
        $maxSide = 900;

        if ($w > $maxSide || $h > $maxSide) {
            $scale = min($maxSide / $w, $maxSide / $h);
            $newW = max(1, (int) round($w * $scale));
            $newH = max(1, (int) round($h * $scale));
            $dst = imagecreatetruecolor($newW, $newH);
            $white = imagecolorallocate($dst, 255, 255, 255);
            imagefilledrectangle($dst, 0, 0, $newW - 1, $newH - 1, $white);
            imagecopyresampled($dst, $src, 0, 0, 0, 0, $newW, $newH, $w, $h);
            imagedestroy($src);
            $src = $dst;
        }

        ob_start();
        imagejpeg($src, null, 82);
        $jpeg = (string) ob_get_clean();
        imagedestroy($src);

        return $jpeg !== '' ? $jpeg : null;
    }
}

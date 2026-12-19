<?php

namespace App\Services;

use App\Models\Inspection;
use App\Models\InspectionExtraPhoto;
use App\Models\InspectionFinding;
use App\Models\InspectionPhoto;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;
use ZipArchive;

class InspectionPhotoDownloadService
{
    public function answerPhotoFilename(InspectionPhoto $photo): string
    {
        $photo->loadMissing('answer.inspection.tenant:id,name', 'answer.inspection.session:id,started_at', 'answer.photos:id,inspection_answer_id,uploaded_at');

        $answer = $photo->answer;
        $inspection = $answer?->inspection;
        $date = $this->inspectionDatePrefix($inspection);
        $tenantSlug = $this->slugPart($inspection?->tenant?->name, 'tenant');
        $meta = $inspection ? $this->findItemMeta($inspection, $answer?->checklist_item_id) : ['section' => null, 'label' => null];
        $itemSlug = $this->slugPart($meta['label'], 'checklist');

        $siblings = $answer?->photos?->sortBy(fn (InspectionPhoto $p) => [$p->uploaded_at?->timestamp ?? 0, $p->id])->values() ?? collect();
        $index = $siblings->search(fn (InspectionPhoto $p) => $p->id === $photo->id);
        $seq = $index === false ? 1 : $index + 1;
        $ext = $this->extensionForPath($photo->path);

        return "{$date}_{$tenantSlug}_{$itemSlug}_{$seq}.{$ext}";
    }

    public function extraPhotoFilename(InspectionExtraPhoto $photo): string
    {
        $photo->loadMissing('inspection.tenant:id,name', 'inspection.session:id,started_at', 'inspection.extraPhotos:id,inspection_id,uploaded_at');

        $inspection = $photo->inspection;
        $date = $this->inspectionDatePrefix($inspection);
        $tenantSlug = $this->slugPart($inspection?->tenant?->name, 'tenant');
        $descSlug = $this->slugPart($photo->description, 'foto', 40);

        $siblings = $inspection?->extraPhotos?->sortBy(fn (InspectionExtraPhoto $p) => [$p->uploaded_at?->timestamp ?? 0, $p->id])->values() ?? collect();
        $index = $siblings->search(fn (InspectionExtraPhoto $p) => $p->id === $photo->id);
        $seq = $index === false ? 1 : $index + 1;
        $ext = $this->extensionForPath($photo->path);

        return "{$date}_{$tenantSlug}_lain-lain_{$descSlug}_{$seq}.{$ext}";
    }

    public function findingResolutionFilename(InspectionFinding $finding): string
    {
        $finding->loadMissing('inspection.tenant:id,name', 'inspection.session:id,started_at', 'tenant:id,name');

        $inspection = $finding->inspection;
        $date = $this->inspectionDatePrefix($inspection);
        $tenantName = $inspection?->tenant?->name ?? $finding->tenant?->name;
        $tenantSlug = $this->slugPart($tenantName, 'tenant');
        $itemSlug = $this->slugPart($finding->item_label, 'temuan');
        $ext = $this->extensionForPath((string) $finding->resolution_photo_path);

        return "{$date}_{$tenantSlug}_perbaikan-capa_{$itemSlug}.{$ext}";
    }

    public function zipFilename(Inspection $inspection): string
    {
        $inspection->loadMissing('tenant:id,name', 'session:id,started_at');

        $date = $this->inspectionDatePrefix($inspection);
        $tenantSlug = $this->slugPart($inspection->tenant?->name, 'tenant');

        return "foto-sidak-{$tenantSlug}-{$date}.zip";
    }

    public function downloadAnswerPhoto(InspectionPhoto $photo): StreamedResponse
    {
        return $this->downloadPath($photo->path, $this->answerPhotoFilename($photo));
    }

    public function downloadExtraPhoto(InspectionExtraPhoto $photo): StreamedResponse
    {
        return $this->downloadPath($photo->path, $this->extraPhotoFilename($photo));
    }

    public function downloadFindingResolutionPhoto(InspectionFinding $finding): StreamedResponse
    {
        abort_unless(is_string($finding->resolution_photo_path) && $finding->resolution_photo_path !== '', 404, 'Foto bukti perbaikan tidak tersedia.');

        return $this->downloadPath($finding->resolution_photo_path, $this->findingResolutionFilename($finding));
    }

    public function downloadPath(string $path, string $filename): StreamedResponse
    {
        $disk = Storage::disk('public');
        abort_unless($path !== '' && $disk->exists($path), 404, 'File foto tidak ditemukan.');

        return $disk->download($path, $filename);
    }

    public function downloadInspectionZip(Inspection $inspection): BinaryFileResponse
    {
        $inspection->loadMissing([
            'tenant:id,name',
            'session:id,started_at',
            'answers.photos',
            'extraPhotos',
            'findings',
        ]);

        $disk = Storage::disk('public');
        $tmpPath = tempnam(sys_get_temp_dir(), 'sidak-photos-');
        abort_if($tmpPath === false, 500, 'Gagal menyiapkan berkas arsip foto.');

        $zip = new ZipArchive;
        if ($zip->open($tmpPath, ZipArchive::CREATE | ZipArchive::OVERWRITE) !== true) {
            @unlink($tmpPath);
            abort(500, 'Gagal membuat arsip ZIP foto sidak.');
        }

        $usedEntries = [];
        $addedCount = 0;

        $addFile = function (string $diskPath, string $entry) use ($disk, $zip, &$usedEntries, &$addedCount): void {
            if ($diskPath === '' || ! $disk->exists($diskPath)) {
                return;
            }

            $uniqueEntry = $this->uniqueEntryName($entry, $usedEntries);
            $usedEntries[$uniqueEntry] = true;

            $fullPath = $disk->path($diskPath);
            $added = is_file($fullPath)
                ? $zip->addFile($fullPath, $uniqueEntry)
                : $zip->addFromString($uniqueEntry, $disk->get($diskPath));

            if ($added) {
                $addedCount++;
            }
        };

        // 01-checklist/: mengikuti urutan section/item di snapshot, lalu jawaban orphan bila ada.
        $answersByItemId = $inspection->answers->keyBy(fn ($a) => (string) $a->checklist_item_id);
        $handledAnswerIds = [];
        $checklistSeq = 0;

        foreach ($inspection->checklist_snapshot['sections'] ?? [] as $section) {
            $sectionName = $section['name'] ?? $section['title'] ?? null;
            $sectionSlug = $this->slugPart($sectionName, 'checklist', 32);

            foreach ($section['items'] ?? [] as $item) {
                $answer = $answersByItemId->get((string) ($item['id'] ?? ''));
                if (! $answer) {
                    continue;
                }
                $handledAnswerIds[] = $answer->id;

                $photos = $answer->photos->sortBy(fn (InspectionPhoto $p) => [$p->uploaded_at?->timestamp ?? 0, $p->id])->values();
                if ($photos->isEmpty()) {
                    continue;
                }

                $itemSlug = $this->slugPart($item['label'] ?? $item['question'] ?? null, 'item', 48);
                foreach ($photos as $photoIdx => $photo) {
                    $checklistSeq++;
                    $nn = str_pad((string) $checklistSeq, 2, '0', STR_PAD_LEFT);
                    $ext = $this->extensionForPath($photo->path);
                    $addFile($photo->path, "01-checklist/{$nn}_{$sectionSlug}_{$itemSlug}_".($photoIdx + 1).".{$ext}");
                }
            }
        }

        foreach ($inspection->answers as $answer) {
            if (in_array($answer->id, $handledAnswerIds, true)) {
                continue;
            }
            $photos = $answer->photos->sortBy(fn (InspectionPhoto $p) => [$p->uploaded_at?->timestamp ?? 0, $p->id])->values();
            foreach ($photos as $photoIdx => $photo) {
                $checklistSeq++;
                $nn = str_pad((string) $checklistSeq, 2, '0', STR_PAD_LEFT);
                $ext = $this->extensionForPath($photo->path);
                $addFile($photo->path, "01-checklist/{$nn}_checklist_item_".($photoIdx + 1).".{$ext}");
            }
        }

        // 02-lain-lain/
        $extraPhotos = $inspection->extraPhotos->sortBy(fn (InspectionExtraPhoto $p) => [$p->uploaded_at?->timestamp ?? 0, $p->id])->values();
        foreach ($extraPhotos as $idx => $photo) {
            $nn = str_pad((string) ($idx + 1), 2, '0', STR_PAD_LEFT);
            $descSlug = $this->slugPart($photo->description, 'foto', 40);
            $ext = $this->extensionForPath($photo->path);
            $addFile($photo->path, "02-lain-lain/{$nn}_{$descSlug}.{$ext}");
        }

        // 03-perbaikan-capa/
        $capaSeq = 0;
        foreach ($inspection->findings as $finding) {
            if (! is_string($finding->resolution_photo_path) || $finding->resolution_photo_path === '') {
                continue;
            }
            $capaSeq++;
            $nn = str_pad((string) $capaSeq, 2, '0', STR_PAD_LEFT);
            $itemSlug = $this->slugPart($finding->item_label, 'temuan', 48);
            $ext = $this->extensionForPath($finding->resolution_photo_path);
            $addFile($finding->resolution_photo_path, "03-perbaikan-capa/{$nn}_{$itemSlug}.{$ext}");
        }

        $zip->close();

        if ($addedCount === 0) {
            @unlink($tmpPath);
            abort(404, 'Tidak ada foto sidak yang tersedia untuk diunduh.');
        }

        return response()
            ->download($tmpPath, $this->zipFilename($inspection), [
                'Content-Type' => 'application/zip',
            ])
            ->deleteFileAfterSend(true);
    }

    private function uniqueEntryName(string $entry, array $usedEntries): string
    {
        if (! isset($usedEntries[$entry])) {
            return $entry;
        }

        $dir = dirname($entry);
        $ext = pathinfo($entry, PATHINFO_EXTENSION);
        $base = pathinfo($entry, PATHINFO_FILENAME);
        $prefix = $dir === '.' ? '' : $dir.'/';
        $suffix = $ext !== '' ? ".{$ext}" : '';

        $counter = 2;
        do {
            $candidate = "{$prefix}{$base}-{$counter}{$suffix}";
            $counter++;
        } while (isset($usedEntries[$candidate]));

        return $candidate;
    }

    private function inspectionDatePrefix(?Inspection $inspection): string
    {
        $dt = $inspection?->session?->started_at
            ?? $inspection?->completed_at
            ?? $inspection?->created_at
            ?? now();

        return $dt->format('Y-m-d');
    }

    /**
     * @return array{section: ?string, label: ?string}
     */
    private function findItemMeta(Inspection $inspection, int|string|null $checklistItemId): array
    {
        $targetId = (string) $checklistItemId;

        foreach ($inspection->checklist_snapshot['sections'] ?? [] as $section) {
            $sectionName = $section['name'] ?? $section['title'] ?? null;
            foreach ($section['items'] ?? [] as $item) {
                if ((string) ($item['id'] ?? '') === $targetId) {
                    return [
                        'section' => is_string($sectionName) ? $sectionName : null,
                        'label' => $item['label'] ?? $item['question'] ?? null,
                    ];
                }
            }
        }

        return ['section' => null, 'label' => null];
    }

    private function slugPart(?string $text, string $fallback, int $maxLength = 48): string
    {
        $slug = Str::slug((string) $text, '-');
        if ($slug === '') {
            return $fallback;
        }

        $trimmed = trim(substr($slug, 0, $maxLength), '-');

        return $trimmed !== '' ? $trimmed : $fallback;
    }

    private function extensionForPath(string $path): string
    {
        $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));

        return in_array($ext, ['jpg', 'jpeg', 'png', 'webp'], true) ? $ext : 'jpg';
    }
}

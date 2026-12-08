<?php

namespace App\Services;

use App\Models\Loo;
use App\Models\LooSection;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Sumber kebenaran tunggal untuk progres LOO: status diturunkan dari
 * kelengkapan section tiap fase (lihat `config/loo.php` → `pipeline`),
 * bukan diubah manual.
 */
class LooProgressService
{
    public const TERMINAL = ['completed', 'cancelled'];

    /** Fase pipeline dalam urutan gating. */
    public function pipeline(): array
    {
        return config('loo.pipeline');
    }

    public function phaseKeys(): array
    {
        return array_keys($this->pipeline());
    }

    /** Section LOO di-key by `section_key`. */
    public function sections(Loo $loo): Collection
    {
        if ($loo->relationLoaded('sections')) {
            return $loo->sections->keyBy('section_key');
        }

        return $loo->sections()->get()->keyBy('section_key');
    }

    /**
     * Fase sudah selesai = semua section-nya disubmit (dan bila fase butuh
     * approval, Deputy GM sudah approve). Fase `penyesuaian_harga` bersifat
     * kondisional: selesai otomatis bila luas ukur ulang sama dengan luas LOO
     * atau sudah dikonfirmasi Accounting.
     */
    public function phaseDone(Loo $loo, string $phase): bool
    {
        if ($phase === 'penyesuaian_harga') {
            return ! $this->needsPriceAdjustment($loo);
        }

        $config = config("loo.pipeline.{$phase}");

        if (! $config) {
            return true;
        }

        $sections = $this->sections($loo);

        foreach ($config['sections'] as $key) {
            if (! ($sections->get($key)?->is_submitted ?? false)) {
                return false;
            }
        }

        if ($config['requires_approval'] ?? false) {
            return $this->isApproved($loo);
        }

        return true;
    }

    public function initialAreaSqm(Loo $loo): ?float
    {
        $acct = $this->sections($loo)->get('biaya_termin')?->data ?? [];
        $raw = $acct['area_sqm_loo'] ?? null;

        if (! is_numeric($raw)) {
            return null;
        }

        $indoor = (float) $raw;
        $outdoorRaw = $acct['outdoor_area_sqm_loo'] ?? null;
        $outdoor = is_numeric($outdoorRaw) && (float) $outdoorRaw > 0 ? (float) $outdoorRaw : 0.0;

        return round($indoor + $outdoor, 2);
    }

    public function measuredAreaSqm(Loo $loo): ?float
    {
        $raw = $this->sections($loo)->get('pre_handover')?->data['measured_area_sqm'] ?? null;

        return is_numeric($raw) ? round((float) $raw, 2) : null;
    }

    public function needsPriceAdjustment(Loo $loo): bool
    {
        $preHandover = $this->sections($loo)->get('pre_handover');
        if (! ($preHandover?->is_submitted ?? false)) {
            return false;
        }

        $measured = $this->measuredAreaSqm($loo);
        if ($measured === null) {
            return false;
        }

        if ($loo->price_adjustment_confirmed_at !== null && $loo->price_adjustment_confirmed_area !== null) {
            $confirmed = round((float) $loo->price_adjustment_confirmed_area, 2);
            if (abs($confirmed - $measured) < 0.005) {
                return false;
            }
        }

        if ($loo->price_adjustment_confirmed_at === null) {
            if ($loo->price_adjustment_initial_area !== null) {
                $initial = round((float) $loo->price_adjustment_initial_area, 2);

                return abs($initial - $measured) >= 0.005;
            }

            if ($loo->status === 'penyesuaian_harga') {
                return true;
            }
        }

        $initial = $this->initialAreaSqm($loo);
        if ($initial === null) {
            return true;
        }

        return abs($initial - $measured) >= 0.005;
    }

    /**
     * Ringkasan non-finansial penyesuaian luas untuk tampilan & gating (tanpa nominal Rupiah).
     */
    public function priceAdjustmentSummary(Loo $loo, ?User $user = null): array
    {
        $loo->loadMissing('priceAdjustmentConfirmer:id,name');

        $sections = $this->sections($loo);
        $preSection = $sections->get('pre_handover');
        $preSection?->loadMissing('filler:id,name');

        $currentAccountingArea = $this->initialAreaSqm($loo);
        $initialSnapshot = $loo->price_adjustment_initial_area !== null
            ? round((float) $loo->price_adjustment_initial_area, 2)
            : null;
        $measured = $this->measuredAreaSqm($loo);
        $required = $this->needsPriceAdjustment($loo);
        $confirmed = $loo->price_adjustment_confirmed_at !== null && ! $required;
        $baseline = $confirmed
            ? ($initialSnapshot ?? $currentAccountingArea)
            : ($initialSnapshot
                ?? (($currentAccountingArea !== null && $measured !== null && abs($currentAccountingArea - $measured) >= 0.005)
                    ? $currentAccountingArea
                    : ($required ? null : $currentAccountingArea)));
        $diff = ($baseline !== null && $measured !== null)
            ? round($measured - $baseline, 2)
            : null;
        $diffPct = ($baseline !== null && $baseline > 0 && $measured !== null)
            ? round((($measured - $baseline) / $baseline) * 100, 2)
            : null;

        $prePhotos = is_array($preSection?->data['room_photos'] ?? null)
            ? array_values(array_filter($preSection->data['room_photos'], fn ($p) => is_string($p) && $p !== ''))
            : [];

        return [
            'required' => $required,
            'confirmed' => $confirmed,
            'pre_handover_submitted' => (bool) ($preSection?->is_submitted ?? false),
            'ba_measurement_number' => $preSection?->data['ba_measurement_number'] ?? null,
            'ba_handover_number' => $preSection?->data['ba_handover_number'] ?? null,
            'handover_signed_date' => $preSection?->data['handover_signed_date'] ?? null,
            'room_photo_count' => count($prePhotos),
            'initial_area' => $baseline,
            'current_accounting_area' => $currentAccountingArea,
            'measured_area' => $measured,
            'diff' => $diff,
            'diff_pct' => $diffPct,
            'measurement_date' => $preSection?->data['measurement_date'] ?? null,
            'unit_location' => $preSection?->data['unit_location'] ?? null,
            'measured_by' => $preSection?->filler?->name,
            'measured_at' => ($preSection?->submitted_at ?? $preSection?->filled_at)?->toISOString(),
            'confirmed_area' => $loo->price_adjustment_confirmed_area !== null
                ? round((float) $loo->price_adjustment_confirmed_area, 2)
                : null,
            'confirmed_at' => $loo->price_adjustment_confirmed_at?->toISOString(),
            'confirmed_by' => $loo->priceAdjustmentConfirmer?->name,
            'notes' => $loo->price_adjustment_notes,
            'can_confirm' => ! in_array($loo->status, self::TERMINAL, true)
                && ($user?->can('loos.accounting_edit') ?? false),
        ];
    }

    /** Fase aktif = fase pertama yang belum selesai; null bila semua selesai. */
    public function activePhase(Loo $loo): ?string
    {
        foreach ($this->phaseKeys() as $phase) {
            if (! $this->phaseDone($loo, $phase)) {
                return $phase;
            }
        }

        return null;
    }

    public function isApproved(Loo $loo): bool
    {
        $post = $this->sections($loo)->get('fitout_checklist_post');

        return ! empty($post?->data['checklist']['footer']['gm_approved']);
    }

    /** Status LOO yang seharusnya, diturunkan dari progres pengisian. */
    public function derivedStatus(Loo $loo): string
    {
        if ($loo->status === 'cancelled') {
            return 'cancelled';
        }

        $active = $this->activePhase($loo);

        if ($active === null) {
            return 'completed';
        }

        if ($active === 'pengisian_divisi' && ! $this->divisionTouched($loo)) {
            return 'draft';
        }

        return $active;
    }

    /** Ada minimal satu section divisi yang sudah tersimpan (draft/disubmit). */
    public function divisionTouched(Loo $loo): bool
    {
        $sections = $this->sections($loo);

        foreach ($this->pipeline()['pengisian_divisi']['sections'] as $key) {
            if ($sections->has($key)) {
                return true;
            }
        }

        return false;
    }

    /**
     * Section yang belum terkunci: setelah Pengukuran Ulang disubmit, checklist
     * Sebelum & Setelah Fitout tetap dapat diisi secara parsial meskipun
     * Penyesuaian Harga Accounting masih berjalan. Pengesahan akhir Deputy GM
     * dan status `completed` tetap tertahan sampai Accounting mengonfirmasi.
     */
    public function unlockedSectionKeys(Loo $loo): array
    {
        if (in_array($loo->status, self::TERMINAL, true)) {
            return [];
        }

        $unlocked = $this->pipeline()['pengisian_divisi']['sections'] ?? [];

        if ($this->phaseDone($loo, 'pengisian_divisi')) {
            $unlocked = array_merge($unlocked, $this->pipeline()['pengukuran_ulang']['sections'] ?? []);
        }

        if ($this->phaseDone($loo, 'pengukuran_ulang')) {
            $unlocked = array_merge($unlocked, $this->pipeline()['sebelum_fitout']['sections'] ?? []);

            if ($this->phaseDone($loo, 'sebelum_fitout')) {
                $unlocked = array_merge($unlocked, $this->pipeline()['setelah_fitout']['sections'] ?? []);
            }
        }

        return array_values(array_unique($unlocked));
    }

    public function isSectionUnlocked(Loo $loo, string $key): bool
    {
        return in_array($key, $this->unlockedSectionKeys($loo), true);
    }

    /**
     * Struktur progres lengkap untuk UI: per fase beserta tiap section,
     * jumlah field terisi, dan daftar field yang masih kosong.
     */
    public function progress(Loo $loo): array
    {
        $sections = $this->sections($loo);
        $keys = $this->phaseKeys();
        $active = $this->activePhase($loo);
        $status = $this->derivedStatus($loo);
        $unlockedKeys = $this->unlockedSectionKeys($loo);

        $includeAdjustment = $this->needsPriceAdjustment($loo) || $loo->price_adjustment_confirmed_at !== null;

        $phases = [];
        foreach ($keys as $phase) {
            if ($phase === 'penyesuaian_harga' && ! $includeAdjustment) {
                continue;
            }

            $config = $this->pipeline()[$phase];

            $phaseSections = [];
            foreach ($config['sections'] as $key) {
                $phaseSections[] = $this->sectionProgress($key, $sections->get($key));
            }

            if ($phase === 'penyesuaian_harga') {
                $phaseState = $this->needsPriceAdjustment($loo) ? 'active' : 'done';
            } elseif ($this->phaseDone($loo, $phase)) {
                $phaseState = 'done';
            } elseif ($config['sections'] !== [] && array_intersect($config['sections'], $unlockedKeys) !== []) {
                $phaseState = 'active';
            } else {
                $phaseState = 'locked';
            }

            $entry = [
                'key' => $phase,
                'label' => $config['label'],
                'state' => $phaseState,
                'sections' => $phaseSections,
            ];

            if ($phase === 'penyesuaian_harga') {
                $entry['completed_at'] = $loo->price_adjustment_confirmed_at?->toISOString();
            }

            $phases[] = $entry;
        }

        return [
            'status' => $status,
            'phase' => $active,
            'days_since_upload' => $this->daysSinceUpload($loo),
            // Timestamp mutlak untuk audit — "N hari lalu" bergeser tiap hari
            // dan tidak bisa dikutip. Kosong bila LOO belum sampai tahap itu.
            'created_at' => $loo->created_at?->toISOString(),
            'submitted_at' => $loo->submitted_at?->toISOString(),
            'completed_at' => $loo->completed_at?->toISOString(),
            'cancelled_at' => $loo->cancelled_at?->toISOString(),
            'summary' => $this->summaryLine($loo, $phases, $status),
            'phases' => $phases,
        ];
    }

    /** Baris ringkas untuk kolom status di daftar LOO. */
    public function summaryLine(Loo $loo, ?array $phases = null, ?string $status = null): string
    {
        $status ??= $this->derivedStatus($loo);

        if ($status === 'cancelled') {
            return 'LOO dibatalkan.';
        }

        if ($status === 'completed') {
            return 'Selesai & tersinkron ke master Tenant.';
        }

        if ($status === 'penyesuaian_harga') {
            return 'Menunggu: Penyesuaian harga oleh Accounting (Fitout dapat diisi parsial)';
        }

        $phases ??= $this->progress($loo)['phases'];
        $active = collect($phases)->firstWhere('state', 'active');

        if (! $active) {
            return 'Menunggu proses.';
        }

        $pending = collect($active['sections'])
            ->filter(fn ($s) => $s['state'] !== 'submitted')
            ->map(fn ($s) => $s['state'] === 'draft' ? "{$s['label']} (draft {$s['remaining']} field)" : $s['label'])
            ->all();

        if ($pending === []) {
            $pending = ['Menunggu konfirmasi Deputy GM'];
        }

        return 'Menunggu: '.implode(', ', $pending);
    }

    private function sectionProgress(string $key, ?LooSection $section): array
    {
        $config = config("loo_sections.{$key}") ?? ['label' => $key, 'fields' => []];
        $data = $section?->data ?? [];
        $stats = $this->fieldStats($config, $data);

        return [
            'key' => $key,
            'label' => $config['label'],
            'state' => $section === null ? 'none' : ($section->is_submitted ? 'submitted' : 'draft'),
            'filled' => $stats['filled'],
            'total' => $stats['total'],
            'remaining' => $stats['total'] - $stats['filled'],
            'missing' => $stats['missing'],
            'updated_days_ago' => $this->daysAgo($section?->filled_at),
            'submitted_days_ago' => $this->daysAgo($section?->submitted_at),
            'filled_at' => $section?->filled_at?->toISOString(),
            'submitted_at' => $section?->submitted_at?->toISOString(),
        ];
    }

    /**
     * Hitung field terisi/kosong dari config section. Field `checklist_table`
     * dihitung per item (status Ok/Tidak), field lain satu field.
     */
    private function fieldStats(array $config, array $data): array
    {
        $items = [];

        foreach ($config['fields'] ?? [] as $field) {
            $name = $field['name'];

            if (($field['type'] ?? null) === 'checklist_table') {
                foreach ($field['departments'] ?? [] as $dept) {
                    foreach ($dept['items'] ?? [] as $itemKey => $itemLabel) {
                        $status = $data[$name][$dept['key']]['items'][$itemKey]['status'] ?? null;
                        $items[] = [
                            'label' => $dept['label'].': '.$itemLabel,
                            'filled' => in_array($status, ['Ok', 'Tidak'], true),
                        ];
                    }

                    $signed = ! empty($data[$name][$dept['key']]['signoff']['signed']);
                    $items[] = [
                        'label' => 'Pengesahan '.$dept['label'],
                        'filled' => $signed,
                    ];
                }

                if (($field['show_footer'] ?? true) !== false) {
                    $footer = $data[$name]['footer'] ?? [];
                    $items[] = [
                        'label' => 'Pengesahan Pihak Penyewa',
                        'filled' => ! empty($footer['tenant_signed']),
                    ];
                    $items[] = [
                        'label' => 'Persetujuan Deputy GM',
                        'filled' => ! empty($footer['gm_approved']),
                    ];
                }

                continue;
            }

            $filled = $this->isFilled($field['type'] ?? 'text', $data[$name] ?? null);
            if (($field['optional'] ?? false) && ! $filled) {
                continue;
            }

            $items[] = [
                'label' => $field['label'] ?? $name,
                'filled' => $filled,
            ];
        }

        $filled = count(array_filter($items, fn ($i) => $i['filled']));
        $missing = array_values(array_map(
            fn ($i) => $i['label'],
            array_filter($items, fn ($i) => ! $i['filled'])
        ));

        return ['filled' => $filled, 'total' => count($items), 'missing' => $missing];
    }

    private function isFilled(string $type, mixed $value): bool
    {
        return match ($type) {
            'file' => is_string($value) && $value !== '',
            'file_multiple', 'multiselect' => is_array($value) && $value !== [],
            'checkbox' => ! empty($value),
            default => ! ($value === null || $value === '' || $value === []),
        };
    }

    private function daysSinceUpload(Loo $loo): int
    {
        return $this->daysAgo($loo->created_at) ?? 0;
    }

    private function daysAgo(?Carbon $date): ?int
    {
        return $date?->diffInDays(now());
    }
}
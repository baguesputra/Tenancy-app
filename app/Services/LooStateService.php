<?php

namespace App\Services;

use App\Models\Loo;
use App\Models\LooHistory;
use App\Models\LooSection;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class LooStateService
{
    public function __construct(
        private TenantSyncService $tenantSync,
        private LooProgressService $progress,
    ) {}

    /**
     * Satu-satunya transisi manual yang tersisa adalah pembatalan. Semua
     * perpindahan status lain diturunkan otomatis dari progres pengisian
     * (lihat `syncStatus`).
     */
    public function canTransition(Loo $loo, string $to): bool
    {
        return $to === 'cancelled' && ! in_array($loo->status, LooProgressService::TERMINAL, true);
    }

    public function transition(Loo $loo, string $to, User $actor, array $meta = []): Loo
    {
        if (! $this->canTransition($loo, $to)) {
            throw ValidationException::withMessages([
                'status' => "Transisi dari '{$loo->status}' ke '{$to}' tidak diizinkan.",
            ]);
        }

        return DB::transaction(function () use ($loo, $to, $actor, $meta) {
            $from = $loo->status;
            $fromStage = $loo->current_stage;

            if ($to === 'cancelled' && ! empty($meta['cancel_reason'])) {
                $loo->cancel_reason = $meta['cancel_reason'];
            }

            $loo->updateStatus($to);

            $this->log($loo, $actor, 'status_changed', [
                'from_status' => $from,
                'to_status' => $to,
                'from_stage' => $fromStage,
                'to_stage' => $loo->current_stage,
            ], $meta);

            return $loo->fresh();
        });
    }

    /**
     * Sinkronkan `loos.status` dengan progres pengisian section. Dipanggil
     * setiap kali section disimpan/disubmit atau checklist disetujui GM.
     * Saat status mencapai `completed`, LOO dimaterialkan ke master Tenant.
     */
    public function syncStatus(Loo $loo, ?User $actor = null): Loo
    {
        if (in_array($loo->status, LooProgressService::TERMINAL, true)) {
            return $loo;
        }

        // Section baru saja berubah lewat query langsung — buang cache relasi
        // supaya progres dihitung dari data terbaru.
        $loo->unsetRelation('sections');
        $derived = $this->progress->derivedStatus($loo);

        if ($derived === $loo->status) {
            return $loo;
        }

        return DB::transaction(function () use ($loo, $derived, $actor) {
            $from = $loo->status;
            $fromStage = $loo->current_stage;

            $loo->updateStatus($derived);

            if ($actor) {
                $this->log($loo, $actor, 'status_changed', [
                    'from_status' => $from,
                    'to_status' => $derived,
                    'from_stage' => $fromStage,
                    'to_stage' => $loo->current_stage,
                ]);
            }

            if ($derived === 'completed') {
                $this->tenantSync->sync($loo);

                if ($actor) {
                    $this->log($loo, $actor, 'handover_completed', [], ['tenant_synced' => true]);
                }
            }

            return $loo->fresh();
        });
    }

    public function fillSection(Loo $loo, string $key, string $label, array $data, User $actor, bool $submit = false): LooSection
    {
        $section = LooSection::updateOrCreate(
            ['loo_id' => $loo->id, 'section_key' => $key],
            [
                'section_label' => $label,
                'data' => $data,
                'filled_by' => $actor->id,
                'filled_at' => now(),
            ]
        );

        if ($submit) {
            $section->update(['is_submitted' => true, 'submitted_at' => now()]);
        }

        if ($key === 'pre_handover' && $submit) {
            $loo->unsetRelation('sections');
            $measured = $this->progress->measuredAreaSqm($loo);

            if ($loo->price_adjustment_confirmed_at !== null
                && $loo->price_adjustment_confirmed_area !== null
                && $measured !== null
                && abs((float) $loo->price_adjustment_confirmed_area - $measured) >= 0.005) {
                // Revisi pengukuran ulang setelah konfirmasi sebelumnya → mulai siklus penyesuaian baru.
                $loo->forceFill([
                    'price_adjustment_initial_area' => round((float) $loo->price_adjustment_confirmed_area, 2),
                    'price_adjustment_confirmed_area' => null,
                    'price_adjustment_confirmed_at' => null,
                    'price_adjustment_confirmed_by' => null,
                ])->save();
            } elseif ($loo->price_adjustment_confirmed_at === null) {
                if ($this->progress->needsPriceAdjustment($loo)) {
                    if ($loo->price_adjustment_initial_area === null) {
                        $currentAcctArea = $this->progress->initialAreaSqm($loo);
                        if ($currentAcctArea !== null) {
                            $loo->forceFill(['price_adjustment_initial_area' => $currentAcctArea])->save();
                        }
                    }
                } elseif ($loo->price_adjustment_initial_area !== null) {
                    // Angka pengukuran ulang dikembalikan sama persis dengan luas awal sebelum dikonfirmasi.
                    $loo->forceFill(['price_adjustment_initial_area' => null])->save();
                }
            }
        }

        // Status mengikuti pengisian — baik draft maupun submit.
        $this->log($loo, $actor, 'section_filled', [], [
            'section_key' => $key,
            'is_submit' => $submit,
        ]);
        $this->syncStatus($loo, $actor);

        return $section;
    }

    public function confirmPriceAdjustment(Loo $loo, array $accountingData, User $actor, ?string $notes = null): Loo
    {
        return DB::transaction(function () use ($loo, $accountingData, $actor, $notes) {
            $acctSection = $loo->sections()->where('section_key', 'biaya_termin')->first();
            $oldAcct = $acctSection?->data ?? [];

            $oldIndoor = isset($oldAcct['area_sqm_loo']) && is_numeric($oldAcct['area_sqm_loo'])
                ? (float) $oldAcct['area_sqm_loo']
                : null;
            $oldOutdoor = isset($oldAcct['outdoor_area_sqm_loo']) && is_numeric($oldAcct['outdoor_area_sqm_loo']) && (float) $oldAcct['outdoor_area_sqm_loo'] > 0
                ? (float) $oldAcct['outdoor_area_sqm_loo']
                : 0.0;

            $initialArea = $loo->price_adjustment_initial_area !== null
                ? round((float) $loo->price_adjustment_initial_area, 2)
                : ($oldIndoor !== null ? round($oldIndoor + $oldOutdoor, 2) : null);

            $measuredRaw = $loo->sections()->where('section_key', 'pre_handover')->first()?->data['measured_area_sqm'] ?? null;
            $measuredArea = is_numeric($measuredRaw) ? round((float) $measuredRaw, 2) : null;

            if ($measuredArea !== null) {
                $newOutdoor = isset($accountingData['outdoor_area_sqm_loo']) && is_numeric($accountingData['outdoor_area_sqm_loo']) && (float) $accountingData['outdoor_area_sqm_loo'] > 0
                    ? round((float) $accountingData['outdoor_area_sqm_loo'], 2)
                    : 0.0;

                if ($newOutdoor <= 0) {
                    $accountingData['area_sqm_loo'] = $measuredArea;
                } else {
                    $newIndoor = isset($accountingData['area_sqm_loo']) && is_numeric($accountingData['area_sqm_loo'])
                        ? round((float) $accountingData['area_sqm_loo'], 2)
                        : 0.0;
                    if (abs(($newIndoor + $newOutdoor) - $measuredArea) >= 0.005) {
                        $accountingData['area_sqm_loo'] = round(max(0, $measuredArea - $newOutdoor), 2);
                    }
                }
            }

            LooSection::updateOrCreate(
                ['loo_id' => $loo->id, 'section_key' => 'biaya_termin'],
                [
                    'section_label' => config('loo_sections.biaya_termin.label', 'Biaya & Termin'),
                    'data' => $accountingData,
                    'is_submitted' => true,
                    'submitted_at' => $acctSection?->submitted_at ?? now(),
                    'filled_by' => $actor->id,
                    'filled_at' => now(),
                ]
            );

            $loo->forceFill([
                'price_adjustment_initial_area' => $initialArea,
                'price_adjustment_confirmed_area' => $measuredArea,
                'price_adjustment_confirmed_at' => now(),
                'price_adjustment_confirmed_by' => $actor->id,
                'price_adjustment_notes' => $notes ?: null,
            ])->save();

            $this->log($loo, $actor, 'price_adjusted', [
                'changes' => [
                    'before' => $oldAcct,
                    'after' => $accountingData,
                ],
            ], [
                'initial_area' => $initialArea,
                'measured_area' => $measuredArea,
                'notes' => $notes ?: null,
            ]);

            return $this->syncStatus($loo, $actor);
        });
    }

    public function log(Loo $loo, User $actor, string $action, array $attrs = [], array $meta = []): LooHistory
    {
        return LooHistory::create([
            'loo_id' => $loo->id,
            'user_id' => $actor->id,
            'action' => $action,
            'from_status' => $attrs['from_status'] ?? null,
            'to_status' => $attrs['to_status'] ?? null,
            'from_stage' => $attrs['from_stage'] ?? null,
            'to_stage' => $attrs['to_stage'] ?? null,
            'changes' => $attrs['changes'] ?? null,
            'metadata' => $meta ?: null,
            'ip_address' => request()->ip(),
            'user_agent' => substr((string) request()->userAgent(), 0, 255),
        ]);
    }
}
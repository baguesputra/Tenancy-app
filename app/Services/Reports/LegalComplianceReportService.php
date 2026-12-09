<?php

namespace App\Services\Reports;

use App\Models\PsmAddendum;
use App\Models\PsmContract;
use App\Models\Tenant;

class LegalComplianceReportService
{
    public function build(ReportContext $ctx): array
    {
        $canViewFullLegal = $ctx->canViewFullLegalDocs();

        $contracts = PsmContract::query()
            ->when($ctx->branchId, fn ($q) => $q->where('branch_id', $ctx->branchId))
            ->with([
                'branch:id,name',
                'tenant:id,name,legal_entity_name',
                'loo:id,loo_number',
                'addendums:id,psm_contract_id,sequence_no,addendum_number,change_type,title,status,signed_date,effective_date',
            ])
            ->get();

        $statuses = config('psm.statuses', []);
        $statusCounts = [];
        foreach ($statuses as $key => $meta) {
            $statusCounts[$key] = ['status' => $key, 'label' => $meta['label'] ?? $key, 'count' => 0];
        }

        $changeTypes = config('psm.change_types', []);
        $addendumTypeCounts = [];
        foreach ($changeTypes as $key => $label) {
            $addendumTypeCounts[$key] = ['change_type' => $key, 'label' => $label, 'total' => 0, 'signed' => 0, 'in_progress' => 0];
        }

        $signedPsm = 0;
        $inProgressPsm = 0;
        $signedWithoutFile = 0;
        $signedWithoutArchive = 0;
        $totalAddendums = 0;
        $signedAddendums = 0;
        $psmGaps = [];

        foreach ($contracts as $psm) {
            if (isset($statusCounts[$psm->status])) {
                $statusCounts[$psm->status]['count']++;
            } else {
                $statusCounts[$psm->status] = ['status' => $psm->status, 'label' => $psm->statusLabel(), 'count' => 1];
            }

            if ($psm->status === 'signed') {
                $signedPsm++;
                $missingFile = empty($psm->signed_file_path);
                $missingArchive = empty(trim((string) ($psm->archive_location ?? '')));
                if ($missingFile) {
                    $signedWithoutFile++;
                }
                if ($missingArchive) {
                    $signedWithoutArchive++;
                }
                if ($missingFile || $missingArchive) {
                    $psmGaps[] = [
                        'id' => $psm->id,
                        'psm_number' => $psm->psm_number,
                        'tenant_name' => $psm->tenant?->name ?? $psm->second_party_entity ?? '—',
                        'branch_name' => $psm->branch?->name ?? '—',
                        'signed_date' => $psm->signed_date?->toDateString(),
                        'missing_signed_file' => $missingFile,
                        'missing_archive_location' => $missingArchive,
                    ];
                }
            } elseif (in_array($psm->status, ['draft', 'review', 'ready_to_sign'], true)) {
                $inProgressPsm++;
            }

            foreach ($psm->addendums as $add) {
                $totalAddendums++;
                if ($add->status === 'signed') {
                    $signedAddendums++;
                }
                $ct = $add->change_type ?: 'perubahan_pasal_lainnya';
                if (! isset($addendumTypeCounts[$ct])) {
                    $addendumTypeCounts[$ct] = ['change_type' => $ct, 'label' => $add->changeTypeLabel(), 'total' => 0, 'signed' => 0, 'in_progress' => 0];
                }
                $addendumTypeCounts[$ct]['total']++;
                if ($add->status === 'signed') {
                    $addendumTypeCounts[$ct]['signed']++;
                } elseif (in_array($add->status, ['draft', 'review', 'ready_to_sign'], true)) {
                    $addendumTypeCounts[$ct]['in_progress']++;
                }
            }
        }

        // Tenant aktif yang belum dipayungi PSM berstatus `signed` + kelengkapan 7 berkas legalitas
        $activeTenants = Tenant::query()
            ->where('is_active', true)
            ->whereHas('activeTenancy')
            ->when($ctx->branchId, fn ($q) => $q->where('branch_id', $ctx->branchId))
            ->with([
                'branch:id,name',
                'activeTenancy:id,tenant_id,unit_id,contract_number,end_date',
                'activeTenancy.unit:id,unit_code',
                'psmContracts:id,tenant_id,status,psm_number',
                'loo:id,tenant_id',
                'loo.sections' => fn ($q) => $q->where('section_key', 'legalitas')->where('is_submitted', true),
            ])
            ->get();

        $tenantsWithoutSignedPsm = [];
        $docSlots = [];
        foreach (PsmAddendum::LEGAL_DOC_DEFINITIONS as $key => $def) {
            $docSlots[$key] = ['key' => $key, 'label' => $def['label'], 'filled_count' => 0, 'total_tenants' => $activeTenants->count()];
        }
        $incompleteTenants = [];
        $totalSlotChecks = 0;
        $filledSlotChecks = 0;

        foreach ($activeTenants as $tenant) {
            $hasSigned = $tenant->psmContracts->contains('status', 'signed');
            if (! $hasSigned) {
                $latest = $tenant->psmContracts->sortByDesc('id')->first();
                $tenantsWithoutSignedPsm[] = [
                    'tenant_id' => $tenant->id,
                    'tenant_name' => $tenant->name,
                    'branch_name' => $tenant->branch?->name ?? '—',
                    'unit_code' => $tenant->activeTenancy?->unit?->unit_code ?? '—',
                    'source' => $tenant->loo_id ? 'LOO' : 'Legacy',
                    'latest_psm_number' => $latest?->psm_number,
                    'latest_psm_status' => $latest ? $latest->statusLabel() : 'Belum Ada PSM',
                    'end_date' => $tenant->activeTenancy?->end_date?->toDateString(),
                ];
            }

            if ($canViewFullLegal) {
                $legalData = $tenant->loo?->sections?->first()?->data ?? [];
                $missingLabels = [];
                $filledForTenant = 0;
                $totalForTenant = count(PsmAddendum::LEGAL_DOC_DEFINITIONS);

                foreach (PsmAddendum::LEGAL_DOC_DEFINITIONS as $docKey => $def) {
                    $totalSlotChecks++;
                    $col = $def['tenant_column'];
                    $path = $tenant->{$col} ?: ($legalData[$docKey] ?? null);
                    if (! empty($path)) {
                        $docSlots[$docKey]['filled_count']++;
                        $filledSlotChecks++;
                        $filledForTenant++;
                    } else {
                        $missingLabels[] = $def['label'];
                    }
                }

                if ($missingLabels !== []) {
                    $incompleteTenants[] = [
                        'tenant_id' => $tenant->id,
                        'tenant_name' => $tenant->name,
                        'branch_name' => $tenant->branch?->name ?? '—',
                        'source' => $tenant->loo_id ? 'LOO' : 'Legacy',
                        'filled_count' => $filledForTenant,
                        'total_count' => $totalForTenant,
                        'missing_docs' => $missingLabels,
                    ];
                }
            }
        }

        usort($incompleteTenants, fn (array $a, array $b) => $a['filled_count'] <=> $b['filled_count']);

        $legalCompleteness = $canViewFullLegal
            ? array_values(array_map(fn (array $d) => [
                'key' => $d['key'],
                'label' => $d['label'],
                'filled_count' => $d['filled_count'],
                'total_tenants' => $d['total_tenants'],
                'completeness_pct' => $d['total_tenants'] > 0 ? round(($d['filled_count'] / $d['total_tenants']) * 100, 1) : 0.0,
            ], $docSlots))
            : [];

        $avgLegalCompleteness = ($canViewFullLegal && $totalSlotChecks > 0)
            ? round(($filledSlotChecks / $totalSlotChecks) * 100, 1)
            : null;

        return [
            'kpi' => [
                'total_psm' => $contracts->count(),
                'signed_psm' => $signedPsm,
                'in_progress_psm' => $inProgressPsm,
                'signed_without_file' => $signedWithoutFile,
                'signed_without_archive' => $signedWithoutArchive,
                'active_tenants_total' => $activeTenants->count(),
                'active_tenants_without_signed_psm' => count($tenantsWithoutSignedPsm),
                'total_addendums' => $totalAddendums,
                'signed_addendums' => $signedAddendums,
                'legal_docs_avg_completeness_pct' => $avgLegalCompleteness,
            ],
            'can_view_full_legal_docs' => $canViewFullLegal,
            'status_breakdown' => array_values($statusCounts),
            'addendum_by_type' => array_values($addendumTypeCounts),
            'tenants_without_signed_psm' => $tenantsWithoutSignedPsm,
            'psm_gaps' => $psmGaps,
            'legal_doc_completeness' => $legalCompleteness,
            'incomplete_tenants' => array_slice($incompleteTenants, 0, 40),
        ];
    }
}

<?php

namespace App\Exports\Sheets;

use App\Exports\Concerns\StandardExcelFormatting;
use App\Models\PsmAddendum;
use Illuminate\Database\Eloquent\Builder;
use Maatwebsite\Excel\Concerns\FromQuery;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithFreezePane;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMapping;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithTitle;

class PsmAddendumsSheet implements FromQuery, ShouldAutoSize, WithFreezePane, WithHeadings, WithMapping, WithStyles, WithTitle
{
    use StandardExcelFormatting;

    public function __construct(
        private Builder $contractQuery,
    ) {}

    public function title(): string
    {
        return 'Daftar Adendum';
    }

    public function query(): Builder
    {
        $contractIds = (clone $this->contractQuery)->select('psm_contracts.id');

        return PsmAddendum::query()
            ->whereIn('psm_contract_id', $contractIds)
            ->with([
                'contract:id,branch_id,loo_id,tenant_id,psm_number,second_party_entity',
                'contract.branch:id,name',
                'contract.loo:id,loo_number,prospective_tenant_name',
                'contract.tenant:id,name',
            ])
            ->orderBy('psm_contract_id')
            ->orderBy('sequence_no');
    }

    public function headings(): array
    {
        return [
            'No. PSM Induk',
            'Adendum Ke',
            'No. Adendum',
            'Cabang',
            'Tenant / Brand',
            'Kategori Perubahan',
            'Perihal',
            'Status',
            'Tgl Efektif',
            'Tgl TTD',
            'Ringkasan Perubahan',
            'Scan TTD',
            'Lokasi Arsip',
        ];
    }

    /**
     * @param  PsmAddendum  $row
     */
    public function map($row): array
    {
        $psm = $row->contract;
        $tenantName = $psm?->tenant?->name ?? $psm?->loo?->prospective_tenant_name ?? $psm?->second_party_entity ?? '—';

        return [
            $this->safeCell($psm?->psm_number),
            'Adendum '.$row->roman_sequence,
            $this->safeCell($row->addendum_number),
            $this->safeCell($psm?->branch?->name),
            $this->safeCell($tenantName),
            $row->changeTypeLabel(),
            $this->safeCell($row->title),
            $row->statusLabel(),
            $row->effective_date?->format('Y-m-d') ?? '—',
            $row->signed_date?->format('Y-m-d') ?? '—',
            $this->safeCell($row->summary),
            $row->signed_file_path ? 'Ada' : 'Belum',
            $this->safeCell($row->archive_location),
        ];
    }
}

<?php

namespace App\Exports\Sheets;

use App\Exports\Concerns\StandardExcelFormatting;
use App\Models\PsmContract;
use Illuminate\Database\Eloquent\Builder;
use Maatwebsite\Excel\Concerns\FromQuery;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithFreezePane;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMapping;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithTitle;

class PsmContractsSheet implements FromQuery, ShouldAutoSize, WithFreezePane, WithHeadings, WithMapping, WithStyles, WithTitle
{
    use StandardExcelFormatting;

    public function __construct(
        private Builder $query,
    ) {}

    public function title(): string
    {
        return 'Daftar PSM';
    }

    public function query(): Builder
    {
        return (clone $this->query)
            ->with([
                'branch:id,name',
                'loo:id,loo_number,prospective_tenant_name',
                'tenant:id,name,legal_entity_name',
            ])
            ->withCount('addendums');
    }

    public function headings(): array
    {
        return [
            'No. PSM',
            'No. LOO',
            'Cabang',
            'Tenant / Brand',
            'Badan Hukum',
            'Status',
            'Tgl Draft',
            'Tgl Kirim ke Tenant',
            'Tgl TTD',
            'Mulai Berlaku',
            'Akhir Berlaku',
            'Jumlah Adendum',
            'Scan TTD',
            'Lokasi Arsip',
            'Catatan',
        ];
    }

    /**
     * @param  PsmContract  $row
     */
    public function map($row): array
    {
        $tenantName = $row->tenant?->name ?? $row->loo?->prospective_tenant_name ?? '—';
        $entity = $row->second_party_entity ?: ($row->tenant?->legal_entity_name ?? '—');

        return [
            $this->safeCell($row->psm_number),
            $this->safeCell($row->loo?->loo_number),
            $this->safeCell($row->branch?->name),
            $this->safeCell($tenantName),
            $this->safeCell($entity),
            $row->statusLabel(),
            $row->drafted_at?->format('Y-m-d') ?? '—',
            $row->sent_to_tenant_at?->format('Y-m-d') ?? '—',
            $row->signed_date?->format('Y-m-d') ?? '—',
            $row->effective_start_date?->format('Y-m-d') ?? '—',
            $row->effective_end_date?->format('Y-m-d') ?? '—',
            (int) ($row->addendums_count ?? 0),
            $row->signed_file_path ? 'Ada' : 'Belum',
            $this->safeCell($row->archive_location),
            $this->safeCell($row->notes),
        ];
    }
}

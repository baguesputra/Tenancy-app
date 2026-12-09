<?php

namespace App\Exports\Reports;

use App\Exports\Concerns\StandardExcelFormatting;
use Maatwebsite\Excel\Concerns\FromArray;
use Maatwebsite\Excel\Concerns\ShouldAutoSize;
use Maatwebsite\Excel\Concerns\WithFreezePane;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithStyles;
use Maatwebsite\Excel\Concerns\WithTitle;

class ArraySheet implements FromArray, ShouldAutoSize, WithFreezePane, WithHeadings, WithStyles, WithTitle
{
    use StandardExcelFormatting;

    private string $sheetTitle;

    /**
     * @param  array<int, string>  $headings
     * @param  array<int, array<int, mixed>>  $rows
     */
    public function __construct(
        string $title,
        private array $headings,
        private array $rows,
    ) {
        $clean = str_replace(['*', ':', '/', '\\', '?', '[', ']'], '-', $title);
        $this->sheetTitle = mb_substr(trim($clean) ?: 'Laporan', 0, 31);
    }

    public function title(): string
    {
        return $this->sheetTitle;
    }

    public function headings(): array
    {
        return $this->headings;
    }

    public function array(): array
    {
        return array_map(
            fn (array $row) => array_map(fn ($val) => is_numeric($val) ? $val : $this->safeCell($val), $row),
            $this->rows
        );
    }
}

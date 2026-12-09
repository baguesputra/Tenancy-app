<?php

namespace App\Exports\Reports;

use Maatwebsite\Excel\Concerns\Export;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;

class MultiSheetReportExport implements Export, WithMultipleSheets
{
    /**
     * @param  array<int, ArraySheet>  $sheets
     */
    public function __construct(private array $sheets) {}

    public function sheets(): array
    {
        return $this->sheets;
    }
}

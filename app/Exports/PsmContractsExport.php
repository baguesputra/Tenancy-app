<?php

namespace App\Exports;

use App\Exports\Sheets\PsmAddendumsSheet;
use App\Exports\Sheets\PsmContractsSheet;
use Illuminate\Database\Eloquent\Builder;
use Maatwebsite\Excel\Concerns\Export;
use Maatwebsite\Excel\Concerns\WithMultipleSheets;

class PsmContractsExport implements Export, WithMultipleSheets
{
    public function __construct(
        private Builder $contractQuery,
    ) {}

    public function sheets(): array
    {
        return [
            new PsmContractsSheet($this->contractQuery),
            new PsmAddendumsSheet($this->contractQuery),
        ];
    }
}

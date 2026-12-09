<?php

namespace App\Http\Controllers;

use App\Exports\Reports\ReportExcelFactory;
use App\Models\Branch;
use App\Services\Reports\CommercialLeaseReportService;
use App\Services\Reports\ExecutiveSummaryReportService;
use App\Services\Reports\InspectionCapaReportService;
use App\Services\Reports\LeasingPipelineReportService;
use App\Services\Reports\LegalComplianceReportService;
use App\Services\Reports\OccupancyReportService;
use App\Services\Reports\PermitActivityReportService;
use App\Services\Reports\ReportContext;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Maatwebsite\Excel\Facades\Excel;

class ReportController extends Controller
{
    public function __construct(
        private ExecutiveSummaryReportService $executive,
        private OccupancyReportService $occupancy,
        private CommercialLeaseReportService $commercial,
        private LeasingPipelineReportService $leasing,
        private LegalComplianceReportService $legal,
        private InspectionCapaReportService $sidak,
        private PermitActivityReportService $permits,
    ) {}

    public function index(Request $request)
    {
        $ctx = ReportContext::fromRequest($request);
        $tabs = $ctx->accessibleTabs();

        abort_if($tabs === [], 403, 'Akun Anda belum memiliki izin untuk mengakses modul laporan.');

        $knownKeys = array_column(ReportContext::TABS, 'key');
        $requestedReport = (string) $request->query('report', '');

        if ($requestedReport !== '') {
            abort_unless(in_array($requestedReport, $knownKeys, true), 404);
            abort_unless($ctx->canAccessTab($requestedReport), 403, 'Anda tidak memiliki izin mengakses laporan ini.');
            $activeReport = $requestedReport;
        } else {
            $activeReport = $tabs[0]['key'];
        }

        $canSwitchBranch = $ctx->user->canViewAllBranches();
        $branches = $canSwitchBranch ? Branch::orderBy('name')->get(['id', 'name', 'code']) : collect();

        return Inertia::render('Reports/Index', [
            'activeReport' => $activeReport,
            'availableTabs' => $tabs,
            'filters' => $ctx->toFilterArray(),
            'presets' => ReportContext::PRESETS,
            'branches' => $branches,
            'canSwitchBranch' => $canSwitchBranch,
            'reportData' => $this->buildReportData($activeReport, $ctx),
        ]);
    }

    public function exportExcel(Request $request, string $report)
    {
        $knownKeys = array_column(ReportContext::TABS, 'key');
        abort_unless(in_array($report, $knownKeys, true), 404);

        $ctx = ReportContext::fromRequest($request);
        abort_unless($ctx->canAccessTab($report), 403, 'Anda tidak memiliki izin mengekspor laporan ini.');

        $data = $this->buildReportData($report, $ctx);
        $export = ReportExcelFactory::make($report, $data, $ctx);
        $fileName = "laporan-{$report}-".now()->timezone('Asia/Makassar')->format('Y-m-d').'.xlsx';

        return Excel::download($export, $fileName);
    }

    public function exportExecutivePdf(Request $request)
    {
        $ctx = ReportContext::fromRequest($request);
        abort_unless($ctx->canAccessTab('executive'), 403, 'Anda tidak memiliki izin mengunduh laporan eksekutif.');

        $report = $this->executive->build($ctx, true);

        $pdf = Pdf::loadView('pdf.reports.executive-summary', [
            'report' => $report,
            'filter' => $ctx->toFilterArray(),
            'printedAt' => now()->timezone('Asia/Makassar')->format('d M Y H:i').' WITA',
            'printedBy' => $ctx->user->name,
        ])->setPaper('a4', 'portrait');

        $fileName = 'laporan-eksekutif-'.now()->timezone('Asia/Makassar')->format('Y-m-d').'.pdf';

        return $pdf->download($fileName);
    }

    private function buildReportData(string $reportKey, ReportContext $ctx): array
    {
        return match ($reportKey) {
            'executive' => $this->executive->build($ctx, true),
            'occupancy' => $this->occupancy->build($ctx),
            'commercial' => $this->commercial->build($ctx),
            'leasing' => $this->leasing->build($ctx),
            'legal' => $this->legal->build($ctx),
            'sidak' => $this->sidak->build($ctx),
            'permits' => $this->permits->build($ctx),
        };
    }
}

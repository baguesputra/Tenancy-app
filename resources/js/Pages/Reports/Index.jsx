import { Head, router } from '@inertiajs/react';
import { useState } from 'react';
import DateInput from '@/Components/Form/DateInput';
import SelectInput from '@/Components/Form/SelectInput';
import { IconDownload, IconPrinter } from '@/Components/Icons';
import PageHeader from '@/Components/Settings/PageHeader';
import { buildExportUrl } from '@/utils/exportUrl';
import CommercialLeaseReportTab from './Partials/CommercialLeaseReportTab';
import ExecutiveSummaryTab from './Partials/ExecutiveSummaryTab';
import InspectionCapaReportTab from './Partials/InspectionCapaReportTab';
import LeasingPipelineReportTab from './Partials/LeasingPipelineReportTab';
import LegalComplianceReportTab from './Partials/LegalComplianceReportTab';
import OccupancyReportTab from './Partials/OccupancyReportTab';
import PermitActivityReportTab from './Partials/PermitActivityReportTab';

export default function Index({
    activeReport = 'executive',
    availableTabs = [],
    filters = {},
    presets = {},
    branches = [],
    canSwitchBranch = false,
    reportData = {},
}) {
    const [customFrom, setCustomFrom] = useState(filters.date_from ?? '');
    const [customTo, setCustomTo] = useState(filters.date_to ?? '');

    const navigateWith = (patch = {}) => {
        const next = {
            report: activeReport,
            branch_id: filters.branch_id || undefined,
            preset: filters.preset || 'this_month',
            date_from: (patch.preset ?? filters.preset) === 'custom' ? (patch.date_from ?? customFrom) : undefined,
            date_to: (patch.preset ?? filters.preset) === 'custom' ? (patch.date_to ?? customTo) : undefined,
            ...patch,
        };
        router.get('/reports', next, { preserveState: true, preserveScroll: true, replace: true });
    };

    const selectTab = (key) => {
        navigateWith({ report: key });
    };

    const selectPreset = (presetKey) => {
        if (presetKey === 'custom') {
            navigateWith({ preset: 'custom', date_from: customFrom || filters.date_from, date_to: customTo || filters.date_to });
            return;
        }
        navigateWith({ preset: presetKey, date_from: undefined, date_to: undefined });
    };

    const exportParams = {
        branch_id: filters.branch_id || undefined,
        preset: filters.preset || 'this_month',
        date_from: filters.preset === 'custom' ? filters.date_from : undefined,
        date_to: filters.preset === 'custom' ? filters.date_to : undefined,
    };

    const activeTabMeta = availableTabs.find((t) => t.key === activeReport);

    return (
        <>
            <Head title={`Laporan — ${activeTabMeta?.label ?? 'Analitik'}`} />
            <div className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-5 sm:px-8 sm:py-7">
                <PageHeader
                    eyebrow="Manajemen & Operasional"
                    title="Pusat Laporan"
                    description={`${filters.branch_label ?? 'Semua Cabang'} · Periode ${filters.period_label ?? 'Bulan Ini'}`}
                    actions={(
                        <>
                            {activeReport === 'executive' && (
                                <a
                                    href={buildExportUrl('/reports/executive/pdf', exportParams)}
                                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-[#1B365D]/30 bg-white px-3.5 text-xs font-semibold text-[#1B365D] shadow-2xs hover:bg-[#1B365D] hover:text-white transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                >
                                    <IconPrinter className="h-4 w-4" aria-hidden="true" />
                                    <span>Unduh PDF Eksekutif</span>
                                </a>
                            )}
                            <a
                                href={buildExportUrl(`/reports/${activeReport}/export`, exportParams)}
                                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                            >
                                <IconDownload className="h-4 w-4 text-slate-500" aria-hidden="true" />
                                <span>Export Excel</span>
                            </a>
                        </>
                    )}
                />

                {/* Hub Tab Navigation + Global Branch & Period Toolbar */}
                <div className="overflow-hidden rounded-lg surface-card">
                    <nav
                        aria-label="Pilih jenis laporan"
                        className="flex items-center gap-1 overflow-x-auto border-b border-[#ECECEF] bg-white px-3"
                    >
                        {availableTabs.map((tab) => {
                            const selected = tab.key === activeReport;
                            return (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => selectTab(tab.key)}
                                    aria-current={selected ? 'page' : undefined}
                                    className={`relative -mb-px inline-flex min-h-[44px] shrink-0 items-center whitespace-nowrap border-b-2 px-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${
                                        selected
                                            ? 'border-[#1B365D] font-semibold text-[#1B365D]'
                                            : 'border-transparent font-medium text-slate-500 hover:text-slate-900'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </nav>

                    <div className="flex flex-wrap items-center justify-between gap-2.5 bg-white px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                            {Object.entries(presets).map(([key, label]) => {
                                const active = (filters.preset ?? 'this_month') === key;
                                return (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() => selectPreset(key)}
                                        className={`inline-flex min-h-[34px] items-center rounded-lg border px-2.5 text-xs transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                            active
                                                ? 'border-[#1B365D] bg-[#1B365D] font-semibold text-white'
                                                : 'border-[#E4E4E7] bg-white font-medium text-slate-600 hover:border-[#A1A1AA] hover:text-slate-900'
                                        }`}
                                    >
                                        {label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            {filters.preset === 'custom' && (
                                <div className="flex items-center gap-1.5">
                                    <DateInput
                                        value={customFrom}
                                        onChange={(e) => setCustomFrom(e.target.value)}
                                        className="!min-h-[34px] text-xs"
                                        aria-label="Tanggal mulai"
                                    />
                                    <span className="text-xs text-slate-400">–</span>
                                    <DateInput
                                        value={customTo}
                                        onChange={(e) => setCustomTo(e.target.value)}
                                        className="!min-h-[34px] text-xs"
                                        aria-label="Tanggal akhir"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => navigateWith({ preset: 'custom', date_from: customFrom, date_to: customTo })}
                                        className="inline-flex min-h-[34px] items-center rounded-lg border border-[#1B365D] bg-[#1B365D] px-3 text-xs font-semibold text-white hover:bg-[#152B4A]"
                                    >
                                        Terapkan
                                    </button>
                                </div>
                            )}

                            {canSwitchBranch && branches.length > 0 && (
                                <SelectInput
                                    value={filters.branch_id ?? ''}
                                    onChange={(e) => navigateWith({ branch_id: e.target.value || undefined })}
                                    className="!min-h-[36px] text-xs sm:w-48"
                                    aria-label="Filter cabang laporan"
                                >
                                    <option value="">Semua Cabang</option>
                                    {branches.map((b) => (
                                        <option key={b.id} value={b.id}>{b.name}</option>
                                    ))}
                                </SelectInput>
                            )}
                        </div>
                    </div>
                </div>

                {/* Konten Laporan Aktif */}
                {activeReport === 'executive' && <ExecutiveSummaryTab data={reportData} onSelectTab={selectTab} />}
                {activeReport === 'occupancy' && <OccupancyReportTab data={reportData} />}
                {activeReport === 'commercial' && <CommercialLeaseReportTab data={reportData} />}
                {activeReport === 'leasing' && <LeasingPipelineReportTab data={reportData} />}
                {activeReport === 'legal' && <LegalComplianceReportTab data={reportData} />}
                {activeReport === 'sidak' && <InspectionCapaReportTab data={reportData} />}
                {activeReport === 'permits' && <PermitActivityReportTab data={reportData} />}
            </div>
        </>
    );
}

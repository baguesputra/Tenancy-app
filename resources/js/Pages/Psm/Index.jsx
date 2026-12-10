import { Head, Link, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import Badge from '@/Components/Badge';
import DataTable from '@/Components/DataTable';
import EmptyState from '@/Components/EmptyState';
import { FilterReset } from '@/Components/FilterBar';
import Button from '@/Components/Form/Button';
import SelectInput from '@/Components/Form/SelectInput';
import TextInput from '@/Components/Form/TextInput';
import { IconArrowRight, IconDownload, IconPlus, IconSearch } from '@/Components/Icons';
import FilePreviewModal from '@/Components/Loo/FilePreviewModal';
import PsmFormModal from '@/Components/Loo/PsmFormModal';
import Pagination from '@/Components/Pagination';
import PageHeader from '@/Components/Settings/PageHeader';
import {
    ADDENDUM_STATUS_COLORS,
    ADDENDUM_STATUS_LABELS,
    PSM_STATUS_COLORS,
    PSM_STATUS_LABELS,
} from '@/Constants/psmMeta';
import { buildExportUrl } from '@/utils/exportUrl';
import { formatDateID } from '@/utils/format';

function ContractCountdown({ endDate, status }) {
    if (status !== 'signed' || !endDate) return null;
    const end = new Date(`${String(endDate).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(end.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = Math.round((end.getTime() - today.getTime()) / 86400000);

    if (days < 0) return <span className="block font-mono text-[11px] font-semibold text-[#D64545]">Berakhir {Math.abs(days)} hari lalu</span>;
    if (days === 0) return <span className="block text-[11px] font-semibold text-[#D64545]">Berakhir hari ini</span>;
    const tone = days <= 30 ? 'text-[#D64545] font-semibold' : days <= 90 ? 'text-amber-700 font-semibold' : 'text-slate-500';
    return <span className={`block font-mono text-[11px] tabular-nums ${tone}`}>Sisa {days} hari</span>;
}

export default function Index({
    contracts,
    addendums = null,
    summary = {},
    filters = {},
    branches = [],
    eligibleLoos = [],
    tenants = [],
    meta = {},
    permissions = {},
}) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [createOpen, setCreateOpen] = useState(false);
    const [preview, setPreview] = useState(null);
    const searchTimer = useRef(null);

    useEffect(() => () => {
        if (searchTimer.current) clearTimeout(searchTimer.current);
    }, []);

    const activeTab = filters.tab === 'addendums' ? 'addendums' : 'contracts';
    const canManage = Boolean(permissions?.canManage);
    const canViewDocs = Boolean(permissions?.canViewDocuments || canManage);

    const updateFilter = (key, value) => {
        const next = { ...filters, [key]: value || undefined };
        router.get('/psm-contracts', next, { preserveState: true, preserveScroll: true, replace: true });
    };

    const hasFilter = Boolean(filters.search || filters.status || filters.branch_id || filters.expiring_in_days);
    const resetFilters = () => {
        setSearch('');
        router.get('/psm-contracts', activeTab === 'addendums' ? { tab: 'addendums' } : {}, {
            preserveScroll: true,
            replace: true,
        });
    };

    const switchToContracts = (patch = {}) => {
        const next = {
            ...filters,
            tab: 'contracts',
            expiring_in_days: undefined,
            ...patch,
        };
        router.get('/psm-contracts', next, { preserveState: true, preserveScroll: true, replace: true });
    };

    const num = (v) => Number(v ?? 0);
    const ledgerTabs = [
        { key: 'total', label: 'Semua PSM', value: num(summary.total), onClick: () => switchToContracts({ status: undefined }), active: activeTab === 'contracts' && !filters.status && !filters.expiring_in_days },
        { key: 'in_progress', label: 'Draft / Review', value: num(summary.in_progress), onClick: () => switchToContracts({ status: 'in_progress' }), active: activeTab === 'contracts' && filters.status === 'in_progress' },
        { key: 'ready', label: 'Siap TTD', value: num(summary.ready_to_sign), onClick: () => switchToContracts({ status: 'ready_to_sign' }), active: activeTab === 'contracts' && filters.status === 'ready_to_sign' },
        { key: 'signed', label: 'Ditandatangani', value: num(summary.signed), onClick: () => switchToContracts({ status: 'signed' }), active: activeTab === 'contracts' && filters.status === 'signed' && !filters.expiring_in_days },
        {
            key: 'expiring',
            label: 'Berakhir <= 90h',
            value: num(summary.expiring_soon),
            onClick: () => switchToContracts({ status: 'signed', expiring_in_days: '90' }),
            active: activeTab === 'contracts' && String(filters.expiring_in_days) === '90',
        },
        {
            key: 'addendums',
            label: 'Semua Adendum',
            value: num(summary.total_addendums),
            onClick: () => router.get('/psm-contracts', { ...filters, tab: 'addendums' }, { preserveState: true, preserveScroll: true, replace: true }),
            active: activeTab === 'addendums',
        },
    ];

    const contractColumns = [
        { key: 'psm_number', label: 'No. PSM & LOO', width: '21%' },
        { key: 'tenant', label: 'Tenant & Badan Hukum', width: '23%' },
        { key: 'period', label: 'Masa Berlaku & TTD', width: '19%' },
        { key: 'addendum', label: 'Adendum & Scan', width: '16%' },
        { key: 'status', label: 'Status', width: '14%' },
        { key: 'action', label: '', width: '7%', align: 'right' },
    ];

    const addendumColumns = [
        { key: 'addendum', label: 'Adendum & Nomor', width: '22%' },
        { key: 'psm', label: 'PSM Induk & Tenant', width: '24%' },
        { key: 'change', label: 'Kategori & Perihal', width: '28%' },
        { key: 'dates', label: 'Efektif / TTD', width: '14%' },
        { key: 'status', label: 'Status', width: '12%' },
    ];

    const rows = activeTab === 'addendums' ? (addendums?.data ?? []) : (contracts?.data ?? []);
    const activePaginator = activeTab === 'addendums' ? addendums : contracts;

    return (
        <>
            <Head title="PSM" />
            <div className="px-4 sm:px-8 py-4 sm:py-6 flex-1 max-w-7xl w-full mx-auto">
                <PageHeader
                    eyebrow="Leasing · Legal"
                    title="Perjanjian Sewa Menyewa"
                    description={`${num(summary.total)} PSM induk · ${num(summary.total_addendums)} adendum tercatat`}
                    actions={(
                        <>
                            {canViewDocs && (
                                <a
                                    href={buildExportUrl('/psm-contracts/export', filters)}
                                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 hover:border-slate-400 hover:text-slate-900 transition-colors"
                                >
                                    <IconDownload className="w-4 h-4 text-slate-500" aria-hidden="true" />
                                    <span>Export Excel</span>
                                </a>
                            )}
                            {canManage && (
                                <Button size="md" className="min-h-[40px] text-xs font-semibold" onClick={() => setCreateOpen(true)}>
                                    <IconPlus className="w-4 h-4 mr-1" />
                                    Buat PSM
                                </Button>
                            )}
                        </>
                    )}
                />

                <DataTable
                    columns={activeTab === 'addendums' ? addendumColumns : contractColumns}
                    summary={(
                        <div role="group" aria-label="Ringkasan PSM" className="flex flex-wrap items-center gap-x-1 px-3">
                            {ledgerTabs.map((t) => (
                                <button
                                    key={t.key}
                                    type="button"
                                    onClick={t.onClick}
                                    aria-pressed={t.active}
                                    className={`relative -mb-px inline-flex items-center gap-2 border-b-2 px-3 py-3 text-[13px] transition-colors ${
                                        t.active
                                            ? 'border-[#1B365D] font-semibold text-[#1B365D]'
                                            : 'border-transparent font-medium text-slate-500 hover:text-slate-900'
                                    }`}
                                >
                                    <span>{t.label}</span>
                                    <span className={`font-mono text-xs tabular-nums ${t.active ? 'font-semibold text-[#1B365D]' : 'text-slate-400'}`}>
                                        {t.value}
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}
                    toolbar={(
                        <div className="flex flex-col lg:flex-row gap-2">
                            <div className="min-w-0 flex-1">
                                <TextInput
                                    leadingIcon={<IconSearch className="w-4 h-4" />}
                                    clearable
                                    onClear={() => {
                                        setSearch('');
                                        if (searchTimer.current) clearTimeout(searchTimer.current);
                                        updateFilter('search', '');
                                    }}
                                    placeholder={activeTab === 'addendums'
                                        ? 'Cari no. adendum, perihal, atau no. PSM...'
                                        : 'Cari no. PSM, no. LOO, nama tenant, atau badan hukum...'}
                                    value={search}
                                    onChange={(e) => {
                                        const value = e.target.value;
                                        setSearch(value);
                                        if (searchTimer.current) clearTimeout(searchTimer.current);
                                        searchTimer.current = setTimeout(() => {
                                            if (value !== (filters.search ?? '')) updateFilter('search', value);
                                        }, 450);
                                    }}
                                />
                            </div>
                            <SelectInput
                                value={filters.status ?? ''}
                                onChange={(e) => updateFilter('status', e.target.value)}
                                className="lg:w-44"
                                aria-label="Filter status"
                            >
                                <option value="">Semua Status</option>
                                {Object.entries(PSM_STATUS_LABELS).map(([k, label]) => (
                                    <option key={k} value={k}>{label}</option>
                                ))}
                            </SelectInput>
                            <SelectInput
                                value={filters.branch_id ?? ''}
                                onChange={(e) => updateFilter('branch_id', e.target.value)}
                                className="lg:w-44"
                                aria-label="Filter cabang"
                            >
                                <option value="">Semua Cabang</option>
                                {branches.map((b) => (
                                    <option key={b.id} value={b.id}>{b.name}</option>
                                ))}
                            </SelectInput>
                            <FilterReset visible={hasFilter} onClick={resetFilters} />
                        </div>
                    )}
                    empty={rows.length === 0 ? (
                        <EmptyState
                            variant={hasFilter ? 'search' : 'empty'}
                            size="sm"
                            title={hasFilter ? 'Tidak ada data yang cocok.' : (activeTab === 'addendums' ? 'Belum ada Adendum tercatat' : 'Belum ada kontrak PSM')}
                            description={hasFilter ? 'Coba ubah kata kunci atau reset filter.' : 'Buat PSM baru dari LOO atau melalui tombol Buat PSM di atas.'}
                            action={hasFilter ? (
                                <button type="button" onClick={resetFilters} className="text-sm font-semibold text-[#1B365D] hover:underline">
                                    Reset filter
                                </button>
                            ) : undefined}
                        />
                    ) : null}
                    footer={activePaginator && activePaginator.last_page > 1 ? <Pagination paginator={activePaginator} /> : null}
                >
                    {activeTab === 'addendums'
                        ? rows.map((row) => (
                            <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70 transition-colors">
                                <td className="px-4 py-3 align-top">
                                    <Link href={row.detail_url} className="font-semibold text-[#1B365D] hover:underline">
                                        Adendum {row.roman_sequence}
                                    </Link>
                                    <p className="text-xs font-mono text-slate-500 mt-0.5">{row.addendum_number || '—'}</p>
                                </td>
                                <td className="px-4 py-3 align-top">
                                    <Link href={row.detail_url} className="font-medium text-slate-900 hover:text-[#1B365D]">
                                        {row.psm_number}
                                    </Link>
                                    <p className="text-xs text-slate-500 mt-0.5">{row.tenant_name} · {row.branch_name}</p>
                                </td>
                                <td className="px-4 py-3 align-top">
                                    <span className="inline-block text-[11px] font-semibold text-slate-700 border border-[#E4E4E7] bg-white px-1.5 py-0.5 rounded">
                                        {row.change_type_label}
                                    </span>
                                    <p className="text-xs font-medium text-slate-800 mt-1">{row.title}</p>
                                    {row.summary && <p className="text-xs text-slate-500 line-clamp-2 mt-0.5">{row.summary}</p>}
                                </td>
                                <td className="px-4 py-3 align-top text-xs text-slate-600 tabular-nums">
                                    <p>Efektif: {row.effective_date ? formatDateID(row.effective_date) : '—'}</p>
                                    <p className="mt-0.5">TTD: {row.signed_date ? formatDateID(row.signed_date) : '—'}</p>
                                </td>
                                <td className="px-4 py-3 align-top">
                                    <Badge color={ADDENDUM_STATUS_COLORS[row.status] ?? 'gray'} size="sm" dot>
                                        {row.status_label ?? ADDENDUM_STATUS_LABELS[row.status] ?? row.status}
                                    </Badge>
                                </td>
                            </tr>
                        ))
                        : rows.map((row) => (
                            <tr key={row.id} className="border-b border-slate-100 hover:bg-slate-50/70 transition-colors">
                                <td className="px-4 py-3 align-top">
                                    <Link href={row.detail_url} className="font-mono text-xs font-semibold text-[#1B365D] hover:underline">
                                        {row.psm_number || 'Tanpa Nomor'}
                                    </Link>
                                    {row.loo_number && (
                                        <p className="text-[11px] text-slate-500 mt-0.5">
                                            LOO:{' '}
                                            <Link href={`/loos/${row.loo_id}?tab=legalitas`} className="hover:underline text-slate-700">
                                                {row.loo_number}
                                            </Link>
                                        </p>
                                    )}
                                </td>
                                <td className="px-4 py-3 align-top">
                                    <p className="font-medium text-slate-900">{row.tenant_name}</p>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        {row.second_party_entity || row.title || '—'} · {row.branch_name}
                                    </p>
                                </td>
                                <td className="px-4 py-3 align-top text-xs text-slate-600 tabular-nums">
                                    <p>
                                        {row.effective_start_date && row.effective_end_date
                                            ? `${formatDateID(row.effective_start_date)} – ${formatDateID(row.effective_end_date)}`
                                            : 'Periode belum diisi'}
                                    </p>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                        TTD: {row.signed_date ? formatDateID(row.signed_date) : 'Belum TTD'}
                                    </p>
                                    <ContractCountdown endDate={row.effective_end_date} status={row.status} />
                                </td>
                                <td className="px-4 py-3 align-top text-xs">
                                    <span className="font-mono font-semibold text-slate-800">{row.addendums_count}</span>
                                    <span className="text-slate-500"> adendum</span>
                                    {row.latest_addendum && (
                                        <p className="text-[11px] text-slate-500 mt-0.5">
                                            Terakhir: Ad. {row.latest_addendum.roman_sequence} · {row.latest_addendum.change_type_label}
                                        </p>
                                    )}
                                    <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                                        {row.signed_preview_url ? (
                                            <button
                                                type="button"
                                                onClick={() => setPreview({
                                                    label: `Scan TTD PSM — ${row.psm_number}`,
                                                    url: row.signed_preview_url,
                                                    downloadUrl: `${row.signed_preview_url}?download=1`,
                                                    type: 'pdf',
                                                })}
                                                className="text-[11px] font-semibold text-emerald-700 hover:underline"
                                            >
                                                Preview TTD
                                            </button>
                                        ) : (
                                            <span className="text-[11px] text-slate-400">Scan TTD kosong</span>
                                        )}
                                    </div>
                                </td>
                                <td className="px-4 py-3 align-top">
                                    <Badge color={PSM_STATUS_COLORS[row.status] ?? 'gray'} size="sm" dot>
                                        {row.status_label ?? PSM_STATUS_LABELS[row.status] ?? row.status}
                                    </Badge>
                                </td>
                                <td className="px-4 py-3 align-top text-right">
                                    <Link
                                        href={row.detail_url}
                                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 px-2.5 py-1 text-xs font-semibold text-[#1B365D] hover:bg-slate-50"
                                    >
                                        <span>Detail</span>
                                        <IconArrowRight className="w-3 h-3" />
                                    </Link>
                                </td>
                            </tr>
                        ))}
                </DataTable>
            </div>

            <PsmFormModal
                open={createOpen}
                onClose={() => setCreateOpen(false)}
                eligibleLoos={eligibleLoos}
                branches={branches}
                tenants={tenants}
                meta={meta}
                redirectToShow
            />

            <FilePreviewModal
                open={Boolean(preview)}
                onClose={() => setPreview(null)}
                label={preview?.label ?? ''}
                url={preview?.url ?? ''}
                downloadUrl={preview?.downloadUrl ?? null}
                type={preview?.type ?? 'pdf'}
            />
        </>
    );
}

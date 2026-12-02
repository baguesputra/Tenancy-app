import { Head, Link, router } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import Badge from '@/Components/Badge';
import Button from '@/Components/Form/Button';
import DataTable from '@/Components/DataTable';
import PageHeader from '@/Components/Settings/PageHeader';
import Pagination from '@/Components/Pagination';
import { FilterReset } from '@/Components/FilterBar';
import SelectInput from '@/Components/Form/SelectInput';
import TextInput from '@/Components/Form/TextInput';
import EmptyState from '@/Components/EmptyState';
import { IconArrowRight, IconCheck, IconDownload, IconSearch } from '@/Components/Icons';
import useCan from '@/hooks/useCan';
import { buildExportUrl } from '@/utils/exportUrl';
import { formatDateID } from '@/utils/format';
import { LOO_STATUS_COLORS } from '@/Constants/looMeta';

const STATUS_LABELS = {
    draft: 'Draft',
    pengisian_divisi: 'Pengisian Divisi',
    pengukuran_ulang: 'Pengukuran Ulang',
    penyesuaian_harga: 'Penyesuaian Harga',
    sebelum_fitout: 'Sebelum Fitout',
    setelah_fitout: 'Setelah Fitout',
    completed: 'Completed',
    cancelled: 'Cancelled',
};

function StatusMark({ status }) {
    return (
        <Badge color={LOO_STATUS_COLORS[status] ?? 'gray'} size="sm" dot>
            {STATUS_LABELS[status] ?? status}
        </Badge>
    );
}

function DivisionProgressMini({ progress }) {
    const done = Number(progress?.done ?? 0);
    const total = Number(progress?.total ?? 3);
    const complete = total > 0 && done >= total;

    return (
        <div className="inline-flex items-center gap-2">
            <div className="flex items-center gap-1" aria-hidden="true">
                {Array.from({ length: total }).map((_, idx) => (
                    <span
                        key={idx}
                        className={`h-1.5 w-3.5 rounded-full transition-colors ${
                            idx < done
                                ? complete
                                    ? 'bg-emerald-500'
                                    : 'bg-[#1B365D]'
                                : 'bg-slate-200'
                        }`}
                    />
                ))}
            </div>
            <span className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-semibold tabular-nums ${complete ? 'text-emerald-700' : 'text-slate-600'}`}>
                {done}/{total}
                {complete && <IconCheck className="h-3 w-3 text-emerald-600" aria-hidden="true" />}
            </span>
        </div>
    );
}

export default function Index({ loos, summary = {}, filters = {}, statusOptions = [], stageOptions = [] }) {
    const [search, setSearch] = useState(filters.search ?? '');

    const searchTimer = useRef(null);

    useEffect(() => () => {
        if (searchTimer.current) clearTimeout(searchTimer.current);
    }, []);

    const { can } = useCan();
    const canCreate = can('loos.create');

    const updateFilter = (key, value) => {
        const next = { ...filters, [key]: value || undefined };
        router.get('/loos', next, { preserveState: true, preserveScroll: true, replace: true });
    };

    const hasFilter = filters.search || filters.status || filters.current_stage;
    const resetFilters = () => {
        setSearch('');
        router.get('/loos', {}, { preserveScroll: true, replace: true });
    };

    // Strip KPI dihitung client-side dari summary yang sudah difilter backend.
    const num = (v) => Number(v ?? 0);
    const inProgress = num(summary.draft)
        + num(summary.pengisian_divisi)
        + num(summary.pengukuran_ulang)
        + num(summary.penyesuaian_harga)
        + num(summary.sebelum_fitout)
        + num(summary.setelah_fitout);
    const kpis = [
        { key: 'total', label: 'Total', dot: 'bg-[#0F1E36]', value: num(summary.total), filterValue: '' },
        { key: 'progress', label: 'Dalam Proses', dot: 'bg-sky-500', value: inProgress, filterValue: null },
        { key: 'completed', label: 'Selesai', dot: 'bg-emerald-500', value: num(summary.completed), filterValue: 'completed' },
        { key: 'cancelled', label: 'Dibatalkan', dot: 'bg-rose-500', value: num(summary.cancelled), filterValue: 'cancelled' },
    ];
    const activeStatus = filters.status ?? '';

    const statusOptionLabel = (s) => s.label;

    const columns = [
        { key: 'loo_number', label: 'No. LOO & Tanggal', width: '19%' },
        { key: 'tenant', label: 'Tenant & Kategori', width: '21%' },
        { key: 'location', label: 'Unit & Cabang', width: '16%' },
        { key: 'progress', label: 'Progres Divisi', width: '13%' },
        { key: 'status', label: 'Status & Tindak Lanjut', width: '27%' },
        { key: 'action', label: '', width: '4%', align: 'right' },
    ];

    const emptyBlock = (
        <EmptyState
            variant={hasFilter ? 'search' : 'empty'}
            size="sm"
            title={hasFilter ? 'Tidak ada LOO yang cocok.' : 'Belum Ada Dokumen LOO'}
            description={hasFilter ? 'Coba ubah kata kunci atau reset filter.' : 'Data Letter of Offer (LOO) belum tersedia.'}
            action={hasFilter ? (
                <button onClick={resetFilters} className="text-sm font-semibold text-[#0F1E36] hover:underline focus-visible:outline-2 focus-visible:outline-[#0F1E36] rounded">
                    Reset filter
                </button>
            ) : undefined}
        />
    );

    const unitLabelFor = (loo) => {
        const codes = Array.isArray(loo.unit_codes) ? loo.unit_codes : [];
        return codes.length > 0 ? codes.join(', ') : null;
    };

    const dateLabelFor = (loo) => {
        const raw = loo.loo_received_date ?? loo.created_at;
        return raw ? formatDateID(raw) : '—';
    };

    return (
        <>
            <Head title="Letter of Offer (LOO)" />
            <div className="px-4 sm:px-8 py-4 sm:py-6 flex-1 max-w-7xl w-full mx-auto">
                <PageHeader
                    eyebrow="Master Data"
                    title="LOO"
                    description={`${summary.total ?? 0} LOO terdaftar`}
                    actions={
                        <>
                            <a
                                href={buildExportUrl('/loos/export', filters)}
                                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 hover:border-slate-400 hover:text-slate-900 transition-colors focus-visible:outline-2 focus-visible:outline-[#0F1E36]"
                            >
                                <IconDownload className="w-4 h-4 text-slate-500" aria-hidden="true" />
                                <span>Export Excel</span>
                            </a>
                            {canCreate && (
                                <Link href="/loos/create">
                                    <Button size="md" className="min-h-[40px] text-xs font-semibold">+ Buat LOO</Button>
                                </Link>
                            )}
                        </>
                    }
                />

                <div className="surface-strip rounded-xl overflow-hidden mb-4">
                    <div role="group" aria-label="Ringkasan LOO" className="grid grid-cols-2 xl:grid-cols-4 gap-px bg-slate-200/75">
                        {kpis.map((k) => {
                            if (k.filterValue === null) {
                                return (
                                    <div key={k.key} className="bg-white px-4 py-3.5">
                                        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                                            <span className={`h-1.5 w-1.5 rounded-full ${k.dot}`} aria-hidden="true" />
                                            {k.label}
                                        </span>
                                        <p className="mt-1.5 text-2xl font-mono font-semibold tabular-nums text-slate-900">{k.value}</p>
                                    </div>
                                );
                            }

                            const isActive = activeStatus === k.filterValue;

                            return (
                                <button
                                    key={k.key}
                                    type="button"
                                    onClick={() => updateFilter('status', isActive && k.filterValue !== '' ? '' : k.filterValue)}
                                    aria-pressed={isActive}
                                    className={`relative px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1B365D] ${
                                        isActive ? 'bg-[#1B365D]/[0.05]' : 'bg-white hover:bg-slate-50/80'
                                    }`}
                                >
                                    {isActive && (
                                        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[#1B365D]" />
                                    )}
                                    <span className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${isActive ? 'text-[#1B365D]' : 'text-slate-600'}`}>
                                        <span className={`h-1.5 w-1.5 rounded-full ${k.dot}`} aria-hidden="true" />
                                        {k.label}
                                    </span>
                                    <span className={`mt-1.5 block text-2xl font-mono font-semibold tabular-nums ${isActive ? 'text-[#1B365D]' : 'text-slate-900'}`}>
                                        {k.value}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                <div className="surface-toolbar rounded-xl p-2.5 mb-4 flex flex-col lg:flex-row gap-2">
                    <div className="min-w-0 flex-1">
                        <TextInput
                            leadingIcon={<IconSearch className="w-4 h-4" />}
                            clearable
                            onClear={() => {
                                setSearch('');
                                if (searchTimer.current) clearTimeout(searchTimer.current);
                                updateFilter('search', '');
                            }}
                            placeholder="Cari no LOO / nama tenant..."
                            value={search}
                            onChange={(e) => {
                                const value = e.target.value;
                                setSearch(value);
                                if (searchTimer.current) clearTimeout(searchTimer.current);
                                searchTimer.current = setTimeout(() => {
                                    if (value !== (filters.search ?? '')) updateFilter('search', value);
                                }, 500);
                            }}
                            aria-label="Cari LOO"
                        />
                    </div>
                    <SelectInput value={filters.status ?? ''} onChange={(e) => updateFilter('status', e.target.value)} className="lg:w-48" aria-label="Filter status">
                        <option value="">Semua Status</option>
                        {statusOptions.map((s) => <option key={s.value} value={s.value}>{statusOptionLabel(s)}</option>)}
                    </SelectInput>
                    <SelectInput value={filters.current_stage ?? ''} onChange={(e) => updateFilter('current_stage', e.target.value)} className="lg:w-48" aria-label="Filter stage">
                        <option value="">Semua Stage</option>
                        {stageOptions.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                    </SelectInput>
                    {hasFilter && <FilterReset onClick={resetFilters} />}
                </div>

                <div className="hidden sm:block">
                    <DataTable columns={columns} caption="Daftar dokumen Letter of Offer" footer={<Pagination meta={loos} links={loos.links} />}>
                        {loos.data.map((loo) => {
                            const unitText = unitLabelFor(loo);
                            const tenantName = loo.tenant?.name ?? loo.prospective_tenant_name ?? '—';
                            const subTenant = [loo.tenant_category?.name, loo.marketing?.name].filter(Boolean).join(' · ');

                            return (
                                <tr
                                    key={loo.id}
                                    onClick={() => router.visit(`/loos/${loo.id}`)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            router.visit(`/loos/${loo.id}`);
                                        }
                                    }}
                                    tabIndex={0}
                                    className="row-interactive group focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0F1E36]"
                                >
                                    <td className="px-3.5 py-2.5 align-middle">
                                        <span className="block truncate font-mono text-[13px] font-semibold tabular-nums text-slate-900 group-hover:text-[#0F1E36]">
                                            {loo.loo_number}
                                        </span>
                                        <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                                            {dateLabelFor(loo)}
                                        </span>
                                    </td>
                                    <td className="px-3.5 py-2.5 align-middle">
                                        <span className="block max-w-[220px] truncate text-[13px] font-semibold text-slate-900" title={tenantName}>
                                            {tenantName}
                                        </span>
                                        <span className="mt-0.5 block max-w-[220px] truncate text-[11px] text-slate-500" title={subTenant}>
                                            {subTenant || 'Calon Tenant'}
                                        </span>
                                    </td>
                                    <td className="px-3.5 py-2.5 align-middle">
                                        {unitText ? (
                                            <span className="block max-w-[160px] truncate font-mono text-xs font-semibold text-slate-800" title={unitText}>
                                                {unitText}
                                            </span>
                                        ) : (
                                            <span className="block text-xs italic text-slate-400">Unit belum dipilih</span>
                                        )}
                                        <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                                            {loo.branch?.name ?? '—'}
                                        </span>
                                    </td>
                                    <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                                        <DivisionProgressMini progress={loo.division_progress} />
                                    </td>
                                    <td className="px-3.5 py-2.5 align-middle">
                                        <StatusMark status={loo.status} />
                                        {loo.status_detail && (
                                            <span
                                                className="mt-1 block max-w-[260px] truncate text-[11px] text-slate-500"
                                                title={loo.status_detail}
                                            >
                                                {loo.status_detail}
                                            </span>
                                        )}
                                    </td>
                                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right align-middle">
                                        <IconArrowRight
                                            className="ml-auto h-3.5 w-3.5 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-[#0F1E36]"
                                            aria-hidden="true"
                                        />
                                    </td>
                                </tr>
                            );
                        })}
                        {loos.data.length === 0 && (
                            <tr>
                                <td colSpan={columns.length} className="px-5 py-6">
                                    {emptyBlock}
                                </td>
                            </tr>
                        )}
                    </DataTable>
                </div>

                <div className="sm:hidden space-y-2.5">
                    {loos.data.map((loo) => {
                        const unitText = unitLabelFor(loo);
                        const tenantName = loo.tenant?.name ?? loo.prospective_tenant_name ?? '—';

                        return (
                            <Link key={loo.id} href={`/loos/${loo.id}`} className="block rounded-xl surface-card card-interactive p-3.5">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <p className="text-[13px] font-mono font-semibold tabular-nums text-slate-900">{loo.loo_number}</p>
                                        <p className="text-xs font-medium text-slate-700 mt-0.5 truncate">{tenantName}</p>
                                        {loo.status_detail && (
                                            <p className="text-[11px] text-slate-500 mt-1 line-clamp-1">{loo.status_detail}</p>
                                        )}
                                        <p className="text-[11px] text-slate-400 mt-1 truncate">
                                            {[unitText || 'Unit belum dipilih', loo.branch?.name, dateLabelFor(loo)].filter(Boolean).join(' · ')}
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0">
                                        <StatusMark status={loo.status} />
                                        <IconArrowRight className="w-3.5 h-3.5 text-slate-300" aria-hidden="true" />
                                    </div>
                                </div>
                            </Link>
                        );
                    })}
                    {loos.data.length === 0 && (
                        <div className="rounded-xl surface-card p-4">
                            {emptyBlock}
                        </div>
                    )}
                    {loos.last_page > 1 && (
                        <div className="overflow-hidden rounded-xl surface-card">
                            <Pagination meta={loos} links={loos.links} />
                        </div>
                    )}
                </div>
            </div>
        </>
    );
}

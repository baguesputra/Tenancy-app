import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import Button from '@/Components/Form/Button';
import DataTable from '@/Components/DataTable';
import EmptyState from '@/Components/EmptyState';
import FilterBar, { FilterReset } from '@/Components/FilterBar';
import Pagination from '@/Components/Pagination';
import SelectInput from '@/Components/Form/SelectInput';
import TextInput from '@/Components/Form/TextInput';
import Badge from '@/Components/Badge';
import PageHeader from '@/Components/Settings/PageHeader';
import { IconArrowRight, IconSearch } from '@/Components/Icons';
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

function ChecklistState({ state }) {
    if (!state?.unlocked) {
        return <span className="inline-flex items-center rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-400">Terkunci</span>;
    }
    if (state.is_submitted) {
        return <Badge color="green" size="sm" dot>Disubmit</Badge>;
    }
    if (state.exists) {
        return <Badge color="amber" size="sm" dot>Draft</Badge>;
    }
    return <Badge color="slate" size="sm">Belum diisi</Badge>;
}

export default function Index({ loos, summary = {}, branches = [], filters = {} }) {
    const [search, setSearch] = useState(filters.search ?? '');

    const updateFilters = (patch) => {
        const next = { ...filters, ...patch };
        Object.keys(next).forEach((k) => {
            if (!next[k]) delete next[k];
        });
        router.get('/fitout-checklists', next, { preserveState: true, preserveScroll: true, replace: true });
    };

    const updateFilter = (key, value) => updateFilters({ [key]: value || undefined });

    const handleSearchSubmit = (e) => {
        e.preventDefault();
        updateFilter('search', search);
    };

    const hasFilter = Boolean(filters.search || filters.branch_id || filters.status || filters.checklist_stage);
    const resetFilters = () => {
        setSearch('');
        router.get('/fitout-checklists', {}, { preserveScroll: true, replace: true });
    };

    const kpis = [
        {
            key: 'all',
            label: 'Total LOO',
            dot: 'bg-[#0F1E36]',
            value: summary.total ?? 0,
            active: !filters.status && !filters.checklist_stage,
            onClick: () => updateFilters({ status: undefined, checklist_stage: undefined }),
        },
        {
            key: 'fitout_active',
            label: 'Proses Fit Out',
            dot: 'bg-sky-500',
            value: summary.fitout_active ?? 0,
            filterable: false,
        },
        {
            key: 'waiting_gm',
            label: 'Menunggu GM',
            dot: 'bg-amber-500',
            value: summary.waiting_gm ?? 0,
            active: filters.status === 'setelah_fitout',
            onClick: () => updateFilters({
                status: filters.status === 'setelah_fitout' ? undefined : 'setelah_fitout',
                checklist_stage: undefined,
            }),
        },
        {
            key: 'completed',
            label: 'Selesai',
            dot: 'bg-emerald-500',
            value: summary.completed ?? 0,
            active: filters.status === 'completed',
            onClick: () => updateFilters({
                status: filters.status === 'completed' ? undefined : 'completed',
                checklist_stage: undefined,
            }),
        },
    ];

    const columns = [
        { key: 'loo_number', label: 'No. LOO & Tenant', width: '24%' },
        { key: 'location', label: 'Unit & Cabang', width: '16%' },
        { key: 'stage', label: 'Status LOO', width: '15%' },
        { key: 'pre_handover', label: '1. Ukur Ulang', width: '13%' },
        { key: 'pre_fitout', label: '2. Pra-Fitout', width: '13%' },
        { key: 'post_fitout', label: '3. Pasca-Fitout', width: '15%' },
        { key: 'action', label: '', width: '4%', align: 'right' },
    ];

    const emptyBlock = (
        <EmptyState
            variant={hasFilter ? 'search' : 'empty'}
            size="sm"
            title={hasFilter ? 'Tidak Ada Checklist Cocok' : 'Belum Ada Data Fitout'}
            description={hasFilter ? 'Ubah kata kunci atau reset filter untuk melihat LOO lainnya.' : 'Data checklist pengukuran ulang dan fitout tenant akan muncul di sini.'}
            action={hasFilter ? (
                <button
                    type="button"
                    onClick={resetFilters}
                    className="text-sm font-semibold text-[#0F1E36] hover:underline focus-visible:outline-2 focus-visible:outline-[#0F1E36] rounded"
                >
                    Reset filter
                </button>
            ) : undefined}
        />
    );

    const rows = loos.data ?? [];

    return (
        <>
            <Head title="Checklist Operasional" />
            <div className="px-4 sm:px-8 py-4 sm:py-6 flex-1 max-w-7xl w-full mx-auto">
                <PageHeader
                    eyebrow="Operasional"
                    title="Checklist Operasional"
                    description={`${summary.total ?? 0} LOO pada alur pengukuran ulang & serah terima fitout`}
                />

                {/* Summary Strip */}
                <div className="surface-strip rounded-xl overflow-hidden mb-4">
                    <div role="group" aria-label="Ringkasan checklist operasional" className="grid grid-cols-2 sm:grid-cols-4 gap-px bg-slate-200/75">
                        {kpis.map((k) => {
                            if (k.filterable === false) {
                                return (
                                    <div key={k.key} className="bg-white px-4 py-3.5">
                                        <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-600">
                                            <span className={`h-1.5 w-1.5 rounded-full ${k.dot}`} aria-hidden="true" />
                                            {k.label}
                                        </span>
                                        <p className="mt-1.5 font-mono text-2xl font-semibold tabular-nums text-slate-900">{k.value}</p>
                                    </div>
                                );
                            }

                            return (
                                <button
                                    key={k.key}
                                    type="button"
                                    onClick={k.onClick}
                                    aria-pressed={k.active}
                                    className={`relative px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1B365D] ${
                                        k.active ? 'bg-[#1B365D]/[0.05]' : 'bg-white hover:bg-slate-50/80'
                                    }`}
                                >
                                    {k.active && (
                                        <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-[2.5px] bg-[#1B365D]" />
                                    )}
                                    <span className={`flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider ${k.active ? 'text-[#1B365D]' : 'text-slate-600'}`}>
                                        <span className={`h-1.5 w-1.5 rounded-full ${k.dot}`} aria-hidden="true" />
                                        {k.label}
                                    </span>
                                    <span className={`mt-1.5 block font-mono text-2xl font-semibold tabular-nums ${k.active ? 'text-[#1B365D]' : 'text-slate-900'}`}>
                                        {k.value}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Filter Bar */}
                <FilterBar>
                    <form onSubmit={handleSearchSubmit} className="flex flex-col lg:flex-row gap-2">
                        <div className="flex-1 min-w-0">
                            <TextInput
                                leadingIcon={<IconSearch className="w-4 h-4" />}
                                clearable
                                onClear={() => { setSearch(''); updateFilter('search', ''); }}
                                placeholder="Cari no LOO / nama tenant..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                aria-label="Cari LOO atau tenant"
                            />
                        </div>
                        <div className="flex gap-2 flex-wrap sm:flex-nowrap items-center">
                            <SelectInput
                                value={filters.branch_id ?? ''}
                                onChange={(e) => updateFilter('branch_id', e.target.value)}
                                className="w-full sm:w-44"
                                aria-label="Filter cabang"
                            >
                                <option value="">Semua Cabang</option>
                                {branches.map((b) => (
                                    <option key={b.id} value={b.id}>{b.name}</option>
                                ))}
                            </SelectInput>
                            <SelectInput
                                value={filters.checklist_stage ?? ''}
                                onChange={(e) => updateFilter('checklist_stage', e.target.value)}
                                className="w-full sm:w-48"
                                aria-label="Filter stage checklist"
                            >
                                <option value="">Semua Stage Checklist</option>
                                <option value="pre_handover">1. Pengukuran Ulang</option>
                                <option value="pre_fitout">2. Sebelum Fitout</option>
                                <option value="post_fitout">3. Setelah Fitout</option>
                            </SelectInput>
                            <Button type="submit" variant="secondary" size="md" className="min-h-[40px]">Cari</Button>
                            {hasFilter && <FilterReset onClick={resetFilters} />}
                        </div>
                    </form>
                </FilterBar>

                {/* Desktop DataTable */}
                <div className="hidden sm:block">
                    <DataTable columns={columns} caption="Daftar checklist pengukuran ulang dan fitout" footer={<Pagination meta={loos} links={loos.links} />}>
                        {rows.map((row) => (
                            <tr
                                key={row.id}
                                onClick={() => router.visit(`/loos/${row.id}/fitout`)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        router.visit(`/loos/${row.id}/fitout`);
                                    }
                                }}
                                tabIndex={0}
                                className="row-interactive group focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0F1E36]"
                            >
                                <td className="px-3.5 py-2.5 align-middle">
                                    <span className="block truncate font-mono text-[13px] font-semibold text-slate-900 group-hover:text-[#0F1E36]">
                                        {row.loo_number}
                                    </span>
                                    <span className="mt-0.5 block max-w-[230px] truncate text-[11px] text-slate-500" title={row.tenant_name}>
                                        {row.tenant_name}
                                    </span>
                                </td>
                                <td className="px-3.5 py-2.5 align-middle">
                                    <span className="block max-w-[160px] truncate font-mono text-xs font-semibold text-slate-800" title={row.unit_code}>
                                        {row.unit_code || '—'}
                                    </span>
                                    <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                                        {row.branch?.name ?? row.branch?.code ?? '—'}
                                    </span>
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                                    <Badge color={LOO_STATUS_COLORS[row.status] ?? 'gray'} size="sm" dot>
                                        {STATUS_LABELS[row.status] ?? row.status}
                                    </Badge>
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                                    <ChecklistState state={row.pre_handover} />
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                                    <ChecklistState state={row.checklist_pre} />
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                                    <div className="flex items-center gap-1.5">
                                        <ChecklistState state={row.checklist_post} />
                                        {row.checklist_post?.unlocked && row.checklist_post?.gm_approved && (
                                            <span className="inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                                                GM OK
                                            </span>
                                        )}
                                    </div>
                                </td>
                                <td className="whitespace-nowrap px-3.5 py-2.5 text-right align-middle">
                                    <IconArrowRight
                                        className="ml-auto h-3.5 w-3.5 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-[#0F1E36]"
                                        aria-hidden="true"
                                    />
                                </td>
                            </tr>
                        ))}
                        {rows.length === 0 && (
                            <tr>
                                <td colSpan={columns.length} className="px-5 py-6">
                                    {emptyBlock}
                                </td>
                            </tr>
                        )}
                    </DataTable>
                </div>

                {/* Mobile Card List */}
                <div className="space-y-2.5 sm:hidden">
                    {rows.map((row) => (
                        <Link
                            key={row.id}
                            href={`/loos/${row.id}/fitout`}
                            className="block rounded-xl surface-card card-interactive p-3.5"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="font-mono text-[13px] font-semibold text-slate-900">{row.loo_number}</p>
                                    <p className="mt-0.5 truncate text-xs font-medium text-slate-700">{row.tenant_name}</p>
                                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                        <span className="font-mono font-medium text-slate-700">{row.unit_code || '—'}</span> · {row.branch?.name ?? row.branch?.code ?? '—'}
                                    </p>
                                </div>
                                <Badge color={LOO_STATUS_COLORS[row.status] ?? 'gray'} size="sm" dot>
                                    {STATUS_LABELS[row.status] ?? row.status}
                                </Badge>
                            </div>
                            <div className="mt-2.5 grid grid-cols-3 gap-1.5 border-t border-slate-100 pt-2.5 text-[11px]">
                                <div>
                                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">1. Ukur</span>
                                    <div className="mt-1"><ChecklistState state={row.pre_handover} /></div>
                                </div>
                                <div>
                                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">2. Pra</span>
                                    <div className="mt-1"><ChecklistState state={row.checklist_pre} /></div>
                                </div>
                                <div>
                                    <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">3. Pasca</span>
                                    <div className="mt-1"><ChecklistState state={row.checklist_post} /></div>
                                </div>
                            </div>
                        </Link>
                    ))}
                    {rows.length === 0 && (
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

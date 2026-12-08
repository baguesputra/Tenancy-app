import { Head, Link, router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import Badge from '@/Components/Badge';
import DataTable from '@/Components/DataTable';
import EmptyState from '@/Components/EmptyState';
import FilterBar, { FilterReset } from '@/Components/FilterBar';
import Button from '@/Components/Form/Button';
import SelectInput from '@/Components/Form/SelectInput';
import TextInput from '@/Components/Form/TextInput';
import Pagination from '@/Components/Pagination';
import PageHeader from '@/Components/Settings/PageHeader';
import StepProgressMini from '@/Components/StepProgressMini';
import {
    IconArrowRight,
    IconBuilding,
    IconCalendarEvent,
    IconCar,
    IconChevronDown,
    IconDownload,
    IconFileText,
    IconPlus,
    IconQr,
    IconSearch,
    IconStorefront,
    IconWrench,
} from '@/Components/Icons';
import { PERMIT_CATEGORY_META, PERMIT_CATEGORY_TABS, PERMIT_STATUS_META } from '@/Constants/permitMeta';
import useCan from '@/hooks/useCan';
import { buildExportUrl } from '@/utils/exportUrl';
import { formatDateID, formatDateRange, formatDateRangeShort, formatDateShortID, formatRelativeID } from '@/utils/format';

function compactStepLabel(label) {
    if (!label) return 'Menunggu';
    const map = {
        'Approval Building Service': 'Menunggu BS',
        'Approval Manager Tenant': 'Menunggu Mgr Tenant',
        'Approval Manager Cabang': 'Menunggu Mgr Cabang',
        'Approval Supervisor Tenant': 'Menunggu Spv Tenant',
        'Approval Marketing': 'Menunggu Marketing',
        'Approval Keuangan': 'Menunggu Keuangan',
        'Approval Tenancy': 'Menunggu Tenancy',
        'Cek Fisik Security': 'Cek Fisik Security',
    };
    return map[label] ?? `Menunggu ${label.replace(/^Approval\s+/i, '')}`;
}

const CATEGORY_ICON = {
    storefront: IconStorefront,
    calendar: IconCalendarEvent,
    building: IconBuilding,
    wrench: IconWrench,
    car: IconCar,
    file: IconFileText,
};

const codeOf = (p, cat) => (p.permit_number?.split('/')?.[1]) || cat.code || '—';

const deriveRow = (permit) => {
    const category = PERMIT_CATEGORY_META[permit.category] ?? PERMIT_CATEGORY_META.vendor;
    const CategoryIcon = CATEGORY_ICON[category.icon] ?? IconBuilding;

    return {
        permit,
        category,
        CategoryIcon,
        activities: (permit.activity_labels ?? []).join(' · ') || '—',
    };
};

export default function Index({
    permits,
    filters = {},
    activityTypes = [],
    summary = { total: 0, counts: {} },
    categoryLocked = null,
    hiddenCategories = [],
}) {
    const [searchText, setSearchText] = useState(filters.search ?? '');
    const [advancedOpen, setAdvancedOpen] = useState(Boolean(filters.activity_type || filters.date_from || filters.date_to));
    const { can } = useCan();
    const canCreate = can('permits.create');
    const locked = Boolean(categoryLocked);

    useEffect(() => {
        const t = setTimeout(() => {
            if (searchText !== (filters.search ?? '')) updateFilter('search', searchText);
        }, 400);
        return () => clearTimeout(t);
    }, [searchText]); // eslint-disable-line react-hooks/exhaustive-deps

    const updateFilters = (patch) => {
        const next = { ...filters, ...patch };
        Object.keys(next).forEach((k) => {
            if (!next[k]) delete next[k];
        });
        if (locked) {
            delete next.category;
            delete next.activity_type;
        }
        router.get('/permit-requests', next, { preserveState: true, preserveScroll: true, replace: true });
    };

    const updateFilter = (key, value) => {
        if (locked && (key === 'category' || key === 'activity_type')) return;
        updateFilters({ [key]: value || undefined });
    };

    const resetFilters = () => {
        setSearchText('');
        setAdvancedOpen(false);
        router.get('/permit-requests', {}, { preserveScroll: true, replace: true });
    };

    const myTurnCount = summary.my_turn ?? 0;
    const isMyTurnActive = Boolean(filters.my_turn && String(filters.my_turn) !== '0');
    const hasFilter = locked
        ? Boolean(filters.search || filters.status || filters.my_turn || filters.date_from || filters.date_to)
        : Boolean(filters.search || filters.category || filters.activity_type || filters.status || filters.my_turn || filters.date_from || filters.date_to);
    const counts = summary.counts ?? {};
    const activeCategory = filters.category ?? '';
    const activeActivityLabel = activityTypes.find((t) => t.value === filters.activity_type)?.label;
    const advancedFilterCount = (!locked && filters.activity_type ? 1 : 0) + (filters.date_from ? 1 : 0) + (filters.date_to ? 1 : 0);

    const kpiTiles = [
        {
            key: 'all',
            label: 'Total Pengajuan',
            value: summary.filtered_total ?? summary.total ?? 0,
            dot: 'bg-[#1B365D]',
            active: !filters.status && !isMyTurnActive,
            accent: 'bg-[#1B365D]',
            onClick: () => updateFilters({ status: undefined, my_turn: undefined }),
        },
        {
            key: 'pending',
            label: 'Menunggu',
            value: summary.status?.pending ?? 0,
            dot: 'bg-amber-500',
            active: filters.status === 'pending' && !isMyTurnActive,
            accent: 'bg-[#1B365D]',
            onClick: () =>
                filters.status === 'pending' && !isMyTurnActive
                    ? updateFilters({ status: undefined, my_turn: undefined })
                    : updateFilters({ status: 'pending', my_turn: undefined }),
        },
        {
            key: 'my_turn',
            label: 'Perlu Tindakan Saya',
            value: myTurnCount,
            dot: myTurnCount > 0 ? 'bg-[#FF6B6B]' : 'bg-slate-300',
            active: isMyTurnActive,
            alert: myTurnCount > 0,
            accent: 'bg-[#D64545]',
            onClick: () =>
                isMyTurnActive
                    ? updateFilters({ my_turn: undefined })
                    : updateFilters({ my_turn: '1', status: undefined }),
        },
        {
            key: 'completed',
            label: 'Selesai',
            value: summary.status?.completed ?? 0,
            dot: 'bg-emerald-500',
            active: filters.status === 'completed' && !isMyTurnActive,
            accent: 'bg-[#1B365D]',
            onClick: () =>
                filters.status === 'completed' && !isMyTurnActive
                    ? updateFilters({ status: undefined, my_turn: undefined })
                    : updateFilters({ status: 'completed', my_turn: undefined }),
        },
    ];

    const categoryFilters = [
        { key: '', label: 'Semua', value: summary.total ?? 0 },
        ...PERMIT_CATEGORY_TABS
            .filter((tab) => !hiddenCategories.includes(tab.key))
            .map((tab) => ({
                key: tab.key,
                label: tab.label,
                value: tab.key === 'kerja'
                    ? (counts.kerja ?? ((counts.tenant ?? 0) + (counts.vendor ?? 0)))
                    : (counts[tab.key] ?? 0),
                icon: CATEGORY_ICON[tab.icon] ?? IconBuilding,
                tint: tab.tint,
            })),
    ];

    const rows = [...permits.data].sort((a, b) => Number(b.is_my_turn) - Number(a.is_my_turn)).map(deriveRow);

    const columns = [
        { key: 'permit', label: 'Surat & Aktivitas', width: '29%' },
        { key: 'tenant', label: 'Tenant & Lokasi', width: '27%' },
        { key: 'schedule', label: 'Jadwal', width: '19%' },
        { key: 'status', label: 'Status & Progress', width: '25%', align: 'right' },
    ];

    return (
        <>
            <Head title="Izin Kerja & Keluar-Masuk" />
            <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-8 sm:py-6">
                <PageHeader
                    eyebrow="Perizinan Operasional"
                    title={locked ? 'Pengajuan Pameran' : 'Surat Izin'}
                    description={`${summary.filtered_total ?? summary.total} pengajuan${activeCategory ? ' pada kategori ini' : ' terdaftar'}`}
                    actions={
                        <>
                            {canCreate && !locked && (
                                <Link
                                    href="/permit-requests/public-forms"
                                    className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                >
                                    <IconQr className="h-4 w-4 text-slate-500" aria-hidden="true" />
                                    <span>QR Form Publik</span>
                                </Link>
                            )}
                            <a
                                href={buildExportUrl('/permit-requests/export', filters)}
                                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                            >
                                <IconDownload className="h-4 w-4 text-slate-500" aria-hidden="true" />
                                <span>Export Excel</span>
                            </a>
                            {canCreate && (
                                <Link href="/permit-requests/create">
                                    <Button className="min-h-[40px] text-xs font-semibold" iconLeft={<IconPlus className="h-4 w-4" />}>
                                        {locked ? 'Ajukan Pameran' : 'Ajukan Atas Nama Tenant'}
                                    </Button>
                                </Link>
                            )}
                        </>
                    }
                />

                {/* Unified Workbench Sheet: Status Strip + Category Tabs + Search + Table */}
                <div className="overflow-hidden rounded-lg surface-card">
                    {/* Baris 1: Compact Status Metric Bar */}
                    <section
                        className="grid grid-cols-2 sm:grid-cols-4 divide-y sm:divide-y-0 sm:divide-x divide-[#ECECEF] border-b border-[#ECECEF] bg-white"
                        aria-label="Ringkasan pengajuan"
                    >
                        {kpiTiles.map((tile) => (
                            <button
                                key={tile.key}
                                type="button"
                                onClick={tile.onClick}
                                aria-pressed={tile.active}
                                className={`relative flex items-baseline justify-between gap-2 px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${
                                    tile.active
                                        ? tile.alert
                                            ? 'bg-rose-50/40'
                                            : 'bg-[#FAFAFA]'
                                        : 'bg-white hover:bg-zinc-50'
                                }`}
                            >
                                {tile.active && (
                                    <span aria-hidden="true" className={`absolute inset-x-0 bottom-0 h-0.5 ${tile.alert ? tile.accent : 'bg-[#1B365D]'}`} />
                                )}
                                <span className={`inline-flex items-center gap-1.5 text-xs truncate ${tile.active ? (tile.alert ? 'text-[#D64545] font-semibold' : 'text-[#1B365D] font-semibold') : 'text-slate-600 font-medium'}`}>
                                    {tile.alert && <span className="h-1.5 w-1.5 rounded-full bg-[#D64545] shrink-0" aria-hidden="true" />}
                                    <span className="truncate">{tile.label}</span>
                                </span>
                                <span className={`font-mono text-base font-semibold leading-none tabular-nums shrink-0 ${tile.active ? (tile.alert ? 'text-[#D64545]' : 'text-[#1B365D]') : tile.alert ? 'text-[#D64545]' : 'text-slate-900'}`}>
                                    {tile.value}
                                </span>
                            </button>
                        ))}
                    </section>

                    {/* Baris 2: Category Tabs + Search/Filter Toolbar menyatu */}
                    <div className="border-b border-[#ECECEF] bg-white px-4 py-3 space-y-3">
                        {!locked && (
                            <nav className="-mx-1 overflow-x-auto overscroll-x-contain" aria-label="Kategori surat izin">
                                <div className="flex min-w-max snap-x snap-mandatory items-center gap-1 border-b border-[#ECECEF] px-1">
                                    {categoryFilters.map((category) => {
                                        const active = activeCategory === category.key
                                            || (category.key === 'kerja' && (activeCategory === 'tenant' || activeCategory === 'vendor'));
                                        const CategoryIcon = category.icon;

                                        return (
                                            <Link
                                                key={category.key || 'all'}
                                                href="/permit-requests"
                                                data={{ ...filters, category: category.key || undefined }}
                                                preserveState
                                                preserveScroll
                                                aria-current={active ? 'page' : undefined}
                                                className={`-mb-px inline-flex min-h-[40px] snap-start items-center gap-2 whitespace-nowrap border-b-2 px-3 text-xs sm:text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                                    active
                                                        ? 'border-[#1B365D] text-[#1B365D] font-semibold'
                                                        : 'border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-900'
                                                }`}
                                            >
                                                {CategoryIcon && <CategoryIcon className={`h-4 w-4 shrink-0 ${category.tint}`} aria-hidden="true" />}
                                                <span>{category.label}</span>
                                                <span className={`font-mono text-xs tabular-nums ${active ? 'text-[#1B365D]/75' : 'text-slate-400'}`} aria-hidden="true">
                                                    {category.value}
                                                </span>
                                            </Link>
                                        );
                                    })}
                                </div>
                            </nav>
                        )}

                        <div className="flex flex-col gap-2 sm:flex-row">
                            <div className="min-w-0 flex-1">
                                <TextInput
                                    leadingIcon={<IconSearch className="h-4 w-4" />}
                                    clearable
                                    onClear={() => setSearchText('')}
                                    placeholder="Cari nomor surat atau nama toko…"
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                    aria-label="Cari nomor atau toko"
                                />
                            </div>

                            <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                                <div className="min-w-[132px] flex-1 sm:w-44 sm:flex-none">
                                    <SelectInput
                                        value={filters.status ?? ''}
                                        onChange={(e) => updateFilters({ status: e.target.value || undefined, my_turn: undefined })}
                                        className="!min-h-[44px] !rounded-lg"
                                        aria-label="Filter status"
                                    >
                                        <option value="">Semua Status</option>
                                        {Object.entries(PERMIT_STATUS_META).map(([value, meta]) => (
                                            <option key={value} value={value}>{meta.label}</option>
                                        ))}
                                    </SelectInput>
                                </div>

                                <button
                                    type="button"
                                    onClick={() => setAdvancedOpen((open) => !open)}
                                    aria-expanded={advancedOpen}
                                    aria-controls="permit-activity-filter"
                                    className={`inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                        advancedFilterCount > 0
                                            ? 'border-[#1B365D] text-[#1B365D]'
                                            : 'border-slate-300 text-slate-700 hover:bg-slate-50'
                                    }`}
                                >
                                    <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M7 12h10M10 18h4" />
                                    </svg>
                                    <span>Filter</span>
                                    {advancedFilterCount > 0 && (
                                        <span className="rounded-full bg-[#1B365D] px-1.5 font-mono text-[10px] font-semibold leading-4 text-white">
                                            {advancedFilterCount}
                                        </span>
                                    )}
                                    <IconChevronDown className={`h-4 w-4 transition-transform ${advancedOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
                                </button>

                                {hasFilter && <FilterReset onClick={resetFilters} />}
                            </div>
                        </div>

                        {((!locked && filters.activity_type) || isMyTurnActive) && (
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
                                <span>Filter aktif:</span>
                                {isMyTurnActive && (
                                    <button
                                        type="button"
                                        onClick={() => updateFilter('my_turn', '')}
                                        className="inline-flex min-h-[32px] items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2.5 py-1 font-medium text-[#D64545] transition-colors hover:bg-rose-100 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                    >
                                        <span>Perlu Tindakan Saya</span>
                                        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                        </svg>
                                    </button>
                                )}
                                {!locked && filters.activity_type && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            updateFilter('activity_type', '');
                                            setAdvancedOpen(false);
                                        }}
                                        className="inline-flex min-h-[32px] items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2.5 py-1 font-medium text-slate-700 transition-colors hover:bg-zinc-50 hover:border-[#A1A1AA] focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                    >
                                        <span>Aktivitas: {activeActivityLabel ?? filters.activity_type}</span>
                                        <svg className="h-3 w-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                                        </svg>
                                    </button>
                                )}
                            </div>
                        )}

                        {advancedOpen && (
                            <div id="permit-activity-filter" className="flex flex-wrap items-center gap-2 border-t border-slate-200 pt-2.5">
                                {!locked && (
                                    <SelectInput
                                        value={filters.activity_type ?? ''}
                                        onChange={(e) => updateFilter('activity_type', e.target.value)}
                                        className="!min-h-[44px] !rounded-lg sm:max-w-xs"
                                        aria-label="Filter tipe aktivitas"
                                    >
                                        <option value="">Semua Aktivitas</option>
                                        {activityTypes.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}
                                    </SelectInput>
                                )}
                                <input
                                    type="date"
                                    value={filters.date_from ?? ''}
                                    onChange={(e) => updateFilter('date_from', e.target.value)}
                                    aria-label="Dari tanggal pengajuan"
                                    className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:border-[#1B365D] focus:outline-none focus:ring-2 focus:ring-[#1B365D]/10"
                                />
                                <input
                                    type="date"
                                    value={filters.date_to ?? ''}
                                    onChange={(e) => updateFilter('date_to', e.target.value)}
                                    aria-label="Sampai tanggal pengajuan"
                                    className="min-h-[44px] rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-700 focus:border-[#1B365D] focus:outline-none focus:ring-2 focus:ring-[#1B365D]/10"
                                />
                            </div>
                        )}
                    </div>

                    {/* Desktop DataTable (4 kolom kompak tanpa scroll samping) */}
                    <div className="hidden lg:block">
                        <DataTable embedded fixed columns={columns} caption="Daftar pengajuan surat izin" footer={<Pagination meta={permits} links={permits.links} />}>
                        {rows.map(({ permit: p, category: cat, activities }) => {
                            const fullScheduleLabel = p.work_start_date
                                ? formatDateRange(p.work_start_date, p.work_end_date)
                                : formatDateID(p.request_date);
                            const shortScheduleLabel = p.work_start_date
                                ? formatDateRangeShort(p.work_start_date, p.work_end_date)
                                : formatDateShortID(p.request_date);
                            const locationText = [p.floor_snapshot, p.block_snapshot, p.unit_number_snapshot].filter(Boolean).join(' · ');
                            const secondaryTenantLine = [cat.label, locationText || 'Lokasi tidak dicantumkan'].filter(Boolean).join(' · ');

                            const statusBadgeTitle = p.is_my_turn
                                ? 'Menunggu Anda'
                                : p.is_expired_at_security
                                    ? 'Lewat Jadwal — Menunggu Tindak Lanjut (Perpanjang/Tutup)'
                                    : p.status === 'pending' && p.current_step_label
                                        ? compactStepLabel(p.current_step_label)
                                        : (PERMIT_STATUS_META[p.status]?.label ?? p.status);

                            return (
                                <tr
                                    key={p.id}
                                    data-row-highlight={p.is_my_turn ? 'true' : undefined}
                                    onClick={() => router.visit(`/permit-requests/${p.id}`)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            router.visit(`/permit-requests/${p.id}`);
                                        }
                                    }}
                                    tabIndex={0}
                                    className={`group focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${
                                        p.is_my_turn
                                            ? 'cursor-pointer border-l-2 border-l-amber-500 bg-amber-50/55 transition-colors hover:bg-amber-100/55'
                                            : 'row-interactive'
                                    }`}
                                >
                                    <td className="px-4 py-2.5 align-middle overflow-hidden">
                                        <div className="flex min-w-0 items-center gap-1.5">
                                            <span className="shrink-0 rounded border border-[#1B365D]/15 bg-[#1B365D]/5 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#1B365D]">
                                                {codeOf(p, cat)}
                                            </span>
                                            <span className="min-w-0 truncate font-mono text-[13px] font-semibold text-slate-900 group-hover:text-[#1B365D]" title={p.permit_number}>
                                                {p.permit_number}
                                            </span>
                                            {p.extension_number > 0 && (
                                                <span
                                                    title={`Perpanjangan ke-${p.extension_number}`}
                                                    className="inline-flex shrink-0 items-center rounded bg-indigo-50 px-1.5 py-0.5 font-sans text-[10px] font-semibold leading-none text-indigo-700 ring-1 ring-inset ring-indigo-600/20"
                                                >
                                                    #{p.extension_number}
                                                </span>
                                            )}
                                        </div>
                                        <p className="mt-1 truncate text-[11.5px] text-slate-500" title={activities}>
                                            {activities}
                                        </p>
                                    </td>
                                    <td className="px-4 py-2.5 align-middle overflow-hidden">
                                        <p className="truncate text-[13px] font-semibold text-slate-900" title={p.store_name_snapshot}>
                                            {p.store_name_snapshot}
                                        </p>
                                        <p className="mt-1 truncate text-[11.5px] text-slate-500" title={secondaryTenantLine}>
                                            {secondaryTenantLine}
                                        </p>
                                    </td>
                                    <td className="px-4 py-2.5 align-middle overflow-hidden">
                                        <p className="truncate text-xs font-medium text-slate-800" title={fullScheduleLabel}>
                                            {shortScheduleLabel}
                                        </p>
                                        <p className="mt-1 truncate text-[11px] text-slate-500" title={formatDateID(p.request_date)}>
                                            Diajukan {formatRelativeID(p.request_date)}
                                        </p>
                                    </td>
                                    <td className="px-4 py-2.5 text-right align-middle" title={statusBadgeTitle}>
                                        <div className="inline-flex items-center justify-end gap-2.5 max-w-full">
                                            <div className="flex flex-col items-end gap-1 min-w-0">
                                                {p.is_my_turn ? (
                                                    <Badge color="yellow" size="sm" dot>Menunggu Anda</Badge>
                                                ) : p.is_expired_at_security ? (
                                                    <Badge color="amber" size="sm" dot>Lewat Jadwal</Badge>
                                                ) : p.status === 'pending' && p.current_step_label ? (
                                                    <Badge color="yellow" size="sm" className="max-w-full">
                                                        <span className="truncate">{compactStepLabel(p.current_step_label)}</span>
                                                    </Badge>
                                                ) : (
                                                    <Badge color={PERMIT_STATUS_META[p.status]?.color ?? 'gray'} size="sm" dot>
                                                        {PERMIT_STATUS_META[p.status]?.label ?? p.status}
                                                    </Badge>
                                                )}
                                                {p.step_progress?.length > 0 && (
                                                    <StepProgressMini steps={p.step_progress} align="right" />
                                                )}
                                            </div>
                                            <IconArrowRight
                                                className="h-3.5 w-3.5 shrink-0 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-[#1B365D]"
                                                aria-hidden="true"
                                            />
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                        {permits.data.length === 0 && (
                            <tr>
                                <td colSpan={columns.length} className="px-5 py-6">
                                    <EmptyState
                                        variant={hasFilter ? 'search' : 'empty'}
                                        size="md"
                                        title={hasFilter ? 'Surat Izin Tidak Ditemukan' : (locked ? 'Belum Ada Pengajuan Pameran' : 'Belum Ada Surat Izin')}
                                        description={
                                            hasFilter
                                                ? 'Coba ubah kata kunci pencarian atau reset filter untuk melihat data lainnya.'
                                                : canCreate
                                                    ? (locked ? 'Klik tombol di bawah untuk membuat pengajuan pameran pertama.' : 'Klik tombol di bawah untuk membuat pengajuan pertama.')
                                                    : 'Belum ada data surat izin untuk ditampilkan.'
                                        }
                                        action={
                                            hasFilter ? (
                                                <button
                                                    type="button"
                                                    onClick={resetFilters}
                                                    className="rounded text-sm font-semibold text-[#1B365D] hover:underline focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                                >
                                                    Reset filter
                                                </button>
                                            ) : canCreate ? (
                                                <Link href="/permit-requests/create">
                                                    <Button className="justify-center !py-2.5">{locked ? '+ Ajukan Pameran' : '+ Ajukan Atas Nama Tenant'}</Button>
                                                </Link>
                                            ) : null
                                        }
                                    />
                                </td>
                            </tr>
                        )}
                    </DataTable>
                </div>

                    {/* Mobile & Tablet List */}
                    <div className="divide-y divide-[#ECECEF] lg:hidden">
                        {rows.map(({ permit: p, category: cat, CategoryIcon: CatIcon, activities }) => {
                            const mobileSchedule = p.work_start_date
                                ? formatDateRangeShort(p.work_start_date, p.work_end_date)
                                : formatDateShortID(p.request_date);

                            return (
                            <Link
                                key={p.id}
                                href={`/permit-requests/${p.id}`}
                                className={`block bg-white px-4 py-3.5 row-interactive ${p.is_my_turn ? 'border-l-2 border-l-amber-400 bg-amber-50/35' : ''}`}
                            >
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0 flex-1">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <p className="truncate font-mono text-sm font-semibold text-slate-900">{p.permit_number}</p>
                                            {p.extension_number > 0 && (
                                                <Badge color="indigo" size="sm">#{p.extension_number}</Badge>
                                            )}
                                        </div>
                                        <p className="mt-0.5 truncate text-xs text-slate-500">
                                            {p.store_name_snapshot} · {mobileSchedule}
                                        </p>
                                    </div>
                                    {p.is_my_turn ? (
                                        <Badge color="yellow" size="sm">Menunggu Anda</Badge>
                                    ) : p.is_expired_at_security ? (
                                        <Badge color="amber" size="sm" dot>Lewat Jadwal</Badge>
                                    ) : p.status === 'pending' && p.current_step_label ? (
                                        <Badge color="yellow" size="sm">{compactStepLabel(p.current_step_label)}</Badge>
                                    ) : (
                                        <Badge color={PERMIT_STATUS_META[p.status]?.color ?? 'gray'} size="sm">
                                            {PERMIT_STATUS_META[p.status]?.label ?? p.status}
                                        </Badge>
                                    )}
                                </div>
                                <div className="mt-2 flex items-center gap-1.5">
                                    <span className="inline-flex shrink-0 items-center gap-1 rounded bg-[#1B365D]/5 px-1.5 py-0.5 font-mono text-[10px] font-bold text-[#1B365D]">
                                        <CatIcon className={`h-3 w-3 ${cat.tint}`} aria-hidden="true" />
                                        {codeOf(p, cat)}
                                    </span>
                                    <span className="shrink-0 text-xs font-medium text-slate-700">{cat.label}</span>
                                    <span className="truncate text-xs text-slate-500">{activities}</span>
                                </div>
                                {p.step_progress?.length > 0 && <div className="mt-3"><StepProgressMini steps={p.step_progress} /></div>}
                            </Link>
                            );
                        })}
                        {permits.data.length === 0 && (
                            <div className="p-4">
                                <EmptyState
                                    variant={hasFilter ? 'search' : 'empty'}
                                    size="sm"
                                    title={hasFilter ? 'Surat Izin Tidak Ditemukan' : (locked ? 'Belum Ada Pengajuan Pameran' : 'Belum Ada Surat Izin')}
                                    description={
                                        hasFilter
                                            ? 'Coba ubah kata kunci atau reset filter.'
                                            : canCreate
                                                ? (locked ? 'Klik Ajukan Pameran untuk pengajuan pertama.' : 'Klik Ajukan Atas Nama Tenant untuk pengajuan pertama.')
                                                : 'Belum ada data untuk ditampilkan.'
                                    }
                                    action={
                                        hasFilter ? (
                                            <button type="button" onClick={resetFilters} className="rounded text-sm font-semibold text-[#1B365D] hover:underline">
                                                Reset filter
                                            </button>
                                        ) : canCreate ? (
                                            <Link href="/permit-requests/create">
                                                <Button className="w-full justify-center !py-2.5">{locked ? '+ Ajukan Pameran' : '+ Ajukan Atas Nama Tenant'}</Button>
                                            </Link>
                                        ) : null
                                    }
                                />
                            </div>
                        )}
                        <div className="border-t border-[#ECECEF] bg-white">
                            <Pagination meta={permits} links={permits.links} />
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}

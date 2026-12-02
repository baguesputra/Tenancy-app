import { Head, usePage, Link, router } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';
import { useAutoRefresh } from '@/hooks/useAutoRefresh';
import {
    IconAlert,
    IconArrowRight,
    IconBuilding,
    IconClipboardCheck,
    IconContract,
    IconDocument,
    IconDoor,
    IconHandshake,
    IconMap,
    IconPlus,
    IconRefresh,
    IconX,
} from '@/Components/Icons';
import EventCalendar from '@/Components/Dashboard/EventCalendar';
import EmptyState from '@/Components/EmptyState';
import useCan from '@/hooks/useCan';

const activityMeta = {
    permit: {
        label: 'Izin',
        icon: IconDocument,
        iconBg: 'bg-sky-50 text-sky-600 border-sky-200/80',
        href: '/permit-requests',
    },
    inspection: {
        label: 'Sidak',
        icon: IconClipboardCheck,
        iconBg: 'bg-orange-50 text-orange-600 border-orange-200/80',
        href: '/inspection-sessions',
    },
    tenancy: {
        label: 'Kontrak',
        icon: IconContract,
        iconBg: 'bg-indigo-50 text-indigo-600 border-indigo-200/80',
        href: '/tenancies',
    },
    loo: {
        label: 'LOO',
        icon: IconHandshake,
        iconBg: 'bg-violet-50 text-violet-600 border-violet-200/80',
        href: '/loos',
    },
};

const statusConfig = {
    pending: { label: 'Antre', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
    in_progress: { label: 'Berjalan', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
    completed: { label: 'Selesai', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
    active: { label: 'Aktif', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
    rejected: { label: 'Ditolak', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
    cancelled: { label: 'Dibatalkan', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
    draft: { label: 'Draft', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
    ended: { label: 'Berakhir', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
    terminated: { label: 'Diakhiri', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
    pengisian_divisi: { label: 'Pengisian Divisi', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
    pengukuran_ulang: { label: 'Ukur Ulang', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' },
    penyesuaian_harga: { label: 'Penyesuaian Harga', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
    sebelum_fitout: { label: 'Pra-Fitout', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
    setelah_fitout: { label: 'Pasca-Fitout', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
};

const ACTIVITY_TABS = [
    { key: 'all', label: 'Semua', href: '/permit-requests', linkLabel: 'Semua izin kerja' },
    { key: 'permit', label: 'Izin', href: '/permit-requests', linkLabel: 'Buka register izin' },
    { key: 'loo', label: 'LOO', href: '/loos', linkLabel: 'Buka daftar LOO' },
    { key: 'inspection', label: 'Sidak', href: '/inspection-sessions', linkLabel: 'Buka sesi sidak' },
    { key: 'tenancy', label: 'Kontrak', href: '/tenancies', linkLabel: 'Buka data kontrak' },
];

const QUEUE_TABS = [
    { key: 'all', label: 'Semua' },
    { key: 'permit', label: 'Izin' },
    { key: 'capa', label: 'CAPA' },
    { key: 'loo', label: 'LOO' },
];

function formatRelativeTime(dateStr) {
    if (!dateStr) return '';
    const diff = (Date.now() - new Date(dateStr).getTime()) / 1000;
    if (diff < 60) return 'Baru saja';
    if (diff < 3600) return `${Math.floor(diff / 60)} mnt lalu`;
    if (diff < 86400) return `${Math.floor(diff / 3600)} jam lalu`;
    if (diff < 604800) return `${Math.floor(diff / 86400)} hari lalu`;
    return new Date(dateStr).toLocaleDateString('id-ID', { day: 'numeric', month: 'short' });
}

function isWaitingLong(dateStr) {
    if (!dateStr) return false;
    const hours = (Date.now() - new Date(dateStr).getTime()) / 3600000;
    return hours >= 24;
}

function actionItemBadge(item) {
    if (item.kind === 'capa') {
        return { label: 'CAPA Sidak', cls: 'bg-rose-50 text-rose-800 border-rose-200' };
    }
    if (item.kind === 'loo') {
        return { label: 'LOO', cls: 'bg-indigo-50 text-indigo-800 border-indigo-200' };
    }

    const types = Array.isArray(item.activity_types) ? item.activity_types : [];
    const num = String(item.permit_number ?? '');
    if (types.includes('pameran')) {
        return { label: 'Pameran', cls: 'bg-violet-50 text-violet-800 border-violet-200' };
    }
    if (types.includes('langganan_parkir') || num.includes('/PRK/')) {
        return { label: 'Parkir', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    }
    if (types.includes('customer_form') || num.includes('/CST/')) {
        return { label: 'Customer', cls: 'bg-amber-50 text-amber-800 border-amber-200' };
    }
    if (types.some((t) => ['event', 'meeting_internal', 'stock_opname'].includes(t))) {
        return { label: 'Kegiatan', cls: 'bg-teal-50 text-teal-800 border-teal-200' };
    }
    return { label: 'Izin Kerja', cls: 'bg-sky-50 text-sky-800 border-sky-200' };
}

export default function Dashboard({
    stats,
    branches = [],
    activeBranchId = null,
    branchBreakdown = [],
    actionNeeded,
    actionCounts = { permit: 0, capa: 0, loo: 0 },
    recentActivity,
    calendar,
}) {
    const { auth } = usePage().props;
    const { can } = useCan();
    const { refresh, lastUpdated, isRefreshing, formattedLastUpdated, setRefreshCallback } = useAutoRefresh(true, 60000);
    const [queueFilter, setQueueFilter] = useState('all');
    const [activityFilter, setActivityFilter] = useState('all');

    useEffect(() => {
        setRefreshCallback(() => new Promise((resolve) => {
            router.reload({
                only: ['stats', 'branches', 'activeBranchId', 'branchBreakdown', 'actionNeeded', 'actionCounts', 'recentActivity', 'calendar'],
                onFinish: () => resolve(),
            });
        }));
    }, [setRefreshCallback]);

    const handleBranchChange = (branchId) => {
        const params = typeof window !== 'undefined'
            ? Object.fromEntries(new URLSearchParams(window.location.search).entries())
            : {};

        if (branchId) {
            params.branch_id = String(branchId);
        } else {
            delete params.branch_id;
        }

        router.get('/dashboard', params, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const queue = useMemo(
        () => (Array.isArray(actionNeeded) ? actionNeeded : []),
        [actionNeeded]
    );
    const filteredQueue = useMemo(() => {
        const base = queueFilter === 'all' ? queue : queue.filter((item) => (item.kind ?? 'permit') === queueFilter);
        return base.slice(0, 8);
    }, [queue, queueFilter]);

    const actionTotal = stats?.action_needed_total ?? queue.length;
    const overduePermits = stats?.overdue_permits ?? 0;
    const expiringContracts = stats?.expiring_contracts ?? 0;
    const openCapas = stats?.open_capas ?? 0;
    const submittedCapas = stats?.submitted_capas ?? 0;

    const allActivities = useMemo(
        () => (Array.isArray(recentActivity) ? recentActivity : []),
        [recentActivity]
    );

    const canSidakManage = can('sidak.manage') || can('sidak.answer');
    const canViewSidak = can('sidak.view');
    const canPermits = can('permits.view');
    const canCreatePermit = can('permits.create');
    const canLoo = can('loos.view');
    const canCreateLoo = can('loos.create');
    const canUnits = can('units.view');
    const canTenants = can('tenants.view');
    const canTenancies = can('tenancies.view');

    const visibleQueueTabs = useMemo(
        () => QUEUE_TABS.filter((tab) => {
            if (tab.key === 'all') return true;
            if (tab.key === 'capa') return (actionCounts?.capa ?? 0) > 0 || canViewSidak || canSidakManage;
            if (tab.key === 'loo') return (actionCounts?.loo ?? 0) > 0 || canLoo;
            return true;
        }),
        [actionCounts, canViewSidak, canSidakManage, canLoo]
    );

    const visibleTabs = useMemo(() => {
        return ACTIVITY_TABS.filter((tab) => {
            if (tab.key === 'all') return canPermits || canLoo || canViewSidak || canTenancies;
            if (tab.key === 'permit') return canPermits;
            if (tab.key === 'loo') return canLoo;
            if (tab.key === 'inspection') return canViewSidak;
            if (tab.key === 'tenancy') return canTenancies;
            return true;
        });
    }, [canPermits, canLoo, canViewSidak, canTenancies]);

    const activeActivityMeta = visibleTabs.find((t) => t.key === activityFilter) ?? visibleTabs[0];

    const filteredActivities = useMemo(() => {
        const base = activityFilter === 'all'
            ? allActivities
            : allActivities.filter((a) => a.type === activityFilter);
        return base.slice(0, 6);
    }, [allActivities, activityFilter]);

    const occupied = stats?.occupied_units ?? 0;
    const vacant = stats?.vacant_units ?? 0;
    const total = occupied + vacant;
    const percentage = total > 0 ? Math.round((occupied / total) * 100) : 0;

    const visibleKpiCount = (canPermits ? 1 : 0) + (canViewSidak ? 1 : 0) + (canLoo ? 1 : 0);

    const activeBranchName = activeBranchId
        ? branches.find((b) => b.id === activeBranchId)?.name ?? 'Cabang Dipilih'
        : auth.user?.branch?.name ?? 'Semua Cabang';

    const sidakHint = openCapas > 0
        ? `${openCapas} CAPA terbuka${submittedCapas > 0 ? ` · ${submittedCapas} verifikasi` : ''}`
        : (stats?.active_sessions ?? 0) > 0 ? 'Sidak sedang berjalan' : 'Tidak ada sesi aktif';

    const permitHint = overduePermits > 0
        ? `${overduePermits} melewati >24 jam`
        : (actionCounts?.permit ?? 0) > 0
            ? `${actionCounts.permit} menunggu giliran Anda`
            : 'Menunggu persetujuan';

    const queueFooterHref = queueFilter === 'capa'
        ? '/inspection-sessions?tab=capa'
        : queueFilter === 'loo'
            ? '/loos'
            : (actionCounts?.permit ?? 0) > 0
                ? '/permit-requests?my_turn=1'
                : '/permit-requests';

    const queueFooterLabel = queueFilter === 'capa'
        ? 'Buka hub CAPA →'
        : queueFilter === 'loo'
            ? 'Buka pipeline LOO →'
            : `Lihat antrean izin (${actionCounts?.permit ?? actionTotal}) →`;

    return (
        <>
            <Head title="Dashboard" />
            <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 py-6 flex-1 space-y-5">
                {/* 1. EXECUTIVE COMMAND HEADER */}
                <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                    <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold uppercase tracking-widest text-slate-500">
                            <span>Ringkasan Eksekutif</span>
                            <span className="h-1 w-1 rounded-full bg-slate-300" aria-hidden="true" />
                            <span className="inline-flex items-center gap-1.5 font-medium normal-case tracking-normal text-slate-600">
                                <span
                                    className={`h-1.5 w-1.5 rounded-full ${isRefreshing ? 'bg-amber-500 animate-pulse' : 'bg-emerald-500'}`}
                                    aria-hidden="true"
                                />
                                <span>{lastUpdated ? `Diperbarui ${formattedLastUpdated}` : 'Live · auto-sync 1 mnt'}</span>
                            </span>
                            <button
                                type="button"
                                onClick={refresh}
                                disabled={isRefreshing}
                                aria-label="Segarkan data dashboard"
                                title="Segarkan data dashboard"
                                className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium normal-case tracking-normal text-slate-500 hover:bg-slate-200/60 hover:text-slate-800 transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                            >
                                <IconRefresh className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} aria-hidden="true" />
                                <span className="hidden sm:inline">{isRefreshing ? 'Memuat…' : 'Segarkan'}</span>
                            </button>
                        </div>

                        <h1 className="mt-1 text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                            Pusat Kendali Operasional
                        </h1>

                        <div className="mt-1.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs sm:text-sm text-slate-500">
                            {auth.user?.name && (
                                <span className="font-semibold text-slate-800">{auth.user.name}</span>
                            )}
                            {auth.user?.department?.name && (
                                <>
                                    <span className="h-3.5 w-px bg-slate-200" aria-hidden="true" />
                                    <span className="text-slate-600">{auth.user.department.name}</span>
                                </>
                            )}
                            <span className="h-3.5 w-px bg-slate-200" aria-hidden="true" />
                            <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                                <IconBuilding className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                                {activeBranchName}
                            </span>
                            {activeBranchId !== null && branches.length > 1 && (
                                <button
                                    type="button"
                                    onClick={() => handleBranchChange('')}
                                    className="inline-flex items-center gap-1 rounded-full bg-slate-200/70 px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:bg-slate-200 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                >
                                    <span>Semua Cabang</span>
                                    <IconX className="w-3 h-3" aria-hidden="true" />
                                </button>
                            )}
                            <span className="hidden sm:inline h-3.5 w-px bg-slate-200" aria-hidden="true" />
                            <span className="hidden sm:inline text-slate-500">
                                {new Date().toLocaleDateString('id-ID', {
                                    weekday: 'long',
                                    day: 'numeric',
                                    month: 'long',
                                    year: 'numeric',
                                })}
                            </span>
                        </div>
                    </div>

                    {/* Branch Switcher (Eksekutif) + Pintasan Kerja Kontekstual */}
                    <div className="flex flex-wrap items-center gap-1.5 sm:gap-2 shrink-0">
                        {branches.length > 1 && (
                            <select
                                aria-label="Filter cabang dashboard"
                                value={activeBranchId ?? ''}
                                onChange={(e) => handleBranchChange(e.target.value)}
                                className="h-9 rounded-lg border border-slate-200 bg-white px-2.5 pr-7 text-xs font-medium text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-slate-300 focus:border-[#1B365D] focus:outline-none focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                            >
                                <option value="">Semua Cabang ({branches.length})</option>
                                {branches.map((b) => (
                                    <option key={b.id} value={b.id}>{b.name}</option>
                                ))}
                            </select>
                        )}
                        {canUnits && (
                            <Link
                                href="/floor-plans"
                                aria-label="Denah Lantai"
                                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:bg-slate-50 hover:border-slate-300 hover:text-slate-900 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D]"
                            >
                                <IconMap className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                                <span className="hidden sm:inline">Denah Lantai</span>
                            </Link>
                        )}
                        {canSidakManage && (
                            <Link
                                href="/inspection-sessions/current"
                                aria-label="Sesi Sidak"
                                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:bg-slate-50 hover:border-slate-300 hover:text-slate-900 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D]"
                            >
                                <IconClipboardCheck className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                                <span className="hidden sm:inline">Sesi Sidak</span>
                            </Link>
                        )}
                        {canCreateLoo && (
                            <Link
                                href="/loos/create"
                                aria-label="Buat LOO"
                                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-lg border border-slate-200 bg-white text-xs font-medium text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:bg-slate-50 hover:border-slate-300 hover:text-slate-900 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D]"
                            >
                                <IconPlus className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                                <span className="hidden sm:inline">Buat LOO</span>
                            </Link>
                        )}
                        {canCreatePermit && (
                            <Link
                                href="/permit-requests/create"
                                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-lg bg-[#1B365D] text-xs font-semibold text-white shadow-[0_1px_2px_rgba(15,23,42,0.12)] hover:bg-[#142A4A] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D]"
                            >
                                <IconPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Buat Surat Izin</span>
                            </Link>
                        )}
                    </div>
                </header>

                {/* 2. UNIFIED KPI & OCCUPANCY STRIP (1 SURFACE HAIRLINE) */}
                <section
                    aria-label="Indikator utama dan okupansi"
                    className={`grid grid-cols-1 sm:grid-cols-2 ${
                        visibleKpiCount === 0 ? 'xl:grid-cols-1' : 'xl:grid-cols-12'
                    } gap-px surface-strip rounded-xl overflow-hidden`}
                >
                    {/* Hero Cell: Tingkat Hunian & Tenant Aktif */}
                    <div
                        className={`relative bg-white p-4 sm:p-5 sm:col-span-2 ${
                            visibleKpiCount === 0
                                ? ''
                                : visibleKpiCount === 1
                                    ? 'xl:col-span-7'
                                    : 'xl:col-span-5'
                        } flex flex-col justify-between`}
                    >
                        <span
                            aria-hidden="true"
                            className="absolute inset-x-0 bottom-0 h-0.5 bg-[#0F766E]"
                        />
                        {visibleKpiCount > 0 && (
                            <span
                                aria-hidden="true"
                                className="hidden xl:block absolute inset-y-0 right-0 w-px bg-slate-200"
                            />
                        )}

                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                        Okupansi &amp; Unit Mal
                                    </span>
                                </div>
                                <div className="mt-2 flex items-baseline gap-3">
                                    <p className="text-3xl sm:text-4xl font-semibold font-mono tabular-nums text-slate-900 leading-none">
                                        {percentage}
                                        <span className="text-lg text-slate-500 font-normal">%</span>
                                    </p>
                                    <p className="text-xs text-slate-600">
                                        <strong className="font-mono tabular-nums text-slate-900">{occupied}</strong> dari{' '}
                                        <strong className="font-mono tabular-nums text-slate-900">{total}</strong> unit terisi
                                    </p>
                                </div>
                            </div>

                            {(canUnits || canTenants) && (
                                <div className="flex items-center gap-1.5 shrink-0">
                                    {canUnits && (
                                        <Link
                                            href="/units"
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-slate-300 text-[11px] font-semibold text-slate-700 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                        >
                                            <IconDoor className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                                            <span>Unit</span>
                                        </Link>
                                    )}
                                    {canTenants && (
                                        <Link
                                            href="/tenants"
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-slate-50 hover:bg-slate-100 hover:border-slate-300 text-[11px] font-semibold text-slate-700 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                        >
                                            <IconBuilding className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />
                                            <span>Tenant</span>
                                        </Link>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Bar Progres Konsisten #0F766E dengan Penanda Target 85% */}
                        <div className="mt-3.5">
                            <div
                                className="relative h-2 rounded-full bg-slate-200/80 overflow-hidden"
                                role="progressbar"
                                aria-valuenow={percentage}
                                aria-valuemin="0"
                                aria-valuemax="100"
                                aria-label={`Okupansi ${percentage} persen`}
                            >
                                <div
                                    className="h-full rounded-full bg-[#0F766E] transition-all duration-500"
                                    style={{ width: `${percentage}%` }}
                                />
                                <span
                                    aria-hidden="true"
                                    title="Target 85%"
                                    className="absolute top-0 bottom-0 w-0.5 bg-slate-400/80"
                                    style={{ left: '85%' }}
                                />
                            </div>
                            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                                <div className="flex items-center gap-3">
                                    <span>
                                        <strong className="font-mono tabular-nums text-slate-800">
                                            {stats?.total_tenants ?? 0}
                                        </strong>{' '}
                                        tenant aktif
                                    </span>
                                    <span className="h-3 w-px bg-slate-200" aria-hidden="true" />
                                    <span>
                                        <strong className="font-mono tabular-nums text-slate-800">{vacant}</strong> unit kosong
                                    </span>
                                </div>
                                {expiringContracts > 0 && canTenancies && (
                                    <Link
                                        href="/tenancies?expiring_in_days=30"
                                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#D64545] hover:underline"
                                    >
                                        <span className="h-1.5 w-1.5 rounded-full bg-[#FF6B6B]" aria-hidden="true" />
                                        {expiringContracts} kontrak ≤30 hari
                                    </Link>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* KPI: Izin Antre / Sesi Sidak / LOO */}
                    {visibleKpiCount > 0 && (
                        <div
                            className={`sm:col-span-2 grid grid-cols-1 ${
                                visibleKpiCount === 3
                                    ? 'sm:grid-cols-3 xl:col-span-7'
                                    : visibleKpiCount === 2
                                        ? 'sm:grid-cols-2 xl:col-span-7'
                                        : 'xl:col-span-5'
                            } gap-px bg-slate-200`}
                        >
                            {canPermits && (
                                <KpiCell
                                    icon={<IconDocument className="w-4 h-4" aria-hidden="true" />}
                                    label="Izin Antre"
                                    value={stats?.pending_permits ?? 0}
                                    hint={permitHint}
                                    hintAlert={overduePermits > 0}
                                    href={(actionCounts?.permit ?? 0) > 0 ? '/permit-requests?my_turn=1' : '/permit-requests?status=pending'}
                                    alert={overduePermits > 0}
                                    accent={overduePermits > 0 ? 'bg-[#D64545]' : 'bg-[#1B365D]'}
                                />
                            )}

                            {canViewSidak && (
                                <KpiCell
                                    icon={<IconClipboardCheck className="w-4 h-4" aria-hidden="true" />}
                                    label="Sesi Sidak Aktif"
                                    value={stats?.active_sessions ?? 0}
                                    hint={sidakHint}
                                    hintAlert={submittedCapas > 0}
                                    href={submittedCapas > 0 ? '/inspection-sessions?tab=capa' : '/inspection-sessions'}
                                    alert={submittedCapas > 0}
                                    accent={submittedCapas > 0 ? 'bg-[#D64545]' : 'bg-[#2563EB]'}
                                />
                            )}

                            {canLoo && (
                                <KpiCell
                                    icon={<IconHandshake className="w-4 h-4" aria-hidden="true" />}
                                    label="LOO"
                                    value={stats?.pending_loos ?? 0}
                                    hint={`${stats?.total_loos ?? 0} total dokumen LOO`}
                                    href="/loos"
                                    alert={false}
                                    accent="bg-[#1B365D]"
                                />
                            )}
                        </div>
                    )}
                </section>

                {/* 2B. COMPACT BRANCH SCORECARD (OPSI 2A — KHUSUS ROLE LINTAS CABANG > 1) */}
                {activeBranchId === null && branchBreakdown.length > 1 && (
                    <section aria-label="Perbandingan okupansi dan antrean antar cabang" className="overflow-hidden rounded-xl surface-strip">
                        <div className="bg-[#F8FAFC] px-4 py-2 border-b border-slate-200 flex items-center justify-between">
                            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                Ringkasan Per Cabang — klik untuk menyaring
                            </span>
                            <span className="text-[11px] font-mono font-medium tabular-nums text-slate-500">
                                {branchBreakdown.length} cabang
                            </span>
                        </div>
                        <div className={`grid grid-cols-1 sm:grid-cols-2 ${branchBreakdown.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'} gap-px bg-slate-200`}>
                            {branchBreakdown.map((b) => (
                                <button
                                    key={b.id}
                                    type="button"
                                    onClick={() => handleBranchChange(b.id)}
                                    className="bg-white px-3.5 py-2.5 text-left row-interactive focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1B365D] group"
                                >
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-xs font-semibold text-slate-900 truncate">{b.name}</span>
                                        <span className="font-mono text-xs font-bold tabular-nums text-[#0F766E]">
                                            {b.occupancy_pct}%
                                        </span>
                                    </div>
                                    <div className="mt-1 h-1 rounded-full bg-slate-200 overflow-hidden">
                                        <div className="h-full rounded-full bg-[#0F766E]" style={{ width: `${b.occupancy_pct}%` }} />
                                    </div>
                                    <div className="mt-1.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-slate-500 font-mono tabular-nums">
                                        <span>{b.occupied_units}/{b.total_units} unit</span>
                                        <span className="flex items-center gap-2">
                                            {b.pending_permits > 0 && (
                                                <span className="text-amber-700 font-semibold">{b.pending_permits} izin</span>
                                            )}
                                            {(b.open_capas ?? 0) > 0 && (
                                                <span className="text-rose-700 font-semibold">{b.open_capas} CAPA</span>
                                            )}
                                            {(b.pending_loos ?? 0) > 0 && (
                                                <span className="text-indigo-700 font-semibold">{b.pending_loos} LOO</span>
                                            )}
                                        </span>
                                    </div>
                                </button>
                            ))}
                        </div>
                    </section>
                )}

                {/* 3. WORKSPACE OPERASIONAL PRIORITAS */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                    {/* Kolom Kiri: Perlu Tindakan Anda */}
                    <section
                        aria-label="Perlu tindakan Anda"
                        className="lg:col-span-7 rounded-xl surface-card overflow-hidden flex flex-col"
                    >
                        <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <h2 className="text-sm font-bold text-slate-900">
                                        Perlu Tindakan Anda
                                    </h2>
                                    {actionTotal > 0 ? (
                                        <span className="inline-flex items-center min-w-[22px] h-5 px-1.5 rounded-full bg-[#FF6B6B]/20 text-[#B91C1C] text-xs font-bold font-mono justify-center tabular-nums">
                                            {actionTotal}
                                        </span>
                                    ) : (
                                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-semibold">
                                            Terkendali
                                        </span>
                                    )}
                                </div>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Antrean persetujuan izin, verifikasi CAPA sidak, &amp; LOO aktif giliran Anda
                                </p>
                            </div>

                            {visibleQueueTabs.length > 1 && actionTotal > 0 && (
                                <div
                                    role="group"
                                    aria-label="Filter antrean tindakan"
                                    className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/90 p-0.5"
                                >
                                    {visibleQueueTabs.map((tab) => {
                                        const active = queueFilter === tab.key;
                                        const count = tab.key === 'all' ? actionTotal : (actionCounts?.[tab.key] ?? 0);
                                        return (
                                            <button
                                                key={tab.key}
                                                type="button"
                                                aria-pressed={active}
                                                onClick={() => setQueueFilter(tab.key)}
                                                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                                    active
                                                        ? 'bg-white text-slate-900 shadow-2xs'
                                                        : 'text-slate-500 hover:text-slate-800'
                                                }`}
                                            >
                                                <span>{tab.label}</span>
                                                <span className={`font-mono text-[10px] tabular-nums ${active ? 'text-slate-700' : 'text-slate-400'}`}>
                                                    {count}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* Peringatan Kontrak Segera Berakhir */}
                        {expiringContracts > 0 && canTenancies && (
                            <div className="px-5 py-2.5 bg-rose-50/70 border-b border-rose-200/70 flex flex-wrap items-center justify-between gap-2">
                                <div className="flex items-center gap-2 min-w-0 text-xs text-rose-900">
                                    <IconAlert className="w-4 h-4 text-[#D64545] shrink-0" aria-hidden="true" />
                                    <span className="truncate">
                                        <strong>{expiringContracts} kontrak sewa</strong> akan berakhir dalam ≤ 30 hari ke depan
                                    </span>
                                </div>
                                <Link
                                    href="/tenancies?expiring_in_days=30"
                                    className="text-xs font-semibold text-rose-900 hover:underline shrink-0"
                                >
                                    Cek Kontrak →
                                </Link>
                            </div>
                        )}

                        {filteredQueue.length === 0 ? (
                            <EmptyState
                                variant="notification"
                                size="md"
                                className="flex-1"
                                title={queueFilter === 'all' ? 'Tidak Ada Antrean Menunggu' : 'Tidak Ada Tugas Pada Kategori Ini'}
                                description={
                                    queueFilter === 'all'
                                        ? 'Seluruh pengajuan izin, verifikasi CAPA, dan tahapan LOO giliran Anda sudah selesai ditangani.'
                                        : 'Pilih tab "Semua" untuk melihat tugas operasional dari modul lainnya.'
                                }
                                action={
                                    <div className="flex flex-wrap items-center justify-center gap-2">
                                        {queueFilter !== 'all' ? (
                                            <button
                                                type="button"
                                                onClick={() => setQueueFilter('all')}
                                                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142A4A] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D]"
                                            >
                                                Tampilkan Semua Antrean
                                            </button>
                                        ) : (
                                            <>
                                                {canSidakManage && (
                                                    <Link
                                                        href="/inspection-sessions/current"
                                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-[#1B365D] rounded-lg hover:bg-[#142A4A] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D]"
                                                    >
                                                        <IconClipboardCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                                        <span>Mulai / Lanjutkan Sidak</span>
                                                    </Link>
                                                )}
                                                {canPermits && (
                                                    <Link
                                                        href="/permit-requests"
                                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                                    >
                                                        <span>Lihat Semua Surat Izin</span>
                                                    </Link>
                                                )}
                                            </>
                                        )}
                                    </div>
                                }
                            />
                        ) : (
                            <>
                                <ol className="divide-y divide-slate-100 flex-1">
                                    {filteredQueue.map((item) => {
                                        const badge = actionItemBadge(item);
                                        const isUrgentItem = Boolean(item.overdue) || (item.kind !== 'loo' && isWaitingLong(item.requested_at));
                                        const itemHref = item.url ?? `/permit-requests/${item.id}`;
                                        return (
                                            <li key={`${item.kind ?? 'permit'}-${item.id}`}>
                                                <Link
                                                    href={itemHref}
                                                    className={`flex items-center justify-between gap-3 px-5 py-3.5 row-interactive group focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1B365D] ${
                                                        isUrgentItem ? 'border-l-2 border-l-rose-500 bg-rose-50/20' : ''
                                                    }`}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span
                                                                className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border ${badge.cls}`}
                                                            >
                                                                {badge.label}
                                                            </span>
                                                            <span className="font-mono text-xs sm:text-sm font-semibold text-slate-900 truncate max-w-[220px]">
                                                                {item.permit_number}
                                                            </span>
                                                            <span className="text-xs text-slate-400 hidden sm:inline" aria-hidden="true">
                                                                ·
                                                            </span>
                                                            <span className="text-xs font-medium text-slate-700 truncate">
                                                                {item.store_name}
                                                            </span>
                                                        </div>
                                                        <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                                                            <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
                                                                <span
                                                                    className={`h-1.5 w-1.5 rounded-full ${isUrgentItem ? 'bg-rose-500' : 'bg-amber-500'}`}
                                                                    aria-hidden="true"
                                                                />
                                                                {item.step_label}
                                                            </span>
                                                            {item.requested_at && (
                                                                <>
                                                                    <span className="text-slate-300" aria-hidden="true">·</span>
                                                                    <span className={isUrgentItem ? 'font-medium text-[#D64545]' : 'text-slate-400'}>
                                                                        {formatRelativeTime(item.requested_at)}
                                                                    </span>
                                                                </>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <span className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-slate-200 bg-white group-hover:border-[#1B365D] group-hover:bg-[#1B365D] group-hover:text-white text-xs font-medium text-slate-700 transition-colors">
                                                        <span>Tinjau</span>
                                                        <IconArrowRight
                                                            className="w-3.5 h-3.5 transition-transform group-hover:translate-x-0.5"
                                                            aria-hidden="true"
                                                        />
                                                    </span>
                                                </Link>
                                            </li>
                                        );
                                    })}
                                </ol>
                                {(actionTotal > filteredQueue.length || queueFilter !== 'all' || canPermits) && (
                                    <div className="px-5 py-2.5 bg-[#F8FAFC] border-t border-slate-200 flex items-center justify-between text-xs">
                                        <span className="text-slate-600 font-mono tabular-nums">
                                            Menampilkan {filteredQueue.length} dari {queueFilter === 'all' ? actionTotal : (actionCounts?.[queueFilter] ?? filteredQueue.length)} tugas aktif
                                        </span>
                                        <Link href={queueFooterHref} className="font-semibold text-[#1B365D] hover:underline">
                                            {queueFooterLabel}
                                        </Link>
                                    </div>
                                )}
                            </>
                        )}
                    </section>

                    {/* Kolom Kanan: Aktivitas Terbaru dengan Filter Cepat */}
                    <section
                        aria-label="Aktivitas terbaru"
                        className="lg:col-span-5 rounded-xl surface-card overflow-hidden flex flex-col"
                    >
                        <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <h2 className="text-sm font-bold text-slate-900">Aktivitas Terbaru</h2>
                                <p className="text-xs text-slate-500 mt-0.5">Arus dokumen &amp; operasional cabang</p>
                            </div>

                            {visibleTabs.length > 1 && (
                                <div
                                    role="group"
                                    aria-label="Filter tipe aktivitas"
                                    className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/90 p-0.5"
                                >
                                    {visibleTabs.map((tab) => {
                                        const active = activityFilter === tab.key;
                                        return (
                                            <button
                                                key={tab.key}
                                                type="button"
                                                aria-pressed={active}
                                                onClick={() => setActivityFilter(tab.key)}
                                                className={`px-2 py-1 rounded-md text-[11px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                                    active
                                                        ? 'bg-white text-slate-900 shadow-2xs'
                                                        : 'text-slate-500 hover:text-slate-800'
                                                }`}
                                            >
                                                {tab.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {filteredActivities.length === 0 ? (
                            <div className="flex-1 flex flex-col items-center justify-center px-5 py-10 text-center">
                                <p className="text-sm font-medium text-slate-600">Belum ada aktivitas</p>
                                <p className="mt-0.5 text-xs text-slate-400">
                                    Tidak ada riwayat untuk kategori ini.
                                </p>
                            </div>
                        ) : (
                            <ul className="divide-y divide-slate-100 flex-1">
                                {filteredActivities.map((item, idx) => {
                                    const meta = activityMeta[item.type] ?? activityMeta.permit;
                                    const Icon = meta.icon;
                                    const st = statusConfig[item.status] ?? {
                                        label: item.status,
                                        cls: 'bg-slate-100 text-slate-600 border-slate-200',
                                    };
                                    return (
                                        <li key={`${item.type}-${item.url}-${idx}`}>
                                            <Link
                                                href={item.url}
                                                className="flex items-center gap-3 px-5 py-3 row-interactive group focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1B365D]"
                                            >
                                                <span
                                                    className={`w-8 h-8 rounded-lg border flex items-center justify-center shrink-0 ${meta.iconBg}`}
                                                    aria-hidden="true"
                                                >
                                                    <Icon className="w-4 h-4" />
                                                </span>
                                                <span className="flex-1 min-w-0">
                                                    <span className="block text-xs sm:text-sm font-semibold text-slate-800 truncate group-hover:text-slate-950">
                                                        {item.subject || item.title}
                                                    </span>
                                                    <span className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-400">
                                                        <span className="font-medium text-slate-500">{meta.label}</span>
                                                        {item.doc_number && (
                                                            <>
                                                                <span aria-hidden="true">·</span>
                                                                <span className="font-mono text-slate-500 truncate max-w-[160px]">{item.doc_number}</span>
                                                            </>
                                                        )}
                                                        <span aria-hidden="true">·</span>
                                                        <span>{formatRelativeTime(item.time)}</span>
                                                    </span>
                                                </span>
                                                <span
                                                    className={`hidden sm:inline-flex shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded border ${st.cls}`}
                                                >
                                                    {st.label}
                                                </span>
                                                <IconArrowRight
                                                    className="w-3.5 h-3.5 shrink-0 text-slate-300 group-hover:text-slate-600 group-hover:translate-x-0.5 transition-all"
                                                    aria-hidden="true"
                                                />
                                            </Link>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}

                        {activeActivityMeta && (
                            <div className="px-5 py-2.5 bg-[#F8FAFC] border-t border-slate-200 flex items-center justify-between text-xs">
                                <span className="text-slate-600 font-mono tabular-nums">
                                    Menampilkan {filteredActivities.length} aktivitas terbaru
                                </span>
                                <Link
                                    href={activeActivityMeta.href}
                                    className="font-semibold text-[#1B365D] hover:underline rounded focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                >
                                    {activeActivityMeta.linkLabel} →
                                </Link>
                            </div>
                        )}
                    </section>
                </div>

                {/* 4. KALENDER OPERASIONAL */}
                <EventCalendar calendar={calendar} />
            </div>
        </>
    );
}

function KpiCell({
    icon,
    label,
    value,
    hint,
    href,
    alert = false,
    hintAlert = false,
    accent = null,
}) {
    return (
        <Link
            href={href}
            className="group relative bg-white p-4 sm:p-5 row-interactive flex flex-col justify-between focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1B365D]"
        >
            {accent && <span aria-hidden="true" className={`absolute inset-x-0 bottom-0 h-0.5 ${accent}`} />}

            <div className="relative z-10 flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    {label}
                </span>
                <span className="w-8 h-8 rounded-lg bg-[#1B365D]/5 text-[#1B365D] flex items-center justify-center shrink-0 group-hover:bg-[#1B365D] group-hover:text-white transition-colors">
                    {icon}
                </span>
            </div>

            <div className="relative z-10 mt-3">
                <div className="flex items-baseline gap-2">
                    <p className="text-2xl sm:text-3xl leading-none font-semibold font-mono tabular-nums text-slate-900">
                        {value}
                    </p>
                    {alert && (
                        <span
                            className="inline-block w-2 h-2 rounded-full bg-[#FF6B6B]"
                            aria-label="Perlu perhatian"
                        />
                    )}
                </div>
                <p
                    className={`mt-1.5 text-xs truncate ${
                        hintAlert ? 'font-semibold text-[#D64545]' : 'text-slate-500'
                    }`}
                >
                    {hint}
                </p>
            </div>
        </Link>
    );
}

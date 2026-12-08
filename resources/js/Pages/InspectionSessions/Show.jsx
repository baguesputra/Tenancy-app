import { Head, Link, router } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import TextInput from '@/Components/Form/TextInput';
import MultiSelect from '@/Components/Form/MultiSelect';
import Button from '@/Components/Form/Button';
import Badge from '@/Components/Badge';
import EmptyState from '@/Components/EmptyState';
import ConfirmModal, { ConfirmRow } from '@/Components/ConfirmModal';
import QrScanModal from '@/Components/Scan/QrScanModal';
import {
    IconAlert,
    IconArrowRight,
    IconBuilding,
    IconCheck,
    IconChevronRight,
    IconDownload,
    IconLock,
    IconQr,
    IconSearch,
    IconUsers,
} from '@/Components/Icons';
import useCan from '@/hooks/useCan';
import initials from '@/utils/initials';
import { formatDateTimeShortID, formatDurationID } from '@/utils/format';

const FILTER_TABS = [
    { key: 'all', label: 'Semua' },
    { key: 'draft', label: 'Draft' },
    { key: 'completed', label: 'Selesai' },
    { key: 'flagged', label: 'Perhatian' },
];

function formatSessionHeadingDate(value) {
    if (!value) return '';
    const d = new Date(String(value).replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short', year: 'numeric' });
}

function PersonAvatar({ photoUrl, name, sizeClass = 'h-7 w-7 text-[10px]' }) {
    return (
        <>
            {photoUrl ? (
                <img
                    src={photoUrl}
                    alt={`Foto ${name}`}
                    loading="lazy"
                    onError={(e) => {
                        e.currentTarget.style.display = 'none';
                        e.currentTarget.nextElementSibling?.classList.remove('hidden');
                    }}
                    className={`${sizeClass} shrink-0 rounded-full object-cover ring-1 ring-slate-200`}
                />
            ) : null}
            <span
                className={`${sizeClass} flex shrink-0 items-center justify-center rounded-full bg-[#1B365D] font-semibold text-white ${photoUrl ? 'hidden' : ''}`}
                aria-hidden="true"
            >
                {initials(name)}
            </span>
        </>
    );
}

function TenantLogo({ logoUrl, name, sizeClass = 'h-9 w-9' }) {
    if (logoUrl) {
        return (
            <img
                src={logoUrl}
                alt={`Logo ${name ?? 'Tenant'}`}
                loading="lazy"
                className={`${sizeClass} shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-0.5`}
            />
        );
    }

    return (
        <span
            className={`${sizeClass} flex shrink-0 items-center justify-center rounded-lg bg-[#1B365D] text-xs font-semibold text-white`}
            aria-hidden="true"
        >
            {initials(name)}
        </span>
    );
}

function FindingCell({ inspection }) {
    const count = Number(inspection.findings_count ?? 0);
    if (count > 0) {
        return (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                <IconAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="font-mono tabular-nums">{count}</span>
                <span>temuan</span>
            </span>
        );
    }

    if (inspection.is_flagged) {
        return (
            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                <IconAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>Perlu perhatian</span>
            </span>
        );
    }

    return <span className="text-xs text-slate-300">—</span>;
}

export default function Show({
    session,
    availableTenants = [],
    staffByDepartment = {},
    departmentOrder = [],
    findingsSummary = { total: 0, open: 0 },
}) {
    const { can } = useCan();
    const [search, setSearch] = useState('');
    const [sessionSearch, setSessionSearch] = useState('');
    const [adding, setAdding] = useState(false);
    const [filter, setFilter] = useState('all');
    const [scanOpen, setScanOpen] = useState(false);
    const [editingTeam, setEditingTeam] = useState(false);
    const [teamIds, setTeamIds] = useState((session.participants ?? []).map((p) => p.user_id));
    const [savingTeam, setSavingTeam] = useState(false);
    const [confirmComplete, setConfirmComplete] = useState(false);
    const [completing, setCompleting] = useState(false);

    const isLocked = session.status !== 'in_progress';
    const canManage = !isLocked && can('sidak.manage');
    const participants = session.participants ?? [];
    const inspections = session.inspections ?? [];
    const done = inspections.filter((i) => i.status === 'completed').length;
    const draftCount = inspections.length - done;
    const flagged = inspections.filter((i) => i.is_flagged).length;
    const progress = inspections.length === 0 ? 0 : Math.round((done / inspections.length) * 100);
    const shortId = String(session.id ?? '').slice(0, 8).toUpperCase();
    const startedDateLabel = formatSessionHeadingDate(session.started_at);
    const totalFindings = Number(findingsSummary?.total ?? 0);
    const openFindings = Number(findingsSummary?.open ?? 0);
    const creatorName = session.creator_name ?? session.pic_name ?? '—';

    const tenancyInspectors = useMemo(() => {
        const map = new Map();
        inspections.forEach((insp) => {
            const name = insp.inspector_name || creatorName;
            if (!name || name === '—') return;
            const key = insp.inspected_by ? `u:${insp.inspected_by}` : `n:${name}`;
            const cur = map.get(key) ?? {
                key,
                name,
                photo_url: insp.inspector?.photo_url ?? (insp.inspected_by === session.user_id ? session.user?.photo_url : null),
                count: 0,
            };
            cur.count += 1;
            map.set(key, cur);
        });
        return Array.from(map.values());
    }, [inspections, creatorName, session.user_id, session.user?.photo_url]);

    const totalFieldStaff = Math.max(1, tenancyInspectors.length) + participants.length;

    // Urutan divisi tetap (Building Service, Engineering, Security), sama dengan
    // form "Ubah tim". Tanpa ini tampilan mengikuti urutan penyimpanan, yang
    // berubah tiap kali tim disimpan.
    const deptOrder = departmentOrder.length ? departmentOrder : Object.keys(staffByDepartment);

    const teamByDept = useMemo(() => {
        const groups = {};
        participants.forEach((p) => {
            const key = p.department_name_snapshot || 'Lainnya';
            (groups[key] = groups[key] || []).push(p);
        });
        Object.values(groups).forEach((members) =>
            members.sort((a, b) => a.name_snapshot.localeCompare(b.name_snapshot, 'id'))
        );
        return Object.fromEntries(
            Object.entries(groups).sort(([a], [b]) => {
                const ia = deptOrder.indexOf(a);
                const ib = deptOrder.indexOf(b);
                return (ia === -1 ? deptOrder.length : ia) - (ib === -1 ? deptOrder.length : ib);
            })
        );
    }, [participants, deptOrder]);

    const filterCounts = useMemo(() => ({
        all: inspections.length,
        draft: draftCount,
        completed: done,
        flagged,
    }), [inspections.length, draftCount, done, flagged]);

    const visibleInspections = useMemo(() => {
        let base = inspections;
        if (filter === 'draft') base = inspections.filter((i) => i.status !== 'completed');
        else if (filter === 'completed') base = inspections.filter((i) => i.status === 'completed');
        else if (filter === 'flagged') base = inspections.filter((i) => i.is_flagged);

        const q = sessionSearch.trim().toLowerCase();
        if (!q) return base;

        return base.filter((i) => {
            const name = (i.tenant?.name ?? '').toLowerCase();
            const unit = (i.tenant?.active_tenancy?.unit?.unit_code ?? '').toLowerCase();
            const cat = (i.tenant?.product_category?.name ?? '').toLowerCase();
            const inspName = (i.inspector_name ?? '').toLowerCase();
            return name.includes(q) || unit.includes(q) || cat.includes(q) || inspName.includes(q);
        });
    }, [inspections, filter, sessionSearch]);

    const filteredTenants = availableTenants.filter((t) =>
        t.name.toLowerCase().includes(search.toLowerCase())
        || (t.unit_code ?? '').toLowerCase().includes(search.toLowerCase())
    );

    const hasSessionListFilter = filter !== 'all' || sessionSearch.trim() !== '';

    const setDeptSelection = (dept, ids) => {
        const deptIds = new Set((staffByDepartment[dept] ?? []).map((u) => u.id));
        setTeamIds((prev) => [...prev.filter((id) => !deptIds.has(id)), ...ids]);
    };

    const saveTeam = () => {
        setSavingTeam(true);
        router.patch(`/inspection-sessions/${session.id}/participants`, { participant_ids: teamIds }, {
            preserveScroll: true,
            onFinish: () => { setSavingTeam(false); setEditingTeam(false); },
        });
    };

    const submitAddTenant = (tenantId) => {
        setAdding(true);
        router.post(`/inspection-sessions/${session.id}/tenants`, { tenant_id: tenantId }, { onFinish: () => setAdding(false) });
    };

    const completeSession = () => {
        setCompleting(true);
        router.post(`/inspection-sessions/${session.id}/complete`, {}, {
            preserveScroll: true,
            onFinish: () => { setCompleting(false); setConfirmComplete(false); },
        });
    };

    return (
        <>
            <Head title={startedDateLabel ? `Sesi Sidak — ${startedDateLabel}` : 'Detail Sesi Sidak'} />

            <div className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
                {/* 1. CLEAN ENTERPRISE COMMAND HEADER */}
                <header>
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
                        <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                {isLocked ? (
                                    <Badge color="green" size="md" className="gap-1.5">
                                        <IconLock className="h-3 w-3" aria-hidden="true" />
                                        <span>Selesai</span>
                                    </Badge>
                                ) : (
                                    <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800">
                                        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                                        <span>Berlangsung</span>
                                    </span>
                                )}

                                {session.branch?.name && (
                                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-700">
                                        <IconBuilding className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                                        <span>{session.branch.name}</span>
                                    </span>
                                )}

                                {shortId && (
                                    <>
                                        <span className="h-3.5 w-px bg-slate-200" aria-hidden="true" />
                                        <span className="font-mono text-[11px] font-medium text-slate-500">#{shortId}</span>
                                    </>
                                )}
                            </div>

                            <h1 className="mt-2 text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                                {startedDateLabel ? `Sesi Sidak — ${startedDateLabel}` : 'Sesi Sidak Tenant'}
                            </h1>

                            <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-slate-500 font-mono tabular-nums">
                                <span>Mulai {formatDateTimeShortID(session.started_at)}</span>
                                <span className="text-slate-300" aria-hidden="true">·</span>
                                <span>Selesai {session.ended_at ? formatDateTimeShortID(session.ended_at) : '—'}</span>
                                <span className="text-slate-300" aria-hidden="true">·</span>
                                <span className="font-semibold text-slate-700">
                                    Durasi {formatDurationID(session.started_at, session.ended_at)}
                                </span>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <a
                                href={`/inspection-sessions/${session.id}/export`}
                                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                            >
                                <IconDownload className="h-4 w-4 text-slate-500" aria-hidden="true" />
                                <span>Export Excel</span>
                            </a>

                            {canManage && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => setConfirmComplete(true)}
                                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-800 shadow-2xs transition-colors hover:border-[#1B365D] hover:text-[#1B365D] focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                    >
                                        <IconCheck className="h-4 w-4 text-emerald-600" aria-hidden="true" />
                                        <span>Selesaikan Sesi</span>
                                    </button>
                                    <Button
                                        type="button"
                                        onClick={() => setScanOpen(true)}
                                        iconLeft={<IconQr className="h-4 w-4" />}
                                        className="min-h-[40px] text-xs font-semibold"
                                    >
                                        Scan QR Tenant
                                    </Button>
                                </>
                            )}
                        </div>
                    </div>
                </header>

                {/* 2. EXECUTIVE KPI & PROGRESS STRIP (SINGLE ARCHITECTURAL LEDGER) */}
                <section
                    aria-label="Ringkasan progres sesi sidak"
                    className="grid grid-cols-2 lg:grid-cols-12 gap-px surface-strip rounded-lg overflow-hidden"
                >
                    {/* Cell 1: Progres Pemeriksaan */}
                    <div className="relative col-span-2 lg:col-span-5 bg-white p-4 sm:p-5 flex flex-col justify-between">
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <span className="text-xs font-medium text-slate-500">
                                    Progres Pemeriksaan
                                </span>
                                <div className="mt-1.5 flex items-baseline gap-2.5">
                                    <p className="text-2xl sm:text-3xl font-semibold font-mono tabular-nums text-slate-900 leading-none">
                                        {progress}
                                        <span className="text-base font-normal text-slate-500">%</span>
                                    </p>
                                    <p className="text-xs text-slate-600">
                                        <strong className="font-mono tabular-nums text-slate-900">{done}</strong> dari{' '}
                                        <strong className="font-mono tabular-nums text-slate-900">{inspections.length}</strong> tenant selesai
                                    </p>
                                </div>
                            </div>
                        </div>
                        <div className="mt-3">
                            <div
                                className="h-1.5 overflow-hidden rounded-full bg-[#E8EEF7]"
                                role="progressbar"
                                aria-label="Progres pemeriksaan"
                                aria-valuenow={progress}
                                aria-valuemin={0}
                                aria-valuemax={100}
                            >
                                <div
                                    className={`h-full rounded-full transition-[width] duration-300 ${progress === 100 && inspections.length > 0 ? 'bg-emerald-600' : 'bg-[#1B365D]'}`}
                                    style={{ width: `${progress}%` }}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Cell 2: Belum Selesai */}
                    <button
                        type="button"
                        onClick={() => setFilter((prev) => (prev === 'draft' ? 'all' : 'draft'))}
                        aria-pressed={filter === 'draft'}
                        className={`relative col-span-1 lg:col-span-2 p-4 sm:p-5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1B365D] flex flex-col justify-between ${
                            filter === 'draft' ? 'bg-[#FAFAFA]' : 'bg-white row-interactive'
                        }`}
                    >
                        {filter === 'draft' && (
                            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1B365D]" />
                        )}
                        <span className={`text-xs font-medium ${filter === 'draft' ? 'text-[#1B365D] font-semibold' : 'text-slate-500'}`}>
                            Belum Selesai
                        </span>
                        <div className="mt-2">
                            <p className={`text-2xl font-semibold font-mono tabular-nums leading-none ${filter === 'draft' ? 'text-[#1B365D]' : 'text-slate-900'}`}>
                                {draftCount}
                            </p>
                            <p className="mt-1.5 text-xs text-slate-500">
                                {draftCount > 0 ? 'Klik untuk filter draft' : 'Semua checklist tuntas'}
                            </p>
                        </div>
                    </button>

                    {/* Cell 3: Perlu Perhatian & CAPA */}
                    <div className={`relative col-span-1 lg:col-span-3 p-4 sm:p-5 flex flex-col justify-between ${
                        filter === 'flagged' ? 'bg-rose-50/40' : 'bg-white'
                    }`}>
                        {filter === 'flagged' && (
                            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-[#D64545]" />
                        )}
                        <button
                            type="button"
                            onClick={() => setFilter((prev) => (prev === 'flagged' ? 'all' : 'flagged'))}
                            aria-pressed={filter === 'flagged'}
                            className="group text-left focus-visible:outline-2 focus-visible:outline-[#1B365D] rounded"
                        >
                            <span className={`flex items-center gap-1.5 text-xs font-medium ${filter === 'flagged' ? 'text-[#D64545] font-semibold' : 'text-slate-500 group-hover:text-slate-800'}`}>
                                {flagged > 0 && <span className="h-1.5 w-1.5 rounded-full bg-[#D64545]" aria-hidden="true" />}
                                <span>Perlu Perhatian</span>
                            </span>
                            <p className={`mt-2 text-2xl font-semibold font-mono tabular-nums leading-none ${flagged > 0 ? 'text-[#D64545]' : 'text-slate-900'}`}>
                                {flagged}
                                <span className="ml-1.5 font-sans text-xs font-normal text-slate-500">tenant</span>
                            </p>
                        </button>

                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <span className={openFindings > 0 ? 'font-semibold text-[#D64545]' : 'text-slate-500'}>
                                <span className="font-mono tabular-nums">{totalFindings}</span> temuan CAPA
                                {openFindings > 0 ? ` (${openFindings} aktif)` : ''}
                            </span>
                            {totalFindings > 0 && (
                                <Link
                                    href="/inspection-sessions?tab=capa"
                                    className="font-semibold text-[#1B365D] hover:underline focus-visible:outline-2 focus-visible:outline-[#1B365D] rounded"
                                >
                                    Lihat CAPA →
                                </Link>
                            )}
                        </div>
                    </div>

                    {/* Cell 4: Durasi & Personil */}
                    <div className="col-span-2 lg:col-span-2 bg-white p-4 sm:p-5 flex flex-col justify-between">
                        <span className="text-xs font-medium text-slate-500">
                            Durasi &amp; Tim
                        </span>
                        <div className="mt-2">
                            <p className="text-lg sm:text-xl font-semibold font-mono tabular-nums text-slate-900 leading-tight">
                                {formatDurationID(session.started_at, session.ended_at)}
                            </p>
                            <p className="mt-1.5 flex items-center gap-1.5 text-xs text-slate-500">
                                <IconUsers className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                                <span className="font-mono tabular-nums text-slate-700 font-medium">{totalFieldStaff}</span>
                                <span>personil lapangan</span>
                            </p>
                        </div>
                    </div>
                </section>

                {/* 3. STABLE 2-COLUMN ASYMMETRIC WORKSPACE */}
                <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
                    {/* Left (Main): Ledger Tenant dalam Sesi */}
                    <section
                        aria-label="Tenant dalam sesi"
                        className="lg:col-span-8 min-w-0 overflow-hidden rounded-lg surface-card"
                    >
                        <div className="border-b border-slate-200/80 bg-white px-4 py-4 sm:px-5">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <h2 className="text-sm font-bold text-slate-900 sm:text-base">Tenant dalam Sesi</h2>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                        Pilih baris tenant untuk membuka lembar checklist &amp; temuan.
                                    </p>
                                </div>
                                <span className="rounded-md border border-[#E4E4E7] bg-white px-2 py-1 font-mono text-[11px] font-medium tabular-nums text-slate-600">
                                    {visibleInspections.length} / {inspections.length} tenant
                                </span>
                            </div>

                            <div className="mt-3.5 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
                                <div className="min-w-0 flex-1 sm:max-w-xs">
                                    <TextInput
                                        leadingIcon={<IconSearch className="h-4 w-4" />}
                                        clearable
                                        onClear={() => setSessionSearch('')}
                                        placeholder="Cari tenant atau unit dalam sesi…"
                                        value={sessionSearch}
                                        onChange={(e) => setSessionSearch(e.target.value)}
                                        aria-label="Cari tenant dalam sesi"
                                        className="py-2 text-xs sm:text-sm"
                                    />
                                </div>

                                <div
                                    className="inline-flex items-center overflow-x-auto rounded-lg segmented-sapphire p-0.5"
                                    role="tablist"
                                    aria-label="Filter tenant dalam sesi"
                                >
                                    {FILTER_TABS.map((f) => {
                                        const active = filter === f.key;
                                        return (
                                            <button
                                                key={f.key}
                                                type="button"
                                                role="tab"
                                                aria-selected={active}
                                                onClick={() => setFilter(f.key)}
                                                className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                                    active
                                                        ? 'bg-white text-[#1B365D] shadow-2xs font-semibold'
                                                        : 'text-slate-600 hover:text-slate-900'
                                                }`}
                                            >
                                                <span>{f.label}</span>
                                                <span className={`font-mono text-[10px] tabular-nums ${active ? 'text-[#1B365D]' : 'text-slate-400'}`}>
                                                    {filterCounts[f.key]}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        {visibleInspections.length === 0 ? (
                            <EmptyState
                                variant={hasSessionListFilter ? 'search' : 'empty'}
                                size="sm"
                                className="py-8"
                                title={inspections.length === 0 ? 'Belum Ada Tenant Disidak' : 'Tidak Ada Tenant yang Cocok'}
                                description={
                                    inspections.length === 0
                                        ? (isLocked ? 'Sesi ini sudah selesai dan tidak dapat ditambahkan lagi.' : 'Scan QR unit atau pilih tenant dari panel Tambah Manual di kanan.')
                                        : 'Ubah filter status atau hapus kata kunci pencarian.'
                                }
                                action={
                                    hasSessionListFilter ? (
                                        <button
                                            type="button"
                                            onClick={() => { setFilter('all'); setSessionSearch(''); }}
                                            className="text-xs font-semibold text-[#1B365D] hover:underline focus-visible:outline-2 focus-visible:outline-[#1B365D] rounded"
                                        >
                                            Tampilkan semua tenant
                                        </button>
                                    ) : undefined
                                }
                            />
                        ) : (
                            <>
                                {/* Desktop Ledger Table */}
                                <div className="hidden overflow-x-auto sm:block">
                                    <table className="w-full text-sm table-enterprise-zebra">
                                        <caption className="sr-only">Daftar pemeriksaan tenant pada sesi sidak</caption>
                                        <thead>
                                            <tr className="border-b-[1.5px] border-[#D4D4D8] bg-white">
                                                <th scope="col" className="px-4 py-2.5 text-left text-[11.5px] font-semibold tracking-[0.01em] text-slate-600">
                                                    Tenant
                                                </th>
                                                <th scope="col" className="px-3.5 py-2.5 text-left text-[11.5px] font-semibold tracking-[0.01em] text-slate-600">
                                                    Unit
                                                </th>
                                                <th scope="col" className="px-3.5 py-2.5 text-left text-[11.5px] font-semibold tracking-[0.01em] text-slate-600">
                                                    Status
                                                </th>
                                                <th scope="col" className="px-3.5 py-2.5 text-left text-[11.5px] font-semibold tracking-[0.01em] text-slate-600">
                                                    Temuan
                                                </th>
                                                <th scope="col" className="w-24 px-4 py-2.5 text-right">
                                                    <span className="sr-only">Aksi</span>
                                                </th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#EDF2F7] bg-white">
                                            {visibleInspections.map((inspection) => {
                                                const unitCode = inspection.tenant?.active_tenancy?.unit?.unit_code;
                                                const inspectorName = inspection.inspector_name ?? creatorName;
                                                const viaLabel = inspection.added_via === 'qr' ? 'QR' : inspection.added_via === 'manual' ? 'Manual' : null;
                                                const subMeta = [
                                                    inspection.tenant?.product_category?.name,
                                                    inspection.tenant?.tenant_category?.name === 'Anchor' ? 'Anchor' : null,
                                                ].filter(Boolean).join(' · ');

                                                return (
                                                    <tr
                                                        key={inspection.id}
                                                        onClick={() => router.visit(`/inspections/${inspection.id}`)}
                                                        onKeyDown={(e) => {
                                                            if (e.key === 'Enter' || e.key === ' ') {
                                                                e.preventDefault();
                                                                router.visit(`/inspections/${inspection.id}`);
                                                            }
                                                        }}
                                                        tabIndex={0}
                                                        className={`row-interactive group focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${
                                                            inspection.is_flagged ? 'border-l-2 border-l-rose-400' : ''
                                                        }`}
                                                    >
                                                        <td className="px-4 py-2.5">
                                                            <div className="flex items-center gap-2.5 min-w-0">
                                                                <TenantLogo
                                                                    logoUrl={inspection.tenant?.logo_url}
                                                                    name={inspection.tenant?.name}
                                                                    sizeClass="h-8 w-8"
                                                                />
                                                                <div className="min-w-0">
                                                                    <p className="truncate font-semibold text-slate-900 group-hover:text-[#1B365D]">
                                                                        {inspection.tenant?.name}
                                                                    </p>
                                                                    {subMeta && (
                                                                        <p className="mt-0.5 truncate text-[11px] text-slate-500">{subMeta}</p>
                                                                    )}
                                                                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                                                        <span>Penyidak: <strong className="font-medium text-slate-700">{inspectorName}</strong></span>
                                                                        {viaLabel && (
                                                                            <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${inspection.added_via === 'qr' ? 'bg-sky-50 text-sky-700 ring-1 ring-sky-200' : 'border border-[#E4E4E7] bg-white text-slate-600'}`}>
                                                                                {viaLabel}
                                                                            </span>
                                                                        )}
                                                                        {inspection.completed_by_name && inspection.completed_by_name !== inspectorName && (
                                                                            <span className="text-slate-400">· Selesai: {inspection.completed_by_name}</span>
                                                                        )}
                                                                    </p>
                                                                </div>
                                                            </div>
                                                        </td>
                                                        <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-xs font-medium text-slate-700">
                                                            {unitCode ?? <span className="font-sans text-slate-400">—</span>}
                                                        </td>
                                                        <td className="whitespace-nowrap px-3.5 py-2.5">
                                                            <div className="flex flex-col items-start gap-1">
                                                                <Badge color={inspection.status === 'completed' ? 'green' : 'yellow'} size="sm">
                                                                    {inspection.status === 'completed' ? 'Selesai' : 'Draft'}
                                                                </Badge>
                                                                {inspection.status === 'completed' && inspection.completed_at && (
                                                                    <span className="font-mono text-[11px] tabular-nums text-slate-400">
                                                                        {formatDateTimeShortID(inspection.completed_at)}
                                                                    </span>
                                                                )}
                                                            </div>
                                                        </td>
                                                        <td className="whitespace-nowrap px-3.5 py-2.5">
                                                            <FindingCell inspection={inspection} />
                                                        </td>
                                                        <td className="whitespace-nowrap px-4 py-2.5 text-right">
                                                            <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 transition-colors group-hover:text-[#1B365D]">
                                                                <span>Buka</span>
                                                                <IconArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                                                            </span>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>

                                {/* Mobile Card Rows */}
                                <div className="divide-y divide-slate-100 sm:hidden">
                                    {visibleInspections.map((inspection) => (
                                        <Link
                                            key={inspection.id}
                                            href={`/inspections/${inspection.id}`}
                                            className="flex min-h-[72px] items-center gap-3 px-4 py-3.5 row-interactive focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D]"
                                        >
                                            <TenantLogo
                                                logoUrl={inspection.tenant?.logo_url}
                                                name={inspection.tenant?.name}
                                                sizeClass="h-10 w-10"
                                            />
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-sm font-semibold text-slate-900">
                                                    {inspection.tenant?.name}
                                                </p>
                                                <p className="mt-0.5 truncate text-xs text-slate-500">
                                                    <span className="font-mono">{inspection.tenant?.active_tenancy?.unit?.unit_code ?? 'Unit —'}</span>
                                                    {inspection.tenant?.product_category?.name ? ` · ${inspection.tenant.product_category.name}` : ''}
                                                </p>
                                                <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                                    Penyidak: {inspection.inspector_name ?? creatorName}
                                                    {inspection.added_via ? ` (${inspection.added_via === 'qr' ? 'QR' : 'Manual'})` : ''}
                                                </p>
                                                {inspection.status === 'completed' && inspection.completed_at && (
                                                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                                                        {formatDateTimeShortID(inspection.completed_at)}
                                                    </p>
                                                )}
                                            </div>
                                            <div className="flex shrink-0 items-center gap-2">
                                                {(inspection.is_flagged || Number(inspection.findings_count ?? 0) > 0) && (
                                                    <FindingCell inspection={inspection} />
                                                )}
                                                <Badge color={inspection.status === 'completed' ? 'green' : 'yellow'} size="sm">
                                                    {inspection.status === 'completed' ? 'Selesai' : 'Draft'}
                                                </Badge>
                                                <IconChevronRight className="h-4 w-4 text-slate-400" aria-hidden="true" />
                                            </div>
                                        </Link>
                                    ))}
                                </div>
                            </>
                        )}
                    </section>

                    {/* Right Rail: Tim Sidak (+ Tambah Manual ketika aktif) */}
                    <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-20">
                        {/* Card 1: Riwayat Sesi, Petugas Tenancy, Tim Pendamping & Catatan */}
                        <section aria-label="Tim dan riwayat sesi" className="overflow-hidden rounded-lg surface-card">
                            <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-5 py-3.5">
                                <h2 className="text-sm font-bold text-slate-900">Tim &amp; Riwayat Sesi</h2>
                                <span className="rounded-full bg-[#1B365D]/5 px-2.5 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#1B365D]">
                                    {totalFieldStaff} personil
                                </span>
                            </div>

                            <div className="p-5">
                                {/* Riwayat Pembuka & Penyelesai Sesi */}
                                <div className="mb-4 space-y-2.5 rounded-lg border border-[#E4E4E7] bg-white p-3">
                                    <div>
                                        <span className="block text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500">
                                            Dibuka Oleh
                                        </span>
                                        <div className="mt-1.5 flex items-center justify-between gap-2">
                                            <div className="flex min-w-0 items-center gap-2">
                                                <PersonAvatar
                                                    photoUrl={session.user?.photo_url}
                                                    name={creatorName}
                                                    sizeClass="h-7 w-7 text-[10px]"
                                                />
                                                <span className="truncate text-xs font-semibold text-slate-900">
                                                    {creatorName}
                                                </span>
                                            </div>
                                            <span className="shrink-0 font-mono text-[10px] text-slate-500">
                                                {formatDateTimeShortID(session.started_at)}
                                            </span>
                                        </div>
                                    </div>
                                    {session.completed_by_name && (
                                        <div className="border-t border-slate-200/70 pt-2">
                                            <span className="block text-[10px] font-bold uppercase tracking-[0.08em] text-slate-500">
                                                Diselesaikan Oleh
                                            </span>
                                            <div className="mt-1.5 flex items-center justify-between gap-2">
                                                <div className="flex min-w-0 items-center gap-2">
                                                    <PersonAvatar
                                                        photoUrl={session.completed_by?.photo_url}
                                                        name={session.completed_by_name}
                                                        sizeClass="h-7 w-7 text-[10px]"
                                                    />
                                                    <span className="truncate text-xs font-semibold text-slate-900">
                                                        {session.completed_by_name}
                                                    </span>
                                                </div>
                                                <span className="shrink-0 font-mono text-[10px] text-slate-500">
                                                    {formatDateTimeShortID(session.ended_at)}
                                                </span>
                                            </div>
                                        </div>
                                    )}
                                </div>

                                {/* Petugas Tenancy yang Menyidak */}
                                <div className="mb-4">
                                    <span className="block text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                                        Petugas Tenancy ({tenancyInspectors.length})
                                    </span>
                                    {tenancyInspectors.length > 0 ? (
                                        <ul className="mt-2 space-y-2">
                                            {tenancyInspectors.map((person) => (
                                                <li key={person.key} className="flex items-center justify-between gap-2 text-sm text-slate-700">
                                                    <span className="flex min-w-0 items-center gap-2">
                                                        <PersonAvatar photoUrl={person.photo_url} name={person.name} />
                                                        <span className="truncate font-medium">{person.name}</span>
                                                    </span>
                                                    <span className="shrink-0 rounded border border-[#E4E4E7] bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 tabular-nums">
                                                        {person.count} tenant
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="mt-1.5 text-xs text-slate-500">Belum ada tenant disidak di sesi ini.</p>
                                    )}
                                </div>

                                {/* Peserta per Divisi */}
                                {!editingTeam ? (
                                    Object.keys(teamByDept).length > 0 ? (
                                        <dl className="space-y-4">
                                            {Object.entries(teamByDept).map(([dept, members]) => (
                                                <div key={dept}>
                                                    <dt className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                                                        {dept}
                                                    </dt>
                                                    <dd className="mt-2 space-y-2">
                                                        {members.map((m) => (
                                                            <div key={m.id} className="flex items-center gap-2.5 text-sm text-slate-700">
                                                                <PersonAvatar
                                                                    photoUrl={m.user?.photo_url}
                                                                    name={m.name_snapshot}
                                                                />
                                                                <span className="truncate font-medium">{m.name_snapshot}</span>
                                                            </div>
                                                        ))}
                                                    </dd>
                                                </div>
                                            ))}
                                        </dl>
                                    ) : (
                                        <p className="text-xs text-slate-500">Belum ada anggota tim tambahan.</p>
                                    )
                                ) : (
                                    <div className="space-y-3">
                                        {deptOrder.map((dept) => {
                                            const options = (staffByDepartment[dept] ?? []).map((u) => ({ value: u.id, label: u.name }));
                                            const deptIds = new Set(options.map((o) => o.value));
                                            return (
                                                <div key={dept}>
                                                    <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                                                        {dept}
                                                    </p>
                                                    {options.length > 0 ? (
                                                        <MultiSelect
                                                            value={teamIds.filter((id) => deptIds.has(id))}
                                                            onChange={(ids) => setDeptSelection(dept, ids)}
                                                            options={options}
                                                            placeholder={`Pilih dari ${dept}...`}
                                                        />
                                                    ) : (
                                                        <p className="text-xs text-slate-500">Tidak ada staff aktif.</p>
                                                    )}
                                                </div>
                                            );
                                        })}
                                        <div className="flex gap-2 pt-1">
                                            <Button
                                                type="button"
                                                variant="secondary"
                                                onClick={() => setEditingTeam(false)}
                                                className="flex-1 justify-center"
                                            >
                                                Batal
                                            </Button>
                                            <Button
                                                type="button"
                                                variant="success"
                                                disabled={savingTeam}
                                                onClick={saveTeam}
                                                className="flex-1 justify-center"
                                            >
                                                {savingTeam ? 'Menyimpan...' : 'Simpan'}
                                            </Button>
                                        </div>
                                    </div>
                                )}

                                {!isLocked && !editingTeam && can('sidak.manage') && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setTeamIds(participants.map((p) => p.user_id));
                                            setEditingTeam(true);
                                        }}
                                        className="mt-5 min-h-[40px] w-full rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                    >
                                        Ubah Tim
                                    </button>
                                )}

                                {session.notes && (
                                    <div className="mt-4 border-t border-slate-100 pt-4">
                                        <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                                            Catatan Sesi
                                        </p>
                                        <p className="mt-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs leading-relaxed text-slate-700">
                                            “{session.notes}”
                                        </p>
                                    </div>
                                )}
                            </div>
                        </section>

                        {/* Card 2 (saat sesi aktif): Tambah Manual */}
                        {canManage && (
                            <section aria-label="Tambah tenant manual" className="overflow-hidden rounded-lg surface-card">
                                <div className="flex items-start justify-between gap-2 border-b border-slate-200/80 bg-white px-5 py-3.5">
                                    <div>
                                        <h2 className="text-sm font-bold text-slate-900">Tambah Manual</h2>
                                        <p className="mt-0.5 text-xs text-slate-500">Gunakan jika QR unit tidak tersedia.</p>
                                    </div>
                                    <span className="rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-slate-600">
                                        {availableTenants.length}
                                    </span>
                                </div>

                                <div className="border-b border-slate-100 p-3.5">
                                    <TextInput
                                        leadingIcon={<IconSearch className="h-4 w-4" />}
                                        clearable
                                        onClear={() => setSearch('')}
                                        placeholder="Cari nama tenant atau kode unit…"
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        aria-label="Cari tenant tersedia"
                                    />
                                </div>

                                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                                    {filteredTenants.map((tenant) => (
                                        <button
                                            key={tenant.id}
                                            type="button"
                                            disabled={adding}
                                            onClick={() => submitAddTenant(tenant.id)}
                                            className="row-interactive group flex min-h-[60px] w-full items-center gap-3 px-4 py-2.5 text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] disabled:opacity-50"
                                        >
                                            <TenantLogo
                                                logoUrl={tenant.logo_url}
                                                name={tenant.name}
                                                sizeClass="h-9 w-9"
                                            />
                                            <span className="min-w-0 flex-1">
                                                <span className="block truncate text-sm font-medium text-slate-900 group-hover:text-[#1B365D]">
                                                    {tenant.name}
                                                </span>
                                                <span className="mt-0.5 block truncate text-xs text-slate-500">
                                                    <span className="font-mono">{tenant.unit_code ?? 'Unit belum tersedia'}</span>
                                                    {tenant.tenant_category === 'Anchor' ? ' · Anchor' : ''}
                                                </span>
                                            </span>
                                            <span className="shrink-0 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#1B365D] transition-colors group-hover:border-[#1B365D] group-hover:bg-[#1B365D] group-hover:text-white">
                                                Tambah
                                            </span>
                                        </button>
                                    ))}
                                    {filteredTenants.length === 0 && (
                                        <p className="px-5 py-8 text-center text-xs text-slate-500">
                                            Tidak ada tenant ditemukan.
                                        </p>
                                    )}
                                </div>
                            </section>
                        )}
                    </aside>
                </div>
            </div>

            <QrScanModal
                open={scanOpen}
                onClose={() => setScanOpen(false)}
                sessionId={session.id}
                title="Scan QR tenant"
                description="Arahkan kamera ke QR unit — otomatis lompat ke sidak"
            />
            <ConfirmModal
                open={confirmComplete}
                onClose={() => setConfirmComplete(false)}
                onConfirm={completeSession}
                loading={completing}
                title="Selesaikan sesi?"
                confirmLabel="Ya, selesaikan"
                note="Setelah selesai, sesi dan semua checklist di dalamnya tidak bisa diubah lagi."
            >
                <ConfirmRow label="Dibuka oleh" value={creatorName} />
                <ConfirmRow label="Tim pendamping" value={participants.length > 0 ? `${participants.length} orang` : null} />
                <ConfirmRow label="Tenant disidak" value={`${inspections.length} tenant`} />
                <ConfirmRow label="Selesai checklist" value={`${done} dari ${inspections.length}`} />
            </ConfirmModal>
        </>
    );
}

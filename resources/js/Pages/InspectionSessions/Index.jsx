import { Head, Link, router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import Button from '@/Components/Form/Button';
import Badge from '@/Components/Badge';
import DataTable from '@/Components/DataTable';
import EmptyState from '@/Components/EmptyState';
import FilterBar, { FilterReset } from '@/Components/FilterBar';
import DateRangeInput, { REPORT_RANGE_PRESETS } from '@/Components/Form/DateRangeInput';
import SelectInput from '@/Components/Form/SelectInput';
import TextInput from '@/Components/Form/TextInput';
import Pagination from '@/Components/Pagination';
import PageHeader from '@/Components/Settings/PageHeader';
import CapaFindingsPanel from '@/Components/Sidak/CapaFindingsPanel';
import { IconArrowRight, IconDownload, IconSearch } from '@/Components/Icons';
import useCan from '@/hooks/useCan';
import { buildExportUrl } from '@/utils/exportUrl';
import { formatDateTimeShortID, formatDurationID } from '@/utils/format';

export default function Index({
    tab = 'sessions',
    sessions = null,
    findings = null,
    capaSummary = null,
    openCapaCount = 0,
    filters = {},
}) {
    const { can } = useCan();
    const canManage = can('sidak.manage');
    const isCapa = tab === 'capa';

    const [capaSearch, setCapaSearch] = useState(isCapa ? (filters.search ?? '') : '');

    useEffect(() => {
        if (!isCapa) return undefined;
        setCapaSearch(filters.search ?? '');
    }, [isCapa, filters.search]);

    useEffect(() => {
        if (!isCapa) return undefined;
        const timer = setTimeout(() => {
            if (capaSearch !== (filters.search ?? '')) {
                updateCapaFilter('search', capaSearch);
            }
        }, 400);
        return () => clearTimeout(timer);
    }, [capaSearch, isCapa]); // eslint-disable-line react-hooks/exhaustive-deps

    const switchTab = (nextTab) => {
        if (nextTab === tab) return;
        router.get(
            '/inspection-sessions',
            nextTab === 'capa' ? { tab: 'capa' } : {},
            { preserveScroll: true }
        );
    };

    const updateSessionFilter = (key, value) => {
        router.get(
            '/inspection-sessions',
            { ...filters, [key]: value || undefined },
            { preserveState: true, preserveScroll: true, replace: true }
        );
    };

    const resetSessionFilters = () => {
        router.get('/inspection-sessions', {}, { preserveScroll: true, replace: true });
    };

    const updateCapaFilter = (key, value) => {
        router.get(
            '/inspection-sessions',
            { ...filters, tab: 'capa', [key]: value || undefined },
            { preserveState: true, preserveScroll: true, replace: true }
        );
    };

    const resetCapaFilters = () => {
        setCapaSearch('');
        router.get('/inspection-sessions', { tab: 'capa' }, { preserveScroll: true, replace: true });
    };

    const hasSessionFilter = Boolean(!isCapa && (filters.status || filters.date_from || filters.date_to));
    const hasCapaFilter = Boolean(isCapa && (filters.search || filters.status || filters.severity));

    const columns = [
        { key: 'schedule', label: 'Jadwal & Durasi', width: '25%' },
        { key: 'team', label: 'Tim & Riwayat', width: '22%' },
        { key: 'branch', label: 'Cabang', width: '16%' },
        { key: 'coverage', label: 'Cakupan & Temuan', width: '21%' },
        { key: 'status', label: 'Status', width: '16%', align: 'right' },
    ];

    const capaKpis = [
        { key: '', label: 'Total Temuan', value: capaSummary?.total ?? 0, dot: 'bg-[#1B365D]' },
        { key: 'open', label: 'Perlu Perbaikan', value: capaSummary?.open ?? 0, dot: 'bg-amber-500' },
        { key: 'submitted', label: 'Menunggu Verifikasi', value: capaSummary?.submitted ?? 0, dot: 'bg-sky-500' },
        { key: 'overdue', label: 'Terlambat', value: capaSummary?.overdue ?? 0, dot: 'bg-[#FF6B6B]', alert: (capaSummary?.overdue ?? 0) > 0 },
        { key: 'verified', label: 'Terverifikasi', value: capaSummary?.verified ?? 0, dot: 'bg-emerald-500' },
    ];

    return (
        <>
            <Head title="Sidak Operasional" />
            <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
                <PageHeader
                    eyebrow="Inspeksi Lapangan"
                    title={isCapa ? 'Temuan & Tindak Lanjut Sidak' : 'Riwayat Sesi Sidak'}
                    description={
                        isCapa
                            ? `${capaSummary?.total ?? 0} temuan tercatat · pantau perbaikan CAPA lintas tenant`
                            : `${sessions?.total ?? 0} sesi tercatat`
                    }
                    actions={
                        <>
                            <div
                                role="tablist"
                                aria-label="Bagian modul sidak"
                                className="inline-flex rounded-lg border border-slate-200/90 bg-white p-0.5 shadow-2xs"
                            >
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={!isCapa}
                                    onClick={() => switchTab('sessions')}
                                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition ${
                                        !isCapa ? 'bg-[#1B365D] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                    }`}
                                >
                                    Sesi Sidak
                                </button>
                                <button
                                    type="button"
                                    role="tab"
                                    aria-selected={isCapa}
                                    onClick={() => switchTab('capa')}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-md transition ${
                                        isCapa ? 'bg-[#1B365D] text-white shadow-xs' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                                    }`}
                                >
                                    <span>Temuan CAPA</span>
                                    {openCapaCount > 0 && (
                                        <span
                                            className={`px-1.5 py-0.5 rounded-full text-[10px] font-mono tabular-nums ${
                                                isCapa ? 'bg-white/20 text-white' : 'bg-rose-100 text-rose-700'
                                            }`}
                                        >
                                            {openCapaCount}
                                        </span>
                                    )}
                                </button>
                            </div>

                            <a
                                href={buildExportUrl('/inspection-sessions/export', isCapa ? {} : filters)}
                                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 hover:border-slate-400 hover:text-slate-900 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                            >
                                <IconDownload className="w-4 h-4 text-slate-500" aria-hidden="true" />
                                <span>Export Excel</span>
                            </a>

                            {canManage && (
                                <Link href="/inspection-sessions/create" className="w-full shrink-0 sm:w-auto">
                                    <Button className="min-h-[40px] w-full justify-center text-xs font-semibold sm:w-auto">Tambah Sesi</Button>
                                </Link>
                            )}
                        </>
                    }
                />

                {!isCapa && sessions && (
                    <div className="overflow-hidden rounded-lg surface-card">
                        <div className="border-b border-[#ECECEF] bg-white px-4 py-3 flex flex-wrap items-center gap-2">
                            <SelectInput
                                value={filters.status ?? ''}
                                onChange={(e) => updateSessionFilter('status', e.target.value)}
                                className="sm:w-44"
                                aria-label="Filter status sesi"
                            >
                                <option value="">Semua Status</option>
                                <option value="in_progress">Berlangsung</option>
                                <option value="completed">Selesai</option>
                            </SelectInput>
                            <DateRangeInput
                                startDate={filters.date_from ?? ''}
                                endDate={filters.date_to ?? ''}
                                startPlaceholder="Dari tanggal"
                                endPlaceholder="Sampai tanggal"
                                presets={REPORT_RANGE_PRESETS}
                                className="w-full sm:w-64"
                                ariaLabel="Rentang tanggal sesi"
                                onChange={({ start, end }) => {
                                    router.get(
                                        '/inspection-sessions',
                                        {
                                            ...filters,
                                            date_from: start || undefined,
                                            date_to: end || undefined,
                                        },
                                        { preserveState: true, preserveScroll: true, replace: true }
                                    );
                                }}
                            />
                            {hasSessionFilter && <FilterReset onClick={resetSessionFilters} />}
                        </div>

                        <div className="hidden sm:block">
                            <DataTable embedded columns={columns} caption="Riwayat sesi sidak" footer={<Pagination meta={sessions} links={sessions.links} />}>
                                {sessions.data.map((session) => {
                                    const inspections = session.inspections ?? [];
                                    const totalTenants = inspections.length;
                                    const completedTenants = inspections.filter((i) => i.status === 'completed').length;
                                    const flaggedTenants = inspections.filter((i) => i.is_flagged).length;
                                    const participants = session.participants ?? [];
                                    const participantNames = participants.map((p) => p.name_snapshot).filter(Boolean).join(', ');
                                    const inspectorNames = Array.from(new Set(
                                        inspections.map((i) => i.inspector_name).filter(Boolean)
                                    ));
                                    const creatorLabel = session.creator_name ?? session.pic_name ?? '—';
                                    const durationText = formatDurationID(session.started_at, session.ended_at);

                                    return (
                                        <tr
                                            key={session.id}
                                            onClick={() => router.visit(`/inspection-sessions/${session.id}`)}
                                            onKeyDown={(event) => {
                                                if (event.key === 'Enter' || event.key === ' ') {
                                                    event.preventDefault();
                                                    router.visit(`/inspection-sessions/${session.id}`);
                                                }
                                            }}
                                            tabIndex={0}
                                            className="row-interactive group focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D]"
                                        >
                                            <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                                                <span className="block font-mono text-[13px] font-semibold text-slate-900 group-hover:text-[#1B365D]">
                                                    {formatDateTimeShortID(session.started_at)}
                                                </span>
                                                <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-slate-500">
                                                    <span>{session.ended_at ? `s/d ${formatDateTimeShortID(session.ended_at)}` : 'Sedang berjalan'}</span>
                                                    <span className="rounded border border-[#E4E4E7] bg-white px-1.5 py-0.5 font-mono text-[10px] font-medium text-slate-600">
                                                        {durationText}
                                                    </span>
                                                </span>
                                            </td>
                                            <td className="px-3.5 py-2.5 align-middle">
                                                <span className="block truncate text-[13px] font-semibold text-slate-900" title={`Dibuka oleh ${creatorLabel}`}>
                                                    {inspectorNames.length > 0 ? inspectorNames.join(', ') : `Dibuka: ${creatorLabel}`}
                                                </span>
                                                <span className="mt-0.5 block truncate text-[11px] text-slate-500" title={participantNames || undefined}>
                                                    {inspectorNames.length > 0 ? `Dibuka: ${creatorLabel} · ` : ''}
                                                    {participants.length > 0 ? `+${participants.length} tim pendamping` : 'Tanpa tim pendamping'}
                                                </span>
                                            </td>
                                            <td className="whitespace-nowrap px-3.5 py-2.5 align-middle text-[13px] text-slate-600">
                                                {session.branch?.name ?? '—'}
                                            </td>
                                            <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-mono text-xs tabular-nums text-slate-700">
                                                        <strong className="font-semibold text-slate-900">{completedTenants}</strong>/{totalTenants} tenant
                                                    </span>
                                                    {flaggedTenants > 0 ? (
                                                        <Badge color="red" size="sm" dot>{flaggedTenants} temuan</Badge>
                                                    ) : session.status === 'completed' && totalTenants > 0 ? (
                                                        <Badge color="green" size="sm">Nihil</Badge>
                                                    ) : null}
                                                </div>
                                            </td>
                                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right align-middle">
                                                <span className="inline-flex items-center gap-1.5">
                                                    <Badge color={session.status === 'completed' ? 'green' : 'blue'} size="sm" dot>
                                                        {session.status === 'completed' ? 'Selesai' : 'Berlangsung'}
                                                    </Badge>
                                                    <IconArrowRight
                                                        className="h-3.5 w-3.5 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-[#1B365D]"
                                                        aria-hidden="true"
                                                    />
                                                </span>
                                            </td>
                                        </tr>
                                    );
                                })}
                                {sessions.data.length === 0 && (
                                    <tr>
                                        <td colSpan={columns.length} className="px-5 py-8">
                                            <EmptyState
                                                variant="empty"
                                                size="md"
                                                title="Belum Ada Riwayat Sesi Sidak"
                                                description="Mulai sesi inspeksi lapangan pertama Anda untuk merekam data sidak tenant."
                                                action={
                                                    canManage && (
                                                        <Link href="/inspection-sessions/create">
                                                            <Button className="min-h-11 justify-center !py-2.5">Tambah Sesi</Button>
                                                        </Link>
                                                    )
                                                }
                                            />
                                        </td>
                                    </tr>
                                )}
                            </DataTable>
                        </div>

                        <div className="space-y-2.5 sm:hidden">
                            {sessions.data.map((session) => {
                                const inspections = session.inspections ?? [];
                                const totalTenants = inspections.length;
                                const completedTenants = inspections.filter((i) => i.status === 'completed').length;
                                const flaggedTenants = inspections.filter((i) => i.is_flagged).length;

                                return (
                                    <Link
                                        key={session.id}
                                        href={`/inspection-sessions/${session.id}`}
                                        className="block rounded-lg surface-card card-interactive p-3.5 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D]"
                                    >
                                        <div className="flex items-start justify-between gap-3">
                                            <div className="min-w-0">
                                                <p className="font-mono text-[13px] font-semibold text-slate-900">
                                                    {formatDateTimeShortID(session.started_at)}
                                                </p>
                                                <p className="mt-0.5 text-xs text-slate-500">
                                                    Selesai: {session.ended_at ? formatDateTimeShortID(session.ended_at) : '—'} · {formatDurationID(session.started_at, session.ended_at)}
                                                </p>
                                                <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                                                    <span className="truncate">Dibuka: {session.creator_name ?? session.pic_name ?? '—'}</span>
                                                    <span className="truncate">{session.branch?.name ?? '—'}</span>
                                                    <span className="font-mono tabular-nums">{completedTenants}/{totalTenants} tenant</span>
                                                    {flaggedTenants > 0 && (
                                                        <span className="font-semibold text-rose-700">{flaggedTenants} temuan</span>
                                                    )}
                                                </div>
                                            </div>
                                            <Badge color={session.status === 'completed' ? 'green' : 'blue'} size="sm" dot>
                                                {session.status === 'completed' ? 'Selesai' : 'Berlangsung'}
                                            </Badge>
                                        </div>
                                    </Link>
                                );
                            })}
                            {sessions.data.length === 0 && (
                                <div className="p-4">
                                    <EmptyState
                                        variant="empty"
                                        size="sm"
                                        title="Belum Ada Riwayat Sesi"
                                        description="Mulai sesi pertama untuk inspeksi lapangan."
                                        action={
                                            canManage && (
                                                <Link href="/inspection-sessions/create">
                                                    <Button className="min-h-11 w-full justify-center !py-2.5">Tambah Sesi</Button>
                                                </Link>
                                            )
                                        }
                                    />
                                </div>
                            )}
                            {sessions.last_page > 1 && (
                                <div className="border-t border-[#ECECEF] bg-white">
                                    <Pagination meta={sessions} links={sessions.links} />
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {isCapa && findings && (
                    <div className="overflow-hidden rounded-lg surface-card">
                        <div role="group" aria-label="Filter status temuan CAPA" className="flex flex-wrap items-center gap-x-1 border-b border-[#ECECEF] bg-white px-3">
                            {capaKpis.map((k) => {
                                const active = (filters.status ?? '') === k.key;
                                return (
                                    <button
                                        key={k.key || 'all'}
                                        type="button"
                                        onClick={() => updateCapaFilter('status', active && k.key !== '' ? '' : k.key)}
                                        aria-pressed={active}
                                        className={`relative -mb-px inline-flex items-center gap-2 border-b-2 px-3 py-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${
                                            active
                                                ? k.alert
                                                    ? 'border-[#D64545] font-semibold text-[#D64545]'
                                                    : 'border-[#1B365D] font-semibold text-[#1B365D]'
                                                : 'border-transparent font-medium text-slate-500 hover:text-slate-900'
                                        }`}
                                    >
                                        <span>{k.label}</span>
                                        <span className={`font-mono text-xs tabular-nums ${active ? (k.alert ? 'font-semibold text-[#D64545]' : 'font-semibold text-[#1B365D]') : k.alert && k.value > 0 ? 'font-semibold text-[#D64545]' : 'text-slate-400'}`}>
                                            {k.value}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="border-b border-[#ECECEF] bg-white px-4 py-3">
                            <div className="flex flex-col gap-2 sm:flex-row">
                                <div className="min-w-0 flex-1">
                                    <TextInput
                                        leadingIcon={<IconSearch className="w-4 h-4" />}
                                        clearable
                                        onClear={() => setCapaSearch('')}
                                        placeholder="Cari tenant, bagian, atau item temuan..."
                                        value={capaSearch}
                                        onChange={(e) => setCapaSearch(e.target.value)}
                                        aria-label="Cari temuan"
                                    />
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <SelectInput
                                        value={filters.status ?? ''}
                                        onChange={(e) => updateCapaFilter('status', e.target.value)}
                                        className="sm:w-48"
                                        aria-label="Filter status"
                                    >
                                        <option value="">Semua Status</option>
                                        <option value="open">Perlu Perbaikan</option>
                                        <option value="submitted">Menunggu Verifikasi</option>
                                        <option value="overdue">Terlambat</option>
                                        <option value="rejected">Ditolak</option>
                                        <option value="verified">Terverifikasi</option>
                                    </SelectInput>
                                    <SelectInput
                                        value={filters.severity ?? ''}
                                        onChange={(e) => updateCapaFilter('severity', e.target.value)}
                                        className="sm:w-44"
                                        aria-label="Filter keparahan"
                                    >
                                        <option value="">Semua Keparahan</option>
                                        <option value="minor">Ringan (Minor)</option>
                                        <option value="major">Sedang (Major)</option>
                                        <option value="critical">Kritis (Critical)</option>
                                    </SelectInput>
                                    {hasCapaFilter && <FilterReset onClick={resetCapaFilters} />}
                                </div>
                            </div>
                        </div>

                        <CapaFindingsPanel
                            findings={findings.data ?? []}
                            canManage={can('sidak.manage')}
                            canAnswer={can('sidak.answer')}
                            showTenant
                            emptyTitle={hasCapaFilter ? 'Tidak ada temuan cocok' : 'Belum ada temuan CAPA'}
                            emptyDescription={hasCapaFilter ? 'Coba ubah kata kunci atau reset filter.' : 'Temuan akan tercatat otomatis saat inspeksi sidak diselesaikan.'}
                        />
                        <div className="border-t border-[#ECECEF] bg-white">
                            <Pagination meta={findings} links={findings.links} />
                        </div>
                    </div>
                )}
            </div>
        </>
    );
}

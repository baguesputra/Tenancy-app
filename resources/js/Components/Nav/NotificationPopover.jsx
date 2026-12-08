import { Link, router, usePage } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';
import {
    IconArrowRight,
    IconCheck,
    IconClipboardCheck,
    IconContract,
    IconDocument,
    IconHandshake,
} from '@/Components/Icons';

function BellSvg({ className = 'w-5 h-5' }) {
    return (
        <svg className={className} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.8} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M15 17h5l-1.4-1.4A2 2 0 0118 14.2V11a6 6 0 10-12 0v3.2c0 .53-.21 1.04-.6 1.4L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9" />
        </svg>
    );
}

function resolveNotificationDomain(n) {
    const url = String(n?.url ?? '').toLowerCase();
    const icon = String(n?.icon ?? '').toLowerCase();

    if (url.includes('/permit-requests') || icon.includes('permit')) {
        return {
            label: 'Surat Izin',
            Icon: IconDocument,
            iconCls: 'bg-sky-50 text-sky-700 border-sky-200/80',
            pillCls: 'text-sky-700 bg-sky-50',
        };
    }
    if (url.includes('/loos') || url.includes('/fitout') || icon.includes('loo')) {
        return {
            label: 'LOO',
            Icon: IconHandshake,
            iconCls: 'bg-violet-50 text-violet-700 border-violet-200/80',
            pillCls: 'text-violet-700 bg-violet-50',
        };
    }
    if (url.includes('/inspection') || icon.includes('sidak') || icon.includes('clipboard')) {
        return {
            label: 'Sidak',
            Icon: IconClipboardCheck,
            iconCls: 'bg-orange-50 text-orange-700 border-orange-200/80',
            pillCls: 'text-orange-700 bg-orange-50',
        };
    }
    if (url.includes('/tenancies') || icon.includes('contract')) {
        return {
            label: 'Kontrak',
            Icon: IconContract,
            iconCls: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
            pillCls: 'text-indigo-700 bg-indigo-50',
        };
    }
    return {
        label: 'Sistem',
        Icon: BellSvg,
        iconCls: 'bg-[#1B365D]/[0.08] text-[#1B365D] border-[#1B365D]/15',
        pillCls: 'text-[#1B365D] bg-[#1B365D]/[0.08]',
    };
}

function formatFullTimestamp(iso) {
    if (!iso) return undefined;
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return undefined;
    return d.toLocaleString('id-ID', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
}

/**
 * Popover pusat notifikasi di Topbar dengan tab Belum dibaca / Semua,
 * ikon domain berwarna, tandai dibaca satuan tanpa pindah halaman, dan tandai semua dibaca.
 */
export default function NotificationPopover({
    open,
    onToggle,
    onClose,
    buttonRef,
    containerRef,
}) {
    const { notifications = [], unreadNotificationsCount = 0 } = usePage().props;
    const [tab, setTab] = useState('unread');
    const [markingAll, setMarkingAll] = useState(false);
    const [markingId, setMarkingId] = useState(null);

    // Saat dibuka, pilih otomatis tab Belum dibaca bila ada unread; jika tidak, langsung tampilkan riwayat Semua.
    useEffect(() => {
        if (open) {
            setTab(unreadNotificationsCount > 0 ? 'unread' : 'all');
        }
    }, [open, unreadNotificationsCount > 0]);

    const unreadItems = useMemo(
        () => notifications.filter((n) => !n.read_at),
        [notifications]
    );
    const visibleItems = tab === 'unread' ? unreadItems : notifications;

    const handleOpenItem = (n) => {
        onClose();
        if (!n.read_at) {
            router.post(`/notifications/${n.id}/read`, {}, {
                preserveScroll: true,
                onFinish: () => {
                    if (n.url) {
                        router.visit(n.url);
                    } else {
                        router.reload({ only: ['notifications', 'unreadNotificationsCount'] });
                    }
                },
            });
            return;
        }
        if (n.url) {
            router.visit(n.url);
        }
    };

    const handleMarkReadOnly = (e, n) => {
        e.stopPropagation();
        if (markingId === n.id) return;
        setMarkingId(n.id);
        router.post(`/notifications/${n.id}/read`, {}, {
            preserveScroll: true,
            preserveState: true,
            only: ['notifications', 'unreadNotificationsCount'],
            onFinish: () => setMarkingId(null),
        });
    };

    const handleMarkAllRead = () => {
        if (markingAll || unreadNotificationsCount === 0) return;
        setMarkingAll(true);
        router.post('/notifications/read-all', {}, {
            preserveScroll: true,
            preserveState: true,
            only: ['notifications', 'unreadNotificationsCount'],
            onFinish: () => setMarkingAll(false),
        });
    };

    return (
        <div className="relative" ref={containerRef}>
            <button
                ref={buttonRef}
                type="button"
                onClick={onToggle}
                className={`relative h-9 w-9 flex items-center justify-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                    open
                        ? 'bg-[#1B365D]/10 text-[#1B365D]'
                        : 'text-slate-500 hover:bg-slate-100 hover:text-slate-900'
                }`}
                aria-label={`Notifikasi${unreadNotificationsCount > 0 ? `, ${unreadNotificationsCount} belum dibaca` : ''}`}
                aria-expanded={open}
                aria-haspopup="dialog"
            >
                <BellSvg className="w-5 h-5" />
                {unreadNotificationsCount > 0 && (
                    <span className="absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 bg-[#DC3A2B] text-white text-[10px] font-mono font-bold rounded-full flex items-center justify-center ring-2 ring-white shadow-xs">
                        {unreadNotificationsCount > 9 ? '9+' : unreadNotificationsCount}
                    </span>
                )}
            </button>

            {open && (
                <div
                    role="dialog"
                    aria-label="Pusat notifikasi"
                    className="absolute right-0 mt-2.5 w-[400px] max-w-[calc(100vw-1.5rem)] rounded-2xl border border-slate-200/90 bg-white shadow-[0_18px_44px_-12px_rgba(15,23,42,0.22),0_4px_14px_-4px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/5 z-30 overflow-hidden animate-[fadeIn_140ms_ease-out]"
                >
                    {/* Header Strip */}
                    <div className="bg-[#F8FAFC] border-b border-slate-200 px-4 pt-3.5 pb-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                                <h2 className="text-sm font-bold text-slate-900">Notifikasi</h2>
                                {unreadNotificationsCount > 0 && (
                                    <span className="inline-flex items-center gap-1 rounded-full bg-[#DC3A2B]/10 px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-[#DC3A2B]">
                                        <span className="h-1.5 w-1.5 rounded-full bg-[#DC3A2B]" aria-hidden="true" />
                                        {unreadNotificationsCount} baru
                                    </span>
                                )}
                            </div>

                            {unreadNotificationsCount > 0 && (
                                <button
                                    type="button"
                                    disabled={markingAll}
                                    onClick={handleMarkAllRead}
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-semibold text-[#1B365D] hover:bg-[#1B365D]/[0.08] transition-colors disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                >
                                    <IconCheck className="h-3.5 w-3.5" strokeWidth={2.2} aria-hidden="true" />
                                    <span>{markingAll ? 'Menyimpan…' : 'Tandai semua dibaca'}</span>
                                </button>
                            )}
                        </div>

                        {/* Segmented Tabs */}
                        <div
                            className="mt-2.5 grid grid-cols-2 gap-1 rounded-lg border border-[#E4E4E7] bg-[#F4F4F5] p-0.5"
                            role="tablist"
                            aria-label="Filter notifikasi"
                        >
                            {[
                                { key: 'unread', label: 'Belum dibaca', count: unreadNotificationsCount },
                                { key: 'all', label: 'Semua', count: notifications.length },
                            ].map((t) => {
                                const selected = tab === t.key;
                                return (
                                    <button
                                        key={t.key}
                                        type="button"
                                        role="tab"
                                        aria-selected={selected}
                                        onClick={() => setTab(t.key)}
                                        className={`inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1 text-xs transition-all focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                            selected
                                                ? 'bg-white text-[#11284B] font-semibold shadow-2xs'
                                                : 'text-slate-500 font-medium hover:text-slate-800'
                                        }`}
                                    >
                                        <span>{t.label}</span>
                                        <span
                                            className={`rounded-full px-1.5 py-px font-mono text-[10px] tabular-nums leading-tight ${
                                                selected
                                                    ? 'bg-[#1B365D]/10 text-[#1B365D]'
                                                    : 'border border-[#E4E4E7] bg-white text-slate-600'
                                            }`}
                                        >
                                            {t.count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    </div>

                    {/* Daftar Notifikasi */}
                    <div className="max-h-[390px] overflow-y-auto popover-scrollbar">
                        {visibleItems.length === 0 ? (
                            <div className="px-6 py-10 text-center">
                                {tab === 'unread' ? (
                                    <>
                                        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600 border border-emerald-200/80">
                                            <IconCheck className="h-5 w-5" strokeWidth={2.2} aria-hidden="true" />
                                        </span>
                                        <p className="mt-3 text-sm font-semibold text-slate-800">
                                            Semua notifikasi sudah terbaca
                                        </p>
                                        <p className="mt-1 text-xs text-slate-500">
                                            Tidak ada pembaruan baru yang menunggu perhatian Anda saat ini.
                                        </p>
                                        {notifications.length > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => setTab('all')}
                                                className="mt-3 inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#1B365D] shadow-2xs hover:bg-slate-50 transition-colors"
                                            >
                                                <span>Lihat riwayat ({notifications.length})</span>
                                            </button>
                                        )}
                                    </>
                                ) : (
                                    <>
                                        <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white text-slate-400">
                                            <BellSvg className="h-5 w-5" />
                                        </span>
                                        <p className="mt-3 text-sm font-semibold text-slate-800">
                                            Belum ada notifikasi
                                        </p>
                                        <p className="mt-1 text-xs text-slate-500">
                                            Notifikasi persetujuan izin, LOO, dan aktivitas operasional akan muncul di sini.
                                        </p>
                                    </>
                                )}
                            </div>
                        ) : (
                            <ul className="divide-y divide-slate-100">
                                {visibleItems.map((n) => {
                                    const isUnread = !n.read_at;
                                    const domain = resolveNotificationDomain(n);
                                    const DomainIcon = domain.Icon;
                                    const fullTime = formatFullTimestamp(n.created_at_iso);

                                    return (
                                        <li key={n.id} className="group relative">
                                            <div
                                                role="button"
                                                tabIndex={0}
                                                onClick={() => handleOpenItem(n)}
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter' || e.key === ' ') {
                                                        e.preventDefault();
                                                        handleOpenItem(n);
                                                    }
                                                }}
                                                className={`flex items-start gap-3 px-4 py-3 text-left row-interactive focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1B365D] ${
                                                    isUnread ? 'bg-[#1B365D]/[0.028]' : 'bg-white'
                                                }`}
                                            >
                                                <span
                                                    className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                                                        isUnread
                                                            ? domain.iconCls
                                                            : 'bg-white text-slate-400 border-[#E4E4E7]'
                                                    }`}
                                                    aria-hidden="true"
                                                >
                                                    <DomainIcon className="h-4 w-4" />
                                                </span>

                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span
                                                            className={`inline-flex items-center rounded px-1.5 py-px text-[10px] font-semibold ${
                                                                isUnread ? domain.pillCls : 'border border-[#E4E4E7] bg-white text-slate-500'
                                                            }`}
                                                        >
                                                            {domain.label}
                                                        </span>
                                                        <div className="flex items-center gap-1.5 shrink-0">
                                                            <time
                                                                dateTime={n.created_at_iso}
                                                                title={fullTime}
                                                                className="text-[11px] font-medium text-slate-400"
                                                            >
                                                                {n.created_at}
                                                            </time>
                                                            {isUnread && (
                                                                <span
                                                                    className="h-2 w-2 rounded-full bg-[#DC3A2B] shrink-0"
                                                                    aria-label="Belum dibaca"
                                                                />
                                                            )}
                                                        </div>
                                                    </div>

                                                    <p
                                                        className={`mt-1 text-[13px] leading-snug line-clamp-2 ${
                                                            isUnread
                                                                ? 'font-semibold text-slate-900 group-hover:text-[#1B365D]'
                                                                : 'font-medium text-slate-600'
                                                        }`}
                                                    >
                                                        {n.title}
                                                    </p>
                                                    {n.message && (
                                                        <p className="mt-0.5 text-xs text-slate-500 leading-relaxed line-clamp-2">
                                                            {n.message}
                                                        </p>
                                                    )}
                                                </div>

                                                {isUnread && (
                                                    <button
                                                        type="button"
                                                        disabled={markingId === n.id}
                                                        onClick={(e) => handleMarkReadOnly(e, n)}
                                                        title="Tandai sudah dibaca"
                                                        aria-label={`Tandai "${n.title}" sudah dibaca`}
                                                        className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-transparent text-slate-400 opacity-0 group-hover:opacity-100 focus:opacity-100 max-sm:opacity-100 hover:border-slate-200 hover:bg-white hover:text-[#1B365D] transition-all focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                                    >
                                                        <IconCheck className="h-3.5 w-3.5" strokeWidth={2.2} />
                                                    </button>
                                                )}
                                            </div>
                                        </li>
                                    );
                                })}
                            </ul>
                        )}
                    </div>

                    {/* Footer Strip */}
                    <div className="flex items-center justify-between gap-2 border-t border-slate-200 bg-[#F8FAFC] px-4 py-2 text-[11px] text-slate-500">
                        <span className="font-mono tabular-nums">
                            {notifications.length > 0
                                ? `${notifications.length} notifikasi terbaru`
                                : 'Riwayat kosong'}
                        </span>
                        <Link
                            href="/dashboard"
                            onClick={onClose}
                            className="inline-flex items-center gap-1 font-semibold text-[#1B365D] hover:underline focus-visible:outline-2 focus-visible:outline-[#1B365D] rounded"
                        >
                            <span>Pusat Kendali</span>
                            <IconArrowRight className="h-3 w-3" aria-hidden="true" />
                        </Link>
                    </div>
                </div>
            )}
        </div>
    );
}

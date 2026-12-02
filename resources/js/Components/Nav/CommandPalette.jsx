import { router } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    NAV_SECTIONS,
    QUICK_ACTIONS,
    SETTINGS_SECTION,
    getItemBadge,
} from './navConfig';
import {
    IconArrowRight,
    IconDocument,
    IconDoor,
    IconHandshake,
    IconSearch,
    IconStorefront,
    IconX,
} from '@/Components/Icons';

const EMPTY_REMOTE = { tenants: [], units: [], loos: [], permits: [] };

const DOMAIN_STYLE = {
    tenants: {
        iconBox: 'bg-indigo-50 text-indigo-700 border-indigo-200/80',
        activeIconBox: 'bg-indigo-600 text-white border-indigo-600 shadow-xs',
        mono: false,
    },
    units: {
        iconBox: 'bg-teal-50 text-teal-700 border-teal-200/80',
        activeIconBox: 'bg-teal-600 text-white border-teal-600 shadow-xs',
        mono: true,
    },
    loos: {
        iconBox: 'bg-violet-50 text-violet-700 border-violet-200/80',
        activeIconBox: 'bg-violet-600 text-white border-violet-600 shadow-xs',
        mono: true,
    },
    permits: {
        iconBox: 'bg-sky-50 text-sky-700 border-sky-200/80',
        activeIconBox: 'bg-sky-600 text-white border-sky-600 shadow-xs',
        mono: true,
    },
    actions: {
        iconBox: 'bg-[#1B365D]/[0.08] text-[#1B365D] border-[#1B365D]/15',
        activeIconBox: 'bg-[#1B365D] text-white border-[#1B365D] shadow-xs',
        mono: false,
    },
    nav: {
        iconBox: 'bg-slate-100/90 text-slate-600 border-slate-200/80',
        activeIconBox: 'bg-[#1B365D] text-white border-[#1B365D] shadow-xs',
        mono: false,
    },
};

const STATUS_META_MAP = {
    aktif: { label: 'Aktif', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
    nonaktif: { label: 'Nonaktif', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
    approved: { label: 'Disetujui', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
    completed: { label: 'Selesai', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
    pending: { label: 'Antre', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
    draft: { label: 'Draft', cls: 'bg-slate-100 text-slate-700 ring-slate-200' },
    in_progress: { label: 'Berjalan', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
    'pengisian divisi': { label: 'Pengisian Divisi', cls: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
    'pengukuran ulang': { label: 'Ukur Ulang', cls: 'bg-indigo-50 text-indigo-700 ring-indigo-200' },
    'penyesuaian harga': { label: 'Penyesuaian Harga', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
    'sebelum fitout': { label: 'Pra-Fitout', cls: 'bg-amber-50 text-amber-800 ring-amber-200' },
    'setelah fitout': { label: 'Pasca-Fitout', cls: 'bg-teal-50 text-teal-700 ring-teal-200' },
    rejected: { label: 'Ditolak', cls: 'bg-rose-50 text-rose-700 ring-rose-200' },
    cancelled: { label: 'Dibatalkan', cls: 'bg-slate-100 text-slate-600 ring-slate-200' },
    sewa: { label: 'Sewa', cls: 'bg-teal-50 text-teal-700 ring-teal-200' },
    internal: { label: 'Internal', cls: 'bg-sky-50 text-sky-700 ring-sky-200' },
    umum: { label: 'Fasilitas', cls: 'bg-violet-50 text-violet-700 ring-violet-200' },
};

function resolveMetaBadge(meta, tone = null) {
    if (!meta) return null;
    if (tone === 'urgent') {
        return { label: meta, cls: 'bg-rose-50 text-rose-700 ring-rose-200', dot: 'bg-rose-500' };
    }
    if (tone === 'live') {
        return { label: meta, cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500 animate-pulse' };
    }
    if (tone === 'neutral') {
        return { label: meta, cls: 'bg-[#1B365D]/[0.08] text-[#1B365D] ring-[#1B365D]/15', dot: null };
    }
    const key = String(meta).trim().toLowerCase();
    const mapped = STATUS_META_MAP[key];
    if (mapped) return { ...mapped, dot: null };
    return { label: meta, cls: 'bg-slate-100 text-slate-600 ring-slate-200', dot: null };
}

function escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function HighlightText({ text, query }) {
    if (!text) return null;
    const needle = query.trim();
    if (!needle) return text;

    const regex = new RegExp(`(${escapeRegExp(needle)})`, 'ig');
    const parts = String(text).split(regex);
    if (parts.length === 1) return text;

    return parts.map((part, idx) => (
        part.toLowerCase() === needle.toLowerCase() ? (
            <mark
                key={idx}
                className="rounded-[3px] bg-[#1B365D]/15 px-0.5 text-[#11284B] font-semibold"
            >
                {part}
            </mark>
        ) : (
            <span key={idx}>{part}</span>
        )
    ));
}

/**
 * Command Palette korporat (Ctrl+K / Cmd+K) untuk lompat cepat antar modul,
 * aksi operasional, serta pencarian live Tenant, Unit, LOO, dan Surat Izin.
 */
export default function CommandPalette({
    open,
    onClose,
    can,
    canScan = false,
    navBadges = {},
    onOpenScan,
}) {
    const [query, setQuery] = useState('');
    const [scope, setScope] = useState('all');
    const [activeIndex, setActiveIndex] = useState(0);
    const [remote, setRemote] = useState(EMPTY_REMOTE);
    const [loading, setLoading] = useState(false);

    const inputRef = useRef(null);
    const listRef = useRef(null);
    const prevFocusRef = useRef(null);

    const scopeTabs = useMemo(() => {
        const tabs = [{ key: 'all', label: 'Semua' }];
        if (can('tenants.view')) tabs.push({ key: 'tenants', label: 'Tenant' });
        if (can('units.view')) tabs.push({ key: 'units', label: 'Unit' });
        if (can('loos.view')) tabs.push({ key: 'loos', label: 'LOO' });
        if (can('permits.view')) tabs.push({ key: 'permits', label: 'Surat Izin' });
        tabs.push({ key: 'menu', label: 'Menu' });
        return tabs;
    }, [can]);

    const navCatalog = useMemo(() => {
        const list = [];
        for (const section of [...NAV_SECTIONS, SETTINGS_SECTION]) {
            for (const item of section.items) {
                const allowed = item.anyPermission
                    ? item.anyPermission.some((p) => can(p))
                    : !item.permission || can(item.permission);
                if (!allowed) continue;

                const badge = getItemBadge(item, navBadges);
                list.push({
                    uid: `nav-${item.href}`,
                    domain: 'nav',
                    label: item.label,
                    subtitle: section.label,
                    meta: badge?.count > 0 ? `${badge.count}` : undefined,
                    metaTone: badge?.tone ?? null,
                    href: item.href,
                    icon: item.icon,
                    keywords: [section.label, item.href, ...(item.keywords ?? [])],
                });
            }
        }
        return list;
    }, [can, navBadges]);

    const actionCatalog = useMemo(() => {
        return QUICK_ACTIONS.filter((action) => {
            if (action.requiresScan) return canScan;
            if (action.permission) return can(action.permission);
            return true;
        }).map((action) => ({
            uid: `act-${action.id}`,
            domain: 'actions',
            label: action.label,
            subtitle: action.subtitle,
            href: action.href,
            action: action.action,
            icon: action.icon,
            keywords: action.keywords ?? [],
        }));
    }, [can, canScan]);

    // Kelola fokus & scroll body saat palette dibuka/ditutup
    useEffect(() => {
        if (!open) return;
        prevFocusRef.current = document.activeElement;
        setQuery('');
        setScope('all');
        setRemote(EMPTY_REMOTE);
        setLoading(false);
        setActiveIndex(0);

        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const timer = setTimeout(() => inputRef.current?.focus(), 10);

        return () => {
            clearTimeout(timer);
            document.body.style.overflow = prevOverflow;
            const previous = prevFocusRef.current;
            prevFocusRef.current = null;
            if (previous && document.contains(previous)) {
                previous.focus?.();
            }
        };
    }, [open]);

    // Fetch live search ter-debounce saat panjang query >= 2 karakter
    useEffect(() => {
        if (!open) return;
        const trimmed = query.trim();
        if (trimmed.length < 2) {
            setRemote(EMPTY_REMOTE);
            setLoading(false);
            return;
        }

        const controller = new AbortController();
        setLoading(true);

        const timer = setTimeout(async () => {
            try {
                const res = await fetch(`/quick-search?q=${encodeURIComponent(trimmed)}`, {
                    signal: controller.signal,
                    headers: {
                        Accept: 'application/json',
                        'X-Requested-With': 'XMLHttpRequest',
                    },
                });
                if (!res.ok) throw new Error('Search failed');
                const json = await res.json();
                setRemote({
                    tenants: json.tenants ?? [],
                    units: json.units ?? [],
                    loos: json.loos ?? [],
                    permits: json.permits ?? [],
                });
            } catch (err) {
                if (err?.name !== 'AbortError') {
                    setRemote(EMPTY_REMOTE);
                }
            } finally {
                if (!controller.signal.aborted) {
                    setLoading(false);
                }
            }
        }, 200);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [open, query]);

    const trimmedQuery = query.trim();
    const isSearchingLive = trimmedQuery.length >= 2;
    const isRemoteOnlyScope = ['tenants', 'units', 'loos', 'permits'].includes(scope);

    const sections = useMemo(() => {
        const needle = trimmedQuery.toLowerCase();
        const matchesLocal = (item) => {
            if (!needle) return true;
            const haystack = [item.label, item.subtitle, ...(item.keywords ?? [])]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return haystack.includes(needle);
        };

        const out = [];
        const include = (key) => scope === 'all' || scope === key;

        if (isSearchingLive) {
            if (include('tenants') && remote.tenants.length > 0) {
                out.push({
                    key: 'tenants',
                    title: 'Tenant',
                    count: remote.tenants.length,
                    layout: 'list',
                    items: remote.tenants.map((t) => ({
                        uid: `tenant-${t.id}`,
                        domain: 'tenants',
                        label: t.title,
                        subtitle: t.subtitle,
                        meta: t.meta,
                        href: t.href,
                        icon: <IconStorefront className="h-4 w-4" />,
                    })),
                });
            }
            if (include('units') && remote.units.length > 0) {
                out.push({
                    key: 'units',
                    title: 'Unit',
                    count: remote.units.length,
                    layout: 'list',
                    items: remote.units.map((u) => ({
                        uid: `unit-${u.id}`,
                        domain: 'units',
                        label: u.title,
                        subtitle: u.subtitle,
                        meta: u.meta,
                        href: u.href,
                        icon: <IconDoor className="h-4 w-4" />,
                    })),
                });
            }
            if (include('loos') && remote.loos.length > 0) {
                out.push({
                    key: 'loos',
                    title: 'LOO',
                    count: remote.loos.length,
                    layout: 'list',
                    items: remote.loos.map((l) => ({
                        uid: `loo-${l.id}`,
                        domain: 'loos',
                        label: l.title,
                        subtitle: l.subtitle,
                        meta: l.meta,
                        href: l.href,
                        icon: <IconHandshake className="h-4 w-4" />,
                    })),
                });
            }
            if (include('permits') && remote.permits.length > 0) {
                out.push({
                    key: 'permits',
                    title: 'Surat Izin',
                    count: remote.permits.length,
                    layout: 'list',
                    items: remote.permits.map((p) => ({
                        uid: `permit-${p.id}`,
                        domain: 'permits',
                        label: p.title,
                        subtitle: p.subtitle,
                        meta: p.meta,
                        href: p.href,
                        icon: <IconDocument className="h-4 w-4" />,
                    })),
                });
            }
        }

        if (scope === 'all' || scope === 'menu') {
            const matchedActions = actionCatalog.filter(matchesLocal);
            const matchedNav = navCatalog.filter(matchesLocal);

            if (matchedActions.length > 0) {
                out.push({
                    key: 'actions',
                    title: 'Aksi Cepat',
                    count: matchedActions.length,
                    layout: !needle && scope === 'all' ? 'grid' : 'list',
                    items: needle || scope === 'menu' ? matchedActions : matchedActions.slice(0, 4),
                });
            }
            if (matchedNav.length > 0) {
                out.push({
                    key: 'nav',
                    title: 'Navigasi',
                    count: matchedNav.length,
                    layout: 'list',
                    items: needle || scope === 'menu' ? matchedNav : matchedNav.slice(0, 8),
                });
            }
        }

        return out;
    }, [trimmedQuery, isSearchingLive, scope, actionCatalog, navCatalog, remote]);

    const flatItems = useMemo(() => sections.flatMap((s) => s.items), [sections]);

    const scopeCounts = useMemo(() => {
        if (!isSearchingLive) return {};
        return {
            tenants: remote.tenants.length,
            units: remote.units.length,
            loos: remote.loos.length,
            permits: remote.permits.length,
        };
    }, [isSearchingLive, remote]);

    useEffect(() => {
        setActiveIndex(0);
    }, [query, scope, open]);

    useEffect(() => {
        if (activeIndex >= flatItems.length && flatItems.length > 0) {
            setActiveIndex(flatItems.length - 1);
        }
    }, [flatItems.length, activeIndex]);

    useEffect(() => {
        if (!open) return;
        const activeEl = listRef.current?.querySelector(`[data-idx="${activeIndex}"]`);
        activeEl?.scrollIntoView({ block: 'nearest' });
    }, [activeIndex, open]);

    const selectItem = (item) => {
        if (!item) return;
        onClose();
        if (item.action === 'scan') {
            onOpenScan?.();
            return;
        }
        if (item.href) {
            router.visit(item.href);
        }
    };

    const handleKeyDown = (e) => {
        if (e.key === 'Escape') {
            e.preventDefault();
            onClose();
            return;
        }
        if (e.key === 'Tab') {
            e.preventDefault();
            const currentIdx = scopeTabs.findIndex((t) => t.key === scope);
            const delta = e.shiftKey ? -1 : 1;
            const nextTab = scopeTabs[(currentIdx + delta + scopeTabs.length) % scopeTabs.length];
            if (nextTab) setScope(nextTab.key);
            inputRef.current?.focus();
            return;
        }
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            if (flatItems.length > 0) {
                setActiveIndex((prev) => (prev + 1) % flatItems.length);
            }
            return;
        }
        if (e.key === 'ArrowUp') {
            e.preventDefault();
            if (flatItems.length > 0) {
                setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
            }
            return;
        }
        if (e.key === 'Home' && flatItems.length > 0) {
            e.preventDefault();
            setActiveIndex(0);
            return;
        }
        if (e.key === 'End' && flatItems.length > 0) {
            e.preventDefault();
            setActiveIndex(flatItems.length - 1);
            return;
        }
        if (e.key === 'Enter' && flatItems[activeIndex]) {
            e.preventDefault();
            selectItem(flatItems[activeIndex]);
        }
    };

    if (!open) return null;

    let runningIndex = 0;
    const activeItem = flatItems[activeIndex];
    const showSkeleton = loading && flatItems.length === 0;

    return (
        <div
            className="fixed inset-0 z-50 flex items-start justify-center bg-[#0B172A]/50 backdrop-blur-[3px] px-4 pt-[9vh] sm:pt-[11vh] print:hidden"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Pencarian cepat"
                onKeyDown={handleKeyDown}
                className="w-full max-w-2xl overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-[0_24px_64px_-12px_rgba(11,23,42,0.38),0_4px_16px_-4px_rgba(11,23,42,0.14)] ring-1 ring-slate-900/5 animate-[scaleIn_140ms_ease-out]"
            >
                {/* Header Input Pencarian */}
                <div className="relative flex items-center gap-3 border-b border-slate-200/80 px-4 py-3.5">
                    <IconSearch
                        className={`h-5 w-5 shrink-0 transition-colors ${trimmedQuery ? 'text-[#1B365D]' : 'text-slate-400'}`}
                        strokeWidth={2}
                        aria-hidden="true"
                    />
                    <input
                        ref={inputRef}
                        type="text"
                        role="combobox"
                        aria-expanded="true"
                        aria-controls="command-palette-list"
                        aria-activedescendant={activeItem ? `cmd-opt-${activeItem.uid}` : undefined}
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder={
                            scope === 'tenants'
                                ? 'Cari nama tenant, badan hukum, atau PIC…'
                                : scope === 'units'
                                    ? 'Cari kode unit, lantai, atau blok…'
                                    : scope === 'loos'
                                        ? 'Cari nomor LOO atau nama tenant…'
                                        : scope === 'permits'
                                            ? 'Cari nomor izin, toko, kegiatan, atau plat…'
                                            : 'Cari menu, tenant, kode unit, nomor LOO, atau surat izin…'
                        }
                        className="flex-1 bg-transparent text-[15px] font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none"
                        aria-label="Kata kunci pencarian cepat"
                    />
                    {loading && (
                        <span
                            className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#1B365D]/20 border-t-[#1B365D]"
                            aria-label="Mencari"
                        />
                    )}
                    {query && (
                        <button
                            type="button"
                            onClick={() => {
                                setQuery('');
                                inputRef.current?.focus();
                            }}
                            aria-label="Hapus kata kunci"
                            className="flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                        >
                            <IconX className="h-4 w-4" />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10px] font-mono font-semibold text-slate-500 shadow-[0_1px_0_rgba(15,23,42,0.05)] hover:border-slate-300 hover:text-slate-800 transition-colors"
                    >
                        ESC
                    </button>

                    {loading && (
                        <span
                            aria-hidden="true"
                            className="pointer-events-none absolute inset-x-0 bottom-0 h-[2px] bg-gradient-to-r from-transparent via-[#1B365D] to-transparent animate-pulse"
                        />
                    )}
                </div>

                {/* Scope Filter Chips */}
                <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 bg-[#F8FAFC] px-3.5 py-2">
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar" role="tablist" aria-label="Filter kategori pencarian">
                        {scopeTabs.map((tab) => {
                            const selected = scope === tab.key;
                            const count = scopeCounts[tab.key];
                            return (
                                <button
                                    key={tab.key}
                                    type="button"
                                    role="tab"
                                    aria-selected={selected}
                                    onClick={() => {
                                        setScope(tab.key);
                                        inputRef.current?.focus();
                                    }}
                                    className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs transition-all ${
                                        selected
                                            ? 'bg-[#1B365D] text-white font-semibold shadow-2xs'
                                            : 'bg-white text-slate-600 font-medium border border-slate-200/90 hover:border-slate-300 hover:text-slate-900'
                                    }`}
                                >
                                    <span>{tab.label}</span>
                                    {typeof count === 'number' && count > 0 && (
                                        <span
                                            className={`rounded-full px-1.5 py-px font-mono text-[10px] font-semibold tabular-nums leading-tight ${
                                                selected
                                                    ? 'bg-white/20 text-white'
                                                    : 'bg-slate-100 text-slate-600'
                                            }`}
                                        >
                                            {count}
                                        </span>
                                    )}
                                </button>
                            );
                        })}
                    </div>
                    {trimmedQuery.length === 1 && (
                        <span className="hidden sm:inline shrink-0 text-[11px] font-medium text-slate-400">
                            +1 huruf untuk data live
                        </span>
                    )}
                </div>

                {/* Daftar Hasil */}
                <div
                    id="command-palette-list"
                    ref={listRef}
                    role="listbox"
                    className="max-h-[56vh] overflow-y-auto popover-scrollbar py-2.5"
                >
                    {showSkeleton ? (
                        <div className="space-y-2 px-4 py-3" aria-live="polite" aria-busy="true">
                            {[0, 1, 2].map((n) => (
                                <div key={n} className="flex items-center gap-3 rounded-xl px-2 py-2 animate-pulse">
                                    <span className="h-8 w-8 rounded-lg bg-slate-200/80 shrink-0" />
                                    <div className="flex-1 space-y-1.5">
                                        <span className="block h-3.5 w-44 rounded bg-slate-200/80" />
                                        <span className="block h-2.5 w-28 rounded bg-slate-100" />
                                    </div>
                                    <span className="h-5 w-14 rounded-md bg-slate-100 shrink-0" />
                                </div>
                            ))}
                        </div>
                    ) : flatItems.length === 0 ? (
                        <div className="px-6 py-11 text-center">
                            <span className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-slate-400">
                                <IconSearch className="h-5 w-5" aria-hidden="true" />
                            </span>
                            <p className="mt-3 text-sm font-semibold text-slate-800">
                                {isRemoteOnlyScope && !isSearchingLive
                                    ? `Ketik minimal 2 karakter untuk mencari ${scopeTabs.find((t) => t.key === scope)?.label}`
                                    : 'Tidak ada hasil yang cocok'}
                            </p>
                            <p className="mt-1 text-xs text-slate-500 max-w-sm mx-auto">
                                {isRemoteOnlyScope && !isSearchingLive
                                    ? 'Pencarian langsung mencakup seluruh data yang sesuai izin dan cabang akun Anda.'
                                    : 'Coba kata kunci lain seperti nama tenant, kode unit, nomor LOO, nomor izin, atau nama menu.'}
                            </p>
                            {(scope !== 'all' || trimmedQuery) && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setScope('all');
                                        setQuery('');
                                        inputRef.current?.focus();
                                    }}
                                    className="mt-3.5 inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#1B365D] shadow-2xs hover:bg-slate-50 transition-colors"
                                >
                                    Reset pencarian
                                </button>
                            )}
                        </div>
                    ) : (
                        sections.map((section) => (
                            <div key={section.key} className="mb-3 last:mb-0">
                                <div className="flex items-center justify-between px-4 pb-1.5 pt-1">
                                    <p className="text-[10.5px] font-bold uppercase tracking-[0.12em] text-slate-400">
                                        {section.title}
                                    </p>
                                    {isSearchingLive && section.count > 0 && (
                                        <span className="font-mono text-[10px] font-medium tabular-nums text-slate-400">
                                            {section.count} hasil
                                        </span>
                                    )}
                                </div>

                                {section.layout === 'grid' ? (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 px-3">
                                        {section.items.map((item) => {
                                            const idx = runningIndex++;
                                            const isSelected = idx === activeIndex;
                                            const ds = DOMAIN_STYLE[item.domain] ?? DOMAIN_STYLE.actions;

                                            return (
                                                <button
                                                    key={item.uid}
                                                    id={`cmd-opt-${item.uid}`}
                                                    role="option"
                                                    aria-selected={isSelected}
                                                    type="button"
                                                    data-idx={idx}
                                                    onMouseEnter={() => setActiveIndex(idx)}
                                                    onClick={() => selectItem(item)}
                                                    className={`group flex items-center gap-2.5 rounded-xl border px-3 py-2.5 text-left transition-all ${
                                                        isSelected
                                                            ? 'border-[#1B365D]/25 bg-[#1B365D]/[0.065] text-[#11284B] shadow-2xs'
                                                            : 'border-slate-200/80 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50/70'
                                                    }`}
                                                >
                                                    <span
                                                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                                                            isSelected ? ds.activeIconBox : ds.iconBox
                                                        }`}
                                                        aria-hidden="true"
                                                    >
                                                        {item.icon}
                                                    </span>
                                                    <span className="min-w-0 flex-1">
                                                        <span className="block truncate text-[13px] font-semibold">
                                                            {item.label}
                                                        </span>
                                                        {item.subtitle && (
                                                            <span className="block truncate text-[11px] text-slate-500">
                                                                {item.subtitle}
                                                            </span>
                                                        )}
                                                    </span>
                                                    <IconArrowRight
                                                        className={`h-3.5 w-3.5 shrink-0 transition-all ${
                                                            isSelected
                                                                ? 'text-[#1B365D] translate-x-0.5'
                                                                : 'text-slate-300 opacity-0 group-hover:opacity-100'
                                                        }`}
                                                        aria-hidden="true"
                                                    />
                                                </button>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="space-y-0.5 px-2.5">
                                        {section.items.map((item) => {
                                            const idx = runningIndex++;
                                            const isSelected = idx === activeIndex;
                                            const ds = DOMAIN_STYLE[item.domain] ?? DOMAIN_STYLE.nav;
                                            const metaBadge = resolveMetaBadge(item.meta, item.metaTone);

                                            return (
                                                <button
                                                    key={item.uid}
                                                    id={`cmd-opt-${item.uid}`}
                                                    role="option"
                                                    aria-selected={isSelected}
                                                    type="button"
                                                    data-idx={idx}
                                                    onMouseEnter={() => setActiveIndex(idx)}
                                                    onClick={() => selectItem(item)}
                                                    className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 text-left transition-all ${
                                                        isSelected
                                                            ? 'bg-[#1B365D]/[0.07] text-[#11284B] shadow-[inset_3px_0_0_0_#1B365D]'
                                                            : 'text-slate-700 hover:bg-slate-50'
                                                    }`}
                                                >
                                                    <span
                                                        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border transition-colors ${
                                                            isSelected ? ds.activeIconBox : ds.iconBox
                                                        }`}
                                                        aria-hidden="true"
                                                    >
                                                        {item.icon}
                                                    </span>
                                                    <span className="min-w-0 flex-1">
                                                        <span
                                                            className={`block truncate text-[13.5px] ${
                                                                isSelected ? 'font-semibold text-[#11284B]' : 'font-medium text-slate-900'
                                                            } ${ds.mono ? 'font-mono text-[13px]' : ''}`}
                                                        >
                                                            <HighlightText text={item.label} query={trimmedQuery} />
                                                        </span>
                                                        {item.subtitle && (
                                                            <span className="block truncate text-xs text-slate-500">
                                                                <HighlightText text={item.subtitle} query={trimmedQuery} />
                                                            </span>
                                                        )}
                                                    </span>
                                                    {metaBadge && (
                                                        <span
                                                            className={`inline-flex shrink-0 items-center gap-1.5 rounded-md px-2 py-0.5 text-[11px] font-semibold ring-1 ring-inset ${metaBadge.cls}`}
                                                        >
                                                            {metaBadge.dot && (
                                                                <span className={`h-1.5 w-1.5 rounded-full ${metaBadge.dot}`} aria-hidden="true" />
                                                            )}
                                                            <span className="tabular-nums">{metaBadge.label}</span>
                                                        </span>
                                                    )}
                                                    {isSelected && (
                                                        <span
                                                            aria-hidden="true"
                                                            className="hidden sm:inline-flex h-6 items-center rounded-md border border-[#1B365D]/20 bg-white px-1.5 font-mono text-[10px] font-semibold text-[#1B365D] shadow-2xs shrink-0"
                                                        >
                                                            ↵
                                                        </span>
                                                    )}
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        ))
                    )}
                </div>

                {/* Footer Legenda Shortcut */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-[#F8FAFC] px-4 py-2.5 text-[11px] text-slate-500">
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                        <span className="inline-flex items-center gap-1">
                            <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 shadow-[0_1px_0_rgba(15,23,42,0.05)]">↑↓</kbd>
                            <span>Pilih</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                            <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 shadow-[0_1px_0_rgba(15,23,42,0.05)]">↵</kbd>
                            <span>Buka</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                            <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 shadow-[0_1px_0_rgba(15,23,42,0.05)]">Tab</kbd>
                            <span>Filter</span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                            <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 shadow-[0_1px_0_rgba(15,23,42,0.05)]">Esc</kbd>
                            <span>Tutup</span>
                        </span>
                    </div>
                    <span className="hidden sm:inline-flex items-center gap-1.5 text-slate-400">
                        <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-600 shadow-[0_1px_0_rgba(15,23,42,0.05)]">Ctrl B</kbd>
                        <span>Ciutkan sidebar</span>
                    </span>
                </div>
            </div>
        </div>
    );
}

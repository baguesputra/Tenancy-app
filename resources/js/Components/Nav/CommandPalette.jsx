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
    IconClipboardCheck,
    IconDocument,
    IconDoor,
    IconHandshake,
    IconSearch,
    IconStorefront,
    IconX,
} from '@/Components/Icons';

const EMPTY_REMOTE = { tenants: [], units: [], loos: [], permits: [] };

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
    const [activeIndex, setActiveIndex] = useState(0);
    const [remote, setRemote] = useState(EMPTY_REMOTE);
    const [loading, setLoading] = useState(false);

    const inputRef = useRef(null);
    const listRef = useRef(null);
    const prevFocusRef = useRef(null);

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
                    group: 'Navigasi',
                    label: item.label,
                    subtitle: section.label,
                    meta: badge?.count > 0 ? `${badge.count}` : undefined,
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
            group: 'Aksi Cepat',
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
        }, 220);

        return () => {
            clearTimeout(timer);
            controller.abort();
        };
    }, [open, query]);

    const sections = useMemo(() => {
        const needle = query.trim().toLowerCase();
        const matchesLocal = (item) => {
            if (!needle) return true;
            const haystack = [item.label, item.subtitle, ...(item.keywords ?? [])]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return haystack.includes(needle);
        };

        const out = [];
        const matchedActions = actionCatalog.filter(matchesLocal);
        const matchedNav = navCatalog.filter(matchesLocal);

        if (needle.length >= 2) {
            if (remote.tenants.length > 0) {
                out.push({
                    title: 'Tenant',
                    items: remote.tenants.map((t) => ({
                        uid: `tenant-${t.id}`,
                        label: t.title,
                        subtitle: t.subtitle,
                        meta: t.meta,
                        href: t.href,
                        icon: <IconStorefront className="h-4 w-4" />,
                    })),
                });
            }
            if (remote.units.length > 0) {
                out.push({
                    title: 'Unit',
                    items: remote.units.map((u) => ({
                        uid: `unit-${u.id}`,
                        label: u.title,
                        subtitle: u.subtitle,
                        meta: u.meta,
                        href: u.href,
                        icon: <IconDoor className="h-4 w-4" />,
                    })),
                });
            }
            if (remote.loos.length > 0) {
                out.push({
                    title: 'LOO',
                    items: remote.loos.map((l) => ({
                        uid: `loo-${l.id}`,
                        label: l.title,
                        subtitle: l.subtitle,
                        meta: l.meta,
                        href: l.href,
                        icon: <IconHandshake className="h-4 w-4" />,
                    })),
                });
            }
            if (remote.permits.length > 0) {
                out.push({
                    title: 'Surat Izin',
                    items: remote.permits.map((p) => ({
                        uid: `permit-${p.id}`,
                        label: p.title,
                        subtitle: p.subtitle,
                        meta: p.meta,
                        href: p.href,
                        icon: <IconDocument className="h-4 w-4" />,
                    })),
                });
            }
        }

        if (matchedActions.length > 0) {
            out.push({
                title: 'Aksi Cepat',
                items: needle ? matchedActions : matchedActions.slice(0, 4),
            });
        }
        if (matchedNav.length > 0) {
            out.push({
                title: 'Navigasi',
                items: needle ? matchedNav : matchedNav.slice(0, 8),
            });
        }

        return out;
    }, [query, actionCatalog, navCatalog, remote]);

    const flatItems = useMemo(() => sections.flatMap((s) => s.items), [sections]);

    useEffect(() => {
        setActiveIndex(0);
    }, [query, open]);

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
        if (e.key === 'Enter' && flatItems[activeIndex]) {
            e.preventDefault();
            selectItem(flatItems[activeIndex]);
        }
    };

    if (!open) return null;

    let runningIndex = 0;

    return (
        <div
            className="fixed inset-0 z-50 flex items-start justify-center bg-[#0F1E36]/45 backdrop-blur-[2px] px-4 pt-[11vh] print:hidden"
            onMouseDown={(e) => {
                if (e.target === e.currentTarget) onClose();
            }}
        >
            <div
                role="dialog"
                aria-modal="true"
                aria-label="Pencarian cepat"
                onKeyDown={handleKeyDown}
                className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#E2E5EA] bg-white shadow-2xl animate-[scaleIn_140ms_ease-out]"
            >
                {/* Kotak input pencarian */}
                <div className="flex items-center gap-2.5 border-b border-[#E2E5EA] px-4 py-3">
                    <IconSearch className="h-5 w-5 shrink-0 text-[#0F1E36]/60" aria-hidden="true" />
                    <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                        placeholder="Cari menu, tenant, unit, nomor LOO, atau surat izin…"
                        className="flex-1 bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none"
                        aria-label="Kata kunci pencarian cepat"
                    />
                    {loading && (
                        <span
                            className="h-4 w-4 shrink-0 animate-spin rounded-full border-2 border-[#0F1E36]/20 border-t-[#0F1E36]"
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
                            className="flex h-7 w-7 items-center justify-center rounded-md text-gray-400 hover:bg-gray-100 hover:text-gray-700"
                        >
                            <IconX className="h-4 w-4" />
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={onClose}
                        className="rounded-md border border-[#E2E5EA] bg-slate-50 px-1.5 py-0.5 text-[10px] font-mono font-medium text-gray-500 hover:text-gray-800"
                    >
                        ESC
                    </button>
                </div>

                {/* Daftar hasil */}
                <div ref={listRef} className="max-h-[58vh] overflow-y-auto py-2">
                    {flatItems.length === 0 ? (
                        <div className="px-4 py-10 text-center">
                            <IconClipboardCheck className="mx-auto h-7 w-7 text-gray-300" aria-hidden="true" />
                            <p className="mt-2 text-sm font-medium text-gray-700">
                                {loading ? 'Mencari data…' : 'Tidak ada hasil yang cocok'}
                            </p>
                            <p className="mt-0.5 text-xs text-gray-400">
                                Coba ketik nama tenant, kode unit, nomor LOO, nomor izin, atau nama menu.
                            </p>
                        </div>
                    ) : (
                        sections.map((section) => (
                            <div key={section.title} className="mb-2 last:mb-0">
                                <p className="px-4 py-1.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-gray-400">
                                    {section.title}
                                </p>
                                <div className="px-2">
                                    {section.items.map((item) => {
                                        const idx = runningIndex++;
                                        const isSelected = idx === activeIndex;

                                        return (
                                            <button
                                                key={item.uid}
                                                type="button"
                                                data-idx={idx}
                                                onMouseEnter={() => setActiveIndex(idx)}
                                                onClick={() => selectItem(item)}
                                                className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors ${
                                                    isSelected
                                                        ? 'bg-[#0F1E36]/[0.07] text-[#0F1E36]'
                                                        : 'text-gray-700 hover:bg-slate-50'
                                                }`}
                                            >
                                                <span
                                                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${
                                                        isSelected
                                                            ? 'border-[#0F1E36]/15 bg-white text-[#0F1E36]'
                                                            : 'border-[#E2E5EA] bg-slate-50 text-gray-500'
                                                    }`}
                                                    aria-hidden="true"
                                                >
                                                    {item.icon}
                                                </span>
                                                <span className="min-w-0 flex-1">
                                                    <span className="block truncate text-sm font-medium">
                                                        {item.label}
                                                    </span>
                                                    {item.subtitle && (
                                                        <span className="block truncate text-xs text-gray-500">
                                                            {item.subtitle}
                                                        </span>
                                                    )}
                                                </span>
                                                {item.meta && (
                                                    <span className="shrink-0 rounded-full border border-[#E2E5EA] bg-slate-50 px-2 py-0.5 text-[11px] font-medium text-gray-600">
                                                        {item.meta}
                                                    </span>
                                                )}
                                                {isSelected && (
                                                    <IconArrowRight className="h-4 w-4 shrink-0 text-[#0F1E36]/60" aria-hidden="true" />
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Footer legenda shortcut */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E2E5EA] bg-slate-50/80 px-4 py-2 text-[11px] text-gray-500">
                    <div className="flex items-center gap-3">
                        <span><kbd className="font-mono text-gray-700">↑↓</kbd> Pilih</span>
                        <span><kbd className="font-mono text-gray-700">↵</kbd> Buka</span>
                        <span><kbd className="font-mono text-gray-700">Esc</kbd> Tutup</span>
                    </div>
                    <span className="hidden sm:inline text-gray-400">
                        <kbd className="font-mono text-gray-600">Ctrl+B</kbd> Ciutkan sidebar
                    </span>
                </div>
            </div>
        </div>
    );
}

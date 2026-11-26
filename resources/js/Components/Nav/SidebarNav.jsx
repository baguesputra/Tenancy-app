import { Link } from '@inertiajs/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import NavItem from './NavItem';
import { NAV_SECTIONS, SETTINGS_SECTION, getItemBadge } from './navConfig';
import {
    IconChevronDown,
    IconPanelLeft,
    IconX,
} from '@/Components/Icons';

/** Rail navigasi utama. Lebar, state ciut, dan shortcut global dikendalikan `AppLayout`. */
export default function SidebarNav({
    currentUrl,
    collapsed = false,
    onToggleCollapse,
    can,
    user,
    navBadges = {},
    mobileNavOpen = false,
    onRequestClose,
    asideRef,
}) {
    const sections = NAV_SECTIONS
        .map((section) => ({
            ...section,
            visibleItems: section.items.filter((item) => (
                item.anyPermission
                    ? item.anyPermission.some((p) => can(p))
                    : !item.permission || can(item.permission)
            )),
        }))
        .filter((section) => section.visibleItems.length > 0);

    const settingsItems = SETTINGS_SECTION.items.filter((item) => can(item.permission));
    if (settingsItems.length > 0) {
        sections.push({ ...SETTINGS_SECTION, visibleItems: settingsItems });
    }

    const isOnSettingsPage = (currentUrl || '').split('?')[0].startsWith('/settings');
    const [settingsOpen, setSettingsOpen] = useState(() => {
        if (typeof window === 'undefined') return false;
        return localStorage.getItem('sidebar-settings-open') === '1';
    });

    useEffect(() => {
        if (isOnSettingsPage) {
            setSettingsOpen(true);
        }
    }, [isOnSettingsPage]);

    const toggleSettings = () => {
        setSettingsOpen((prev) => {
            const next = !prev;
            localStorage.setItem('sidebar-settings-open', next ? '1' : '0');
            return next;
        });
    };

    const navRef = useRef(null);
    const [scrollFade, setScrollFade] = useState({ top: false, bottom: false });
    const [scrollTick, setScrollTick] = useState(0);

    const syncScrollFade = useCallback(() => {
        const el = navRef.current;
        if (!el) return;
        const top = el.scrollTop > 4;
        const bottom = el.scrollTop + el.clientHeight < el.scrollHeight - 4;
        setScrollFade((prev) => (prev.top === top && prev.bottom === bottom ? prev : { top, bottom }));
    }, []);

    useEffect(() => {
        const el = navRef.current;
        if (!el) return;

        syncScrollFade();
        const onScroll = () => {
            syncScrollFade();
            setScrollTick((t) => t + 1);
        };
        el.addEventListener('scroll', onScroll, { passive: true });

        let observer;
        if (typeof ResizeObserver !== 'undefined') {
            observer = new ResizeObserver(syncScrollFade);
            observer.observe(el);
        }

        return () => {
            el.removeEventListener('scroll', onScroll);
            observer?.disconnect();
        };
    }, [syncScrollFade, collapsed, settingsOpen, sections.length]);

    // Pastikan item aktif masuk ke tampilan setelah navigasi tanpa menggeser jika sudah terlihat.
    useEffect(() => {
        navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView({ block: 'nearest' });
        const raf = requestAnimationFrame(syncScrollFade);
        return () => cancelAnimationFrame(raf);
    }, [currentUrl, syncScrollFade]);

    // Tooltip fixed untuk kontrol rail ciut di luar area scroll (logo, search, footer expand).
    const [railTip, setRailTip] = useState(null);
    const showRailTip = (e, text) => {
        if (!collapsed) return;
        const el = e.currentTarget;
        const rect = el.getBoundingClientRect();
        const aside = el.closest('aside');
        const base = aside ? aside.getBoundingClientRect().top : 0;
        setRailTip({ text, top: rect.top + rect.height / 2 - base });
    };
    const hideRailTip = () => setRailTip(null);

    useEffect(() => {
        setRailTip(null);
    }, [collapsed, mobileNavOpen]);

    const branchLabel = user?.branch?.name ?? 'Semua Cabang';

    return (
        <aside
            ref={asideRef}
            role={mobileNavOpen ? 'dialog' : undefined}
            aria-modal={mobileNavOpen ? 'true' : undefined}
            aria-label="Navigasi utama"
            className={`fixed inset-y-0 left-0 z-40 flex flex-col bg-[#111827] border-r border-[#090D16] transition-[width,transform] duration-200 motion-reduce:transition-none print:hidden
                ${collapsed ? 'w-[72px]' : 'w-[232px]'}
                ${mobileNavOpen ? 'translate-x-0 visible' : '-translate-x-full max-lg:invisible'} lg:translate-x-0`}
        >
            {/* Header Brand — Enterprise Charcoal */}
            <div className="shrink-0 bg-[#0B0F19] border-b border-white/[0.12]">
                <div className={`flex items-center h-16 ${collapsed ? 'justify-center px-2' : 'gap-2 px-3'}`}>
                    <Link
                        href="/dashboard"
                        aria-label={`Dashboard — ${branchLabel}`}
                        onMouseEnter={(e) => showRailTip(e, `Tenant Management · ${branchLabel}`)}
                        onMouseLeave={hideRailTip}
                        onFocus={(e) => showRailTip(e, `Tenant Management · ${branchLabel}`)}
                        onBlur={hideRailTip}
                        className={`relative flex items-center rounded-lg min-h-[40px] transition-colors hover:bg-white/[0.06] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white
                            ${collapsed ? 'justify-center p-1' : 'gap-2.5 flex-1 min-w-0 px-1.5'}`}
                    >
                        <img
                            src="/images/logo.png"
                            alt=""
                            className="h-8 w-8 object-contain rounded-md bg-white p-0.5 shrink-0"
                        />
                        {!collapsed && (
                            <span className="leading-tight min-w-0">
                                <span className="block text-[13.5px] font-semibold tracking-tight text-white truncate">
                                    Tenant Management
                                </span>
                                <span className="block text-[11px] text-white/65 truncate">
                                    {branchLabel}
                                </span>
                            </span>
                        )}
                    </Link>

                    {/* Tutup drawer — hanya layar kecil */}
                    <button
                        type="button"
                        data-autofocus
                        onClick={onRequestClose}
                        aria-label="Tutup menu"
                        className="lg:hidden flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-white/65 hover:text-white hover:bg-white/10 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                        <IconX className="h-5 w-5" />
                    </button>
                </div>
            </div>

            {/* Daftar Navigasi + Indikator Fade Scroll */}
            <div className="relative flex-1 min-h-0 flex flex-col">
                <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-5 bg-gradient-to-b from-[#111827] to-transparent transition-opacity duration-150 ${scrollFade.top ? 'opacity-100' : 'opacity-0'}`}
                />

                <nav
                    ref={navRef}
                    className="flex-1 min-h-0 px-2.5 py-2.5 thin-scrollbar overflow-y-auto"
                >
                    <div className="space-y-3">
                        {sections.map((section, index) => {
                            const isCollapsible = Boolean(section.collapsible) && !collapsed && sections.length > 1;
                            const isExpanded = !isCollapsible || settingsOpen;

                            return (
                                <NavSection
                                    key={section.key}
                                    section={section}
                                    currentUrl={currentUrl}
                                    collapsed={collapsed}
                                    navBadges={navBadges}
                                    scrollTick={scrollTick}
                                    showDivider={index > 0}
                                    isCollapsible={isCollapsible}
                                    isExpanded={isExpanded}
                                    onToggleExpand={isCollapsible ? toggleSettings : undefined}
                                />
                            );
                        })}
                    </div>
                </nav>

                <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 h-6 bg-gradient-to-t from-[#111827] to-transparent transition-opacity duration-150 ${scrollFade.bottom ? 'opacity-100' : 'opacity-0'}`}
                />
            </div>

            {/* Footer Rail: Kontrol Ciut/Perluas Permanen (identitas user terpusat di Topbar) */}
            <div className="hidden lg:block shrink-0 bg-[#0B0F19] border-t border-white/[0.12]">
                {collapsed ? (
                    <div className="flex justify-center py-2.5">
                        <button
                            type="button"
                            onClick={onToggleCollapse}
                            aria-expanded="false"
                            aria-label="Perluas panel navigasi"
                            onMouseEnter={(e) => showRailTip(e, 'Perluas navigasi (Ctrl+B)')}
                            onMouseLeave={hideRailTip}
                            onFocus={(e) => showRailTip(e, 'Perluas navigasi (Ctrl+B)')}
                            onBlur={hideRailTip}
                            className="flex h-9 w-9 items-center justify-center rounded-lg text-white/70 hover:text-white hover:bg-white/[0.12] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                            <IconPanelLeft className="h-4 w-4 rotate-180" aria-hidden="true" />
                        </button>
                    </div>
                ) : (
                    <div className="p-2.5">
                        <button
                            type="button"
                            onClick={onToggleCollapse}
                            aria-expanded="true"
                            aria-label="Ciutkan panel navigasi"
                            className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs font-medium text-white/70 hover:text-white hover:bg-white/[0.1] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                            <span className="inline-flex items-center gap-2 min-w-0">
                                <IconPanelLeft className="h-4 w-4 shrink-0" aria-hidden="true" />
                                <span className="truncate">Ciutkan sidebar</span>
                            </span>
                            <kbd className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-mono text-white/70">
                                Ctrl B
                            </kbd>
                        </button>
                    </div>
                )}
            </div>

            {collapsed && railTip && (
                <span
                    aria-hidden="true"
                    style={{ top: railTip.top }}
                    className="pointer-events-none fixed left-full z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#111827] shadow-lg shadow-slate-900/15 animate-[fadeIn_120ms_ease-out]"
                >
                    {railTip.text}
                </span>
            )}
        </aside>
    );
}

/**
 * Satu seksi navigasi: hairline pemisah, label mikro (atau header lipat untuk Pengaturan), dan daftar item.
 */
function NavSection({
    section,
    currentUrl,
    collapsed,
    navBadges,
    scrollTick,
    showDivider = false,
    isCollapsible = false,
    isExpanded = true,
    onToggleExpand,
}) {
    const labelId = `nav-section-${section.key}`;
    const dividerClass = showDivider ? 'pt-3 border-t border-white/[0.1]' : undefined;

    return (
        <div role="group" aria-labelledby={labelId} className={dividerClass}>
            {collapsed ? (
                <p id={labelId} className="sr-only">{section.label}</p>
            ) : isCollapsible ? (
                <button
                    type="button"
                    id={labelId}
                    aria-expanded={isExpanded}
                    onClick={onToggleExpand}
                    className="w-full flex items-center justify-between px-2.5 py-1.5 mb-1 rounded-lg text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white/65 hover:text-white hover:bg-white/[0.08] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                    <span>{section.label}</span>
                    <span className="flex items-center gap-1.5">
                        {!isExpanded && (
                            <span className="rounded-full bg-white/12 px-1.5 py-0.5 text-[10px] font-mono font-medium tabular-nums text-white/80 leading-none">
                                {section.visibleItems.length}
                            </span>
                        )}
                        <IconChevronDown
                            className={`h-3.5 w-3.5 text-white/60 transition-transform duration-150 ${isExpanded ? 'rotate-180' : ''}`}
                            aria-hidden="true"
                        />
                    </span>
                </button>
            ) : (
                <p
                    id={labelId}
                    className="px-2.5 pb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.12em] text-white/60"
                >
                    {section.label}
                </p>
            )}

            {isExpanded && (
                <div className="space-y-0.5">
                    {section.visibleItems.map((item) => (
                        <NavItem
                            key={item.href}
                            item={item}
                            currentUrl={currentUrl}
                            collapsed={collapsed}
                            badge={getItemBadge(item, navBadges)}
                            scrollTick={scrollTick}
                        />
                    ))}
                </div>
            )}
        </div>
    );
}

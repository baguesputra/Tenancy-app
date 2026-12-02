import { Link } from '@inertiajs/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import NavItem from './NavItem';
import { NAV_SECTIONS, SETTINGS_SECTION, getItemBadge } from './navConfig';
import {
    IconBuilding,
    IconChevronDown,
    IconChevronLeft,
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
            className={`fixed inset-y-0 left-0 z-40 flex flex-col antialiased bg-gradient-to-b from-[#11284B] via-[#153059] to-[#193866] border-r border-[#0D203E] shadow-[4px_0_24px_-4px_rgba(17,40,75,0.26),1px_0_6px_-1px_rgba(17,40,75,0.14),inset_-1px_0_0_rgba(255,255,255,0.10)] transition-[width,transform] duration-200 motion-reduce:transition-none print:hidden
                ${collapsed ? 'w-[72px]' : 'w-[244px]'}
                ${mobileNavOpen ? 'translate-x-0 visible' : '-translate-x-full max-lg:invisible'} lg:translate-x-0`}
        >
            {/* Header Brand — Floating Glass Identity Card (Konsep H1, tanpa garis border-b) */}
            <div className={`shrink-0 ${collapsed ? 'px-2 pt-3 pb-2' : 'px-2.5 pt-3 pb-2'}`}>
                {collapsed ? (
                    <Link
                        href="/dashboard"
                        aria-label={`Dashboard — ${branchLabel}`}
                        onMouseEnter={(e) => showRailTip(e, `Tenancy · ${branchLabel}`)}
                        onMouseLeave={hideRailTip}
                        onFocus={(e) => showRailTip(e, `Tenancy · ${branchLabel}`)}
                        onBlur={hideRailTip}
                        className="flex h-10 w-10 mx-auto items-center justify-center rounded-lg bg-white/[0.08] hover:bg-white/[0.11] ring-1 ring-inset ring-white/[0.14] hover:ring-white/[0.26] p-1 transition-[background-color,box-shadow] duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                    >
                        <span className="flex h-7 w-8 items-center justify-center rounded-md bg-white px-1 shadow-xs shrink-0">
                            <img
                                src="/images/logo.png"
                                alt=""
                                className="h-3.5 w-auto max-w-full object-contain"
                            />
                        </span>
                    </Link>
                ) : (
                    <div className="flex items-start gap-1.5">
                        <Link
                            href="/dashboard"
                            aria-label={`Dashboard — ${branchLabel}`}
                            className="block flex-1 min-w-0 rounded-lg bg-white/[0.07] hover:bg-white/[0.09] ring-1 ring-inset ring-white/[0.13] hover:ring-white/[0.24] shadow-[inset_0_1px_0_rgba(255,255,255,0.10),0_4px_12px_-4px_rgba(4,12,28,0.28)] px-2.5 py-2.5 transition-[background-color,box-shadow] duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                            <div className="flex items-center gap-2.5 min-w-0">
                                <span className="flex h-9 shrink-0 items-center justify-center rounded-lg bg-white px-2 shadow-xs">
                                    <img
                                        src="/images/logo.png"
                                        alt=""
                                        className="h-[26px] w-auto max-w-[64px] object-contain"
                                    />
                                </span>
                                <span className="min-w-0 flex-1 leading-tight">
                                    <span className="block text-[15px] font-semibold tracking-[-0.02em] text-white truncate">
                                        Tenancy
                                    </span>
                                    <span className="block text-[11px] font-normal tracking-[0.005em] text-white/65 truncate mt-0.5">
                                        Tenant Management
                                    </span>
                                </span>
                            </div>

                            <div className="mt-2 pt-2 border-t border-white/[0.10]">
                                <span className="inline-flex items-center gap-1.5 w-full rounded-md bg-white/[0.08] px-2 py-1 text-[11px] font-medium tracking-[0.005em] text-white/90 min-w-0">
                                    <IconBuilding className="h-3.5 w-3.5 shrink-0 text-white/70" strokeWidth={1.8} aria-hidden="true" />
                                    <span className="truncate flex-1">{branchLabel}</span>
                                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 shrink-0" aria-hidden="true" />
                                </span>
                            </div>
                        </Link>

                        {/* Tutup drawer — hanya layar kecil */}
                        <button
                            type="button"
                            data-autofocus
                            onClick={onRequestClose}
                            aria-label="Tutup menu"
                            className="lg:hidden flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-white/85 hover:text-white hover:bg-white/15 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                            <IconX className="h-5 w-5" />
                        </button>
                    </div>
                )}
            </div>

            {/* Daftar Navigasi + Indikator Fade Scroll */}
            <div className="relative flex-1 min-h-0 flex flex-col">
                <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 top-0 z-10 h-5 bg-gradient-to-b from-[#122A4F] to-transparent transition-opacity duration-150 ${scrollFade.top ? 'opacity-100' : 'opacity-0'}`}
                />

                <nav
                    ref={navRef}
                    className="flex-1 min-h-0 px-2.5 pt-1.5 pb-4 thin-scrollbar overflow-y-auto"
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
                    className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 h-6 bg-gradient-to-t from-[#183663] to-transparent transition-opacity duration-150 ${scrollFade.bottom ? 'opacity-100' : 'opacity-0'}`}
                />
            </div>

            {/* Floating Edge Toggle (Konsep C1) — tepat di persimpangan header sidebar & topbar */}
            <button
                type="button"
                onClick={onToggleCollapse}
                aria-expanded={!collapsed}
                aria-label={collapsed ? 'Perluas panel navigasi' : 'Ciutkan panel navigasi'}
                className="group hidden lg:flex items-center justify-center absolute top-16 -right-[10px] -translate-y-1/2 z-50 h-5 w-5 rounded-full bg-white text-[#11284B] border border-[#CBD7E6] shadow-[0_1px_4px_rgba(15,23,42,0.14)] hover:bg-[#11284B] hover:text-white hover:border-[#11284B] hover:shadow-[0_2px_8px_rgba(17,40,75,0.26)] transition-all duration-150 after:absolute after:-inset-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#11284B]"
            >
                <IconChevronLeft
                    className={`h-3 w-3 transition-transform duration-200 ${collapsed ? 'rotate-180' : ''}`}
                    strokeWidth={2.3}
                    aria-hidden="true"
                />
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-full ml-2 whitespace-nowrap rounded-md border border-[#CBD7E6] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#11284B] shadow-[0_4px_12px_-2px_rgba(15,23,42,0.14)] opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 transition-[opacity,transform] duration-110 ease-out"
                >
                    {collapsed ? 'Perluas' : 'Ciutkan'}{' '}
                    <span className="ml-1 font-mono text-[10px] text-slate-400">Ctrl B</span>
                </span>
            </button>

            {collapsed && railTip && (
                <span
                    aria-hidden="true"
                    style={{ top: railTip.top }}
                    className="pointer-events-none fixed left-full z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-md border border-[#CBD7E6] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#11284B] shadow-[0_4px_12px_-2px_rgba(15,23,42,0.14)] animate-[railTipIn_110ms_ease-out]"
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
    const dividerClass = showDivider ? 'pt-3 border-t border-white/[0.08]' : undefined;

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
                    className="group w-full flex items-center justify-between px-2.5 py-1 mb-1 rounded-md text-[11px] font-medium tracking-[0.01em] text-white/50 hover:text-white/95 transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                >
                    <span>{section.label}</span>
                    <span className="flex items-center gap-1.5">
                        {!isExpanded && (
                            <span className="rounded-full bg-white/[0.10] group-hover:bg-white/[0.16] px-1.5 py-0.5 text-[10px] font-mono font-medium tabular-nums text-white/75 group-hover:text-white leading-none transition-colors duration-100">
                                {section.visibleItems.length}
                            </span>
                        )}
                        <IconChevronDown
                            className={`h-3.5 w-3.5 text-white/40 group-hover:text-white/90 transition-transform duration-150 ${isExpanded ? 'rotate-180' : ''}`}
                            strokeWidth={1.9}
                            aria-hidden="true"
                        />
                    </span>
                </button>
            ) : (
                <p
                    id={labelId}
                    className="px-2.5 pb-1.5 text-[11px] font-medium tracking-[0.01em] text-white/50"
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

import { Link } from '@inertiajs/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import NavItem from './NavItem';
import {
    NAV_SECTIONS,
    SETTINGS_NAV_SECTIONS,
    SETTINGS_SECTION,
    getItemBadge,
    isSettingsUrl,
} from './navConfig';
import {
    IconArrowLeft,
    IconBuilding,
    IconChevronLeft,
    IconChevronRight,
    IconSettings,
    IconX,
} from '@/Components/Icons';

const LAST_APP_URL_KEY = 'tenancy-last-app-url';

function readInitialReturnUrl() {
    if (typeof window === 'undefined') return '/dashboard';
    try {
        const stored = window.sessionStorage.getItem(LAST_APP_URL_KEY);
        if (stored && stored.startsWith('/') && !isSettingsUrl(stored)) {
            return stored;
        }
    } catch {
        // Ignore sessionStorage restrictions.
    }
    return '/dashboard';
}

const filterSectionsByPermission = (sections, can) => sections
    .map((section) => ({
        ...section,
        visibleItems: section.items.filter((item) => (
            item.anyPermission
                ? item.anyPermission.some((p) => can(p))
                : !item.permission || can(item.permission)
        )),
    }))
    .filter((section) => section.visibleItems.length > 0);

/** Rail navigasi utama & mode Pengaturan (Contextual Sidebar Swap). Lebar & state ciut dikendalikan `AppLayout`. */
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
    const inSettingsMode = isSettingsUrl(currentUrl);
    const [returnUrl, setReturnUrl] = useState(readInitialReturnUrl);

    useEffect(() => {
        if (inSettingsMode || !currentUrl || !currentUrl.startsWith('/')) return;
        setReturnUrl(currentUrl);
        try {
            window.sessionStorage.setItem(LAST_APP_URL_KEY, currentUrl);
        } catch {
            // Ignore sessionStorage restrictions.
        }
    }, [currentUrl, inSettingsMode]);

    const mainSections = filterSectionsByPermission(NAV_SECTIONS, can);
    const visibleSettingsItems = SETTINGS_SECTION.items.filter((item) => can(item.permission));
    const firstSettingsHref = visibleSettingsItems[0]?.href ?? '/settings';
    const settingsSections = filterSectionsByPermission(SETTINGS_NAV_SECTIONS, can);
    const activeSections = inSettingsMode ? settingsSections : mainSections;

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
    }, [syncScrollFade, collapsed, inSettingsMode, activeSections.length]);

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
            aria-label={inSettingsMode ? 'Navigasi pengaturan' : 'Navigasi utama'}
            className={`fixed inset-y-0 left-0 z-40 flex flex-col antialiased bg-gradient-to-b from-[#11284B] via-[#153059] to-[#193866] border-r border-[#0D203E] shadow-[4px_0_24px_-4px_rgba(17,40,75,0.26),1px_0_6px_-1px_rgba(17,40,75,0.14),inset_-1px_0_0_rgba(255,255,255,0.10)] transition-[width,transform] duration-200 motion-reduce:transition-none print:hidden
                ${collapsed ? 'w-[72px]' : 'w-[244px]'}
                ${mobileNavOpen ? 'translate-x-0 visible' : '-translate-x-full max-lg:invisible'} lg:translate-x-0`}
        >
            {/* Header Kontekstual: Kembali ke Aplikasi (Mode Pengaturan) atau Floating Glass Identity Card (Mode Utama) */}
            <div className={`shrink-0 ${collapsed ? 'px-2 pt-3 pb-2' : 'px-2.5 pt-3 pb-2'}`}>
                {inSettingsMode ? (
                    collapsed ? (
                        <Link
                            href={returnUrl}
                            aria-label="Kembali ke Aplikasi"
                            onMouseEnter={(e) => showRailTip(e, 'Kembali ke Aplikasi')}
                            onMouseLeave={hideRailTip}
                            onFocus={(e) => showRailTip(e, 'Kembali ke Aplikasi')}
                            onBlur={hideRailTip}
                            className="flex h-10 w-10 mx-auto items-center justify-center rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-white/85 hover:text-white ring-1 ring-inset ring-white/[0.14] hover:ring-white/[0.26] transition-[background-color,color,box-shadow] duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                            <IconArrowLeft className="h-[18px] w-[18px]" strokeWidth={1.9} aria-hidden="true" />
                        </Link>
                    ) : (
                        <div>
                            <div className="flex items-center gap-1.5">
                                <Link
                                    href={returnUrl}
                                    className="group flex-1 min-w-0 inline-flex items-center gap-2 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] ring-1 ring-inset ring-white/[0.13] hover:ring-white/[0.24] px-2.5 py-2 text-[12.5px] font-medium text-white/90 hover:text-white transition-[background-color,color,box-shadow] duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                                >
                                    <IconArrowLeft
                                        className="h-4 w-4 shrink-0 text-white/70 group-hover:text-white group-hover:-translate-x-0.5 transition-transform duration-100"
                                        strokeWidth={1.9}
                                        aria-hidden="true"
                                    />
                                    <span className="truncate">Kembali ke Aplikasi</span>
                                </Link>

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

                            <div className="mt-2.5 px-1 pb-1 flex items-center gap-2.5 min-w-0">
                                <span
                                    className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white/[0.10] ring-1 ring-inset ring-white/[0.15] text-[#93C5FD]"
                                    aria-hidden="true"
                                >
                                    <IconSettings className="h-[17px] w-[17px]" strokeWidth={1.9} />
                                </span>
                                <div className="min-w-0 flex-1 leading-tight">
                                    <p className="text-[14px] font-semibold tracking-[-0.015em] text-white truncate">
                                        Pengaturan
                                    </p>
                                    <p className="text-[11px] font-normal text-white/60 truncate mt-0.5">
                                        {branchLabel}
                                    </p>
                                </div>
                            </div>
                        </div>
                    )
                ) : collapsed ? (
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
                        {activeSections.map((section, index) => (
                            <NavSection
                                key={section.key}
                                section={section}
                                currentUrl={currentUrl}
                                collapsed={collapsed}
                                navBadges={navBadges}
                                scrollTick={scrollTick}
                                showDivider={inSettingsMode || index > 0}
                            />
                        ))}
                    </div>
                </nav>

                <div
                    aria-hidden="true"
                    className={`pointer-events-none absolute inset-x-0 bottom-0 z-10 h-6 bg-gradient-to-t from-[#183663] to-transparent transition-opacity duration-150 ${scrollFade.bottom ? 'opacity-100' : 'opacity-0'}`}
                />
            </div>

            {/* Pintu Pengaturan disematkan di dasar sidebar mode utama (1 klik langsung ke modul pertama) */}
            {!inSettingsMode && visibleSettingsItems.length > 0 && (
                <div className={`shrink-0 border-t border-white/[0.08] ${collapsed ? 'px-2 py-2.5' : 'px-2.5 py-2.5'}`}>
                    {collapsed ? (
                        <Link
                            href={firstSettingsHref}
                            aria-label="Pengaturan"
                            onMouseEnter={(e) => showRailTip(e, 'Pengaturan')}
                            onMouseLeave={hideRailTip}
                            onFocus={(e) => showRailTip(e, 'Pengaturan')}
                            onBlur={hideRailTip}
                            className="group relative flex h-10 w-10 mx-auto items-center justify-center rounded-lg text-white/70 ring-1 ring-inset ring-transparent hover:bg-white/[0.06] hover:ring-white/[0.12] hover:text-white transition-[background-color,color,box-shadow] duration-100 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                            <span
                                aria-hidden="true"
                                className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-3.5 w-[2px] rounded-r-full bg-white/50 origin-center scale-y-50 opacity-0 transition-[opacity,transform] duration-100 ease-out group-hover:opacity-100 group-hover:scale-y-100 group-focus-visible:opacity-100 group-focus-visible:scale-y-100"
                            />
                            <IconSettings className="h-[19px] w-[19px]" strokeWidth={1.8} aria-hidden="true" />
                        </Link>
                    ) : (
                        <Link
                            href={firstSettingsHref}
                            className="group relative flex items-center gap-2.5 px-2.5 py-2 min-h-[38px] rounded-lg text-[13px] tracking-[-0.01em] text-white/75 font-medium ring-1 ring-inset ring-transparent hover:bg-white/[0.06] hover:ring-white/[0.10] hover:text-white transition-[background-color,color,box-shadow] duration-100 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                        >
                            <span
                                aria-hidden="true"
                                className="pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-3.5 w-[2px] rounded-r-full bg-white/50 origin-center scale-y-50 opacity-0 transition-[opacity,transform] duration-100 ease-out group-hover:opacity-100 group-hover:scale-y-100 group-focus-visible:opacity-100 group-focus-visible:scale-y-100"
                            />
                            <IconSettings className="h-[18px] w-[18px] shrink-0 text-white/55 group-hover:text-white transition-colors" strokeWidth={1.8} aria-hidden="true" />
                            <span className="min-w-0 flex-1 truncate">Pengaturan</span>
                            <IconChevronRight className="h-3.5 w-3.5 shrink-0 text-white/35 group-hover:text-white/80 group-hover:translate-x-0.5 transition-all duration-100" strokeWidth={2} aria-hidden="true" />
                        </Link>
                    )}
                </div>
            )}

            {/* Floating Edge Toggle (Konsep C1) — tepat di persimpangan header sidebar & topbar */}
            <button
                type="button"
                onClick={onToggleCollapse}
                aria-expanded={!collapsed}
                aria-label={collapsed ? 'Perluas panel navigasi' : 'Ciutkan panel navigasi'}
                className="group hidden lg:flex items-center justify-center absolute top-16 -right-[10px] -translate-y-1/2 z-50 h-5 w-5 rounded-full bg-white text-[#11284B] border border-[#D4D4D8] shadow-[0_1px_4px_rgba(15,23,42,0.14)] hover:bg-[#11284B] hover:text-white hover:border-[#11284B] hover:shadow-[0_2px_8px_rgba(17,40,75,0.26)] transition-all duration-150 after:absolute after:-inset-1 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#11284B]"
            >
                <IconChevronLeft
                    className={`h-3 w-3 transition-transform duration-200 ${collapsed ? 'rotate-180' : ''}`}
                    strokeWidth={2.3}
                    aria-hidden="true"
                />
                <span
                    aria-hidden="true"
                    className="pointer-events-none absolute left-full ml-2 whitespace-nowrap rounded-md border border-[#D4D4D8] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#11284B] shadow-[0_4px_12px_-2px_rgba(15,23,42,0.14)] opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 group-focus-visible:opacity-100 group-focus-visible:translate-x-0 transition-[opacity,transform] duration-110 ease-out"
                >
                    {collapsed ? 'Perluas' : 'Ciutkan'}{' '}
                    <span className="ml-1 font-mono text-[10px] text-slate-400">Ctrl B</span>
                </span>
            </button>

            {collapsed && railTip && (
                <span
                    aria-hidden="true"
                    style={{ top: railTip.top }}
                    className="pointer-events-none fixed left-full z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-md border border-[#D4D4D8] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#11284B] shadow-[0_4px_12px_-2px_rgba(15,23,42,0.14)] animate-[railTipIn_110ms_ease-out]"
                >
                    {railTip.text}
                </span>
            )}
        </aside>
    );
}

/**
 * Satu seksi navigasi: hairline pemisah, label mikro, dan daftar item.
 */
function NavSection({
    section,
    currentUrl,
    collapsed,
    navBadges,
    scrollTick,
    showDivider = false,
}) {
    const labelId = `nav-section-${section.key}`;
    const dividerClass = showDivider ? 'pt-3 border-t border-white/[0.08]' : undefined;

    return (
        <div role="group" aria-labelledby={labelId} className={dividerClass}>
            {collapsed ? (
                <p id={labelId} className="sr-only">{section.label}</p>
            ) : (
                <p
                    id={labelId}
                    className="px-2.5 pb-1.5 text-[11px] font-medium tracking-[0.01em] text-white/50"
                >
                    {section.label}
                </p>
            )}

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
        </div>
    );
}

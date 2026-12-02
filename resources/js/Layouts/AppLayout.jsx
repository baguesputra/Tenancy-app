import { Link, usePage } from '@inertiajs/react';
import { useCallback, useEffect, useRef, useState } from 'react';
import Breadcrumbs from '@/Components/Breadcrumbs';
import QrScanModal from '@/Components/Scan/QrScanModal';
import useCan from '@/hooks/useCan';
import SidebarNav from '@/Components/Nav/SidebarNav';
import CommandPalette from '@/Components/Nav/CommandPalette';
import NotificationPopover from '@/Components/Nav/NotificationPopover';
import ToastContainer from '@/Components/ToastContainer';
import initials from '@/utils/initials';
import { getRoleLabel } from '@/utils/roles';

export default function AppLayout({ children }) {
    const { auth, navBadges = {} } = usePage().props;
    const currentUrl = usePage().url;
    const user = auth?.user;

    const { can } = useCan();
    const isSuperAdmin = user?.roles?.includes('super_admin');
    const canScan = Boolean(isSuperAdmin || can('sidak.view') || can('permits.view'));

    const [mobileNavOpen, setMobileNavOpen] = useState(false);
    const [searchOpen, setSearchOpen] = useState(false);
    const [scanOpen, setScanOpen] = useState(false);
    const [collapsed, setCollapsed] = useState(() => {
        if (typeof window === 'undefined') return false;
        return localStorage.getItem('sidebar-collapsed') === '1';
    });
    const asideRef = useRef(null);
    const lastFocusedRef = useRef(null);

    const csrfToken = typeof document !== 'undefined'
        ? document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ?? ''
        : '';

    const openMobileNav = () => {
        lastFocusedRef.current = document.activeElement;
        setMobileNavOpen(true);
    };

    const closeMobileNav = () => {
        setMobileNavOpen(false);
        const previous = lastFocusedRef.current;
        lastFocusedRef.current = null;
        if (previous && document.contains(previous)) previous.focus?.();
    };

    const toggleCollapsed = useCallback(() => {
        setCollapsed((prev) => {
            const next = !prev;
            localStorage.setItem('sidebar-collapsed', next ? '1' : '0');
            return next;
        });
    }, []);

    // Shortcut keyboard korporat: Ctrl+K untuk Command Palette, Ctrl+B untuk ciut/perluas rail desktop.
    useEffect(() => {
        const onGlobalKeyDown = (e) => {
            if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
            const key = e.key.toLowerCase();

            if (key === 'k') {
                e.preventDefault();
                setSearchOpen((prev) => !prev);
                return;
            }

            if (key === 'b' && window.innerWidth >= 1024) {
                const target = e.target;
                const isEditing = target instanceof HTMLElement && (
                    target.tagName === 'INPUT' ||
                    target.tagName === 'TEXTAREA' ||
                    target.tagName === 'SELECT' ||
                    target.isContentEditable
                );
                if (isEditing) return;

                e.preventDefault();
                toggleCollapsed();
            }
        };

        document.addEventListener('keydown', onGlobalKeyDown);
        return () => document.removeEventListener('keydown', onGlobalKeyDown);
    }, [toggleCollapsed]);

    // Pindah halaman = navigasi sudah terjadi, drawer mobile tidak diperlukan lagi.
    useEffect(() => {
        closeMobileNav();
    }, [currentUrl]);

    // Drawer mobile diperlakukan sebagai dialog: fokus dipindah ke dalam panel,
    // Tab terkurung di dalamnya, dan fokus dikembalikan ke pemicu saat ditutup.
    useEffect(() => {
        if (!mobileNavOpen) return;

        const node = asideRef.current;
        node?.querySelector('[data-autofocus]')?.focus();

        const onKeyDown = (e) => {
            if (e.key === 'Escape') {
                closeMobileNav();
                return;
            }
            if (e.key !== 'Tab' || !node) return;

            const items = Array.from(node.querySelectorAll('a[href], button:not([disabled])'));
            if (items.length === 0) return;

            const first = items[0];
            const last = items[items.length - 1];
            if (e.shiftKey && document.activeElement === first) {
                e.preventDefault();
                last.focus();
            } else if (!e.shiftKey && document.activeElement === last) {
                e.preventDefault();
                first.focus();
            }
        };

        document.addEventListener('keydown', onKeyDown);
        document.body.style.overflow = 'hidden';
        return () => {
            document.removeEventListener('keydown', onKeyDown);
            document.body.style.overflow = '';
        };
    }, [mobileNavOpen]);

    return (
        <div className="min-h-screen app-canvas">
            {mobileNavOpen && (
                <div onClick={closeMobileNav} className="fixed inset-0 bg-black/40 backdrop-blur-[2px] z-30 lg:hidden" aria-hidden="true" />
            )}

            <SidebarNav
                asideRef={asideRef}
                currentUrl={currentUrl}
                // Drawer mobile selalu tampil penuh walau rail desktop disetel ciut.
                collapsed={collapsed && !mobileNavOpen}
                onToggleCollapse={toggleCollapsed}
                can={can}
                user={user}
                navBadges={navBadges}
                mobileNavOpen={mobileNavOpen}
                onRequestClose={closeMobileNav}
            />

            <div className={`min-h-screen flex flex-col transition-[padding] duration-200 ${collapsed ? 'lg:pl-[72px]' : 'lg:pl-[244px]'}`}>
                <Topbar
                    user={user}
                    onMenuClick={openMobileNav}
                    csrfToken={csrfToken}
                    canScan={canScan}
                    searchOpen={searchOpen}
                    onOpenScan={() => setScanOpen(true)}
                    onOpenSearch={() => setSearchOpen(true)}
                />
                <FlashBanner />
                <div className="flex-1 flex flex-col">{children}</div>
            </div>

            <ToastContainer />
            <CommandPalette
                open={searchOpen}
                onClose={() => setSearchOpen(false)}
                can={can}
                canScan={canScan}
                navBadges={navBadges}
                onOpenScan={() => setScanOpen(true)}
            />
            <QrScanModal open={scanOpen} onClose={() => setScanOpen(false)} />
        </div>
    );
}

function Topbar({ user, onMenuClick, csrfToken, canScan, searchOpen = false, onOpenScan, onOpenSearch }) {
    const [profileOpen, setProfileOpen] = useState(false);
    const [notifOpen, setNotifOpen] = useState(false);
    const profileRef = useRef(null);
    const notifRef = useRef(null);
    const profileBtnRef = useRef(null);
    const notifBtnRef = useRef(null);

    useEffect(() => {
        const handleClickOutside = (e) => {
            if (profileRef.current && !profileRef.current.contains(e.target)) setProfileOpen(false);
            if (notifRef.current && !notifRef.current.contains(e.target)) setNotifOpen(false);
        };
        const handleKey = (e) => {
            if (e.key === 'Escape') {
                if (notifOpen) { setNotifOpen(false); notifBtnRef.current?.focus(); }
                if (profileOpen) { setProfileOpen(false); profileBtnRef.current?.focus(); }
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKey);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKey);
        };
    }, [notifOpen, profileOpen]);

    const primaryRoleLabel = user?.roles?.length ? getRoleLabel(user.roles[0]) : 'Staff';
    const allRolesLabel = user?.roles?.length ? user.roles.map((r) => getRoleLabel(r)).join(' · ') : 'Staff';

    return (
        <header className="sticky top-0 z-20 h-16 shrink-0 bg-white border-b border-slate-200/80 shadow-[0_2px_10px_-2px_rgba(15,23,42,0.08)] print:hidden">
            <div className="flex items-center justify-between h-full px-4 sm:px-6 gap-3">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                    <button
                        onClick={onMenuClick}
                        className="lg:hidden h-10 w-10 flex items-center justify-center -ml-2 rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-800 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] shrink-0"
                        aria-label="Buka menu"
                    >
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M4 6h16M4 12h16M4 18h16" />
                        </svg>
                    </button>

                    <div className="min-w-0">
                        <Breadcrumbs />
                    </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                    <button
                        type="button"
                        onClick={onOpenSearch}
                        aria-label="Cari cepat (Ctrl+K)"
                        aria-expanded={searchOpen}
                        aria-haspopup="dialog"
                        className={`group mr-0.5 sm:mr-1 h-9 sm:h-9.5 w-9 sm:w-56 md:w-72 lg:w-80 inline-flex items-center justify-center sm:justify-between gap-2 sm:pl-1.5 sm:pr-2.5 rounded-full border bg-white transition-all duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D] ${
                            searchOpen
                                ? 'border-[#1B365D]/45 shadow-[0_4px_14px_-4px_rgba(27,54,93,0.18),0_0_0_3px_rgba(27,54,93,0.08)]'
                                : 'border-slate-200/95 shadow-[0_1px_2px_rgba(15,23,42,0.05),inset_0_1px_0_rgba(255,255,255,0.9)] hover:border-[#1B365D]/35 hover:shadow-[0_4px_14px_-4px_rgba(27,54,93,0.15),0_0_0_3px_rgba(27,54,93,0.05)]'
                        }`}
                    >
                        <span className="inline-flex items-center gap-2 min-w-0">
                            <span
                                className={`flex h-6.5 w-6.5 shrink-0 items-center justify-center rounded-full transition-colors ${
                                    searchOpen
                                        ? 'bg-[#1B365D] text-white'
                                        : 'bg-[#1B365D]/[0.08] text-[#1B365D] group-hover:bg-[#1B365D] group-hover:text-white'
                                }`}
                                aria-hidden="true"
                            >
                                <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.2}>
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M21 21l-4.35-4.35M11 19a8 8 0 100-16 8 8 0 000 16z" />
                                </svg>
                            </span>
                            <span className="hidden sm:inline md:hidden text-[12.5px] font-medium text-slate-500 group-hover:text-slate-800 truncate transition-colors">
                                Cari cepat…
                            </span>
                            <span className="hidden md:inline text-[12.5px] font-medium text-slate-500 group-hover:text-slate-800 truncate transition-colors">
                                Cari tenant, unit, LOO…
                            </span>
                        </span>
                        <span className="hidden sm:inline-flex items-center gap-1 shrink-0" aria-hidden="true">
                            <kbd className="inline-flex h-5 items-center rounded-md border border-slate-200/90 bg-[#F8FAFC] px-1.5 font-mono text-[10px] font-semibold text-slate-500 shadow-[0_1.5px_0_rgba(15,23,42,0.09)] group-hover:border-[#1B365D]/25 group-hover:bg-white group-hover:text-[#1B365D] transition-colors">
                                Ctrl
                            </kbd>
                            <kbd className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-md border border-slate-200/90 bg-[#F8FAFC] px-1 font-mono text-[10px] font-semibold text-slate-500 shadow-[0_1.5px_0_rgba(15,23,42,0.09)] group-hover:border-[#1B365D]/25 group-hover:bg-white group-hover:text-[#1B365D] transition-colors">
                                K
                            </kbd>
                        </span>
                    </button>
                    {canScan && (
                        <button
                            type="button"
                            onClick={onOpenScan}
                            className="h-9 w-9 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                            aria-label="Scan QR"
                        >
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3 7V5a2 2 0 012-2h2M17 3h2a2 2 0 012 2v2M21 17v2a2 2 0 01-2 2h-2M7 21H5a2 2 0 01-2-2v-2M3 12h18" />
                            </svg>
                        </button>
                    )}

                    <NotificationPopover
                        open={notifOpen}
                        onToggle={() => { setNotifOpen((prev) => !prev); setProfileOpen(false); }}
                        onClose={() => setNotifOpen(false)}
                        buttonRef={notifBtnRef}
                        containerRef={notifRef}
                    />

                    <span className="hidden sm:block h-5 w-px bg-slate-200 mx-1" aria-hidden="true" />

                    <div className="relative" ref={profileRef}>
                        <button
                            ref={profileBtnRef}
                            onClick={() => { setProfileOpen(!profileOpen); setNotifOpen(false); }}
                            className="flex items-center gap-2.5 h-10 pl-1.5 pr-2 rounded-lg hover:bg-slate-100/80 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                            aria-expanded={profileOpen}
                            aria-label="Menu pengguna"
                        >
                            {user?.photo_url ? (
                                <img src={user.photo_url} alt={user?.name ?? 'Foto pengguna'} className="w-8 h-8 rounded-full object-cover shrink-0 ring-1 ring-slate-200" />
                            ) : (
                                <span className="w-8 h-8 rounded-full bg-[#1B365D] text-white text-xs font-semibold flex items-center justify-center shrink-0" aria-hidden="true">
                                    {initials(user?.name ?? '?')}
                                </span>
                            )}
                            <span className="hidden sm:block text-left min-w-0 max-w-[160px] leading-tight">
                                <span className="block text-[13px] font-semibold text-slate-900 truncate">{user?.name}</span>
                                <span className="block text-[11px] font-medium text-slate-500 truncate" title={allRolesLabel}>{primaryRoleLabel}</span>
                            </span>
                            <svg className={`hidden sm:block w-4 h-4 text-slate-400 transition-transform ${profileOpen ? 'rotate-180' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M19 9l-7 7-7-7" />
                            </svg>
                        </button>
                        {profileOpen && (
                            <div className="absolute right-0 mt-2 w-64 bg-white rounded-xl border border-slate-200/90 shadow-[0_10px_30px_-5px_rgba(15,23,42,0.12)] z-30 overflow-hidden">
                                <div className="px-4 py-3 bg-[#F8FAFC] border-b border-slate-200/80 flex items-center gap-3">
                                    {user?.photo_url ? (
                                        <img src={user.photo_url} alt={user?.name ?? 'Foto pengguna'} className="w-9 h-9 rounded-full object-cover shrink-0 ring-1 ring-slate-200" />
                                    ) : (
                                        <span className="w-9 h-9 rounded-full bg-[#1B365D] text-white text-xs font-semibold flex items-center justify-center shrink-0" aria-hidden="true">
                                            {initials(user?.name ?? '?')}
                                        </span>
                                    )}
                                    <span className="min-w-0">
                                        <span className="block text-sm font-semibold text-slate-900 truncate">{user?.name}</span>
                                        <span className="block text-[11px] font-medium text-[#1B365D]/85 truncate">{allRolesLabel}</span>
                                        <span className="block text-xs text-slate-500 mt-0.5 truncate">{user?.branch?.name ?? 'Semua Cabang'} · <span className="font-mono">{user?.employee_number}</span></span>
                                    </span>
                                </div>
                                <div className="py-1.5">
                                    <Link
                                        href="/password/change"
                                        className="flex items-center gap-2.5 px-4 py-2.5 min-h-[40px] text-sm text-slate-700 row-interactive focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1B365D]"
                                    >
                                        <svg className="w-4 h-4 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                                            <path strokeLinecap="round" strokeLinejoin="round" d="M15 7a2 2 0 012 2m4 0a6 6 0 01-7.743 5.743L11 17H9v2H7v2H4a1 1 0 01-1-1v-2.586a1 1 0 01.293-.707l5.964-5.964A6 6 0 1121 9z" />
                                        </svg>
                                        Ubah Kata Sandi
                                    </Link>
                                    <form method="POST" action="/logout">
                                        <input type="hidden" name="_token" value={csrfToken} />
                                        <button
                                            type="submit"
                                            className="w-full flex items-center gap-2.5 px-4 py-2.5 min-h-[40px] text-sm text-red-600 hover:bg-red-50 transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-red-500"
                                        >
                                            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M17 16l4-4m0 0l-4-4m4 4H7m6 4v1a3 3 0 01-3 3H6a3 3 0 01-3-3V7a3 3 0 013-3h4a3 3 0 013 3v1" />
                                            </svg>
                                            Keluar
                                        </button>
                                    </form>
                                </div>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </header>
    );
}

function FlashBanner() {
    const { errors } = usePage().props;
    const errorMessages = Object.values(errors ?? {}).flat().filter(Boolean);
    if (errorMessages.length === 0) return null;

    return (
        <div className="shrink-0">
            <div className="bg-red-50 border-b border-red-100 text-red-700 text-sm px-4 sm:px-6 py-3" role="alert">
                <ul className="list-disc pl-5 space-y-0.5">
                    {errorMessages.slice(0, 5).map((msg, i) => <li key={i}>{msg}</li>)}
                </ul>
            </div>
        </div>
    );
}

import { Link } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { matchNavItem } from './navConfig';

/**
 * Satu baris navigasi sidebar (rail navy).
 *
 * - Mode terbuka: item aktif memakai permukaan dark-glass simetris (`bg-white/[0.12]`)
 *   dengan ring halus + indikator aksen presisi di sisi kiri, seragam di desktop
 *   maupun drawer mobile.
 * - Rail ciut: kotak ikon simetris `40×40px` dengan aksen kiri dan tooltip `fixed`
 *   berbayangan agar tidak terpotong scroll container.
 */
export default function NavItem({
    item,
    currentUrl,
    collapsed = false,
    badge = null,
    scrollTick = 0,
}) {
    const isActive = matchNavItem(item, currentUrl);
    const label = item.label;

    const linkRef = useRef(null);
    const [tipTop, setTipTop] = useState(null);

    useEffect(() => {
        setTipTop(null);
    }, [scrollTick, collapsed]);

    const showTip = () => {
        const el = linkRef.current;
        if (!el) return;
        const rect = el.getBoundingClientRect();
        const aside = el.closest('aside');
        const base = aside ? aside.getBoundingClientRect().top : 0;
        setTipTop(rect.top + rect.height / 2 - base);
    };
    const hideTip = () => setTipTop(null);

    const rowClass = collapsed
        ? `justify-center h-10 w-10 mx-auto rounded-lg ${
            isActive
                ? 'bg-white/[0.14] text-white ring-1 ring-inset ring-white/[0.18] shadow-[inset_0_1px_0_rgba(255,255,255,0.12)]'
                : 'text-white/65 hover:bg-white/[0.08] hover:text-white'
        }`
        : `gap-2.5 px-2.5 py-2 min-h-[38px] rounded-lg text-[13.5px] ${
            isActive
                ? 'bg-white/[0.12] text-white font-semibold ring-1 ring-inset ring-white/[0.14] shadow-[inset_0_1px_0_rgba(255,255,255,0.10)]'
                : 'text-white/75 font-normal hover:bg-white/[0.07] hover:text-white'
        }`;

    const badgeText = badge?.count > 99 ? '99+' : badge?.count;

    const expandedBadgeClass = isActive
        ? badge?.tone === 'urgent'
            ? 'bg-[#FF6B6B]/25 text-white ring-1 ring-inset ring-[#FF6B6B]/45'
            : badge?.tone === 'live'
                ? 'bg-emerald-400/25 text-emerald-100 ring-1 ring-inset ring-emerald-400/45'
                : 'bg-white/20 text-white'
        : badge?.tone === 'urgent'
            ? 'bg-[#FF6B6B]/20 text-[#FFB4B4] ring-1 ring-inset ring-[#FF6B6B]/30'
            : badge?.tone === 'live'
                ? 'bg-emerald-400/20 text-emerald-200 ring-1 ring-inset ring-emerald-400/30'
                : 'bg-white/10 text-white/75';

    const collapsedDotClass = badge?.liveDot
        ? 'bg-emerald-400 animate-pulse motion-reduce:animate-none'
        : badge?.tone === 'urgent'
            ? 'bg-[#FF6B6B]'
            : 'bg-white/80';

    return (
        <Link
            ref={linkRef}
            href={item.href}
            aria-label={collapsed ? (badge ? `${label}, ${badge.title}` : label) : undefined}
            aria-current={isActive ? 'page' : undefined}
            onMouseEnter={collapsed ? showTip : undefined}
            onMouseLeave={collapsed ? hideTip : undefined}
            onFocus={collapsed ? showTip : undefined}
            onBlur={collapsed ? hideTip : undefined}
            className={`group relative flex items-center transition-all duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${rowClass}`}
        >
            {isActive && (
                <span
                    aria-hidden="true"
                    className="absolute left-0 top-1/2 -translate-y-1/2 h-4 w-[3px] rounded-r-full bg-white"
                />
            )}

            {item.icon && (
                <span
                    className={`shrink-0 transition-colors ${collapsed
                        ? '[&>svg]:h-[18px] [&>svg]:w-[18px]'
                        : `[&>svg]:h-4 [&>svg]:w-4 ${isActive ? 'text-white' : 'text-white/55 group-hover:text-white/90'}`}`}
                    aria-hidden="true"
                >
                    {item.icon}
                </span>
            )}

            {collapsed && badge && (
                <span
                    aria-hidden="true"
                    className={`absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2 ring-[#0F1E36] ${collapsedDotClass}`}
                />
            )}

            {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}

            {!collapsed && badge && (
                <span
                    title={badge.title}
                    className="ml-auto shrink-0 flex items-center gap-1.5"
                >
                    {badge.liveDot && (
                        <span
                            className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse motion-reduce:animate-none"
                            aria-hidden="true"
                        />
                    )}
                    <span
                        className={`rounded-full px-1.5 py-0.5 text-[11px] font-mono font-semibold tabular-nums leading-none ${expandedBadgeClass}`}
                    >
                        {badgeText}
                    </span>
                </span>
            )}

            {collapsed && tipTop !== null && (
                <span
                    aria-hidden="true"
                    style={{ top: tipTop }}
                    className="pointer-events-none fixed left-full z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg border border-[#E2E5EA] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0F1E36] shadow-lg shadow-[#0F1E36]/15 animate-[fadeIn_120ms_ease-out] flex items-center gap-2"
                >
                    <span>{label}</span>
                    {badge?.count > 0 && (
                        <span className="rounded-full bg-[#0F1E36]/8 px-1.5 py-0.5 text-[10px] font-mono font-semibold tabular-nums text-[#0F1E36]">
                            {badgeText}
                        </span>
                    )}
                </span>
            )}
        </Link>
    );
}

import { Link } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { matchNavItem } from './navConfig';

/**
 * Satu baris navigasi sidebar Modern Corporate Enterprise (Executive Sapphire Descent 1A + Crisp Ivory Active Pill 2B + Micro-Polish 4A).
 *
 * - Rest: teks `13px font-medium text-white/78`, ikon `text-white/60`.
 * - Hover (Tenang): elevasi bersih `bg-white/[0.075]` (collapsed `bg-white/[0.08]`) tanpa border/bar samping, teks `text-white`.
 * - Active (2B Crisp Ivory Active Pill): kapsul putih gading `#F8FAFC` dengan teks `#0F2547 font-semibold`, ikon `#1B3F73`, serta badge kontras tinggi di atas permukaan terang.
 * - Rail ciut: kotak ikon `40×40px` + Dark Midnight tooltip.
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
        ? `justify-center h-10 w-10 mx-auto rounded-[7px] ${
            isActive
                ? 'bg-[#F8FAFC] text-[#0F2547] shadow-[0_2px_10px_-1px_rgba(4,12,28,0.36),inset_0_1px_0_rgba(255,255,255,0.9)]'
                : 'text-white/68 hover:bg-white/[0.08] hover:text-white'
        }`
        : `gap-2.5 px-2.5 py-2 min-h-[38px] rounded-[7px] text-[13px] tracking-[-0.01em] leading-snug ${
            isActive
                ? 'bg-[#F8FAFC] text-[#0F2547] font-semibold shadow-[0_2px_10px_-1px_rgba(4,12,28,0.34),inset_0_1px_0_rgba(255,255,255,0.9)]'
                : 'text-white/78 font-medium hover:bg-white/[0.075] hover:text-white'
        }`;

    const badgeText = badge?.count > 99 ? '99+' : badge?.count;

    const expandedBadgeClass = isActive
        ? (badge?.tone === 'urgent'
            ? 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200'
            : badge?.tone === 'live'
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                : 'bg-[#0F2547]/[0.09] text-[#0F2547] ring-1 ring-inset ring-[#0F2547]/15')
        : (badge?.tone === 'urgent'
            ? 'bg-[#EF4444]/22 text-[#FCA5A5] ring-1 ring-inset ring-[#F87171]/35'
            : badge?.tone === 'live'
                ? 'bg-emerald-400/18 text-emerald-200 ring-1 ring-inset ring-emerald-400/30'
                : 'bg-white/[0.10] text-white/82 ring-1 ring-inset ring-white/[0.08]');

    const collapsedDotClass = badge?.liveDot
        ? (isActive ? 'bg-emerald-500 animate-pulse motion-reduce:animate-none' : 'bg-emerald-400 animate-pulse motion-reduce:animate-none')
        : badge?.tone === 'urgent'
            ? (isActive ? 'bg-red-500' : 'bg-[#FF6B6B]')
            : (isActive ? 'bg-[#1B3F73]' : 'bg-white');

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
            className={`group relative flex items-center transition-[background-color,color,box-shadow] duration-100 ease-out motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 ${isActive ? 'focus-visible:outline-[#93C5FD]' : 'focus-visible:outline-white'} ${rowClass}`}
        >
            {item.icon && (
                <span
                    className={`shrink-0 transition-colors duration-100 ${collapsed
                        ? `[&>svg]:h-[19px] [&>svg]:w-[19px] ${isActive ? 'text-[#1B3F73] [&>svg]:[stroke-width:2.1]' : 'text-white/65 group-hover:text-white [&>svg]:[stroke-width:1.75]'}`
                        : `[&>svg]:h-[18px] [&>svg]:w-[18px] ${isActive ? 'text-[#1B3F73] [&>svg]:[stroke-width:2.1]' : 'text-white/60 group-hover:text-white/92 [&>svg]:[stroke-width:1.75]'}`}`}
                    aria-hidden="true"
                >
                    {item.icon}
                </span>
            )}

            {collapsed && badge && (
                <span
                    aria-hidden="true"
                    className={`absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2 ${isActive ? 'ring-[#F8FAFC]' : 'ring-[#102546]'} ${collapsedDotClass}`}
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
                            className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-500' : 'bg-emerald-300'} animate-pulse motion-reduce:animate-none`}
                            aria-hidden="true"
                        />
                    )}
                    <span
                        className={`rounded-[5px] min-w-[20px] text-center px-1.5 py-[3px] text-[10.5px] font-mono font-semibold tabular-nums leading-none ${expandedBadgeClass}`}
                    >
                        {badgeText}
                    </span>
                </span>
            )}

            {collapsed && tipTop !== null && (
                <span
                    aria-hidden="true"
                    style={{ top: tipTop }}
                    className="pointer-events-none fixed left-full z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-md border border-white/12 bg-[#081529] px-2.5 py-1.5 text-[11.5px] font-medium text-white shadow-[0_8px_20px_-4px_rgba(4,12,28,0.45)] animate-[railTipIn_110ms_ease-out]"
                >
                    <span className="flex items-center gap-2">
                        <span>{label}</span>
                        {badge && (
                            <span className="rounded-[4px] bg-white/12 px-1.5 py-0.5 text-[10px] font-mono font-semibold tabular-nums text-white/90">
                                {badgeText}
                            </span>
                        )}
                    </span>
                </span>
            )}
        </Link>
    );
}

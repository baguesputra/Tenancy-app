import { Link } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { matchNavItem } from './navConfig';

/**
 * Satu baris navigasi sidebar Modern Corporate Enterprise (A1 + T1: Crisp White + Executive Navy Active Pill).
 *
 * - Rest: teks `13px font-medium text-slate-600`, ikon `text-slate-400`.
 * - Hover: bersih tenang `bg-slate-100/80`, teks & ikon `#1B365D` tanpa garis samping.
 * - Active: pil **Executive Navy** (`from-[#1B365D] via-[#1E3D6B] to-[#264B82]`), teks `font-semibold text-white`, ikon `text-white`, badge & dot kontras tinggi.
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
                ? 'bg-gradient-to-br from-[#1B365D] to-[#264B82] text-white ring-1 ring-inset ring-white/10 shadow-[0_2px_8px_-2px_rgba(27,54,93,0.36)]'
                : 'text-slate-500 hover:bg-slate-100/80 hover:text-[#1B365D]'
        }`
        : `gap-2.5 px-2.5 py-2 min-h-[38px] rounded-[7px] text-[13px] tracking-[-0.01em] leading-snug ${
            isActive
                ? 'bg-gradient-to-r from-[#1B365D] via-[#1E3D6B] to-[#264B82] text-white font-semibold ring-1 ring-inset ring-white/10 shadow-[0_2px_8px_-2px_rgba(27,54,93,0.34)]'
                : 'text-slate-600 font-medium hover:bg-slate-100/80 hover:text-[#1B365D]'
        }`;

    const badgeText = badge?.count > 99 ? '99+' : badge?.count;

    const expandedBadgeClass = isActive
        ? (badge?.tone === 'urgent'
            ? 'bg-red-500/25 text-red-100 ring-1 ring-inset ring-red-300/45'
            : badge?.tone === 'live'
                ? 'bg-emerald-400/25 text-emerald-100 ring-1 ring-inset ring-emerald-300/45'
                : 'bg-white/18 text-white ring-1 ring-inset ring-white/20')
        : (badge?.tone === 'urgent'
            ? 'bg-red-50 text-red-600 ring-1 ring-inset ring-red-200/80'
            : badge?.tone === 'live'
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200/80'
                : 'bg-slate-100 text-slate-600');

    const collapsedDotClass = badge?.liveDot
        ? (isActive ? 'bg-emerald-300 animate-pulse motion-reduce:animate-none' : 'bg-emerald-500 animate-pulse motion-reduce:animate-none')
        : badge?.tone === 'urgent'
            ? (isActive ? 'bg-[#FF6B6B]' : 'bg-red-500')
            : (isActive ? 'bg-white' : 'bg-[#1B365D]');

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
            className={`group relative flex items-center transition-[background-color,color,box-shadow] duration-100 ease-out motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D] ${rowClass}`}
        >
            {item.icon && (
                <span
                    className={`shrink-0 transition-colors duration-100 ${collapsed
                        ? `[&>svg]:h-[19px] [&>svg]:w-[19px] ${isActive ? 'text-white [&>svg]:[stroke-width:2.05]' : 'text-slate-400 group-hover:text-[#1B365D] [&>svg]:[stroke-width:1.75]'}`
                        : `[&>svg]:h-[18px] [&>svg]:w-[18px] ${isActive ? 'text-white [&>svg]:[stroke-width:2.05]' : 'text-slate-400 group-hover:text-[#1B365D] [&>svg]:[stroke-width:1.75]'}`}`}
                    aria-hidden="true"
                >
                    {item.icon}
                </span>
            )}

            {collapsed && badge && (
                <span
                    aria-hidden="true"
                    className={`absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2 ${isActive ? 'ring-[#1B365D]' : 'ring-white'} ${collapsedDotClass}`}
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
                            className={`h-1.5 w-1.5 rounded-full ${isActive ? 'bg-emerald-300' : 'bg-emerald-500'} animate-pulse motion-reduce:animate-none`}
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
                    className="pointer-events-none fixed left-full z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-md border border-slate-800 bg-[#0F1E36] px-2.5 py-1.5 text-[11.5px] font-medium text-white shadow-[0_8px_20px_-4px_rgba(15,23,42,0.22)] animate-[railTipIn_110ms_ease-out]"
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

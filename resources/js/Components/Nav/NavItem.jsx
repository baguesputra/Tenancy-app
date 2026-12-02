import { Link } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { matchNavItem } from './navConfig';

/**
 * Satu baris navigasi sidebar (Midnight Sapphire `#11284B → #193866`, Konsep B4 + Hover Konsep A Architectural Left Rail + Active Opsi 3 Directional Light Wash).
 *
 * - Rest: teks `13px font-normal text-white/72`, ikon `text-white/52`.
 * - Hover (Konsep A): tint halus `bg-white/[0.05]` + hairline `ring-white/[0.09]` + rel preview kiri `2px` (`h-3.5 bg-white/50`).
 * - Active (Opsi 3): gradasi cahaya safir horizontal dari kiri ke kanan (`from-[#2D5CA0]/90 via-[#224780]/50 to-transparent`) yang memancar dari rel putih `3px` (`h-5 bg-white`) tanpa kotak kaku di sisi kanan; teks `font-semibold text-white`, ikon `text-white`.
 * - Rail ciut: kotak ikon simetris `40×40px` dengan sapuan cahaya directional yang sama + tooltip `fixed` horizontal.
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
                ? 'bg-gradient-to-r from-[#2D5CA0]/95 via-[#224780]/65 to-[#1D3E71]/30 text-white ring-1 ring-inset ring-white/[0.14]'
                : 'text-white/70 ring-1 ring-inset ring-transparent hover:bg-white/[0.06] hover:ring-white/[0.12] hover:text-white'
        }`
        : `gap-2.5 px-2.5 py-2 min-h-[38px] rounded-lg text-[13px] tracking-[-0.01em] leading-snug ${
            isActive
                ? 'bg-gradient-to-r from-[#2D5CA0]/90 via-[#224780]/50 to-transparent text-white font-semibold shadow-[inset_0_1px_0_rgba(255,255,255,0.08)]'
                : 'text-white/72 font-normal ring-1 ring-inset ring-transparent hover:bg-white/[0.05] hover:ring-white/[0.09] hover:text-white'
        }`;

    const badgeText = badge?.count > 99 ? '99+' : badge?.count;

    const expandedBadgeClass = isActive
        ? (badge?.tone === 'urgent'
            ? 'bg-[#FF6B6B]/30 text-white ring-1 ring-inset ring-[#FF8A8A]/60'
            : badge?.tone === 'live'
                ? 'bg-emerald-400/25 text-emerald-50 ring-1 ring-inset ring-emerald-300/50'
                : 'bg-white/18 text-white ring-1 ring-inset ring-white/22')
        : (badge?.tone === 'urgent'
            ? 'bg-[#FF6B6B]/25 text-white ring-1 ring-inset ring-[#FF6B6B]/50'
            : badge?.tone === 'live'
                ? 'bg-emerald-400/25 text-white ring-1 ring-inset ring-emerald-300/40'
                : 'bg-white/15 text-white/90');

    const collapsedDotClass = badge?.liveDot
        ? 'bg-emerald-400 animate-pulse motion-reduce:animate-none'
        : badge?.tone === 'urgent'
            ? 'bg-[#FF6B6B]'
            : 'bg-white';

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
            className={`group relative flex items-center transition-[background-color,color,box-shadow] duration-100 ease-out motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${rowClass}`}
        >
            <span
                aria-hidden="true"
                className={isActive
                    ? 'pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-5 w-[3px] rounded-r-full bg-white'
                    : 'pointer-events-none absolute left-0 top-1/2 -translate-y-1/2 h-3.5 w-[2px] rounded-r-full bg-white/50 origin-center scale-y-50 opacity-0 transition-[opacity,transform] duration-100 ease-out motion-reduce:transition-none group-hover:opacity-100 group-hover:scale-y-100 group-focus-visible:opacity-100 group-focus-visible:scale-y-100'}
            />

            {item.icon && (
                <span
                    className={`shrink-0 transition-colors duration-100 ${collapsed
                        ? `[&>svg]:h-[19px] [&>svg]:w-[19px] ${isActive ? 'text-white [&>svg]:[stroke-width:2.1]' : 'text-white/62 group-hover:text-white [&>svg]:[stroke-width:1.8]'}`
                        : `[&>svg]:h-[18px] [&>svg]:w-[18px] ${isActive ? 'text-white [&>svg]:[stroke-width:2.1]' : 'text-white/52 group-hover:text-white [&>svg]:[stroke-width:1.8]'}`}`}
                    aria-hidden="true"
                >
                    {item.icon}
                </span>
            )}

            {collapsed && badge && (
                <span
                    aria-hidden="true"
                    className={`absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2 ${isActive ? 'ring-[#244A86]' : 'ring-[#153059]'} ${collapsedDotClass}`}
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
                            className="h-1.5 w-1.5 rounded-full bg-emerald-300 animate-pulse motion-reduce:animate-none"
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
                    className="pointer-events-none fixed left-full z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-md border border-[#CBD7E6] bg-white px-2.5 py-1 text-[11.5px] font-medium text-[#11284B] shadow-[0_4px_12px_-2px_rgba(15,23,42,0.14)] animate-[railTipIn_110ms_ease-out]"
                >
                    <span className="flex items-center gap-2">
                        <span>{label}</span>
                        {badge && (
                            <span className="rounded bg-[#11284B]/10 px-1.5 py-0.5 text-[10px] font-mono font-semibold tabular-nums text-[#11284B]">
                                {badgeText}
                            </span>
                        )}
                    </span>
                </span>
            )}
        </Link>
    );
}

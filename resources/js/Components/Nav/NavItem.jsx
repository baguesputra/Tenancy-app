import { Link } from '@inertiajs/react';
import { useEffect, useRef, useState } from 'react';
import { matchNavItem } from './navConfig';

/**
 * Satu baris navigasi sidebar (Midnight Sapphire `#11284B → #193866`, Konsep B4 Architectural Layered Edge + Gaya A2 Solid White Pill).
 *
 * - Mode terbuka: teks `13px font-normal text-white/80` (dikalibrasi agar tidak *halation* di dark surface);
 *   item aktif memakai floating solid white pill simetris dengan teks `font-semibold` & ikon `#11284B`.
 * - Rail ciut: kotak ikon simetris `40×40px` + tooltip `fixed`.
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
                ? 'bg-white text-[#11284B] shadow-[0_4px_12px_-2px_rgba(4,12,28,0.35)]'
                : 'text-white/80 hover:bg-white/[0.12] hover:text-white'
        }`
        : `gap-2.5 px-2.5 py-2 min-h-[38px] text-[13px] tracking-[-0.01em] leading-snug ${
            isActive
                ? 'rounded-xl bg-white text-[#11284B] font-semibold shadow-[0_4px_14px_-4px_rgba(4,12,28,0.34),0_1px_3px_rgba(4,12,28,0.18)]'
                : 'rounded-lg text-white/80 font-normal hover:bg-white/[0.10] hover:text-white'
        }`;

    const badgeText = badge?.count > 99 ? '99+' : badge?.count;

    const expandedBadgeClass = isActive
        ? (badge?.tone === 'urgent'
            ? 'bg-red-50 text-red-700 ring-1 ring-inset ring-red-200'
            : badge?.tone === 'live'
                ? 'bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-200'
                : 'bg-[#11284B]/10 text-[#11284B] ring-1 ring-inset ring-[#11284B]/15')
        : (badge?.tone === 'urgent'
            ? 'bg-[#FF6B6B]/25 text-white ring-1 ring-inset ring-[#FF6B6B]/50'
            : badge?.tone === 'live'
                ? 'bg-emerald-400/25 text-white ring-1 ring-inset ring-emerald-300/40'
                : 'bg-white/20 text-white');

    const collapsedDotClass = badge?.liveDot
        ? 'bg-emerald-400 animate-pulse motion-reduce:animate-none'
        : badge?.tone === 'urgent'
            ? 'bg-[#FF6B6B]'
            : isActive
                ? 'bg-[#11284B]'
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
            className={`group relative flex items-center transition-all duration-150 motion-reduce:transition-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white ${rowClass}`}
        >
            {item.icon && (
                <span
                    className={`shrink-0 transition-colors ${collapsed
                        ? `[&>svg]:h-[19px] [&>svg]:w-[19px] ${isActive ? 'text-[#11284B] [&>svg]:[stroke-width:2.1]' : '[&>svg]:[stroke-width:1.8]'}`
                        : `[&>svg]:h-[18px] [&>svg]:w-[18px] ${isActive ? 'text-[#11284B] [&>svg]:[stroke-width:2.1]' : 'text-white/70 group-hover:text-white [&>svg]:[stroke-width:1.8]'}`}`}
                    aria-hidden="true"
                >
                    {item.icon}
                </span>
            )}

            {collapsed && badge && (
                <span
                    aria-hidden="true"
                    className={`absolute top-1.5 right-1.5 h-2 w-2 rounded-full ring-2 ${isActive ? 'ring-white' : 'ring-[#153059]'} ${collapsedDotClass}`}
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
                            className={`h-1.5 w-1.5 rounded-full animate-pulse motion-reduce:animate-none ${isActive ? 'bg-emerald-500' : 'bg-emerald-300'}`}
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
                    className="pointer-events-none fixed left-full z-50 ml-2.5 -translate-y-1/2 whitespace-nowrap rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-[#11284B] shadow-lg animate-[fadeIn_120ms_ease-out]"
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

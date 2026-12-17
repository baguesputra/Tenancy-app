import { usePage } from '@inertiajs/react';

const LEGACY_APP_NAME_PATTERN = /^(laravel|tenant(\s+app|\s+management(\s+system)?)?|tenancy|tms)$/i;

export function resolveBrandName(rawName) {
    const trimmed = String(rawName ?? '').trim();
    if (!trimmed || LEGACY_APP_NAME_PATTERN.test(trimmed)) {
        return 'ISAT 2.0';
    }

    return trimmed;
}

/**
 * Splits a brand string like "ISAT 2.0" into base wordmark (`head` / optional CamelCase `tail`)
 * and trailing version pill (`2.0`) while keeping uppercase acronyms intact.
 */
export function parseBrand(name) {
    const trimmed = String(name ?? '').trim();
    const versionMatch = trimmed.match(/^(.*?)\s+(v?\d+(?:\.\d+)+)$/i);
    const base = (versionMatch ? versionMatch[1] : trimmed).trim();
    const version = versionMatch ? versionMatch[2] : null;

    const camelBoundary = base.search(/[a-z][A-Z]/);
    if (camelBoundary !== -1) {
        return {
            head: base.slice(0, camelBoundary + 1),
            tail: base.slice(camelBoundary + 1),
            version,
        };
    }

    return { head: base, tail: null, version };
}

/**
 * Pure brand mark safe to render both inside Inertia pages (`AppLogo`)
 * and outside Inertia context (e.g. `ErrorBoundary`).
 */
export function BrandMark({
    variant = 'surface',
    compact = false,
    badge,
    subtitle,
    name,
    className = '',
}) {
    const displayName = resolveBrandName(name);
    const { head, tail, version } = parseBrand(displayName);
    const effectiveBadge = badge ?? version;
    const onPanel = variant === 'panel';

    return (
        <span className={`flex min-w-0 items-center gap-2.5 ${className}`.trim()}>
            {onPanel ? (
                compact ? (
                    <span className="flex h-7 w-8 shrink-0 items-center justify-center rounded-[5px] bg-white px-1 shadow-[0_1px_3px_rgba(4,12,28,0.22)]">
                        <img
                            src="/images/logo.png"
                            alt={displayName}
                            className="h-3.5 w-auto max-w-full object-contain"
                        />
                    </span>
                ) : (
                    <span className="flex h-9 shrink-0 items-center justify-center rounded-[7px] bg-white px-2 shadow-[0_1px_3px_rgba(4,12,28,0.20)] ring-1 ring-white/20">
                        <img
                            src="/images/logo.png"
                            alt={displayName}
                            className="h-[24px] w-auto max-w-[60px] object-contain"
                        />
                    </span>
                )
            ) : (
                <img
                    src="/images/logo.png"
                    alt={displayName}
                    className="h-9 w-auto shrink-0 object-contain"
                    onError={(e) => {
                        e.currentTarget.style.display = 'none';
                    }}
                />
            )}

            {!compact && (
                <span className="flex min-w-0 flex-col leading-tight">
                    <span className="flex min-w-0 items-center gap-1.5">
                        <span
                            className={`truncate tracking-tight ${
                                onPanel
                                    ? 'text-[15px] font-bold tracking-[-0.02em] text-white'
                                    : 'text-base font-bold text-slate-900'
                            }`}
                        >
                            {head}
                            {tail && (
                                <span className={onPanel ? 'font-normal text-slate-300' : 'text-[#1B365D]'}>
                                    {tail}
                                </span>
                            )}
                        </span>
                        {effectiveBadge && (
                            <span
                                className={`shrink-0 rounded-full border px-1.5 py-0.5 font-mono text-[10px] leading-none font-semibold tracking-tight tabular-nums ${
                                    onPanel
                                        ? 'border-[#F5B749]/40 bg-[#F5B749]/15 text-[#F5B749]'
                                        : 'border-[#1B365D]/20 bg-[#1B365D]/[0.07] text-[#1B365D]'
                                }`}
                            >
                                {effectiveBadge}
                            </span>
                        )}
                    </span>
                    {subtitle && (
                        <span
                            className={`truncate mt-0.5 ${
                                onPanel
                                    ? 'text-[10.5px] font-medium tracking-[0.015em] text-white/70'
                                    : 'text-[11px] font-medium text-slate-500'
                            }`}
                        >
                            {subtitle}
                        </span>
                    )}
                </span>
            )}
        </span>
    );
}

export default function AppLogo(props) {
    const { props: pageProps } = usePage();

    return <BrandMark {...props} name={props.name ?? pageProps?.name} />;
}

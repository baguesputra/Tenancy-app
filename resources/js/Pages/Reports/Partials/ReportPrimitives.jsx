export function formatNumber(value, decimals = 0) {
    if (value === null || value === undefined || value === '') return '—';
    const num = Number(value);
    if (Number.isNaN(num)) return '—';
    return num.toLocaleString('id-ID', {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
    });
}

export function formatRupiah(value) {
    if (value === null || value === undefined || value === '') return '—';
    const num = Number(value);
    if (Number.isNaN(num)) return '—';
    return `Rp ${Math.round(num).toLocaleString('id-ID')}`;
}

export function formatPct(value) {
    if (value === null || value === undefined || value === '') return '—';
    const num = Number(value);
    if (Number.isNaN(num)) return '—';
    return `${num.toLocaleString('id-ID', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}%`;
}

const TONE_VALUE_CLASS = {
    default: 'text-slate-900',
    primary: 'text-[#1B365D]',
    success: 'text-emerald-700',
    warning: 'text-amber-700',
    danger: 'text-[#D64545]',
};

/**
 * Strip metrik horizontal Crisp White + Neutral Zinc Hairline (maks. 4-5 kartu ringkas).
 */
export function KpiStrip({ items = [] }) {
    if (!items.length) return null;
    const colsClass = items.length >= 5
        ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
        : items.length === 4
            ? 'grid-cols-2 lg:grid-cols-4'
            : items.length === 3
                ? 'grid-cols-1 sm:grid-cols-3'
                : 'grid-cols-1 sm:grid-cols-2';

    return (
        <div className={`grid overflow-hidden rounded-lg border border-[#E4E4E7] bg-[#E4E4E7] gap-px shadow-[0_1px_2px_rgba(9,9,11,0.03)] ${colsClass}`}>
            {items.map((item) => (
                <div key={item.label} className="bg-white px-4 py-3.5">
                    <p className="text-[11px] font-medium uppercase tracking-[0.04em] text-slate-500 truncate">
                        {item.label}
                    </p>
                    <p className={`mt-1 font-mono text-xl font-bold tracking-tight tabular-nums ${TONE_VALUE_CLASS[item.tone ?? 'default']}`}>
                        {item.value}
                    </p>
                    {item.hint && (
                        <p className="mt-1 text-[11px] text-slate-500 truncate" title={item.hint}>
                            {item.hint}
                        </p>
                    )}
                </div>
            ))}
        </div>
    );
}

/**
 * Kartu bagian laporan berbingkai Zinc hairline yang konsisten di seluruh tab.
 */
export function SectionCard({ title, description = null, badge = null, action = null, children, bodyClassName = 'p-5' }) {
    return (
        <section className="overflow-hidden rounded-lg surface-card">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECECEF] bg-white px-5 py-3.5">
                <div className="min-w-0">
                    <h2 className="text-sm font-bold text-slate-900 sm:text-[15px]">{title}</h2>
                    {description && <p className="mt-0.5 text-xs text-slate-500">{description}</p>}
                </div>
                <div className="flex shrink-0 items-center gap-2">
                    {badge}
                    {action}
                </div>
            </div>
            <div className={bodyClassName}>{children}</div>
        </section>
    );
}

/**
 * Daftar bar horizontal SVG/CSS untuk perbandingan rasio / distribusi antar kategori.
 */
export function HorizontalBarList({ rows = [], barTone = 'bg-[#1B365D]', emptyText = 'Belum ada data untuk periode ini.' }) {
    if (!rows.length) {
        return <p className="py-4 text-center text-xs text-slate-500">{emptyText}</p>;
    }

    const maxVal = Math.max(...rows.map((r) => Number(r.barValue ?? r.pct ?? 0)), 1);

    return (
        <div className="space-y-3">
            {rows.map((row) => {
                const rawVal = Number(row.barValue ?? row.pct ?? 0);
                const widthPct = row.isPct
                    ? Math.min(100, Math.max(0, rawVal))
                    : Math.min(100, Math.max(0, (rawVal / maxVal) * 100));
                const tone = row.barTone ?? barTone;

                return (
                    <div key={row.key ?? row.label}>
                        <div className="mb-1 flex items-baseline justify-between gap-3 text-xs">
                            <span className="min-w-0 truncate font-medium text-slate-800" title={row.label}>
                                {row.label}
                            </span>
                            <span className="shrink-0 font-mono font-semibold tabular-nums text-slate-900">
                                {row.displayValue}
                            </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-100 ring-1 ring-inset ring-zinc-200/70">
                            <div
                                className={`h-full rounded-full transition-all duration-300 ${tone}`}
                                style={{ width: `${widthPct}%` }}
                            />
                        </div>
                        {row.subLabel && (
                            <p className="mt-1 text-[11px] text-slate-500">{row.subLabel}</p>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

/**
 * Stacked proportion bar untuk membandingkan segmen (mis. Terisi vs Kosong).
 */
export function StackedRatioBar({ segments = [] }) {
    const total = segments.reduce((sum, s) => sum + Number(s.value ?? 0), 0);
    if (total <= 0) {
        return <div className="h-3 w-full rounded-full bg-zinc-100" />;
    }

    return (
        <div>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-zinc-100 ring-1 ring-inset ring-zinc-200/70">
                {segments.map((seg) => {
                    const pct = (Number(seg.value ?? 0) / total) * 100;
                    if (pct <= 0) return null;
                    return (
                        <div
                            key={seg.label}
                            className={`${seg.color} h-full transition-all duration-300`}
                            style={{ width: `${pct}%` }}
                            title={`${seg.label}: ${seg.value}`}
                        />
                    );
                })}
            </div>
            <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600">
                {segments.map((seg) => (
                    <span key={seg.label} className="inline-flex items-center gap-1.5">
                        <span className={`h-2 w-2 rounded-full ${seg.color}`} aria-hidden="true" />
                        <span>{seg.label}:</span>
                        <strong className="font-mono tabular-nums text-slate-900">{seg.display ?? seg.value}</strong>
                    </span>
                ))}
            </div>
        </div>
    );
}

/**
 * Grafik tren vertikal SVG murni (tanpa library chart berat).
 */
export function VerticalTrendChart({ items = [], valueKey = 'compliance_pct', labelKey = 'label', unitSuffix = '%', maxScale = 100 }) {
    if (!items.length) {
        return <p className="py-6 text-center text-xs text-slate-500">Belum ada data tren periode ini.</p>;
    }

    const computedMax = maxScale ?? Math.max(...items.map((i) => Number(i[valueKey] ?? 0)), 1);

    return (
        <div className="grid grid-cols-6 gap-2 sm:gap-3 pt-2">
            {items.map((item) => {
                const val = Number(item[valueKey] ?? 0);
                const heightPct = computedMax > 0 ? Math.min(100, Math.max(4, Math.round((val / computedMax) * 100))) : 4;
                const tone = val >= 85 ? 'bg-[#1B365D]' : val >= 70 ? 'bg-amber-500' : val > 0 ? 'bg-[#D64545]' : 'bg-zinc-200';

                return (
                    <div key={item.month_key ?? item[labelKey]} className="flex flex-col items-center">
                        <span className="mb-1.5 font-mono text-[11px] font-semibold tabular-nums text-slate-800">
                            {val > 0 ? `${formatNumber(val, 1)}${unitSuffix}` : '—'}
                        </span>
                        <div className="flex h-28 w-full max-w-[44px] items-end rounded-md bg-zinc-50 p-1 ring-1 ring-inset ring-zinc-200/70">
                            <div
                                className={`w-full rounded-sm transition-all duration-300 ${val === 0 ? 'bg-zinc-200' : tone}`}
                                style={{ height: `${val === 0 ? 4 : heightPct}%` }}
                            />
                        </div>
                        <span className="mt-1.5 text-center text-[11px] font-medium text-slate-600 truncate w-full">
                            {item[labelKey]}
                        </span>
                        <span className="font-mono text-[10px] text-slate-400 tabular-nums">
                            {item.inspections_count ?? 0} sidak
                        </span>
                    </div>
                );
            })}
        </div>
    );
}

const colorMap = {
    gray: { solid: 'bg-slate-100 text-slate-700 ring-slate-500/20', outline: 'border border-slate-300 text-slate-700 ring-0', soft: 'bg-slate-50 text-slate-700 ring-slate-500/15' },
    slate: { solid: 'bg-slate-100 text-slate-700 ring-slate-500/20', outline: 'border border-slate-300 text-slate-700 ring-0', soft: 'bg-slate-50 text-slate-700 ring-slate-500/15' },
    green: { solid: 'bg-emerald-50 text-emerald-800 ring-emerald-600/20', outline: 'border border-emerald-400 text-emerald-800 ring-0', soft: 'bg-emerald-50/70 text-emerald-800 ring-emerald-600/15' },
    yellow: { solid: 'bg-amber-50 text-amber-900 ring-amber-600/25', outline: 'border border-amber-400 text-amber-900 ring-0', soft: 'bg-amber-50/70 text-amber-900 ring-amber-600/20' },
    red: { solid: 'bg-rose-50 text-rose-800 ring-rose-600/20', outline: 'border border-rose-400 text-rose-800 ring-0', soft: 'bg-rose-50/70 text-rose-800 ring-rose-600/15' },
    blue: { solid: 'bg-sky-50 text-sky-800 ring-sky-600/20', outline: 'border border-sky-400 text-sky-800 ring-0', soft: 'bg-sky-50/70 text-sky-800 ring-sky-600/15' },
    amber: { solid: 'bg-amber-50 text-amber-900 ring-amber-600/25', outline: 'border border-amber-400 text-amber-900 ring-0', soft: 'bg-amber-50/70 text-amber-900 ring-amber-600/20' },
    indigo: { solid: 'bg-indigo-50 text-indigo-800 ring-indigo-600/20', outline: 'border border-indigo-400 text-indigo-800 ring-0', soft: 'bg-indigo-50/70 text-indigo-800 ring-indigo-600/15' },
    cyan: { solid: 'bg-cyan-50 text-cyan-800 ring-cyan-600/20', outline: 'border border-cyan-400 text-cyan-800 ring-0', soft: 'bg-cyan-50/70 text-cyan-800 ring-cyan-600/15' },
    coral: { solid: 'bg-[#FF6B6B]/12 text-[#C83737] ring-[#FF6B6B]/30', outline: 'border border-[#FF6B6B] text-[#C83737] ring-0', soft: 'bg-[#FF6B6B]/8 text-[#C83737] ring-[#FF6B6B]/25' },
    violet: { solid: 'bg-violet-50 text-violet-800 ring-violet-600/20', outline: 'border border-violet-400 text-violet-800 ring-0', soft: 'bg-violet-50/70 text-violet-800 ring-violet-600/15' },
};

const dotColorMap = {
    gray: 'bg-slate-400',
    slate: 'bg-slate-400',
    green: 'bg-emerald-500',
    yellow: 'bg-amber-500',
    amber: 'bg-amber-500',
    red: 'bg-rose-500',
    blue: 'bg-sky-500',
    indigo: 'bg-indigo-500',
    cyan: 'bg-cyan-500',
    coral: 'bg-[#FF6B6B]',
    violet: 'bg-violet-500',
};

const sizeMap = {
    sm: 'text-[11px] leading-4 px-2 py-0.5',
    md: 'text-xs px-2.5 py-0.5',
    lg: 'text-sm px-3 py-1',
};

export default function Badge({ color = 'gray', variant = 'solid', size = 'md', dot = false, children, className = '' }) {
    const baseStyles = 'inline-flex items-center gap-1.5 font-semibold rounded-md whitespace-nowrap ring-1 ring-inset';
    const colorStyles = colorMap[color]?.[variant] || colorMap.gray[variant];
    const sizeStyles = sizeMap[size] || sizeMap.md;
    const dotClass = dotColorMap[color] || dotColorMap.gray;

    return (
        <span className={`${baseStyles} ${colorStyles} ${sizeStyles} ${className}`}>
            {dot && <span className={`h-1.5 w-1.5 rounded-full shrink-0 ${dotClass}`} aria-hidden="true" />}
            {children}
        </span>
    );
}

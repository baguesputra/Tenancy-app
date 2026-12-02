export default function StatFilter({ stats = [], activeKey = '', onSelect, columns = 'grid-cols-2 sm:grid-cols-4' }) {
    return (
        <div className={`grid ${columns} gap-2.5 sm:gap-3 mb-4`}>
            {stats.map((s) => {
                const active = activeKey === s.key;
                return (
                    <button
                        key={s.label}
                        type="button"
                        onClick={() => onSelect(s.key)}
                        aria-pressed={active}
                        className={`relative text-left rounded-xl border px-3.5 sm:px-4 py-3 shadow-[0_1px_3px_rgba(15,23,42,0.06),0_6px_16px_-6px_rgba(15,23,42,0.07)] transition-all focus-visible:outline-2 focus-visible:outline-[#1B365D] ${active ? 'bg-[#1B365D]/[0.05] border-[#1B365D]/60 ring-1 ring-[#1B365D]/20' : 'bg-white border-slate-200 card-interactive'}`}
                    >
                        {active && (
                            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1B365D]" />
                        )}
                        <span className={`flex items-center gap-1.5 text-xs font-semibold ${active ? 'text-[#1B365D]' : 'text-slate-600'}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
                            {s.label}
                        </span>
                        <span className={`block text-lg sm:text-xl font-semibold font-mono mt-1 tabular-nums ${active ? 'text-[#1B365D]' : 'text-slate-900'}`}>{s.value}</span>
                    </button>
                );
            })}
        </div>
    );
}

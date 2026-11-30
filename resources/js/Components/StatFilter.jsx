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
                        className={`relative text-left bg-white rounded-xl border px-3.5 sm:px-4 py-3 shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_-1px_rgba(15,23,42,0.03)] transition-all focus-visible:outline-2 focus-visible:outline-[#0F1E36] ${active ? 'border-[#0F1E36] ring-1 ring-[#0F1E36]' : 'border-slate-200 card-interactive'}`}
                    >
                        {active && (
                            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-[#0F1E36]" />
                        )}
                        <span className={`flex items-center gap-1.5 text-xs font-semibold ${active ? 'text-[#0F1E36]' : 'text-slate-600'}`}>
                            <span className={`w-1.5 h-1.5 rounded-full ${s.dot}`} aria-hidden="true" />
                            {s.label}
                        </span>
                        <span className={`block text-lg sm:text-xl font-semibold font-mono mt-1 tabular-nums ${active ? 'text-[#0F1E36]' : 'text-slate-900'}`}>{s.value}</span>
                    </button>
                );
            })}
        </div>
    );
}

export default function StatFilter({ stats = [], activeKey = '', onSelect, columns = 'grid-cols-2 sm:grid-cols-4' }) {
    return (
        <div className={`grid ${columns} overflow-hidden rounded-lg surface-card divide-y sm:divide-y-0 sm:divide-x divide-[#E4EAF2] mb-4`}>
            {stats.map((s) => {
                const active = activeKey === s.key;
                return (
                    <button
                        key={s.label}
                        type="button"
                        onClick={() => onSelect(s.key)}
                        aria-pressed={active}
                        className={`relative flex items-baseline justify-between gap-2 px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${
                            active ? 'bg-[#F7FAFE]' : 'bg-white hover:bg-[#FAFBFD]'
                        }`}
                    >
                        {active && (
                            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1B365D]" />
                        )}
                        <span className={`text-xs truncate ${active ? 'text-[#1B365D] font-semibold' : 'text-slate-600 font-medium'}`}>
                            {s.label}
                        </span>
                        <span className={`text-base font-semibold font-mono leading-none tabular-nums shrink-0 ${active ? 'text-[#1B365D]' : 'text-slate-900'}`}>
                            {s.value}
                        </span>
                    </button>
                );
            })}
        </div>
    );
}

/** Strip metrik ringkas satu baris — padat, presisi, tanpa kotak kosong berlebih. */
export default function StatTiles({ items = [], className = '' }) {
    return (
        <dl className={`mb-4 grid grid-cols-2 sm:grid-cols-3 overflow-hidden rounded-lg surface-card divide-y sm:divide-y-0 sm:divide-x divide-[#E4EAF2] ${className}`}>
            {items.map((item) => (
                <div key={item.label} className="flex items-baseline justify-between gap-3 bg-white px-4 py-3">
                    <div className="min-w-0">
                        <dt className="text-xs font-medium text-slate-500">{item.label}</dt>
                        {item.hint && <dd className="mt-0.5 text-[11px] text-slate-400">{item.hint}</dd>}
                    </div>
                    <dd className="text-lg font-semibold font-mono leading-none tabular-nums text-slate-900 shrink-0">{item.value}</dd>
                </div>
            ))}
        </dl>
    );
}

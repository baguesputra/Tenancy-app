/** Satu strip ringkasan: angka dan labelnya dibagi garis, bukan kartu terpisah. */
export default function StatTiles({ items = [], className = '' }) {
    return (
        <div className={`mb-4 overflow-hidden rounded-lg border border-[#CBD5E1] bg-[#CBD5E1] shadow-[0_1px_2px_rgba(15,30,54,0.05)] ${className}`}>
            <dl className="grid grid-cols-2 gap-px sm:grid-cols-3">
                {items.map((item) => (
                    <div key={item.label} className="bg-white px-4 py-3">
                        <dt className="text-xs font-semibold text-slate-600">{item.label}</dt>
                        <dd className="mt-1 text-xl font-semibold font-mono tabular-nums text-slate-900">{item.value}</dd>
                        {item.hint && <dd className="mt-0.5 text-xs text-slate-500">{item.hint}</dd>}
                    </div>
                ))}
            </dl>
        </div>
    );
}

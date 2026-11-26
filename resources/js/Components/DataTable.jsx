export default function DataTable({ columns, footer, children, caption, compact = false, empty = null }) {
    const thPadding = compact ? 'px-4 py-2.5' : 'px-5 py-3';

    return (
        <div className="overflow-hidden rounded-lg border border-[#CBD5E1] bg-white shadow-[0_1px_2px_rgba(15,30,54,0.05)]">
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    {caption && <caption className="sr-only">{caption}</caption>}
                    <thead>
                        <tr className="border-b border-[#CBD5E1] bg-[#F1F5F9]">
                            {columns.map((col) => (
                                <th
                                    key={col.key}
                                    scope="col"
                                    className={`whitespace-nowrap ${thPadding} text-left text-[11px] font-bold uppercase tracking-wider text-slate-700 ${col.className ?? ''}`}
                                >
                                    {col.label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200">
                        {children}
                    </tbody>
                </table>
            </div>

            {empty}

            {footer && (
                <div className="border-t border-[#CBD5E1] bg-[#F8FAFC]">
                    {footer}
                </div>
            )}
        </div>
    );
}

export default function DataTable({ columns, footer, children, caption, compact = false, empty = null }) {
    const thPadding = compact ? 'px-4 py-2.5' : 'px-5 py-3';

    return (
        <div className="overflow-hidden rounded-xl surface-card">
            <div className="overflow-x-auto">
                <table className="w-full text-sm">
                    {caption && <caption className="sr-only">{caption}</caption>}
                    <thead>
                        <tr className="border-b border-slate-200 bg-white">
                            {columns.map((col) => (
                                <th
                                    key={col.key}
                                    scope="col"
                                    className={`whitespace-nowrap ${thPadding} text-left text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500 ${col.className ?? ''}`}
                                >
                                    {col.label}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                        {children}
                    </tbody>
                </table>
            </div>

            {empty}

            {footer && (
                <div className="border-t border-slate-200/80 bg-white">
                    {footer}
                </div>
            )}
        </div>
    );
}

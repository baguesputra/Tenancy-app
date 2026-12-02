const alignClassMap = {
    left: 'text-left',
    center: 'text-center',
    right: 'text-right',
};

export default function DataTable({
    columns,
    footer,
    children,
    caption,
    compact = true,
    striped = true,
    stickyHeader = false,
    empty = null,
    className = '',
}) {
    const thPadding = compact ? 'px-3.5 py-2.5' : 'px-5 py-3';
    const hasColumnWidths = columns.some((col) => col.width);

    return (
        <div className={`overflow-hidden rounded-xl surface-card ${className}`}>
            <div className="overflow-x-auto">
                <table className={`w-full text-[13px] ${striped ? 'table-enterprise-zebra' : ''}`}>
                    {caption && <caption className="sr-only">{caption}</caption>}
                    {hasColumnWidths && (
                        <colgroup>
                            {columns.map((col) => (
                                <col key={col.key} style={col.width ? { width: col.width } : undefined} />
                            ))}
                        </colgroup>
                    )}
                    <thead>
                        <tr className={`border-b border-slate-200 bg-[#F8FAFC] ${stickyHeader ? 'sticky top-0 z-10' : ''}`}>
                            {columns.map((col) => {
                                const alignClass = col.align ? (alignClassMap[col.align] ?? 'text-left') : 'text-left';
                                return (
                                    <th
                                        key={col.key}
                                        scope="col"
                                        className={`whitespace-nowrap ${thPadding} ${alignClass} text-[11px] font-bold uppercase tracking-[0.06em] text-slate-600 ${col.className ?? ''}`}
                                    >
                                        {col.label}
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200/70 bg-white">
                        {children}
                    </tbody>
                </table>
            </div>

            {empty}

            {footer && (
                <div className="border-t border-slate-200 bg-[#F8FAFC]">
                    {footer}
                </div>
            )}
        </div>
    );
}

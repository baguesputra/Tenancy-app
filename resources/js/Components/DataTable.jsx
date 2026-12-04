const alignClassMap = {
    left: 'text-left',
    center: 'text-center',
    right: 'text-right',
};

export default function DataTable({
    columns,
    summary = null,
    toolbar = null,
    footer,
    children,
    caption,
    compact = true,
    striped = false,
    stickyHeader = false,
    fixed = false,
    empty = null,
    className = '',
    embedded = false,
}) {
    const thPadding = compact ? 'px-4 py-2.5' : 'px-5 py-3';
    const hasColumnWidths = columns.some((col) => col.width);

    const content = (
        <>
            {summary && (
                <div className="border-b border-[#E4EAF2] bg-white">
                    {summary}
                </div>
            )}

            {toolbar && (
                <div className="border-b border-[#E4EAF2] bg-white px-4 py-3">
                    {toolbar}
                </div>
            )}

            <div className="overflow-x-auto">
                <table className={`w-full text-[13px] ${fixed ? 'table-fixed' : ''} ${striped ? 'table-enterprise-zebra' : ''}`}>
                    {caption && <caption className="sr-only">{caption}</caption>}
                    {hasColumnWidths && (
                        <colgroup>
                            {columns.map((col) => (
                                <col key={col.key} style={col.width ? { width: col.width } : undefined} />
                            ))}
                        </colgroup>
                    )}
                    <thead>
                        <tr className={`border-b-[1.5px] border-[#CBD7E6] bg-white ${stickyHeader ? 'sticky top-0 z-10' : ''}`}>
                            {columns.map((col) => {
                                const alignClass = col.align ? (alignClassMap[col.align] ?? 'text-left') : 'text-left';
                                return (
                                    <th
                                        key={col.key}
                                        scope="col"
                                        className={`whitespace-nowrap ${thPadding} ${alignClass} text-[11.5px] font-semibold tracking-[0.01em] text-[#1B365D]/80 ${col.className ?? ''}`}
                                    >
                                        {col.label}
                                    </th>
                                );
                            })}
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EBF0F6] bg-white">
                        {children}
                    </tbody>
                </table>
            </div>

            {empty}

            {footer && (
                <div className="border-t border-[#E4EAF2] bg-white">
                    {footer}
                </div>
            )}
        </>
    );

    if (embedded) {
        return <div className={className}>{content}</div>;
    }

    return (
        <div className={`overflow-hidden rounded-lg surface-card ${className}`}>
            {content}
        </div>
    );
}

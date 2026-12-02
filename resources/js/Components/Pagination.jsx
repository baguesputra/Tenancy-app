import { Link } from '@inertiajs/react';

function stripLabel(html) {
    const text = String(html ?? '').replace(/<[^>]*>/g, '').trim();
    if (/previous/i.test(text)) return 'Halaman sebelumnya';
    if (/next/i.test(text)) return 'Halaman berikutnya';
    return text ? `Halaman ${text}` : 'Navigasi halaman';
}

export default function Pagination({ meta, links }) {
    if (!meta || meta.last_page <= 1) return null;

    return (
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 px-4 py-2.5">
            <p className="text-xs text-slate-500 font-mono tabular-nums">
                Menampilkan <span className="font-semibold text-slate-700">{meta.from}–{meta.to}</span> dari <span className="font-semibold text-slate-700">{meta.total}</span>
            </p>
            <div className="flex flex-wrap gap-1">
                {links.map((link, idx) => (
                    <Link
                        key={idx}
                        href={link.url || '#'}
                        preserveScroll
                        aria-label={stripLabel(link.label)}
                        aria-current={link.active ? 'page' : undefined}
                        className={`min-w-[36px] min-h-[36px] sm:min-w-[32px] sm:min-h-[32px] px-2 flex items-center justify-center rounded-lg text-xs font-medium font-mono tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]
                            ${link.active ? 'bg-[#1B365D] text-white shadow-xs' : 'border border-transparent text-slate-600 hover:border-[#DCE4F0] hover:bg-[#F2F6FC] hover:text-[#1B365D]'}
                            ${!link.url ? 'opacity-30 pointer-events-none' : ''}`}
                        dangerouslySetInnerHTML={{ __html: link.label }}
                    />
                ))}
            </div>
        </div>
    );
}

/**
 * Header seragam: judul halaman + deskripsi, status di bawahnya, aksi di kanan.
 * Judul adalah satu-satunya h1 di layar, jadi rail dan hub tidak mengulangnya.
 */
export default function PageHeader({ eyebrow = null, title, description, meta = null, actions = null }) {
    return (
        <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div className="min-w-0">
                {eyebrow && (
                    <p className="text-[11px] font-semibold uppercase tracking-widest text-slate-400 mb-0.5">
                        {eyebrow}
                    </p>
                )}
                <h1 className="text-xl font-semibold tracking-tight text-slate-900">{title}</h1>
                {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
                {meta && <div className="mt-2">{meta}</div>}
            </div>
            {actions && <div className="flex shrink-0 flex-wrap items-center gap-2">{actions}</div>}
        </div>
    );
}

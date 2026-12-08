import { useEffect, useMemo, useRef, useState } from 'react';

// Dropdown multi-pilih: pola visual mengikuti SearchableSelect,
// nilai onChange berupa array (bukan event). `fetchOptions` mengaktifkan
// pencarian server-side; tanpa itu opsi difilter client-side.
export default function MultiSelect({
    value = [],
    onChange,
    options = [],
    placeholder = 'Pilih...',
    error,
    disabled = false,
    className = '',
    fetchOptions = null,
}) {
    const rootRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [remote, setRemote] = useState([]);
    const [loading, setLoading] = useState(false);
    const [known, setKnown] = useState({});
    const searchRef = useRef(null);

    const fetchRef = useRef(fetchOptions);
    fetchRef.current = fetchOptions;

    useEffect(() => {
        if (!fetchRef.current || !open) return undefined;

        let cancelled = false;
        const timer = setTimeout(async () => {
            setLoading(true);
            try {
                const result = await fetchRef.current(query);
                if (!cancelled) setRemote(result ?? []);
            } finally {
                if (!cancelled) setLoading(false);
            }
        }, 250);

        return () => {
            cancelled = true;
            clearTimeout(timer);
        };
    }, [open, query]);

    const pool = fetchOptions ? remote : options;

    // Label unit paket bisa datang dari option lain yang membawa `packageLabels`,
    // supaya unit hasil ekspansi tidak tampil sebagai id mentah.
    const labelIndex = useMemo(() => {
        const map = {};
        [...options, ...pool].forEach((o) => {
            if (o.label) map[String(o.value)] = o.label;
            Object.assign(map, o.packageLabels ?? {});
        });

        return map;
    }, [options, pool]);

    // Label terpilih harus tetap tampil walau hasil pencarian sudah berganti.
    const selected = useMemo(
        () => value.map((v) => ({
            value: v,
            label: known[v] ?? labelIndex[String(v)] ?? String(v),
        })),
        [value, labelIndex, known]
    );

    const filtered = useMemo(() => {
        if (fetchOptions) return pool;
        const q = query.trim().toLowerCase();
        if (!q) return options;
        return options.filter((o) => o.label.toLowerCase().includes(q));
    }, [fetchOptions, pool, options, query]);

    const isSelected = (v) => value.some((x) => String(x) === String(v));

    const toggle = (option) => {
        if (disabled) return;
        const v = option.value;
        const next = isSelected(v)
            ? value.filter((x) => String(x) !== String(v))
            : [...value, v];
        setKnown((prev) => ({ ...prev, [v]: option.label, ...(option.packageLabels ?? {}) }));
        onChange && onChange(next, option);
    };

    const clearAll = () => {
        onChange && onChange([], null);
    };

    const close = () => {
        setOpen(false);
        setQuery('');
        document.removeEventListener('mousedown', closeOutside);
    };

    const closeOutside = (e) => {
        if (rootRef.current && !rootRef.current.contains(e.target)) {
            close();
        }
    };

    const onKeyDown = (e) => {
        if (e.key === 'Escape') close();
    };

    const summary = selected.length === 0
        ? null
        : selected.length <= 2
        ? selected.map((o) => o.label).join(', ')
        : `${selected[0].label}, ${selected[1].label} +${selected.length - 2}`;

    const hasUnselected = filtered.some((o) => !isSelected(o.value));

    return (
        <div ref={rootRef} className={`relative ${className}`} onKeyDown={onKeyDown}>
            <button
                type="button"
                disabled={disabled}
                onClick={() => {
                    if (open) {
                        close();
                    } else {
                        setOpen(true);
                        setQuery('');
                        document.addEventListener('mousedown', closeOutside);
                        requestAnimationFrame(() => searchRef.current?.focus());
                    }
                }}
                aria-expanded={open}
                aria-label={placeholder}
                className={`w-full flex items-center justify-between gap-2 pl-3.5 pr-10 py-2.5 text-sm
                    bg-white border rounded-lg focus:ring-2 focus:ring-offset-0
                    transition-all duration-200 ease-out text-left
                    ${error
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                        : 'border-[#D4D4D8] focus:border-[#1B365D] focus:ring-[#1B365D]/10'
                    }
                    ${disabled ? 'opacity-65 bg-white' : ''}`}
            >
                <span className={`truncate ${summary ? 'text-slate-900 font-medium' : 'text-slate-400'}`}>
                    {summary ?? placeholder}
                </span>
                {selected.length > 0 && (
                    <span className="shrink-0 inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded-full border border-[#E4E4E7] bg-white text-slate-700">
                        {selected.length} dipilih
                    </span>
                )}
                <svg className={`h-4 w-4 text-slate-400 transition-transform shrink-0 ${open ? 'rotate-180' : ''}`} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
                    <polyline points="6 9 12 15 18 9" />
                </svg>
            </button>

            {open && !disabled && (
                <div className="absolute z-30 mt-1.5 w-full overflow-hidden rounded-lg border border-[#E4E4E7] bg-white shadow-lg">
                    <div className="p-2 border-b border-[#ECECEF] bg-white">
                        <input
                            ref={searchRef}
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="Ketik untuk mencari..."
                            autoComplete="off"
                            className="w-full px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 bg-white border border-[#D4D4D8] rounded-lg focus:outline-none focus:border-[#1B365D]"
                        />
                    </div>
                    <div className="max-h-60 overflow-y-auto py-1">
                        {filtered.map((opt) => {
                            const on = isSelected(opt.value);
                            return (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => toggle(opt)}
                                    aria-pressed={on}
                                    className={`w-full text-left px-3.5 py-2.5 text-sm transition-colors flex items-center gap-2.5 hover:bg-slate-50
                                        ${on ? 'font-medium text-[#1B365D]' : 'text-slate-700'}`}
                                >
                                    <span
                                        aria-hidden="true"
                                        className={`w-4 h-4 shrink-0 rounded border flex items-center justify-center transition-colors
                                            ${on ? 'bg-[#1B365D] border-[#1B365D] text-white' : 'bg-white border-slate-300'}`}
                                    >
                                        {on && (
                                            <svg className="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3.5}>
                                                <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                                            </svg>
                                        )}
                                    </span>
                                    <span className="truncate">{opt.label}</span>
                                </button>
                            );
                        })}
                        {filtered.length === 0 && (
                            <p className="px-3.5 py-4 text-sm text-slate-400 text-center">
                                {loading ? 'Mencari...' : 'Tidak ditemukan.'}
                            </p>
                        )}
                    </div>
                    <div className="border-t border-[#ECECEF] bg-white px-3.5 py-2 flex items-center justify-between gap-2">
                        <span className="text-xs text-slate-500 tabular-nums">{selected.length} dipilih</span>
                        <div className="flex items-center gap-3">
                            {hasUnselected && (
                                <button
                                    type="button"
                                    onClick={() => onChange && onChange([...new Set([...value, ...filtered.map((o) => o.value)])])}
                                    className="text-xs font-medium text-[#1B365D] hover:underline"
                                >
                                    Pilih semua
                                </button>
                            )}
                            {selected.length > 0 && (
                                <button
                                    type="button"
                                    onClick={clearAll}
                                    className="text-xs font-medium text-slate-600 hover:text-slate-900"
                                >
                                    Bersihkan
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
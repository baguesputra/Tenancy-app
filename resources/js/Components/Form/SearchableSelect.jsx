import { useEffect, useMemo, useRef, useState } from 'react';

// Filter client-side untuk opsi kecil; pakai `fetchOptions` untuk pencarian server-side.
export default function SearchableSelect({
    value,
    onChange,
    options = [],
    placeholder = 'Ketik untuk mencari...',
    error,
    disabled = false,
    clearable = true,
    showCount = true,
    className = '',
    name,
    fetchOptions = null,
}) {
    const rootRef = useRef(null);
    const [open, setOpen] = useState(false);
    const [query, setQuery] = useState('');
    const [highlight, setHighlight] = useState(0);
    const [remote, setRemote] = useState([]);
    const [loading, setLoading] = useState(false);
    const [picked, setPicked] = useState(null);

    const fetchRef = useRef(fetchOptions);
    fetchRef.current = fetchOptions;

    useEffect(() => {
        if (!fetchRef.current || !open) return undefined;

        const timer = setTimeout(async () => {
            setLoading(true);
            try {
                setRemote(await fetchRef.current(query.trim()));
            } finally {
                setLoading(false);
            }
        }, 250);

        return () => clearTimeout(timer);
    }, [open, query]);
    const selected = options.find((o) => o.value == value)
        ?? (picked && picked.value == value ? picked : null)
        ?? remote.find((o) => o.value == value)
        ?? null;

    const localFiltered = useMemo(() => {
        const q = query.trim().toLowerCase();
        if (!q) return options;
        return options.filter((o) => o.label.toLowerCase().includes(q));
    }, [options, query]);

    const filtered = fetchOptions ? remote : localFiltered;

    const emit = (v) => onChange && onChange({ target: { value: v, name } });

    const pick = (opt) => {
        setPicked(opt);
        emit(opt.value);
        setQuery(opt.label);
        setOpen(false);
    };

    const clear = () => {
        emit('');
        setQuery('');
        setOpen(false);
    };

    const closeOutside = (e) => {
        if (rootRef.current && !rootRef.current.contains(e.target)) {
            setOpen(false);
            setQuery(selected ? selected.label : '');
        }
    };

    const onKeyDown = (e) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setOpen(true);
            setHighlight((h) => Math.min(h + 1, filtered.length - 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setHighlight((h) => Math.max(h - 1, 0));
        } else if (e.key === 'Enter') {
            if (open && filtered[highlight]) {
                e.preventDefault();
                pick(filtered[highlight]);
            }
        } else if (e.key === 'Escape') {
            setOpen(false);
            setQuery(selected ? selected.label : '');
        }
    };

    return (
        <div ref={rootRef} className={`relative ${className}`}>
            <input
                type="text"
                name={name}
                disabled={disabled}
                value={open ? query : (selected ? selected.label : '')}
                placeholder={placeholder}
                autoComplete="off"
                onFocus={() => { setOpen(true); setQuery(''); setHighlight(0); document.addEventListener('mousedown', closeOutside); }}
                onBlur={() => document.removeEventListener('mousedown', closeOutside)}
                onChange={(e) => { setQuery(e.target.value); setOpen(true); setHighlight(0); }}
                onKeyDown={onKeyDown}
                className={`w-full pl-3.5 ${selected && clearable ? 'pr-16' : 'pr-10'} py-2.5 text-sm text-slate-900 placeholder:text-slate-400
                    bg-white border rounded-lg focus:ring-2 focus:ring-offset-0
                    transition-all duration-200 ease-out
                    ${error
                        ? 'border-red-300 focus:border-red-500 focus:ring-red-100'
                        : 'border-[#D4D4D8] focus:border-[#1B365D] focus:ring-[#1B365D]/10'
                    }
                    ${disabled ? 'opacity-65 bg-white' : ''}`}
            />

            <div className="absolute right-3 top-1/2 -translate-y-1/2 flex items-center gap-1">
                {selected && clearable && !disabled && (
                    <button
                        type="button"
                        onClick={clear}
                        aria-label="Hapus pilihan"
                        className="p-1 rounded-full hover:bg-slate-100 text-slate-400 hover:text-slate-600 transition-colors"
                    >
                        <span className="text-xs leading-none">×</span>
                    </button>
                )}
                <svg className={`h-4 w-4 text-slate-400 transition-transform pointer-events-none ${open ? 'rotate-180' : ''}`} xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                    <polyline points="6 9 12 15 18 9" />
                </svg>
            </div>

            {open && !disabled && (
                <div className="absolute z-30 mt-1.5 w-full overflow-hidden rounded-lg border border-[#E4E4E7] bg-white shadow-lg">
                    <div className="max-h-60 overflow-y-auto py-1">
                        {filtered.map((opt, idx) => (
                            <button
                                key={opt.value}
                                type="button"
                                onMouseDown={(e) => e.preventDefault()}
                                onClick={() => pick(opt)}
                                onMouseEnter={() => setHighlight(idx)}
                                className={`w-full text-left px-3.5 py-2.5 text-sm transition-colors flex justify-between items-center gap-2
                                    ${idx === highlight ? 'bg-[#1B365D]/5' : ''}
                                    ${opt.value == value ? 'font-medium text-[#1B365D]' : 'text-slate-700'}`}
                            >
                                <span className="truncate">{opt.label}</span>
                                {opt.value == value && <span aria-hidden="true">✓</span>}
                            </button>
                        ))}
                        {filtered.length === 0 && (
                            <p className="px-3.5 py-4 text-sm text-slate-400 text-center">
                                {loading ? 'Mencari...' : 'Tidak ditemukan.'}
                            </p>
                        )}
                    </div>
                    {showCount && (
                        <div className="border-t border-[#ECECEF] bg-white px-3.5 py-2 text-xs text-slate-500">
                            {fetchOptions
                                ? `Menampilkan ${filtered.length} hasil${loading ? ' (mencari...)' : ''}`
                                : `Menampilkan ${filtered.length} dari ${options.length} data`}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

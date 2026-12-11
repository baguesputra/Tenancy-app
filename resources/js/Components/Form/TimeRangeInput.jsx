import { useId } from 'react';
import { IconX } from '@/Components/Icons';

function normalizeTime(raw) {
    if (typeof raw !== 'string') return '';
    const match = /^(\d{2}:\d{2})/.exec(raw.trim());
    return match ? match[1] : '';
}

const SIZE_CLASSES = {
    sm: 'min-h-[34px] px-2.5 text-xs',
    md: 'min-h-[42px] px-3 text-sm',
};

export default function TimeRangeInput({
    startTime = '',
    endTime = '',
    onChange,
    startAriaLabel = 'Jam mulai',
    endAriaLabel = 'Jam selesai',
    allowOvernight = true,
    showOvernightBadge = false,
    clearable = false,
    disabled = false,
    error = false,
    size = 'md',
    className = '',
    id,
    ariaLabel = 'Rentang jam',
}) {
    const autoId = useId();
    const resolvedId = id ?? autoId;

    const normStart = normalizeTime(startTime);
    const normEnd = normalizeTime(endTime);
    const isOvernight = Boolean(allowOvernight && normStart && normEnd && normEnd < normStart);
    const sizeCls = SIZE_CLASSES[size] ?? SIZE_CLASSES.md;

    return (
        <div
            id={resolvedId}
            role="group"
            aria-label={ariaLabel}
            className={`inline-flex w-full min-w-0 items-center rounded-lg border bg-white transition-colors duration-150 ${sizeCls} ${
                disabled
                    ? 'cursor-not-allowed border-[#D4D4D8] bg-slate-50 opacity-65'
                    : error
                        ? 'border-red-300 focus-within:border-red-500 focus-within:ring-2 focus-within:ring-red-100'
                        : 'border-[#D4D4D8] hover:border-[#A1A1AA] focus-within:border-[#1B365D] focus-within:ring-2 focus-within:ring-[#1B365D]/10'
            } ${className}`}
        >
            <input
                type="time"
                aria-label={startAriaLabel}
                value={normStart}
                disabled={disabled}
                onChange={(e) => onChange?.({ start: e.target.value, end: normEnd })}
                className="min-w-0 flex-1 border-0 bg-transparent p-0 font-medium text-slate-900 tabular-nums focus:outline-none disabled:cursor-not-allowed"
            />

            <span className="shrink-0 px-1.5 text-xs text-slate-400 select-none" aria-hidden="true">→</span>

            <input
                type="time"
                aria-label={endAriaLabel}
                value={normEnd}
                disabled={disabled}
                onChange={(e) => onChange?.({ start: normStart, end: e.target.value })}
                className="min-w-0 flex-1 border-0 bg-transparent p-0 font-medium text-slate-900 tabular-nums focus:outline-none disabled:cursor-not-allowed"
            />

            {(showOvernightBadge && isOvernight) || (clearable && !disabled && (normStart || normEnd)) ? (
                <div className="ml-1.5 flex shrink-0 items-center gap-1">
                    {showOvernightBadge && isOvernight && (
                        <span
                            title="Berakhir keesokan hari (lintas tengah malam)"
                            className="rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums"
                        >
                            +1 hr
                        </span>
                    )}
                    {clearable && !disabled && (normStart || normEnd) && (
                        <button
                            type="button"
                            onClick={() => onChange?.({ start: '', end: '' })}
                            aria-label="Kosongkan rentang jam"
                            className="inline-flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-zinc-100 hover:text-slate-700"
                        >
                            <IconX className="h-3.5 w-3.5" />
                        </button>
                    )}
                </div>
            ) : null}
        </div>
    );
}

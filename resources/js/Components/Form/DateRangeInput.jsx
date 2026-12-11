import { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { IconCalendarEvent, IconChevronLeft, IconChevronRight, IconX } from '@/Components/Icons';

const MONTHS_FULL_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const MONTHS_SHORT_ID = [
    'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
    'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

const WEEKDAYS_MON_FIRST = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];

export function parseIso(raw) {
    if (typeof raw !== 'string') return null;
    const trimmed = raw.trim().slice(0, 10);
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
    if (!match) return null;

    const y = Number(match[1]);
    const m = Number(match[2]);
    const d = Number(match[3]);
    if (m < 1 || m > 12 || d < 1 || d > 31) return null;

    const probe = new Date(Date.UTC(y, m - 1, d));
    if (probe.getUTCFullYear() !== y || probe.getUTCMonth() !== m - 1 || probe.getUTCDate() !== d) {
        return null;
    }

    return { y, m, d };
}

export function toIso(y, m, d) {
    const dt = new Date(Date.UTC(y, m - 1, d));
    const yy = String(dt.getUTCFullYear()).padStart(4, '0');
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
}

export function normalizeIso(raw) {
    const p = parseIso(raw);
    return p ? toIso(p.y, p.m, p.d) : '';
}

export function addDaysIso(iso, days) {
    const p = parseIso(iso);
    if (!p) return '';
    return toIso(p.y, p.m, p.d + Number(days || 0));
}

export function addYearsMinusOneDayIso(iso, years) {
    const p = parseIso(iso);
    if (!p) return '';
    return toIso(p.y + Number(years || 0), p.m, p.d - 1);
}

export function diffDaysInclusive(startIso, endIso) {
    const s = parseIso(startIso);
    const e = parseIso(endIso);
    if (!s || !e) return null;
    const msPerDay = 86400000;
    const sUtc = Date.UTC(s.y, s.m - 1, s.d);
    const eUtc = Date.UTC(e.y, e.m - 1, e.d);
    if (eUtc < sUtc) return null;
    return Math.round((eUtc - sUtc) / msPerDay) + 1;
}

export function shiftMonth(y, m, delta) {
    const total = y * 12 + (m - 1) + delta;
    const ny = Math.floor(total / 12);
    const nm = ((total % 12) + 12) % 12 + 1;
    return { y: ny, m: nm };
}

function daysInMonth(y, m) {
    return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export function todayWitaIso() {
    try {
        const formatted = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Makassar',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(new Date());
        if (/^\d{4}-\d{2}-\d{2}$/.test(formatted)) {
            return formatted;
        }
    } catch {
        // Fallback ke waktu lokal browser jika Intl timezone tidak tersedia
    }
    const d = new Date();
    return toIso(d.getFullYear(), d.getMonth() + 1, d.getDate());
}

export function formatDisplayDate(iso) {
    const p = parseIso(iso);
    if (!p) return '';
    return `${String(p.d).padStart(2, '0')} ${MONTHS_SHORT_ID[p.m - 1]} ${p.y}`;
}

export function formatSpanLabel(startIso, endIso) {
    const days = diffDaysInclusive(startIso, endIso);
    if (!days) return '';

    const s = parseIso(startIso);
    const e = parseIso(endIso);
    if (s && e && e.y > s.y) {
        for (let years = 1; years <= 20; years++) {
            if (addYearsMinusOneDayIso(startIso, years) === endIso) {
                return `${years} tahun`;
            }
        }
    }

    return `${days} hari`;
}

export const REPORT_RANGE_PRESETS = [
    {
        label: 'Hari Ini',
        resolve: (_anchor, today) => ({ start: today, end: today }),
    },
    {
        label: '7 Hari Terakhir',
        resolve: (_anchor, today) => ({ start: addDaysIso(today, -6), end: today }),
    },
    {
        label: '30 Hari Terakhir',
        resolve: (_anchor, today) => ({ start: addDaysIso(today, -29), end: today }),
    },
    {
        label: 'Bulan Ini',
        resolve: (_anchor, today) => {
            const p = parseIso(today);
            if (!p) return { start: today, end: today };
            return {
                start: toIso(p.y, p.m, 1),
                end: toIso(p.y, p.m, daysInMonth(p.y, p.m)),
            };
        },
    },
    {
        label: 'Bulan Lalu',
        resolve: (_anchor, today) => {
            const p = parseIso(today);
            if (!p) return { start: today, end: today };
            const prev = shiftMonth(p.y, p.m, -1);
            return {
                start: toIso(prev.y, prev.m, 1),
                end: toIso(prev.y, prev.m, daysInMonth(prev.y, prev.m)),
            };
        },
    },
    {
        label: 'Kuartal Ini',
        resolve: (_anchor, today) => {
            const p = parseIso(today);
            if (!p) return { start: today, end: today };
            const qStartMonth = Math.floor((p.m - 1) / 3) * 3 + 1;
            const qEndMonth = qStartMonth + 2;
            return {
                start: toIso(p.y, qStartMonth, 1),
                end: toIso(p.y, qEndMonth, daysInMonth(p.y, qEndMonth)),
            };
        },
    },
    {
        label: 'Tahun Ini',
        resolve: (_anchor, today) => {
            const p = parseIso(today);
            if (!p) return { start: today, end: today };
            return {
                start: toIso(p.y, 1, 1),
                end: toIso(p.y, 12, 31),
            };
        },
    },
];

export function buildDurationRangePresets(daysList = [3, 7, 14, 30]) {
    return daysList.map((d) => ({
        label: d === 1 ? '1 Hari' : `${d} Hari`,
        resolve: (anchor, today) => {
            const s = normalizeIso(anchor) || today;
            return {
                start: s,
                end: addDaysIso(s, d - 1),
            };
        },
    }));
}

export const CONTRACT_RANGE_PRESETS = [1, 2, 3, 5].map((years) => ({
    label: `+${years} Tahun`,
    resolve: (anchor, today) => {
        const s = normalizeIso(anchor) || today;
        return {
            start: s,
            end: addYearsMinusOneDayIso(s, years),
        };
    },
}));

export const PERMIT_TIME_PRESETS = [
    { label: '08:00 – 17:00', startTime: '08:00', endTime: '17:00' },
    { label: '10:00 – 22:00', startTime: '10:00', endTime: '22:00' },
    { label: '22:00 – 06:00', startTime: '22:00', endTime: '06:00' },
];

export function normalizeTime(raw) {
    if (typeof raw !== 'string') return '';
    const match = /^(\d{2}:\d{2})/.exec(raw.trim());
    return match ? match[1] : '';
}

function buildMonthMatrix(y, m) {
    const firstWeekdayMon = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
    const totalDays = daysInMonth(y, m);
    const cells = [];

    for (let i = 0; i < firstWeekdayMon; i++) {
        cells.push(null);
    }
    for (let day = 1; day <= totalDays; day++) {
        cells.push({
            day,
            iso: toIso(y, m, day),
        });
    }
    while (cells.length % 7 !== 0) {
        cells.push(null);
    }

    return cells;
}

function MonthPanel({
    year,
    month,
    yearOptions,
    showPrev,
    showNext,
    onPrev,
    onNext,
    onChangeMonthYear,
    today,
    draftStart,
    draftEnd,
    hoverDate,
    activePart,
    isDateDisabled,
    onSelectDate,
    onHoverDate,
}) {
    const cells = useMemo(() => buildMonthMatrix(year, month), [year, month]);

    const previewEnd = activePart === 'end' && draftStart && !draftEnd && hoverDate && hoverDate >= draftStart
        ? hoverDate
        : '';
    const rangeStart = draftStart;
    const rangeEnd = draftEnd || previewEnd;

    return (
        <div className="w-[260px] shrink-0 p-3 select-none">
            <div className="mb-2.5 flex items-center justify-between gap-1">
                {showPrev ? (
                    <button
                        type="button"
                        onClick={onPrev}
                        aria-label="Bulan sebelumnya"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-transparent text-slate-500 hover:border-[#E4E4E7] hover:bg-zinc-50 hover:text-slate-900"
                    >
                        <IconChevronLeft className="h-4 w-4" />
                    </button>
                ) : (
                    <span className="h-7 w-7" aria-hidden="true" />
                )}

                <div className="flex items-center gap-1">
                    <select
                        aria-label="Pilih bulan"
                        value={month}
                        onChange={(e) => onChangeMonthYear(year, Number(e.target.value))}
                        className="rounded border border-transparent bg-transparent px-1 py-0.5 text-xs font-semibold text-slate-900 hover:border-[#E4E4E7] hover:bg-zinc-50 focus:border-[#1B365D] focus:outline-none cursor-pointer"
                    >
                        {MONTHS_FULL_ID.map((name, idx) => (
                            <option key={name} value={idx + 1}>{name}</option>
                        ))}
                    </select>
                    <select
                        aria-label="Pilih tahun"
                        value={year}
                        onChange={(e) => onChangeMonthYear(Number(e.target.value), month)}
                        className="rounded border border-transparent bg-transparent px-1 py-0.5 text-xs font-semibold text-slate-900 tabular-nums hover:border-[#E4E4E7] hover:bg-zinc-50 focus:border-[#1B365D] focus:outline-none cursor-pointer"
                    >
                        {yearOptions.map((yOpt) => (
                            <option key={yOpt} value={yOpt}>{yOpt}</option>
                        ))}
                    </select>
                </div>

                {showNext ? (
                    <button
                        type="button"
                        onClick={onNext}
                        aria-label="Bulan berikutnya"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-transparent text-slate-500 hover:border-[#E4E4E7] hover:bg-zinc-50 hover:text-slate-900"
                    >
                        <IconChevronRight className="h-4 w-4" />
                    </button>
                ) : (
                    <span className="h-7 w-7" aria-hidden="true" />
                )}
            </div>

            <div className="mb-1 grid grid-cols-7 text-center">
                {WEEKDAYS_MON_FIRST.map((wd) => (
                    <span key={wd} className="py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {wd}
                    </span>
                ))}
            </div>

            <div className="grid grid-cols-7 gap-y-0.5 text-center">
                {cells.map((cell, idx) => {
                    if (!cell) {
                        return <span key={`empty-${idx}`} className="h-8" />;
                    }

                    const { day, iso } = cell;
                    const disabled = isDateDisabled(iso);
                    const isStart = Boolean(rangeStart && iso === rangeStart);
                    const isEnd = Boolean(rangeEnd && iso === rangeEnd);
                    const isExact = isStart || isEnd;
                    const inConfirmedRange = Boolean(draftStart && draftEnd && iso > draftStart && iso < draftEnd);
                    const inPreviewRange = Boolean(!draftEnd && rangeStart && rangeEnd && iso > rangeStart && iso < rangeEnd);
                    const inRange = inConfirmedRange || inPreviewRange;
                    const isToday = iso === today;

                    const hasBothEnds = Boolean(rangeStart && rangeEnd && rangeStart !== rangeEnd);
                    const stripHighlight = inRange || (hasBothEnds && (isStart || isEnd));

                    return (
                        <div
                            key={iso}
                            className={`relative flex h-8 items-center justify-center ${
                                stripHighlight
                                    ? isStart
                                        ? 'before:content-[""] before:absolute before:inset-y-0.5 before:left-1/2 before:right-0 before:bg-[#1B365D]/10'
                                        : isEnd
                                            ? 'before:content-[""] before:absolute before:inset-y-0.5 before:left-0 before:right-1/2 before:bg-[#1B365D]/10'
                                            : 'before:content-[""] before:absolute before:inset-y-0.5 before:inset-x-0 before:bg-[#1B365D]/10'
                                    : ''
                            }`}
                        >
                            <button
                                type="button"
                                disabled={disabled}
                                onClick={() => !disabled && onSelectDate(iso)}
                                onMouseEnter={() => !disabled && onHoverDate(iso)}
                                onMouseLeave={() => onHoverDate('')}
                                aria-label={formatDisplayDate(iso)}
                                aria-pressed={isExact}
                                className={`relative z-10 flex h-7 w-7 items-center justify-center rounded-md text-xs tabular-nums transition-colors ${
                                    disabled
                                        ? 'cursor-not-allowed text-slate-300 line-through'
                                        : isExact
                                            ? 'bg-[#1B365D] font-semibold text-white shadow-2xs'
                                            : inRange
                                                ? 'font-medium text-[#1B365D] hover:bg-[#1B365D]/15'
                                                : isToday
                                                    ? 'border border-[#1B365D]/40 font-semibold text-[#1B365D] hover:bg-zinc-100'
                                                    : 'font-medium text-slate-700 hover:bg-zinc-100'
                                }`}
                            >
                                {day}
                            </button>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

const SIZE_CLASSES = {
    sm: 'min-h-[34px] px-2.5 text-xs',
    md: 'min-h-[42px] px-3 text-sm',
    lg: 'min-h-[44px] px-3 text-sm',
};

export default function DateRangeInput({
    startDate = '',
    endDate = '',
    onChange,
    startPlaceholder = 'Tgl mulai',
    endPlaceholder = 'Tgl selesai',
    minDate = undefined,
    maxDate = undefined,
    maxDays = null,
    presets = [],
    showTime = false,
    startTime = '',
    endTime = '',
    startTimeLabel = 'Jam mulai',
    endTimeLabel = 'Jam selesai',
    timeRequired = false,
    timePresets = [],
    allowOpenEnd = false,
    clearable = true,
    disabled = false,
    error = false,
    size = 'md',
    className = '',
    id,
    ariaLabel = 'Rentang tanggal',
}) {
    const autoId = useId();
    const resolvedId = id ?? autoId;
    const triggerRef = useRef(null);
    const popoverRef = useRef(null);

    const normStart = normalizeIso(startDate);
    const normEnd = normalizeIso(endDate);
    const normMin = normalizeIso(minDate);
    const normMax = normalizeIso(maxDate);
    const parsedMaxDays = Number(maxDays) > 0 ? Number(maxDays) : null;

    const hasTime = showTime === true || showTime === 'both' || showTime === 'end';
    const hasStartTime = showTime === true || showTime === 'both';
    const normStartTime = normalizeTime(startTime);
    const normEndTime = normalizeTime(endTime);

    const today = useMemo(() => todayWitaIso(), []);

    const [open, setOpen] = useState(false);
    const [activePart, setActivePart] = useState('start');
    const [draftStart, setDraftStart] = useState(normStart);
    const [draftEnd, setDraftEnd] = useState(normEnd);
    const [draftStartTime, setDraftStartTime] = useState(normStartTime);
    const [draftEndTime, setDraftEndTime] = useState(normEndTime);
    const [hoverDate, setHoverDate] = useState('');
    const [viewYM, setViewYM] = useState(() => {
        const seed = parseIso(normStart || normEnd || normMin || today);
        return seed ? { y: seed.y, m: seed.m } : { y: new Date().getFullYear(), m: new Date().getMonth() + 1 };
    });
    const [isDualPanel, setIsDualPanel] = useState(() => (typeof window !== 'undefined' ? window.innerWidth >= 700 : true));
    const [coords, setCoords] = useState({ top: 0, left: 0, placement: 'bottom' });

    useEffect(() => {
        if (!open) {
            setDraftStart(normStart);
            setDraftEnd(normEnd);
            setDraftStartTime(normStartTime);
            setDraftEndTime(normEndTime);
        }
    }, [normStart, normEnd, normStartTime, normEndTime, open]);

    const openPopover = (part) => {
        if (disabled) return;
        const targetPart = part === 'end' && !normStart ? 'start' : part;
        const focusIso = (targetPart === 'end' ? normEnd : normStart) || normStart || normEnd || normMin || today;
        const seed = parseIso(focusIso);
        if (seed) {
            setViewYM({ y: seed.y, m: seed.m });
        }
        setDraftStart(normStart);
        setDraftEnd(normEnd);
        setDraftStartTime(normStartTime);
        setDraftEndTime(normEndTime);
        setHoverDate('');
        setActivePart(targetPart);
        setOpen(true);
    };

    const emitChange = (start, end, sTime = draftStartTime, eTime = draftEndTime) => {
        if (hasTime) {
            onChange?.({
                start,
                end,
                startTime: hasStartTime ? sTime : normStartTime,
                endTime: eTime,
            });
        } else {
            onChange?.({ start, end });
        }
    };

    const updatePosition = () => {
        if (!triggerRef.current || typeof window === 'undefined') return;
        const rect = triggerRef.current.getBoundingClientRect();
        const vw = window.innerWidth;
        const vh = window.innerHeight;
        const dual = vw >= 700;
        setIsDualPanel(dual);

        const estWidth = dual ? (presets.length > 0 ? 672 : 524) : 272;
        const estHeight = popoverRef.current?.offsetHeight || (hasTime ? 445 : 365);
        const margin = 12;

        const spaceBelow = vh - rect.bottom;
        const spaceAbove = rect.top;
        const placement = spaceBelow < estHeight + 12 && spaceAbove > spaceBelow ? 'top' : 'bottom';
        const top = placement === 'bottom'
            ? Math.min(vh - estHeight - margin, rect.bottom + 6)
            : Math.max(margin, rect.top - estHeight - 6);

        let left = rect.left;
        if (left + estWidth > vw - margin) {
            left = Math.max(margin, vw - estWidth - margin);
        }
        left = Math.max(margin, left);

        setCoords({ top, left, placement });
    };

    useLayoutEffect(() => {
        if (!open) return;
        updatePosition();
    }, [open, isDualPanel, presets.length, hasTime]);

    useEffect(() => {
        if (!open) return;

        const onViewportChange = (e) => {
            if (e?.type === 'scroll' && popoverRef.current && popoverRef.current.contains(e.target)) {
                return;
            }
            updatePosition();
        };

        const onMouseDown = (e) => {
            if (
                triggerRef.current?.contains(e.target)
                || popoverRef.current?.contains(e.target)
            ) {
                return;
            }
            setOpen(false);
        };

        const onKeyDownCapture = (e) => {
            if (e.key === 'Escape') {
                e.preventDefault();
                e.stopPropagation();
                setOpen(false);
            }
        };

        window.addEventListener('resize', onViewportChange);
        window.addEventListener('scroll', onViewportChange, true);
        document.addEventListener('mousedown', onMouseDown);
        document.addEventListener('keydown', onKeyDownCapture, true);

        return () => {
            window.removeEventListener('resize', onViewportChange);
            window.removeEventListener('scroll', onViewportChange, true);
            document.removeEventListener('mousedown', onMouseDown);
            document.removeEventListener('keydown', onKeyDownCapture, true);
        };
    }, [open]);

    const yearOptions = useMemo(() => {
        const currentYear = parseIso(today)?.y ?? new Date().getFullYear();
        const relevant = [
            currentYear,
            viewYM.y,
            parseIso(normStart)?.y,
            parseIso(normEnd)?.y,
            parseIso(normMin)?.y,
            parseIso(normMax)?.y,
        ].filter(Boolean);
        const minY = Math.min(currentYear - 10, ...relevant) - 1;
        const maxY = Math.max(currentYear + 15, ...relevant) + 2;
        const list = [];
        for (let y = minY; y <= maxY; y++) {
            list.push(y);
        }
        return list;
    }, [today, viewYM.y, normStart, normEnd, normMin, normMax]);

    const isDateDisabled = (iso) => {
        if (normMin && iso < normMin) return true;
        if (normMax && iso > normMax) return true;
        if (activePart === 'end' && draftStart && parsedMaxDays) {
            const ceiling = addDaysIso(draftStart, parsedMaxDays - 1);
            if (ceiling && iso > ceiling) return true;
        }
        return false;
    };

    const handleSelectDate = (iso) => {
        if (activePart === 'start') {
            setDraftStart(iso);
            setDraftEnd('');
            setHoverDate('');
            setActivePart('end');
            return;
        }

        if (!draftStart || iso < draftStart) {
            setDraftStart(iso);
            setDraftEnd('');
            setHoverDate('');
            setActivePart('end');
            return;
        }

        if (hasTime) {
            setDraftEnd(iso);
            setHoverDate('');
            return;
        }

        emitChange(draftStart, iso);
        setOpen(false);
    };

    const handlePresetClick = (preset) => {
        const resolved = preset.resolve(draftStart || normStart, today);
        let start = normalizeIso(resolved?.start) || today;
        let end = normalizeIso(resolved?.end) || start;

        if (normMin && start < normMin) start = normMin;
        if (normMax && start > normMax) start = normMax;
        if (normMax && end > normMax) end = normMax;

        if (parsedMaxDays) {
            const maxAllowedEnd = addDaysIso(start, parsedMaxDays - 1);
            if (maxAllowedEnd && end > maxAllowedEnd) {
                end = maxAllowedEnd;
            }
        }
        if (end < start) end = start;

        if (hasTime) {
            setDraftStart(start);
            setDraftEnd(end);
            setHoverDate('');
            setActivePart('end');
            const seed = parseIso(start);
            if (seed) setViewYM({ y: seed.y, m: seed.m });
            return;
        }

        emitChange(start, end);
        setOpen(false);
    };

    const handleApply = () => {
        if (!draftStart || (!allowOpenEnd && !draftEnd)) return;
        emitChange(draftStart, draftEnd);
        setOpen(false);
    };

    const rightYM = shiftMonth(viewYM.y, viewYM.m, 1);
    const sizeCls = SIZE_CLASSES[size] ?? SIZE_CLASSES.md;
    const spanText = formatSpanLabel(normStart, normEnd);
    const draftSpanText = formatSpanLabel(draftStart, draftEnd);

    return (
        <>
            <div
                ref={triggerRef}
                id={resolvedId}
                role="group"
                aria-label={ariaLabel}
                className={`flex w-full min-w-0 items-center rounded-lg border bg-white transition-colors duration-150 ${sizeCls} ${
                    disabled
                        ? 'cursor-not-allowed border-[#D4D4D8] bg-slate-50 opacity-65'
                        : error
                            ? 'border-red-300 focus-within:border-red-500 focus-within:ring-2 focus-within:ring-red-100'
                            : open
                                ? 'border-[#1B365D] ring-2 ring-[#1B365D]/10'
                                : 'border-[#D4D4D8] hover:border-[#A1A1AA]'
                } ${className}`}
            >
                <button
                    type="button"
                    disabled={disabled}
                    onClick={() => openPopover('start')}
                    className={`relative min-w-0 flex-1 truncate py-1 text-left tabular-nums focus:outline-none ${
                        normStart ? 'font-medium text-slate-900' : 'text-slate-400'
                    }`}
                >
                    <span>
                        {normStart ? (
                            <>
                                {formatDisplayDate(normStart)}
                                {hasStartTime && normStartTime && (
                                    <span className="ml-1 font-normal text-slate-500">{normStartTime}</span>
                                )}
                            </>
                        ) : startPlaceholder}
                    </span>
                    {open && activePart === 'start' && (
                        <span className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-[#1B365D]" aria-hidden="true" />
                    )}
                </button>

                <span className="shrink-0 px-1.5 text-xs text-slate-400 select-none" aria-hidden="true">→</span>

                <button
                    type="button"
                    disabled={disabled}
                    onClick={() => openPopover('end')}
                    className={`relative min-w-0 flex-1 truncate py-1 text-left tabular-nums focus:outline-none ${
                        normEnd ? 'font-medium text-slate-900' : 'text-slate-400'
                    }`}
                >
                    <span>
                        {normEnd ? (
                            <>
                                {formatDisplayDate(normEnd)}
                                {hasTime && normEndTime && (
                                    <span className="ml-1 font-normal text-slate-500">{normEndTime}</span>
                                )}
                            </>
                        ) : endPlaceholder}
                    </span>
                    {open && activePart === 'end' && (
                        <span className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-[#1B365D]" aria-hidden="true" />
                    )}
                </button>

                <div className="ml-1.5 flex shrink-0 items-center gap-1">
                    {spanText && size !== 'sm' && (
                        <span className="hidden sm:inline-block rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 tabular-nums">
                            {spanText}
                        </span>
                    )}
                    {clearable && !disabled && (normStart || normEnd) && (
                        <button
                            type="button"
                            onClick={(e) => {
                                e.stopPropagation();
                                emitChange('', '', '', '');
                                setOpen(false);
                            }}
                            aria-label="Kosongkan rentang tanggal"
                            className="inline-flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-zinc-100 hover:text-slate-700"
                        >
                            <IconX className="h-3.5 w-3.5" />
                        </button>
                    )}
                    <button
                        type="button"
                        disabled={disabled}
                        onClick={() => (open ? setOpen(false) : openPopover('start'))}
                        aria-label="Buka kalender rentang tanggal"
                        className="inline-flex h-5 w-5 items-center justify-center text-slate-400 hover:text-[#1B365D] focus:outline-none"
                    >
                        <IconCalendarEvent className="h-4 w-4" />
                    </button>
                </div>
            </div>

            {open && typeof document !== 'undefined' && createPortal(
                <div
                    ref={popoverRef}
                    role="dialog"
                    aria-label={ariaLabel}
                    style={{ top: `${coords.top}px`, left: `${coords.left}px` }}
                    className="fixed z-[70] max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border border-[#E4E4E7] bg-white shadow-xl"
                >
                    {/* Preset horizontal di layar sempit (< 700px) */}
                    {presets.length > 0 && !isDualPanel && (
                        <div className="flex flex-wrap gap-1 border-b border-[#ECECEF] bg-zinc-50/70 px-3 py-2">
                            {presets.map((preset) => (
                                <button
                                    key={preset.label}
                                    type="button"
                                    onClick={() => handlePresetClick(preset)}
                                    className="rounded-md border border-[#E4E4E7] bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:border-[#1B365D] hover:text-[#1B365D]"
                                >
                                    {preset.label}
                                </button>
                            ))}
                        </div>
                    )}

                    <div className="flex">
                        {/* Kolom preset kiri ala Ant Design di desktop */}
                        {presets.length > 0 && isDualPanel && (
                            <div className="w-36 shrink-0 border-r border-[#ECECEF] bg-zinc-50/50 p-2 space-y-0.5">
                                <p className="px-2 py-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                    Cepat Pilih
                                </p>
                                {presets.map((preset) => (
                                    <button
                                        key={preset.label}
                                        type="button"
                                        onClick={() => handlePresetClick(preset)}
                                        className="block w-full rounded-md px-2 py-1.5 text-left text-xs font-medium text-slate-700 hover:bg-[#1B365D]/10 hover:text-[#1B365D] transition-colors"
                                    >
                                        {preset.label}
                                    </button>
                                ))}
                            </div>
                        )}

                        <div className={isDualPanel ? 'flex divide-x divide-[#ECECEF]' : 'flex justify-center'}>
                            <MonthPanel
                                year={viewYM.y}
                                month={viewYM.m}
                                yearOptions={yearOptions}
                                showPrev
                                showNext={!isDualPanel}
                                onPrev={() => setViewYM((prev) => shiftMonth(prev.y, prev.m, -1))}
                                onNext={() => setViewYM((prev) => shiftMonth(prev.y, prev.m, 1))}
                                onChangeMonthYear={(ny, nm) => setViewYM({ y: ny, m: nm })}
                                today={today}
                                draftStart={draftStart}
                                draftEnd={draftEnd}
                                hoverDate={hoverDate}
                                activePart={activePart}
                                isDateDisabled={isDateDisabled}
                                onSelectDate={handleSelectDate}
                                onHoverDate={setHoverDate}
                            />

                            {isDualPanel && (
                                <MonthPanel
                                    year={rightYM.y}
                                    month={rightYM.m}
                                    yearOptions={yearOptions}
                                    showPrev={false}
                                    showNext
                                    onPrev={() => setViewYM((prev) => shiftMonth(prev.y, prev.m, -1))}
                                    onNext={() => setViewYM((prev) => shiftMonth(prev.y, prev.m, 1))}
                                    onChangeMonthYear={(ny, nm) => setViewYM(shiftMonth(ny, nm, -1))}
                                    today={today}
                                    draftStart={draftStart}
                                    draftEnd={draftEnd}
                                    hoverDate={hoverDate}
                                    activePart={activePart}
                                    isDateDisabled={isDateDisabled}
                                    onSelectDate={handleSelectDate}
                                    onHoverDate={setHoverDate}
                                />
                            )}
                        </div>
                    </div>

                    {hasTime && (
                        <div className="border-t border-[#ECECEF] bg-white px-3 py-2.5 space-y-2">
                            <div className={`grid gap-2.5 ${hasStartTime ? 'grid-cols-2' : 'grid-cols-1'}`}>
                                {hasStartTime && (
                                    <label className="block space-y-1">
                                        <span className="block text-[11px] font-medium text-slate-600">
                                            {startTimeLabel}
                                            {timeRequired && <span className="ml-0.5 text-rose-500">*</span>}
                                        </span>
                                        <input
                                            type="time"
                                            value={draftStartTime}
                                            onChange={(e) => setDraftStartTime(e.target.value)}
                                            aria-label={startTimeLabel}
                                            className="w-full rounded-md border border-[#D4D4D8] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 tabular-nums focus:border-[#1B365D] focus:outline-none focus:ring-2 focus:ring-[#1B365D]/10"
                                        />
                                    </label>
                                )}
                                <label className="block space-y-1">
                                    <span className="block text-[11px] font-medium text-slate-600">
                                        {endTimeLabel}
                                        {timeRequired && <span className="ml-0.5 text-rose-500">*</span>}
                                    </span>
                                    <input
                                        type="time"
                                        value={draftEndTime}
                                        onChange={(e) => setDraftEndTime(e.target.value)}
                                        aria-label={endTimeLabel}
                                        className="w-full rounded-md border border-[#D4D4D8] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 tabular-nums focus:border-[#1B365D] focus:outline-none focus:ring-2 focus:ring-[#1B365D]/10"
                                    />
                                </label>
                            </div>

                            {hasStartTime && timePresets.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                                        Shift:
                                    </span>
                                    {timePresets.map((tp) => {
                                        const isMatch = draftStartTime === tp.startTime && draftEndTime === tp.endTime;
                                        return (
                                            <button
                                                key={tp.label}
                                                type="button"
                                                onClick={() => {
                                                    setDraftStartTime(tp.startTime);
                                                    setDraftEndTime(tp.endTime);
                                                }}
                                                className={`rounded border px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors ${
                                                    isMatch
                                                        ? 'border-[#1B365D] bg-[#1B365D]/10 font-semibold text-[#1B365D]'
                                                        : 'border-[#E4E4E7] bg-zinc-50 text-slate-700 hover:border-[#A1A1AA] hover:bg-white'
                                                }`}
                                            >
                                                {tp.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#ECECEF] bg-zinc-50/50 px-3 py-2 text-[11px]">
                        <span className="text-slate-600 tabular-nums">
                            {activePart === 'start'
                                ? 'Pilih tanggal mulai'
                                : draftStart
                                    ? `Pilih tanggal selesai (mulai ${formatDisplayDate(draftStart)})${parsedMaxDays ? ` · maks. ${parsedMaxDays} hari` : ''}`
                                    : 'Pilih tanggal mulai'}
                            {draftSpanText ? ` · ${draftSpanText}` : ''}
                        </span>

                        <div className="flex items-center gap-2">
                            {allowOpenEnd && draftStart && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        emitChange(draftStart, '');
                                        setOpen(false);
                                    }}
                                    className="rounded border border-[#D4D4D8] bg-white px-2 py-0.5 font-semibold text-[#1B365D] hover:bg-zinc-50"
                                >
                                    Tanpa tgl akhir
                                </button>
                            )}
                            {clearable && (draftStart || draftEnd) && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        emitChange('', '', '', '');
                                        setOpen(false);
                                    }}
                                    className="font-semibold text-slate-500 hover:text-rose-600"
                                >
                                    Reset
                                </button>
                            )}
                            {hasTime && (
                                <button
                                    type="button"
                                    disabled={!draftStart || (!allowOpenEnd && !draftEnd)}
                                    onClick={handleApply}
                                    className="rounded-md bg-[#1B365D] px-3 py-1 text-[11px] font-semibold text-white hover:bg-[#152B4A] disabled:cursor-not-allowed disabled:opacity-45"
                                >
                                    Terapkan
                                </button>
                            )}
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </>
    );
}

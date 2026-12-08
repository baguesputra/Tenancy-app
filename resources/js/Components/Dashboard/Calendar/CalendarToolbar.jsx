import { useEffect, useRef, useState } from "react";
import {
    DOMAIN_FILTERS,
    MONTH_NAMES,
    PERMIT_SUBFILTERS,
    TYPE_META,
} from "./calendarMeta";
import {
    IconAlert,
    IconChevronDown,
    IconChevronLeft,
    IconChevronRight,
    IconHandshake,
    IconRefresh,
    IconSearch,
    IconX,
} from "@/Components/Icons";

const VIEW_TABS = [
    ["month", "Bulan"],
    ["week", "Minggu"],
    ["agenda", "Agenda"],
    ["board", "Board"],
];

export default function CalendarToolbar({
    view,
    onViewChange,
    year,
    monthIdx,
    monthLabel,
    weekRangeLabel,
    currentMonthKey,
    onPrev,
    onNext,
    onPickMonth,
    onToday,
    navLoading,
    totalVisibleCount,
    domain,
    onDomainChange,
    permitSub,
    onPermitSubChange,
    domainCounts,
    permitSubCounts,
    onlyUrgent,
    urgentCount,
    onToggleUrgent,
    searchQuery,
    onSearchChange,
    canViewLoo,
    showLoo,
    looCount,
    onToggleLoo,
    showCancelled,
    cancelledCount,
    onToggleCancelled,
    legendOpen,
    onToggleLegend,
    activeLegendGroups,
    onSelectLegendGroup,
}) {
    const [pickerOpen, setPickerOpen] = useState(false);
    const [pickerYear, setPickerYear] = useState(null);
    const [pickerMonth, setPickerMonth] = useState(null);
    const pickerRef = useRef(null);

    useEffect(() => {
        if (!pickerOpen) return;
        const onDown = (e) => {
            if (!pickerRef.current?.contains(e.target)) setPickerOpen(false);
        };
        const onKey = (e) => {
            if (e.key === "Escape") setPickerOpen(false);
        };
        document.addEventListener("mousedown", onDown);
        document.addEventListener("keydown", onKey);
        return () => {
            document.removeEventListener("mousedown", onDown);
            document.removeEventListener("keydown", onKey);
        };
    }, [pickerOpen]);

    const openPicker = () => {
        setPickerYear(year);
        setPickerMonth(monthIdx);
        setPickerOpen((o) => !o);
    };

    const chooseMonth = (targetYear, targetIdx) => {
        setPickerOpen(false);
        onPickMonth(targetYear, targetIdx);
    };

    const onPickerKeyDown = (ev) => {
        const base = pickerMonth ?? monthIdx;
        const baseYear = Number(pickerYear) || year;
        let nextMonth = base;
        let nextYear = baseYear;

        if (ev.key === "ArrowLeft") nextMonth = base - 1;
        else if (ev.key === "ArrowRight") nextMonth = base + 1;
        else if (ev.key === "ArrowUp") nextMonth = base - 3;
        else if (ev.key === "ArrowDown") nextMonth = base + 3;
        else if (ev.key === "PageUp") nextYear = baseYear - 1;
        else if (ev.key === "PageDown") nextYear = baseYear + 1;
        else if (ev.key === "Home") {
            nextYear = new Date().getFullYear();
            nextMonth = new Date().getMonth();
        } else if (ev.key === "Enter" || ev.key === " ") {
            ev.preventDefault();
            chooseMonth(baseYear, base);
            return;
        } else {
            return;
        }

        ev.preventDefault();
        const normYear = nextYear + Math.floor(nextMonth / 12);
        const normMonth = ((nextMonth % 12) + 12) % 12;
        setPickerYear(normYear);
        setPickerMonth(normMonth);
    };

    const domains = showLoo
        ? [...DOMAIN_FILTERS, { key: "loo", label: "LOO", icon: IconHandshake }]
        : DOMAIN_FILTERS;

    return (
        <div className="border-b border-slate-200">
            {/* Baris 1: Judul + Navigasi Periode + Switcher 4 Tampilan */}
            <div className="px-4 py-3 sm:px-5 flex flex-wrap items-center justify-between gap-2.5">
                <div className="min-w-0 flex flex-wrap items-center gap-3">
                    <span className="hidden md:inline-block text-sm font-bold text-slate-900 pr-1">
                        Kalender Operasional
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="inline-flex items-center rounded-lg border border-slate-200 bg-white">
                            <button
                                type="button"
                                onClick={onPrev}
                                aria-label={view === "week" ? "Minggu sebelumnya" : "Bulan sebelumnya"}
                                className="flex h-9 w-9 items-center justify-center rounded-l-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D]"
                            >
                                <IconChevronLeft className="w-4 h-4" aria-hidden="true" />
                            </button>

                            <div className="relative" ref={pickerRef}>
                                <h2 aria-live="polite">
                                    <button
                                        type="button"
                                        onClick={openPicker}
                                        aria-expanded={pickerOpen}
                                        aria-haspopup="dialog"
                                        aria-label={`Pilih bulan — sekarang ${monthLabel}`}
                                        className="inline-flex h-9 items-center gap-1.5 border-x border-slate-200 px-3 text-sm font-semibold text-slate-900 transition-colors hover:bg-slate-50 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D]"
                                    >
                                        <span className="capitalize">
                                            {view === "week" ? weekRangeLabel : monthLabel}
                                        </span>
                                        <IconChevronDown
                                            className={`h-3.5 w-3.5 text-slate-400 transition-transform ${pickerOpen ? "rotate-180" : ""}`}
                                            aria-hidden="true"
                                        />
                                    </button>
                                </h2>

                                {pickerOpen && (
                                    <div
                                        role="dialog"
                                        aria-label="Pilih bulan"
                                        onKeyDown={onPickerKeyDown}
                                        className="absolute left-0 top-full z-30 mt-1 w-72 rounded-lg border border-slate-200 bg-white p-2 shadow-lg"
                                    >
                                        <div className="flex items-center justify-between gap-1 px-1 pb-2">
                                            <button
                                                type="button"
                                                onClick={() => setPickerYear((v) => (Number(v) || year) - 1)}
                                                aria-label="Tahun sebelumnya"
                                                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                            >
                                                <IconChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                                            </button>
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                aria-label="Tahun"
                                                value={pickerYear ?? year}
                                                onChange={(e) => {
                                                    const digits = e.target.value.replace(/\D/g, "").slice(0, 4);
                                                    setPickerYear(digits === "" ? "" : Number(digits));
                                                }}
                                                onBlur={() => {
                                                    const n = Number(pickerYear);
                                                    setPickerYear(!n || n < 2000 || n > 2100 ? year : n);
                                                }}
                                                onKeyDown={(e) => {
                                                    e.stopPropagation();
                                                    if (e.key === "Enter") {
                                                        e.preventDefault();
                                                        const n = Number(pickerYear);
                                                        setPickerYear(!n || n < 2000 || n > 2100 ? year : n);
                                                    }
                                                }}
                                                className="w-16 rounded-lg border border-transparent px-1 py-1 text-center text-xs font-semibold tabular-nums text-slate-900 transition-colors hover:border-slate-200 focus:border-[#1B365D] focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setPickerYear((v) => (Number(v) || year) + 1)}
                                                aria-label="Tahun berikutnya"
                                                className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                            >
                                                <IconChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                                            </button>
                                        </div>

                                        <div className="grid grid-cols-3 gap-1">
                                            {MONTH_NAMES.map((name, i) => {
                                                const active = Number(pickerYear) === year && i === monthIdx;
                                                const focused = i === (pickerMonth ?? monthIdx);
                                                const isCurrent =
                                                    Number(pickerYear) === Number(currentMonthKey.slice(0, 4)) &&
                                                    i === Number(currentMonthKey.slice(5, 7)) - 1;
                                                return (
                                                    <button
                                                        key={name}
                                                        type="button"
                                                        onClick={() => chooseMonth(Number(pickerYear) || year, i)}
                                                        aria-pressed={active}
                                                        className={`relative rounded-lg px-1 py-1.5 text-[11px] font-medium capitalize transition-colors ${
                                                            active
                                                                ? "bg-[#1B365D] text-white"
                                                                : "text-slate-600 hover:bg-slate-100"
                                                        } ${focused && !active ? "ring-1 ring-[#1B365D]/40" : ""} focus-visible:outline-2 focus-visible:outline-[#1B365D]`}
                                                    >
                                                        {name}
                                                        {isCurrent && (
                                                            <span
                                                                className={`absolute right-1 top-1 h-1 w-1 rounded-full ${active ? "bg-white" : "bg-[#1B365D]"}`}
                                                                aria-hidden="true"
                                                            />
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        <div className="mt-2 flex items-center gap-1 border-t border-slate-100 pt-2">
                                            {[
                                                ["Bulan ini", 0],
                                                ["Bulan depan", 1],
                                                ["+3 bulan", 3],
                                            ].map(([label, offset]) => (
                                                <button
                                                    key={label}
                                                    type="button"
                                                    onClick={() => {
                                                        const d = new Date();
                                                        d.setDate(1);
                                                        d.setMonth(d.getMonth() + offset);
                                                        chooseMonth(d.getFullYear(), d.getMonth());
                                                    }}
                                                    className="flex-1 rounded-lg px-1.5 py-1.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                                >
                                                    {label}
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>

                            <button
                                type="button"
                                onClick={onNext}
                                aria-label={view === "week" ? "Minggu berikutnya" : "Bulan berikutnya"}
                                className="flex h-9 w-9 items-center justify-center rounded-r-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D]"
                            >
                                <IconChevronRight className="w-4 h-4" aria-hidden="true" />
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={onToday}
                            className="h-9 rounded-lg border border-slate-200 px-3 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                        >
                            Hari ini
                        </button>

                        <span className="hidden sm:inline-flex items-center rounded-md border border-[#E4E4E7] bg-white px-2 py-1 text-[11px] font-mono font-semibold tabular-nums text-slate-700">
                            {totalVisibleCount} agenda
                        </span>

                        {navLoading && (
                            <IconRefresh
                                className="h-3.5 w-3.5 animate-spin text-slate-400"
                                aria-hidden="true"
                            />
                        )}
                    </div>
                </div>

                {/* 4-Mode Tampilan */}
                <div
                    className="inline-flex items-center gap-0.5 rounded-lg segmented-sapphire p-0.5"
                    role="group"
                    aria-label="Mode tampilan kalender"
                >
                    {VIEW_TABS.map(([k, label]) => (
                        <button
                            key={k}
                            type="button"
                            aria-pressed={view === k}
                            onClick={() => onViewChange(k)}
                            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-all focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                view === k
                                    ? "bg-white text-[#1B365D] font-semibold shadow-[0_1px_2px_rgba(17,40,75,0.12)]"
                                    : "text-slate-600 hover:text-[#1B365D]"
                            }`}
                        >
                            {label}
                        </button>
                    ))}
                </div>
            </div>

            {/* Baris 2: Filter Cepat 1-Klik + Pencarian + Layer LOO/Batal */}
            <div className="px-4 py-2.5 sm:px-5 bg-white border-t border-[#EBF0F7] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                    {domains.map((d) => {
                        const count = domainCounts[d.key] ?? 0;
                        const active = domain === d.key && !onlyUrgent;
                        return (
                            <button
                                key={d.key}
                                type="button"
                                aria-pressed={active}
                                onClick={() => onDomainChange(d.key)}
                                className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                    active
                                        ? "border-[#1B365D] bg-[#1B365D] text-white"
                                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                                }`}
                            >
                                <d.icon
                                    className={`h-3.5 w-3.5 ${active ? "text-white/80" : "text-slate-400"}`}
                                    aria-hidden="true"
                                />
                                <span>{d.label}</span>
                                <span
                                    className={`font-mono text-[11px] tabular-nums ${
                                        active ? "text-white/75" : "text-slate-400"
                                    }`}
                                >
                                    {count}
                                </span>
                            </button>
                        );
                    })}

                    {urgentCount > 0 && (
                        <button
                            type="button"
                            aria-pressed={onlyUrgent}
                            onClick={onToggleUrgent}
                            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                onlyUrgent
                                    ? "border-rose-700 bg-rose-700 text-white"
                                    : "border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100"
                            }`}
                        >
                            <IconAlert
                                className={`h-3.5 w-3.5 ${onlyUrgent ? "text-white" : "text-rose-600"}`}
                                aria-hidden="true"
                            />
                            <span>Perlu Perhatian</span>
                            <span
                                className={`font-mono text-[11px] tabular-nums ${
                                    onlyUrgent ? "text-white/85" : "text-rose-700"
                                }`}
                            >
                                {urgentCount}
                            </span>
                        </button>
                    )}
                </div>

                {/* Kanan: Pencarian Mini + Toggle Layer + Legenda */}
                <div className="flex flex-wrap items-center gap-1.5 w-full sm:w-auto">
                    <div className="relative flex-1 sm:w-52 sm:flex-initial">
                        <IconSearch
                            className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
                            aria-hidden="true"
                        />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => onSearchChange(e.target.value)}
                            placeholder="Cari tenant / unit / no.…"
                            aria-label="Cari agenda kalender"
                            className="h-8 w-full rounded-md border border-slate-200 bg-white pl-8 pr-7 text-xs text-slate-800 placeholder:text-slate-400 focus:border-[#1B365D] focus:outline-none"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => onSearchChange("")}
                                aria-label="Hapus pencarian"
                                className="absolute right-1.5 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:text-slate-700"
                            >
                                <IconX className="h-3 w-3" />
                            </button>
                        )}
                    </div>

                    {canViewLoo && (
                        <button
                            type="button"
                            aria-pressed={showLoo}
                            onClick={onToggleLoo}
                            title="Tampilkan / sembunyikan milestone LOO & section divisi"
                            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                showLoo
                                    ? "border-indigo-300 bg-indigo-50 text-indigo-800"
                                    : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                            }`}
                        >
                            <span>LOO</span>
                            <span className="font-mono text-[11px] tabular-nums opacity-75">
                                {looCount}
                            </span>
                        </button>
                    )}

                    {cancelledCount > 0 && (
                        <button
                            type="button"
                            aria-pressed={showCancelled}
                            onClick={onToggleCancelled}
                            title="Tampilkan surat izin yang ditolak atau dibatalkan"
                            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                showCancelled
                                    ? "border-[#D4D4D8] bg-white text-slate-900 font-semibold"
                                    : "border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-800"
                            }`}
                        >
                            <span>Batal/Ditolak</span>
                            <span className="font-mono text-[11px] tabular-nums opacity-75">
                                {cancelledCount}
                            </span>
                        </button>
                    )}

                    <button
                        type="button"
                        onClick={onToggleLegend}
                        aria-expanded={legendOpen}
                        aria-controls="calendar-legend"
                        className={`inline-flex h-8 items-center gap-1 rounded-md border px-2.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                            legendOpen
                                ? "border-[#1B365D] bg-white text-[#1B365D]"
                                : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        }`}
                    >
                        <span>Legenda</span>
                        <IconChevronDown
                            className={`h-3 w-3 text-slate-400 transition-transform ${legendOpen ? "rotate-180" : ""}`}
                            aria-hidden="true"
                        />
                    </button>
                </div>
            </div>

            {/* Sub-filter Perizinan (muncul hanya saat domain Perizinan aktif) */}
            {domain === "permits" && (
                <div className="px-4 py-2 sm:px-5 bg-white border-t border-slate-100 flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-medium text-slate-400 mr-1">Jenis izin:</span>
                    {PERMIT_SUBFILTERS.map((sub) => {
                        const count = permitSubCounts[sub.key] ?? 0;
                        if (sub.key !== "all_permits" && count === 0) return null;
                        const active = permitSub === sub.key;
                        return (
                            <button
                                key={sub.key}
                                type="button"
                                aria-pressed={active}
                                onClick={() => onPermitSubChange(sub.key)}
                                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors ${
                                    active
                                        ? "bg-[#1B365D]/10 text-[#1B365D] font-semibold"
                                        : "text-slate-600 hover:bg-slate-100"
                                }`}
                            >
                                <span>{sub.label}</span>
                                <span className="font-mono text-[10px] tabular-nums opacity-70">
                                    {count}
                                </span>
                            </button>
                        );
                    })}
                </div>
            )}

            {/* Legenda Interaktif */}
            {legendOpen && (
                <div
                    id="calendar-legend"
                    className="flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-slate-100 bg-white px-4 py-2.5 sm:px-5"
                >
                    {activeLegendGroups.map((g) => {
                        const meta = TYPE_META[g.types[0]] ?? TYPE_META.permit;
                        return (
                            <button
                                key={g.label}
                                type="button"
                                onClick={() => onSelectLegendGroup(g)}
                                title={`Filter ${g.label}`}
                                className="inline-flex items-center gap-1.5 rounded px-1.5 py-0.5 text-[11px] text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors"
                            >
                                <g.icon className={`h-3 w-3 ${meta.iconColor}`} aria-hidden="true" />
                                <span>{g.label}</span>
                            </button>
                        );
                    })}

                    <span className="inline-flex items-center gap-1.5 border-l border-slate-200 pl-3 text-[11px] text-amber-700">
                        <span className="h-3 w-4 rounded-sm border border-dashed border-amber-500 bg-amber-50" aria-hidden="true" />
                        Garis putus: menunggu approval
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-rose-700">
                        <IconAlert className="h-3 w-3 text-rose-500" aria-hidden="true" />
                        Perlu perhatian
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span
                            className="h-3 w-4 shrink-0 rounded-sm border border-slate-200 bg-[repeating-linear-gradient(135deg,#ffffff,#ffffff_4px,#f1f5f9_4px,#f1f5f9_8px)]"
                            aria-hidden="true"
                        />
                        Header tanggal berpola: hari libur
                    </span>
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-500">
                        <span className="h-3 w-4 shrink-0 rounded-sm border border-slate-200 bg-white" aria-hidden="true" />
                        Tanpa isian: sudah lewat
                    </span>
                </div>
            )}
        </div>
    );
}

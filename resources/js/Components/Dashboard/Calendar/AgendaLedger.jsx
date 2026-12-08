import { useMemo } from "react";
import {
    EventWrap,
    TYPE_META,
    fullDate,
    isHolidayEvent,
    isPendingStatus,
    parseDay,
    relDay,
    shortDate,
    sortDayEvents,
    statusLabel,
} from "./calendarMeta";
import { IconArrowRight } from "@/Components/Icons";

export default function AgendaLedger({
    events,
    holidaysByDay,
    viewedMonthKey,
    todayKey,
    currentMonthKey,
    navLoading,
    onGoToday,
    onResetFilters,
    hasActiveFilters,
}) {
    const groups = useMemo(() => {
        const map = {};
        for (const e of events) {
            if (isHolidayEvent(e) || !e.start) continue;
            (map[e.start] ??= []).push(e);
        }

        return Object.keys(map)
            .sort()
            .map((dateKey) => ({
                dateKey,
                weekday: parseDay(dateKey).toLocaleDateString("id-ID", { weekday: "long" }),
                holidays: holidaysByDay[dateKey] ?? [],
                items: sortDayEvents(map[dateKey]),
            }));
    }, [events, holidaysByDay]);

    return (
        <div
            aria-busy={navLoading}
            className={`px-4 sm:px-5 py-4 transition-opacity ${navLoading ? "pointer-events-none opacity-60" : ""}`}
        >
            {groups.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 px-4 py-10 text-center">
                    <p className="text-sm font-medium text-slate-600">
                        Tidak ada agenda yang sesuai filter pada bulan ini.
                    </p>
                    <div className="mt-3 flex flex-wrap justify-center gap-2">
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={onResetFilters}
                                className="inline-flex items-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                                Reset Filter
                            </button>
                        )}
                        {viewedMonthKey !== currentMonthKey && (
                            <button
                                type="button"
                                onClick={onGoToday}
                                className="inline-flex items-center rounded-lg bg-[#1B365D] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#142A4A]"
                            >
                                Kembali ke bulan ini
                            </button>
                        )}
                    </div>
                </div>
            ) : (
                <div className="space-y-4">
                    {groups.map((group) => {
                        const isToday = group.dateKey === todayKey;
                        return (
                            <div
                                key={group.dateKey}
                                className="overflow-hidden rounded-lg border border-slate-200 bg-white"
                            >
                                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECECEF] bg-white px-4 py-2.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-semibold capitalize text-slate-900">
                                            {group.weekday}, {fullDate(group.dateKey)}
                                        </span>
                                        <span
                                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                                isToday
                                                    ? "bg-[#1B365D] text-white"
                                                    : "bg-white text-slate-500 ring-1 ring-slate-200"
                                            }`}
                                        >
                                            {relDay(group.dateKey)}
                                        </span>
                                        {group.holidays.map((h) => (
                                            <span
                                                key={h.id}
                                                className="rounded-full bg-rose-50 px-2 py-0.5 text-[10px] font-medium text-rose-700 ring-1 ring-rose-200"
                                            >
                                                {h.title}
                                            </span>
                                        ))}
                                    </div>
                                    <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-500">
                                        {group.items.length} agenda
                                    </span>
                                </div>

                                <ul className="divide-y divide-slate-100">
                                    {group.items.map((e) => {
                                        const meta = TYPE_META[e.type] ?? TYPE_META.permit;
                                        const pending = isPendingStatus(e.status);
                                        const dateRange =
                                            e.end && e.end !== e.start
                                                ? `${shortDate(e.start)} – ${shortDate(e.end)}`
                                                : shortDate(e.start);

                                        return (
                                            <li key={e.id}>
                                                <EventWrap
                                                    href={e.url}
                                                    className={`group flex flex-col gap-2 border-l-2 px-4 py-3 row-interactive sm:flex-row sm:items-center sm:gap-4 ${
                                                        e.urgent
                                                            ? "border-l-rose-500 bg-rose-50/30"
                                                            : meta.accent
                                                    }`}
                                                >
                                                    <div className="flex items-center gap-2.5 min-w-0 sm:w-44 shrink-0">
                                                        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md border border-[#E4E4E7] bg-white">
                                                            <meta.icon
                                                                className={`h-3.5 w-3.5 ${e.urgent ? "text-rose-600" : meta.iconColor}`}
                                                                aria-hidden="true"
                                                            />
                                                        </span>
                                                        <div className="min-w-0">
                                                            <span className="block truncate text-xs font-semibold text-slate-700">
                                                                {meta.label}
                                                            </span>
                                                            <span className="block font-mono text-[11px] tabular-nums text-slate-400">
                                                                {e.time_range || dateRange}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    <div className="min-w-0 flex-1">
                                                        <p className={`truncate text-sm font-semibold ${e.is_cancelled ? "line-through text-slate-400" : "text-slate-900"}`}>
                                                            {e.display_title || e.title}
                                                        </p>
                                                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-slate-500">
                                                            {e.doc_number && (
                                                                <span className="font-mono text-[11px] text-slate-500">
                                                                    {e.doc_number}
                                                                </span>
                                                            )}
                                                            {e.unit_label && (
                                                                <span>{e.unit_label}</span>
                                                            )}
                                                            {e.end && e.end !== e.start && (
                                                                <span className="text-slate-400">
                                                                    Rentang {dateRange}
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>

                                                    <div className="flex items-center justify-between gap-2 sm:justify-end shrink-0">
                                                        {e.urgent ? (
                                                            <span className="rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800">
                                                                Perlu perhatian
                                                            </span>
                                                        ) : e.status ? (
                                                            <span
                                                                className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                                                                    pending
                                                                        ? "border border-dashed border-amber-400 bg-amber-50 text-amber-800"
                                                                        : e.is_cancelled
                                                                          ? "border border-[#E4E4E7] bg-white text-slate-500"
                                                                          : "border border-[#E4E4E7] bg-white text-slate-700"
                                                                }`}
                                                            >
                                                                {statusLabel(e.status)}
                                                            </span>
                                                        ) : null}

                                                        {e.url && (
                                                            <IconArrowRight
                                                                className="h-3.5 w-3.5 text-slate-300 group-hover:text-slate-600 group-hover:translate-x-0.5 transition-all"
                                                                aria-hidden="true"
                                                            />
                                                        )}
                                                    </div>
                                                </EventWrap>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

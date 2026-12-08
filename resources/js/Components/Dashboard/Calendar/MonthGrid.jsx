import { useRef } from "react";
import {
    EventWrap,
    TYPE_META,
    dayKey,
    isPast,
    isPendingStatus,
} from "./calendarMeta";

export default function MonthGrid({
    monthIdx,
    weeks,
    cells,
    weekSegments,
    byDay,
    holidaysByDay,
    selected,
    todayKey,
    rovingIdx,
    cellAriaLabels,
    selectedEventIds,
    navLoading,
    onCellClick,
    onGoMonth,
}) {
    const touchX = useRef(null);
    const cellRefs = useRef([]);

    const onCellKeyDown = (ev, i) => {
        let target = null;
        if (ev.key === "ArrowLeft") target = i - 1;
        else if (ev.key === "ArrowRight") target = i + 1;
        else if (ev.key === "ArrowUp") target = i - 7;
        else if (ev.key === "ArrowDown") target = i + 7;
        else if (ev.key === "Home") target = i - (i % 7);
        else if (ev.key === "End") target = i - (i % 7) + 6;
        if (target == null || target < 0 || target > cells.length - 1) return;
        ev.preventDefault();
        cellRefs.current[target]?.focus();
    };

    return (
        <div
            aria-busy={navLoading}
            className={`min-w-0 transition-opacity ${navLoading ? "pointer-events-none opacity-60" : ""}`}
            onTouchStart={(e) => {
                touchX.current = e.touches[0].clientX;
            }}
            onTouchEnd={(e) => {
                if (touchX.current == null) return;
                const dx = e.changedTouches[0].clientX - touchX.current;
                touchX.current = null;
                if (dx < -60) onGoMonth(1);
                else if (dx > 60) onGoMonth(-1);
            }}
        >
            <div className="grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wide text-slate-400 pb-2">
                {["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((d) => (
                    <span key={d}>{d}</span>
                ))}
            </div>

            <div className="overflow-hidden rounded-lg border border-[#E4E4E7]">
                {weeks.map((week, weekIndex) => {
                    const { segments, overflow } = weekSegments[weekIndex] ?? { segments: [], overflow: [] };

                    return (
                        <div
                            key={weekIndex}
                            className="relative grid grid-cols-7 min-h-[64px] sm:min-h-[88px] border-b border-[#ECECEF] last:border-b-0"
                        >
                            {week.map((d, dayIndex) => {
                                const k = dayKey(d);
                                const inMonth = d.getMonth() === monthIdx;
                                const dayEvents = byDay[k] ?? [];
                                const dayHolidays = holidaysByDay[k] ?? [];
                                const isToday = k === todayKey;
                                const isSelected = k === selected;
                                const weekend = dayIndex >= 5;
                                const hasUrgent = dayEvents.some((x) => x.e.urgent);
                                const holidayTitle = dayHolidays.map((h) => h.title).join(" · ");

                                return (
                                    <div
                                        key={k}
                                        onClick={() => onCellClick(k, d)}
                                        title={holidayTitle || undefined}
                                        className={`relative min-w-0 border-r border-[#ECECEF] last:border-r-0 p-1 sm:px-1.5 sm:pt-1 cursor-pointer transition-colors focus-within:outline-2 focus-within:outline-inset focus-within:outline-[#1B365D] ${
                                            isSelected
                                                ? "bg-[#EEF4FC] ring-2 ring-inset ring-[#1B365D]/35"
                                                : dayHolidays.length > 0 && inMonth
                                                  ? "bg-[repeating-linear-gradient(135deg,#ffffff,#ffffff_6px,#f4f4f5_6px,#f4f4f5_12px)] hover:bg-zinc-50"
                                                  : !inMonth
                                                    ? "bg-[#F9FBFE] text-slate-300"
                                                    : weekend
                                                      ? "bg-[#FFFFFF] hover:bg-zinc-50"
                                                      : "bg-white hover:bg-zinc-50"
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-1">
                                            <button
                                                ref={(el) => (cellRefs.current[weekIndex * 7 + dayIndex] = el)}
                                                tabIndex={weekIndex * 7 + dayIndex === rovingIdx ? 0 : -1}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    onCellClick(k, d);
                                                }}
                                                onKeyDown={(e) => onCellKeyDown(e, weekIndex * 7 + dayIndex)}
                                                aria-pressed={isSelected}
                                                aria-current={isToday ? "date" : undefined}
                                                aria-label={`${cellAriaLabels[weekIndex * 7 + dayIndex]}, ${dayEvents.length} agenda${holidayTitle ? `, ${holidayTitle}` : ""}`}
                                                className="relative z-10 flex h-full min-h-[56px] w-full flex-col items-center justify-start gap-1 pt-1 text-[11px] font-semibold tabular-nums focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1B365D] sm:inline-flex sm:h-5 sm:min-h-0 sm:w-5 sm:justify-center sm:p-0"
                                            >
                                                <span
                                                    className={`inline-flex h-5 w-5 items-center justify-center rounded-full ${
                                                        isToday
                                                            ? "bg-[#1B365D] text-white"
                                                            : dayHolidays.length > 0 && inMonth
                                                              ? "text-rose-700"
                                                              : inMonth
                                                                ? "text-slate-700"
                                                                : "text-slate-300"
                                                    }`}
                                                >
                                                    {d.getDate()}
                                                </span>

                                                {dayEvents.length > 0 && (
                                                    <span
                                                        aria-hidden="true"
                                                        className={`inline-flex items-center rounded-full px-1.5 py-0.5 text-[10px] font-semibold leading-none sm:hidden ${
                                                            hasUrgent
                                                                ? "bg-rose-100 text-rose-800"
                                                                : "bg-[#1B365D]/10 text-[#1B365D]"
                                                        }`}
                                                    >
                                                        {dayEvents.length}
                                                    </span>
                                                )}
                                            </button>

                                            {dayHolidays.length > 0 && inMonth && (
                                                <span
                                                    aria-hidden="true"
                                                    className="hidden sm:inline-block min-w-0 truncate rounded border border-[#E4E4E7] bg-white px-1 py-[1px] text-[9px] font-medium leading-none text-slate-600"
                                                >
                                                    {dayHolidays[0].title}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}

                            {/* Overlay Bar Agenda Operasional (2 lane rapat + overflow) */}
                            <div className="pointer-events-none absolute inset-x-0 top-[28px] hidden grid-cols-7 grid-rows-[repeat(3,auto)] gap-y-[2px] px-1 sm:grid">
                                {segments.map(({ e, startIndex, endIndex, lane, continuedLeft, continuedRight }) => {
                                    const meta = TYPE_META[e.type] ?? TYPE_META.permit;
                                    const label = e.display_title || e.title;
                                    const pending = isPendingStatus(e.status);
                                    const past = isPast(e);
                                    const isHl = selectedEventIds.has(e.id);

                                    const titleParts = [
                                        e.title,
                                        e.end && e.end !== e.start ? `(${e.start} s/d ${e.end})` : null,
                                        e.unit_label ? `Lokasi: ${e.unit_label}` : null,
                                        e.time_range ? `Jam: ${e.time_range}` : null,
                                    ].filter(Boolean);

                                    let tone;
                                    if (e.urgent) {
                                        tone = "border-rose-300 border-l-rose-600 bg-rose-50 font-semibold text-rose-900";
                                    } else if (e.is_cancelled) {
                                        tone = "border-slate-300 border-dashed bg-white text-slate-400 line-through";
                                    } else if (pending) {
                                        tone = `${past ? meta.chipPast : meta.chip} border-dashed`;
                                    } else {
                                        tone = past ? meta.chipPast : meta.chip;
                                    }

                                    return (
                                        <EventWrap
                                            key={`${e.id}-${weekIndex}`}
                                            href={e.url}
                                            onClick={(ev) => ev.stopPropagation()}
                                            title={titleParts.join(" · ")}
                                            className={`pointer-events-auto flex min-w-0 items-center gap-1 border px-1.5 py-[1px] text-[10.5px] font-medium leading-[15px] transition-shadow hover:shadow-sm focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                                continuedLeft ? "rounded-l-none border-l-0" : "rounded-l border-l-2"
                                            } ${continuedRight ? "rounded-r-none border-r-0" : "rounded-r"} ${
                                                isHl ? "relative z-10 ring-1 ring-[#1B365D]/40 shadow-xs" : ""
                                            } ${tone}`}
                                            style={{
                                                gridColumn: `${startIndex + 1} / span ${endIndex - startIndex + 1}`,
                                                gridRow: lane + 1,
                                            }}
                                        >
                                            {pending && !e.urgent && !e.is_cancelled && (
                                                <span
                                                    className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                                                    aria-hidden="true"
                                                />
                                            )}
                                            <meta.icon
                                                className={`h-2.5 w-2.5 shrink-0 ${e.urgent ? "text-rose-600" : e.is_cancelled ? "text-slate-400" : meta.iconColor}`}
                                                aria-hidden="true"
                                            />
                                            <span className="truncate">{label}</span>
                                        </EventWrap>
                                    );
                                })}

                                {overflow.map(({ dayIndex, count, lane }) => (
                                    <button
                                        key={`overflow-${dayIndex}`}
                                        type="button"
                                        onClick={(ev) => {
                                            ev.stopPropagation();
                                            onCellClick(dayKey(week[dayIndex]), week[dayIndex]);
                                        }}
                                        className="pointer-events-auto hidden min-w-0 items-center truncate rounded px-1 text-left text-[10px] font-semibold leading-[15px] text-slate-500 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1B365D] sm:flex"
                                        style={{ gridColumn: dayIndex + 1, gridRow: lane + 1 }}
                                        aria-label={`${count} agenda lainnya pada ${dayKey(week[dayIndex])}`}
                                    >
                                        +{count} lainnya
                                    </button>
                                ))}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

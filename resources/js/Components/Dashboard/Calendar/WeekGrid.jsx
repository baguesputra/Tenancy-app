import {
    EventWrap,
    TYPE_META,
    dayKey,
    isPendingStatus,
    sortDayEvents,
    spanDay,
    statusLabel,
} from "./calendarMeta";

export default function WeekGrid({
    weekDates,
    byDay,
    holidaysByDay,
    selected,
    todayKey,
    navLoading,
    onSelectDay,
}) {
    return (
        <div
            aria-busy={navLoading}
            className={`px-3 sm:px-5 py-4 transition-opacity ${navLoading ? "pointer-events-none opacity-60" : ""}`}
        >
            <div className="flex gap-2.5 overflow-x-auto snap-x snap-proximity pb-2 xl:grid xl:grid-cols-7 xl:overflow-visible xl:pb-0">
                {weekDates.map((d) => {
                    const k = dayKey(d);
                    const isToday = k === todayKey;
                    const isSelected = k === selected;
                    const dayName = d.toLocaleDateString("id-ID", { weekday: "short" });
                    const dayEvents = sortDayEvents((byDay[k] ?? []).map((x) => x.e));
                    const dayHolidays = holidaysByDay[k] ?? [];

                    return (
                        <div
                            key={k}
                            className={`flex w-64 shrink-0 snap-start flex-col rounded-lg border bg-white xl:w-auto xl:min-w-0 ${
                                isSelected
                                    ? "border-[#1B365D] ring-1 ring-[#1B365D]/20"
                                    : "border-slate-200"
                            }`}
                        >
                            {/* Header kolom hari */}
                            <button
                                type="button"
                                onClick={() => onSelectDay(k)}
                                className={`flex items-center justify-between gap-2 border-b px-3 py-2.5 text-left transition-colors ${
                                    isSelected
                                        ? "border-[#1B365D]/15 bg-[#1B365D]/[0.04]"
                                        : "border-[#E4E4E7] bg-white hover:bg-zinc-50"
                                }`}
                            >
                                <div className="flex items-center gap-2 min-w-0">
                                    <span
                                        className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums ${
                                            isToday
                                                ? "bg-[#1B365D] text-white"
                                                : dayHolidays.length > 0
                                                  ? "bg-rose-50 text-rose-700"
                                                  : "bg-white text-slate-800 ring-1 ring-slate-200"
                                        }`}
                                    >
                                        {d.getDate()}
                                    </span>
                                    <div className="min-w-0">
                                        <span className="block text-xs font-semibold capitalize text-slate-900">
                                            {dayName}
                                        </span>
                                        <span className="block text-[10px] text-slate-400">
                                            {d.toLocaleDateString("id-ID", { month: "short" })}
                                        </span>
                                    </div>
                                </div>

                                <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-mono font-semibold tabular-nums text-slate-600 ring-1 ring-slate-200">
                                    {dayEvents.length}
                                </span>
                            </button>

                            {/* Banner hari libur */}
                            {dayHolidays.length > 0 && (
                                <div className="border-b border-slate-100 bg-[repeating-linear-gradient(135deg,#ffffff,#ffffff_5px,#f8fafc_5px,#f8fafc_10px)] px-2.5 py-1.5 text-[11px] font-medium text-slate-700">
                                    {dayHolidays.map((h) => h.title).join(" · ")}
                                </div>
                            )}

                            {/* Kartu agenda hari itu */}
                            <div className="flex-1 p-2 space-y-2 min-h-[220px] max-h-[420px] overflow-y-auto [scrollbar-width:thin]">
                                {dayEvents.length === 0 ? (
                                    <p className="py-8 text-center text-xs text-slate-400">
                                        Tidak ada agenda
                                    </p>
                                ) : (
                                    dayEvents.map((e) => {
                                        const meta = TYPE_META[e.type] ?? TYPE_META.permit;
                                        const pending = isPendingStatus(e.status);
                                        const span = spanDay(e, k);

                                        return (
                                            <EventWrap
                                                key={`${k}-${e.id}`}
                                                href={e.url}
                                                className={`block rounded-md border border-l-2 p-2 transition-shadow hover:shadow-sm focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                                    e.urgent
                                                        ? "border-rose-200 border-l-rose-600 bg-rose-50/50"
                                                        : e.is_cancelled
                                                          ? "border-slate-300 border-dashed border-l-slate-300 bg-white opacity-70"
                                                          : pending
                                                            ? `border-slate-200 border-dashed ${meta.accent} bg-white`
                                                            : `border-slate-200 ${meta.accent} bg-white`
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-1 text-[10px] text-slate-500">
                                                    <span className="inline-flex items-center gap-1 min-w-0 truncate font-medium">
                                                        <meta.icon
                                                            className={`h-3 w-3 shrink-0 ${e.urgent ? "text-rose-600" : meta.iconColor}`}
                                                            aria-hidden="true"
                                                        />
                                                        <span className="truncate">{meta.label}</span>
                                                    </span>

                                                    {e.urgent ? (
                                                        <span className="shrink-0 rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-semibold text-rose-700">
                                                            Segera
                                                        </span>
                                                    ) : pending ? (
                                                        <span className="shrink-0 rounded bg-amber-50 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800 ring-1 ring-amber-200">
                                                            Menunggu
                                                        </span>
                                                    ) : null}
                                                </div>

                                                <p className={`mt-1 text-xs font-semibold leading-snug line-clamp-2 ${e.is_cancelled ? "line-through text-slate-500" : "text-slate-900"}`}>
                                                    {e.display_title || e.title}
                                                </p>

                                                {(e.time_range || e.unit_label || span || e.doc_number) && (
                                                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-slate-500">
                                                        {e.time_range && (
                                                            <span className="font-mono font-medium text-slate-700">
                                                                {e.time_range}
                                                            </span>
                                                        )}
                                                        {e.unit_label && (
                                                            <span className="truncate">{e.unit_label}</span>
                                                        )}
                                                        {span && (
                                                            <span className="rounded border border-[#E4E4E7] bg-white px-1 py-0.5 font-medium text-slate-600">
                                                                {span}
                                                            </span>
                                                        )}
                                                        {!e.time_range && !e.unit_label && e.doc_number && (
                                                            <span className="font-mono truncate text-slate-400">
                                                                {e.doc_number}
                                                            </span>
                                                        )}
                                                    </div>
                                                )}

                                                {e.status && !pending && !e.urgent && (
                                                    <p className="mt-1 text-[10px] text-slate-400">
                                                        {statusLabel(e.status)}
                                                    </p>
                                                )}
                                            </EventWrap>
                                        );
                                    })
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
}

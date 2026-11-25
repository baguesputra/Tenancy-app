import { useEffect, useMemo, useRef, useState } from "react";
import {
    EventWrap,
    LEGEND_GROUPS,
    TYPE_META,
    isHolidayEvent,
    isPast,
    isPendingStatus,
    shortDate,
    statusLabel,
} from "./calendarMeta";
import { IconAlert, IconChevronLeft, IconChevronRight } from "@/Components/Icons";

export default function BoardView({
    events,
    filterLabel,
    viewedMonthKey,
    currentMonthKey,
    navLoading,
    onGoToday,
    onResetFilters,
    hasActiveFilters,
}) {
    const boardRef = useRef(null);
    const [boardEdges, setBoardEdges] = useState({ left: false, right: false });

    const boardColumns = useMemo(
        () =>
            LEGEND_GROUPS.map((fam) => ({
                ...fam,
                items: events
                    .filter((e) => !isHolidayEvent(e) && fam.types.includes(e.type))
                    .sort(
                        (a, b) =>
                            (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0) ||
                            a.start.localeCompare(b.start),
                    ),
            })).filter((col) => col.items.length > 0),
        [events],
    );

    useEffect(() => {
        const el = boardRef.current;
        if (!el) return;
        const update = () => {
            const left = el.scrollLeft > 4;
            const right = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
            setBoardEdges((prev) =>
                prev.left === left && prev.right === right ? prev : { left, right },
            );
        };
        update();
        el.addEventListener("scroll", update, { passive: true });
        window.addEventListener("resize", update);
        return () => {
            el.removeEventListener("scroll", update);
            window.removeEventListener("resize", update);
        };
    }, [events, boardColumns.length]);

    const scrollBoard = (direction) => {
        boardRef.current?.scrollBy({ left: direction * 300, behavior: "smooth" });
    };

    return (
        <div
            aria-busy={navLoading}
            className={`px-3 sm:px-5 pb-5 pt-2 transition-opacity ${navLoading ? "pointer-events-none opacity-60" : ""}`}
        >
            {boardColumns.length === 0 ? (
                <div className="rounded-lg border border-dashed border-slate-200 px-4 py-10 text-center">
                    <p className="text-sm font-medium text-slate-600">
                        Tidak ada agenda yang sesuai filter pada bulan ini.
                    </p>
                    <div className="mt-3 flex flex-wrap justify-center gap-2">
                        {hasActiveFilters && (
                            <button
                                type="button"
                                onClick={onResetFilters}
                                className="inline-flex items-center rounded-lg border border-[#E2E5EA] bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                            >
                                Reset Filter
                            </button>
                        )}
                        {viewedMonthKey !== currentMonthKey && (
                            <button
                                type="button"
                                onClick={onGoToday}
                                className="inline-flex items-center rounded-lg bg-[#0F1E36] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1a2f52]"
                            >
                                Kembali ke bulan ini
                            </button>
                        )}
                    </div>
                </div>
            ) : (
                <div>
                    <div className="flex items-center gap-2 pb-2">
                        <p className="mr-auto text-[11px] text-slate-400">
                            {boardColumns.length} kategori aktif · geser untuk melihat lainnya
                        </p>
                        <button
                            type="button"
                            onClick={() => scrollBoard(-1)}
                            disabled={!boardEdges.left}
                            aria-label="Geser kolom ke kiri"
                            className="flex h-7 w-7 items-center justify-center rounded-md border border-[#E2E5EA] text-slate-500 transition-colors hover:bg-slate-50 disabled:cursor-default disabled:opacity-40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0F1E36]"
                        >
                            <IconChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            onClick={() => scrollBoard(1)}
                            disabled={!boardEdges.right}
                            aria-label="Geser kolom ke kanan"
                            className="flex h-7 w-7 items-center justify-center rounded-md border border-[#E2E5EA] text-slate-500 transition-colors hover:bg-slate-50 disabled:cursor-default disabled:opacity-40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0F1E36]"
                        >
                            <IconChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                    </div>

                    <div className="relative">
                        <div
                            ref={boardRef}
                            role="region"
                            aria-label="Agenda per kategori"
                            tabIndex={0}
                            className="flex snap-x snap-proximity items-start gap-3 overflow-x-auto overscroll-x-contain pt-1 pb-2 [scrollbar-width:thin] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0F1E36]"
                        >
                            {boardColumns.map((col) => (
                                <div
                                    key={col.label}
                                    className="flex w-72 shrink-0 snap-start flex-col rounded-lg border border-[#E2E5EA] bg-white"
                                >
                                    <h3 className="flex items-center gap-1.5 border-b border-slate-100 bg-slate-50/70 px-3 py-2.5">
                                        <col.icon
                                            className={`h-3.5 w-3.5 shrink-0 ${(TYPE_META[col.types[0]] ?? TYPE_META.permit).iconColor}`}
                                            aria-hidden="true"
                                        />
                                        <span className="min-w-0 flex-1 truncate text-xs font-semibold text-slate-800">
                                            {filterLabel ?? col.label}
                                        </span>
                                        <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-mono font-semibold tabular-nums text-slate-600 ring-1 ring-slate-200">
                                            {col.items.length}
                                        </span>
                                    </h3>
                                    <ul className="max-h-[400px] divide-y divide-slate-100 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
                                        {col.items.map((e) => (
                                            <BoardRow key={e.id} event={e} />
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>

                        {boardEdges.left && (
                            <div
                                className="pointer-events-none absolute inset-y-0 left-0 w-8 bg-gradient-to-r from-white to-transparent"
                                aria-hidden="true"
                            />
                        )}
                        {boardEdges.right && (
                            <div
                                className="pointer-events-none absolute inset-y-0 right-0 w-8 bg-gradient-to-l from-white to-transparent"
                                aria-hidden="true"
                            />
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

function BoardRow({ event: e }) {
    const meta = TYPE_META[e.type] ?? TYPE_META.permit;
    const pending = isPendingStatus(e.status);
    const range =
        e.end && e.end !== e.start
            ? `${shortDate(e.start)} – ${shortDate(e.end)}`
            : shortDate(e.start);

    return (
        <li>
            <EventWrap
                href={e.url}
                className={`block border-l-2 px-3 py-2.5 transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#0F1E36] ${
                    e.urgent
                        ? "border-l-rose-500 bg-rose-50/40 hover:bg-rose-50/70"
                        : pending
                          ? `${meta.accent} border-dashed hover:bg-slate-50`
                          : `${meta.accent} hover:bg-slate-50`
                }`}
            >
                <span className="flex items-center gap-1.5 text-[10px] text-slate-500">
                    {e.urgent ? (
                        <IconAlert className="h-3 w-3 shrink-0 text-rose-500" aria-hidden="true" />
                    ) : (
                        <meta.icon className={`h-3 w-3 shrink-0 ${meta.iconColor}`} aria-hidden="true" />
                    )}
                    <span className="min-w-0 truncate">{meta.label}</span>
                    {e.status && (
                        <span className="min-w-0 truncate">· {statusLabel(e.status)}</span>
                    )}
                    {e.urgent && (
                        <span className="ml-auto shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                            Segera
                        </span>
                    )}
                    {!e.urgent && pending && (
                        <span className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" aria-hidden="true" />
                    )}
                </span>

                <span
                    className={`mt-1 block line-clamp-2 text-[13px] font-semibold leading-snug ${
                        e.is_cancelled
                            ? "line-through text-slate-400"
                            : isPast(e) && !e.urgent
                              ? "text-slate-600"
                              : "text-slate-900"
                    }`}
                >
                    {e.display_title || e.title}
                </span>

                <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] tabular-nums text-slate-400">
                    <span>{range}</span>
                    {e.time_range && <span className="font-mono text-slate-500">· {e.time_range}</span>}
                    {e.unit_label && <span className="truncate">· {e.unit_label}</span>}
                </span>
            </EventWrap>
        </li>
    );
}

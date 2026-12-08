import { Link } from "@inertiajs/react";
import {
    EventWrap,
    TYPE_META,
    fullDate,
    isPendingStatus,
    parseDay,
    relDay,
    shortDate,
    sortDayEvents,
    spanDay,
    statusLabel,
} from "./calendarMeta";
import {
    IconAlert,
    IconArrowRight,
    IconChevronLeft,
    IconChevronRight,
    IconPlus,
} from "@/Components/Icons";

export default function DayInspector({
    dateKey,
    events,
    holidays = [],
    embedded = false,
    onStepDay,
    canCreatePermit = false,
    canManageSidak = false,
}) {
    if (!dateKey) return null;

    const weekday = parseDay(dateKey).toLocaleDateString("id-ID", { weekday: "long" });
    const sorted = sortDayEvents(events);
    const pendingCount = sorted.filter((e) => isPendingStatus(e.status)).length;
    const urgentCount = sorted.filter((e) => e.urgent).length;

    return (
        <div
            className={
                embedded
                    ? "flex h-full flex-col bg-white"
                    : "mt-3 rounded-lg surface-card"
            }
            aria-live="polite"
        >
            {/* Header tanggal + navigasi +/- 1 hari */}
            <div className="flex items-center justify-between gap-2 border-b border-[#EBF0F7] bg-white px-4 py-3 shrink-0">
                <div className="min-w-0">
                    <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold capitalize text-slate-900 truncate">
                            {weekday}, {fullDate(dateKey)}
                        </p>
                        <span className="rounded-full border border-[#E4E4E7] bg-white px-2 py-0.5 text-[10px] font-semibold text-slate-700 shrink-0">
                            {relDay(dateKey)}
                        </span>
                    </div>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                        {sorted.length} agenda terjadwal
                        {urgentCount > 0 ? ` · ${urgentCount} perlu perhatian` : ""}
                        {pendingCount > 0 ? ` · ${pendingCount} menunggu` : ""}
                    </p>
                </div>

                {onStepDay && (
                    <div className="inline-flex items-center rounded-md border border-slate-200 bg-white shrink-0">
                        <button
                            type="button"
                            onClick={() => onStepDay(-1)}
                            aria-label="Hari sebelumnya"
                            className="flex h-8 w-8 items-center justify-center rounded-l-md text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                        >
                            <IconChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            onClick={() => onStepDay(1)}
                            aria-label="Hari berikutnya"
                            className="flex h-8 w-8 items-center justify-center rounded-r-md border-l border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-800 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                        >
                            <IconChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                    </div>
                )}
            </div>

            {/* Banner hari libur */}
            {holidays.length > 0 && (
                <div className="border-b border-slate-100 bg-[repeating-linear-gradient(135deg,#ffffff,#ffffff_5px,#f8fafc_5px,#f8fafc_10px)] px-4 py-2 text-xs font-medium text-rose-700 shrink-0">
                    {holidays.map((h) => h.title).join(" · ")}
                </div>
            )}

            {/* Daftar Agenda */}
            {sorted.length === 0 ? (
                <div className="flex flex-1 flex-col items-center justify-center px-4 py-10 text-center">
                    <p className="text-xs font-medium text-slate-500">
                        Tidak ada agenda pada tanggal ini.
                    </p>
                    <p className="mt-0.5 text-[11px] text-slate-400">
                        Gunakan tombol di bawah untuk menambah agenda atau geser hari.
                    </p>
                </div>
            ) : (
                <div
                    className={
                        embedded
                            ? "min-h-0 flex-1 overflow-y-auto xl:max-h-[420px] [scrollbar-width:thin] bg-white"
                            : "bg-white"
                    }
                >
                    <ul className="divide-y divide-slate-100">
                        {sorted.map((e) => (
                            <InspectorRow key={e.id} event={e} dateKey={dateKey} />
                        ))}
                    </ul>
                </div>
            )}

            {/* Footer Aksi Cepat Kontekstual */}
            {(canCreatePermit || canManageSidak) && (
                <div className="flex flex-wrap items-center gap-2 border-t border-[#EBF0F7] bg-white px-4 py-2.5 shrink-0">
                    {canCreatePermit && (
                        <Link
                            href={`/permit-requests/create?date=${dateKey}`}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#1B365D] hover:bg-zinc-50 hover:border-[#A1A1AA] transition-colors"
                        >
                            <IconPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Ajukan Izin · {shortDate(dateKey)}</span>
                        </Link>
                    )}
                    {canManageSidak && (
                        <Link
                            href="/inspection-sessions/create"
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-medium text-[#1B365D] hover:bg-zinc-50 hover:border-[#A1A1AA] transition-colors"
                        >
                            <IconPlus className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Sesi Sidak</span>
                        </Link>
                    )}
                </div>
            )}
        </div>
    );
}

export function InspectorRow({ event: e, dateKey }) {
    const meta = TYPE_META[e.type] ?? TYPE_META.permit;
    const pending = isPendingStatus(e.status);
    const span = spanDay(e, dateKey);
    const range =
        e.end && e.end !== e.start
            ? `${shortDate(e.start)} – ${shortDate(e.end)}`
            : shortDate(e.start);

    return (
        <li>
            <EventWrap
                href={e.url}
                className={`group flex items-center gap-3 border-l-2 px-4 py-3 row-interactive focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${
                    e.urgent ? "border-l-rose-500 bg-rose-50/25" : meta.accent
                }`}
            >
                <span
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#E4E4E7] bg-white ${
                        e.urgent ? "border-rose-200 bg-rose-50" : ""
                    }`}
                    aria-hidden="true"
                >
                    {e.urgent ? (
                        <IconAlert className="h-4 w-4 text-rose-500" />
                    ) : (
                        <meta.icon className={`h-4 w-4 ${meta.iconColor}`} />
                    )}
                </span>

                <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                        <p
                            className={`truncate text-sm font-semibold ${
                                e.is_cancelled ? "line-through text-slate-400" : "text-slate-900"
                            }`}
                        >
                            {e.display_title || e.title}
                        </p>

                        {e.urgent ? (
                            <span className="shrink-0 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                                Segera
                            </span>
                        ) : pending ? (
                            <span className="shrink-0 rounded-full border border-dashed border-amber-400 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                {statusLabel(e.status)}
                            </span>
                        ) : e.status ? (
                            <span className="shrink-0 rounded-full border border-[#E4E4E7] bg-white px-2 py-0.5 text-[10px] font-medium text-slate-600">
                                {statusLabel(e.status)}
                            </span>
                        ) : null}
                    </div>

                    <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
                        <span className="font-medium text-slate-600">{meta.label}</span>
                        {e.time_range && (
                            <span className="font-mono font-medium text-slate-700">· {e.time_range}</span>
                        )}
                        {e.unit_label && <span className="truncate">· {e.unit_label}</span>}
                        {e.doc_number && (
                            <span className="font-mono text-slate-400">· {e.doc_number}</span>
                        )}
                        {span && (
                            <span className="rounded border border-[#E4E4E7] bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                {span}
                            </span>
                        )}
                        {!e.time_range && !e.unit_label && !span && e.end && e.end !== e.start && (
                            <span className="text-slate-400">· {range}</span>
                        )}
                    </div>
                </div>

                {e.url && (
                    <IconArrowRight
                        className="h-3.5 w-3.5 shrink-0 text-slate-300 group-hover:text-slate-600 group-hover:translate-x-0.5 transition-all"
                        aria-hidden="true"
                    />
                )}
            </EventWrap>
        </li>
    );
}

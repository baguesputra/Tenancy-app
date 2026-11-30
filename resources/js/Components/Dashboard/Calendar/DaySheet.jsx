import { Link } from "@inertiajs/react";
import { useEffect } from "react";
import { createPortal } from "react-dom";
import {
    TYPE_META,
    groupByFamily,
    parseDay,
    relDay,
    sortDayEvents,
} from "./calendarMeta";
import { InspectorRow } from "./DayInspector";
import { IconChevronLeft, IconChevronRight, IconPlus, IconX } from "@/Components/Icons";

export default function DaySheet({
    open,
    onClose,
    dateKey,
    events,
    holidays = [],
    onStepDay,
    canCreatePermit = false,
    canManageSidak = false,
}) {
    useEffect(() => {
        if (!open) return;
        const onKey = (e) => {
            if (e.key === "Escape") onClose?.();
        };
        document.addEventListener("keydown", onKey);
        document.body.style.overflow = "hidden";
        return () => {
            document.removeEventListener("keydown", onKey);
            document.body.style.overflow = "";
        };
    }, [open, onClose]);

    if (!open) return null;

    const label = dateKey
        ? parseDay(dateKey).toLocaleDateString("id-ID", {
              weekday: "long",
              day: "numeric",
              month: "long",
              year: "numeric",
          })
        : "";
    const sorted = sortDayEvents(events);

    return createPortal(
        <div
            className="fixed inset-0 z-50 flex items-end justify-center sm:hidden"
            role="dialog"
            aria-modal="true"
            aria-label={`Agenda ${label}`}
        >
            <div
                className="absolute inset-0 bg-black/60"
                onClick={onClose}
                aria-hidden="true"
            />
            <div className="relative w-full max-h-[82dvh] flex flex-col bg-white rounded-t-2xl shadow-xl overflow-hidden">
                <div className="pt-2.5 pb-1 flex justify-center shrink-0" aria-hidden="true">
                    <span className="w-10 h-1 rounded-full bg-slate-300" />
                </div>

                {/* Header tanggal + navigasi hari (perbaiki bug sebelumnya yang melompat bulan) */}
                <div className="flex items-center justify-between px-4 py-2 border-b border-slate-100 shrink-0">
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-slate-900 capitalize truncate">
                            {label}
                        </p>
                        <p className="text-xs text-slate-400">
                            {sorted.length} agenda
                            {dateKey ? ` · ${relDay(dateKey)}` : ""}
                        </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                        <button
                            type="button"
                            onClick={() => onStepDay(-1)}
                            aria-label="Hari sebelumnya"
                            className="h-10 w-10 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 min-h-[44px] min-w-[44px]"
                        >
                            <IconChevronLeft className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            onClick={() => onStepDay(1)}
                            aria-label="Hari berikutnya"
                            className="h-10 w-10 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 min-h-[44px] min-w-[44px]"
                        >
                            <IconChevronRight className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                            type="button"
                            onClick={onClose}
                            autoFocus
                            aria-label="Tutup agenda"
                            className="h-10 w-10 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 min-h-[44px] min-w-[44px]"
                        >
                            <IconX className="w-5 h-5" aria-hidden="true" />
                        </button>
                    </div>
                </div>

                {holidays.length > 0 && (
                    <div className="border-b border-slate-100 bg-[repeating-linear-gradient(135deg,#ffffff,#ffffff_5px,#f8fafc_5px,#f8fafc_10px)] px-4 py-2 text-xs font-medium text-slate-700 shrink-0">
                        {holidays.map((h) => h.title).join(" · ")}
                    </div>
                )}

                <div className="flex-1 overflow-y-auto overscroll-contain p-2 [scrollbar-width:thin]">
                    {sorted.length === 0 ? (
                        <p className="px-2 py-8 text-sm text-slate-400 text-center">
                            Tidak ada agenda pada tanggal ini.
                        </p>
                    ) : (
                        <div className="space-y-3 px-1">
                            {groupByFamily(sorted).map((g) => (
                                <div key={g.label}>
                                    <p className="flex items-center gap-1.5 text-[11px] font-semibold text-slate-500 px-1 mb-1">
                                        <g.icon
                                            className={`h-3 w-3 ${(TYPE_META[g.types[0]] ?? TYPE_META.permit).iconColor}`}
                                            aria-hidden="true"
                                        />
                                        <span>{g.label}</span>
                                        <span className="font-normal text-slate-400 tabular-nums">
                                            {g.items.length}
                                        </span>
                                    </p>
                                    <ul className="divide-y divide-slate-100 rounded-lg border border-slate-100 overflow-hidden">
                                        {g.items.map((e) => (
                                            <InspectorRow key={e.id} event={e} dateKey={dateKey} />
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {(canCreatePermit || canManageSidak) && (
                    <div className="flex items-center gap-2 border-t border-slate-100 bg-slate-50 px-4 py-2.5 shrink-0">
                        {canCreatePermit && (
                            <Link
                                href={`/permit-requests/create?date=${dateKey}`}
                                onClick={onClose}
                                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#0F1E36]"
                            >
                                <IconPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Ajukan Izin</span>
                            </Link>
                        )}
                        {canManageSidak && (
                            <Link
                                href="/inspection-sessions/create"
                                onClick={onClose}
                                className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-[#0F1E36]"
                            >
                                <IconPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>Sesi Sidak</span>
                            </Link>
                        )}
                    </div>
                )}
            </div>
        </div>,
        document.body,
    );
}

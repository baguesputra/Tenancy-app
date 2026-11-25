import { Link } from "@inertiajs/react";
import {
    IconAlert,
    IconCalendarEvent,
    IconCar,
    IconClipboardCheck,
    IconClipboardList,
    IconContract,
    IconDocument,
    IconGrid,
    IconHandshake,
    IconHome,
    IconStorefront,
    IconUsers,
} from "@/Components/Icons";

/**
 * Palet 6 hue keluarga + rose (urgent) + hatch slate (libur).
 * Warna menandai keluarga jenis; ikon menandai jenis spesifiknya.
 */
export const TYPE_META = {
    permit: {
        label: "Izin Kerja",
        icon: IconDocument,
        chip: "border-sky-200 border-l-sky-500 bg-sky-50 text-sky-900",
        chipPast: "border-sky-200 border-l-sky-400 bg-white text-sky-800",
        iconColor: "text-sky-600",
        accent: "border-l-sky-400",
        dot: "bg-sky-500",
    },
    pameran: {
        label: "Pameran",
        icon: IconStorefront,
        chip: "border-violet-200 border-l-violet-500 bg-violet-50 text-violet-900",
        chipPast: "border-violet-200 border-l-violet-400 bg-white text-violet-800",
        iconColor: "text-violet-600",
        accent: "border-l-violet-400",
        dot: "bg-violet-500",
    },
    kegiatan: {
        label: "Kegiatan",
        icon: IconCalendarEvent,
        chip: "border-teal-200 border-l-teal-500 bg-teal-50 text-teal-900",
        chipPast: "border-teal-200 border-l-teal-400 bg-white text-teal-800",
        iconColor: "text-teal-600",
        accent: "border-l-teal-400",
        dot: "bg-teal-500",
    },
    parkir: {
        label: "Parkir",
        icon: IconCar,
        chip: "border-amber-200 border-l-amber-500 bg-amber-50 text-amber-900",
        chipPast: "border-amber-200 border-l-amber-400 bg-white text-amber-800",
        iconColor: "text-amber-600",
        accent: "border-l-amber-400",
        dot: "bg-amber-500",
    },
    customer: {
        label: "Customer",
        icon: IconUsers,
        chip: "border-amber-200 border-l-amber-500 bg-amber-50 text-amber-900",
        chipPast: "border-amber-200 border-l-amber-400 bg-white text-amber-800",
        iconColor: "text-amber-600",
        accent: "border-l-amber-400",
        dot: "bg-amber-500",
    },
    contract_start: {
        label: "Kontrak Mulai",
        icon: IconContract,
        chip: "border-indigo-200 border-l-indigo-500 bg-indigo-50 text-indigo-900",
        chipPast: "border-indigo-200 border-l-indigo-400 bg-white text-indigo-800",
        iconColor: "text-indigo-600",
        accent: "border-l-indigo-400",
        dot: "bg-indigo-500",
    },
    contract_end: {
        label: "Kontrak Berakhir",
        icon: IconContract,
        chip: "border-indigo-200 border-l-indigo-500 bg-indigo-50 text-indigo-900",
        chipPast: "border-indigo-200 border-l-indigo-400 bg-white text-indigo-800",
        iconColor: "text-indigo-600",
        accent: "border-l-indigo-400",
        dot: "bg-indigo-500",
    },
    sidak: {
        label: "Sidak",
        icon: IconClipboardCheck,
        chip: "border-orange-200 border-l-orange-500 bg-orange-50 text-orange-900",
        chipPast: "border-orange-200 border-l-orange-400 bg-white text-orange-800",
        iconColor: "text-orange-600",
        accent: "border-l-orange-400",
        dot: "bg-orange-500",
    },
    capa: {
        label: "Tenggat CAPA",
        icon: IconAlert,
        chip: "border-orange-200 border-l-orange-600 bg-orange-50 text-orange-900",
        chipPast: "border-orange-200 border-l-orange-400 bg-white text-orange-800",
        iconColor: "text-orange-600",
        accent: "border-l-orange-500",
        dot: "bg-orange-600",
    },
    loo_received: {
        label: "LOO Diterima",
        icon: IconHandshake,
        chip: "border-indigo-200 border-l-indigo-500 bg-indigo-50 text-indigo-900",
        chipPast: "border-indigo-200 border-l-indigo-400 bg-white text-indigo-800",
        iconColor: "text-indigo-600",
        accent: "border-l-indigo-400",
        dot: "bg-indigo-500",
    },
    loo_submitted: {
        label: "LOO Disubmit",
        icon: IconHandshake,
        chip: "border-indigo-200 border-l-indigo-500 bg-indigo-50 text-indigo-900",
        chipPast: "border-indigo-200 border-l-indigo-400 bg-white text-indigo-800",
        iconColor: "text-indigo-600",
        accent: "border-l-indigo-400",
        dot: "bg-indigo-500",
    },
    loo_completed: {
        label: "LOO Selesai",
        icon: IconHandshake,
        chip: "border-indigo-200 border-l-indigo-500 bg-indigo-50 text-indigo-900",
        chipPast: "border-indigo-200 border-l-indigo-400 bg-white text-indigo-800",
        iconColor: "text-indigo-600",
        accent: "border-l-indigo-400",
        dot: "bg-indigo-500",
    },
    loo_cancelled: {
        label: "LOO Dibatalkan",
        icon: IconHandshake,
        chip: "border-indigo-200 border-l-indigo-500 bg-indigo-50 text-indigo-900",
        chipPast: "border-indigo-200 border-l-indigo-400 bg-white text-indigo-800",
        iconColor: "text-indigo-600",
        accent: "border-l-indigo-400",
        dot: "bg-indigo-500",
    },
    section_filled: {
        label: "Section Diisi",
        icon: IconClipboardList,
        chip: "border-indigo-200 border-l-indigo-500 bg-indigo-50 text-indigo-900",
        chipPast: "border-indigo-200 border-l-indigo-400 bg-white text-indigo-800",
        iconColor: "text-indigo-600",
        accent: "border-l-indigo-400",
        dot: "bg-indigo-500",
    },
    section_submitted: {
        label: "Section Disubmit",
        icon: IconClipboardList,
        chip: "border-indigo-200 border-l-indigo-500 bg-indigo-50 text-indigo-900",
        chipPast: "border-indigo-200 border-l-indigo-400 bg-white text-indigo-800",
        iconColor: "text-indigo-600",
        accent: "border-l-indigo-400",
        dot: "bg-indigo-500",
    },
    libur_nasional: {
        label: "Libur Nasional",
        icon: IconHome,
        chip: "border-slate-200 bg-[repeating-linear-gradient(135deg,#ffffff,#ffffff_4px,#f1f5f9_4px,#f1f5f9_8px)] text-slate-700",
        chipPast: "border-slate-200 bg-[repeating-linear-gradient(135deg,#ffffff,#ffffff_4px,#f1f5f9_4px,#f1f5f9_8px)] text-slate-600",
        iconColor: "text-slate-500",
        accent: "border-l-slate-300",
        dot: "bg-slate-400",
    },
    cuti_bersama: {
        label: "Cuti Bersama",
        icon: IconHome,
        chip: "border-slate-200 bg-[repeating-linear-gradient(135deg,#ffffff,#ffffff_4px,#f1f5f9_4px,#f1f5f9_8px)] text-slate-700",
        chipPast: "border-slate-200 bg-[repeating-linear-gradient(135deg,#ffffff,#ffffff_4px,#f1f5f9_4px,#f1f5f9_8px)] text-slate-500",
        iconColor: "text-slate-500",
        accent: "border-l-slate-300",
        dot: "bg-slate-400",
    },
};

export const PERMIT_TYPES = ["permit", "pameran", "kegiatan", "parkir", "customer"];
export const SIDAK_TYPES = ["sidak", "capa"];
export const CONTRACT_TYPES = ["contract_start", "contract_end"];
export const LOO_TYPES = [
    "loo_received",
    "loo_submitted",
    "loo_completed",
    "loo_cancelled",
    "section_filled",
    "section_submitted",
];
export const HOLIDAY_TYPES = ["libur_nasional", "cuti_bersama"];

export const LEGEND_GROUPS = [
    { label: "Izin Kerja", domain: "permits", sub: "permit", icon: IconDocument, types: ["permit"] },
    { label: "Pameran", domain: "permits", sub: "pameran", icon: IconStorefront, types: ["pameran"] },
    { label: "Kegiatan", domain: "permits", sub: "kegiatan", icon: IconCalendarEvent, types: ["kegiatan"] },
    { label: "Parkir", domain: "permits", sub: "parkir", icon: IconCar, types: ["parkir"] },
    { label: "Customer", domain: "permits", sub: "customer", icon: IconUsers, types: ["customer"] },
    { label: "Sidak", domain: "sidak", icon: IconClipboardCheck, types: ["sidak"] },
    { label: "Tenggat CAPA", domain: "sidak", icon: IconAlert, types: ["capa"] },
    { label: "Kontrak", domain: "contracts", icon: IconContract, types: ["contract_start", "contract_end"] },
    { label: "LOO", domain: "loo", icon: IconHandshake, types: ["loo_received", "loo_submitted", "loo_completed", "loo_cancelled"] },
    { label: "Section LOO", domain: "loo", icon: IconClipboardList, types: ["section_filled", "section_submitted"] },
];

export const DOMAIN_FILTERS = [
    { key: "all", label: "Semua", icon: IconGrid },
    { key: "permits", label: "Perizinan", icon: IconDocument },
    { key: "sidak", label: "Sidak & CAPA", icon: IconClipboardCheck },
    { key: "contracts", label: "Kontrak", icon: IconContract },
];

export const PERMIT_SUBFILTERS = [
    { key: "all_permits", label: "Semua Izin" },
    { key: "permit", label: "Izin Kerja" },
    { key: "pameran", label: "Pameran" },
    { key: "kegiatan", label: "Kegiatan" },
    { key: "parkir", label: "Parkir" },
    { key: "customer", label: "Customer" },
];

export const STATUS_LABEL = {
    pending: "Menunggu",
    completed: "Selesai",
    rejected: "Ditolak",
    cancelled: "Dibatalkan",
    draft: "Draft",
    active: "Aktif",
    ended: "Berakhir",
    terminated: "Diakhiri",
    in_progress: "Berjalan",
    pengisian_divisi: "Pengisian divisi",
    pengukuran_ulang: "Pengukuran ulang",
    penyesuaian_harga: "Penyesuaian harga",
    sebelum_fitout: "Sebelum fitout",
    setelah_fitout: "Setelah fitout",
    open: "Terbuka",
    submitted: "Menunggu verifikasi",
    verified: "Terverifikasi",
};

export const statusLabel = (s) => STATUS_LABEL[s] ?? s;

export const isPendingStatus = (s) => s === "pending" || s === "open" || s === "submitted";

export const isHolidayEvent = (e) => HOLIDAY_TYPES.includes(e.type);

export const isLooEvent = (e) => LOO_TYPES.includes(e.type);

export const MONTH_NAMES = Array.from({ length: 12 }, (_, i) =>
    new Date(2026, i, 1).toLocaleDateString("id-ID", { month: "long" }),
);

export const dayKey = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

export const parseDay = (k) => new Date(`${k}T00:00:00`);

export function shiftDay(k, delta) {
    const d = parseDay(k);
    d.setDate(d.getDate() + delta);
    return dayKey(d);
}

export const isPast = (e) => (e.end || e.start) < dayKey(new Date());

export function shortDate(k) {
    return parseDay(k).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "short",
    });
}

export function fullDate(k) {
    return parseDay(k).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
    });
}

export function relDay(k) {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const diff = Math.round((parseDay(k) - today) / 86400000);
    if (diff === 0) return "Hari ini";
    if (diff === 1) return "Besok";
    if (diff === -1) return "Kemarin";
    if (diff > 1) return `${diff} hari lagi`;
    return `${Math.abs(diff)} hari lalu`;
}

export function spanDay(e, dateKey) {
    if (!e.end || e.end === e.start || !dateKey) return null;
    const total = Math.round((parseDay(e.end) - parseDay(e.start)) / 86400000) + 1;
    const idx = Math.round((parseDay(dateKey) - parseDay(e.start)) / 86400000) + 1;
    if (idx < 1 || idx > total) return null;
    return `Hari ${idx}/${total}`;
}

export function monthCells(year, monthIdx) {
    const first = new Date(year, monthIdx, 1);
    const last = new Date(year, monthIdx + 1, 0);
    const startOffset = (first.getDay() + 6) % 7;
    const totalCells = Math.ceil((startOffset + last.getDate()) / 7) * 7;
    const days = [];
    for (let i = 0; i < totalCells; i++) {
        days.push(new Date(year, monthIdx, 1 - startOffset + i));
    }
    return days;
}

export function weekDatesFor(dateKey) {
    const base = parseDay(dateKey);
    const mondayOffset = (base.getDay() + 6) % 7;
    const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate() - mondayOffset);
    return Array.from({ length: 7 }, (_, i) => {
        const d = new Date(monday);
        d.setDate(monday.getDate() + i);
        return d;
    });
}

export const familyOf = (type) =>
    LEGEND_GROUPS.find((g) => g.types.includes(type)) ?? LEGEND_GROUPS[0];

export function groupByFamily(list) {
    const groups = [];
    const seen = {};
    list.forEach((e) => {
        const fam = familyOf(e.type);
        if (!seen[fam.label]) {
            seen[fam.label] = { ...fam, items: [] };
            groups.push(seen[fam.label]);
        }
        seen[fam.label].items.push(e);
    });
    return groups;
}

export function sortDayEvents(list) {
    return [...list].sort((a, b) => {
        const score = (x) =>
            (x.urgent ? 0 : isPendingStatus(x.status) ? 1 : isLooEvent(x) ? 3 : 2);
        const diff = score(a) - score(b);
        if (diff !== 0) return diff;
        if (a.time_range && b.time_range) return a.time_range.localeCompare(b.time_range);
        if (a.time_range) return -1;
        if (b.time_range) return 1;
        return (a.display_title || a.title || "").localeCompare(b.display_title || b.title || "");
    });
}

export function weekEventSegments(week, events, maxLanes = 3) {
    const weekStart = dayKey(week[0]);
    const weekEnd = dayKey(week[6]);
    const lanes = [];

    const segments = events
        .filter((e) => !isHolidayEvent(e) && e.start && (e.end || e.start) >= weekStart && e.start <= weekEnd)
        .sort((a, b) => {
            if ((b.urgent ? 1 : 0) !== (a.urgent ? 1 : 0)) {
                return (b.urgent ? 1 : 0) - (a.urgent ? 1 : 0);
            }
            const spanA = parseDay(a.end || a.start) - parseDay(a.start);
            const spanB = parseDay(b.end || b.start) - parseDay(b.start);
            if (spanB !== spanA) return spanB - spanA;
            return a.start.localeCompare(b.start);
        })
        .map((e) => {
            const eventEnd = e.end || e.start;
            const start = e.start < weekStart ? weekStart : e.start;
            const end = eventEnd > weekEnd ? weekEnd : eventEnd;
            const startIndex = week.findIndex((d) => dayKey(d) === start);
            const endIndex = week.findIndex((d) => dayKey(d) === end);
            let lane = lanes.findIndex((lastEnd) => lastEnd < start);
            if (lane < 0) lane = lanes.length;
            lanes[lane] = end;

            return {
                e,
                startIndex,
                endIndex,
                lane,
                continuedLeft: e.start < weekStart,
                continuedRight: eventEnd > weekEnd,
            };
        });

    const visible = segments.filter((segment) => segment.lane < maxLanes);
    const overflow = Array.from({ length: 7 }, (_, dayIndex) => {
        const hidden = segments.filter(
            (segment) =>
                segment.lane >= maxLanes &&
                segment.startIndex <= dayIndex &&
                segment.endIndex >= dayIndex,
        ).length;
        if (!hidden) return null;
        const lastVisibleLane = visible
            .filter((segment) => segment.startIndex <= dayIndex && segment.endIndex >= dayIndex)
            .reduce((max, segment) => Math.max(max, segment.lane), -1);

        return { dayIndex, count: hidden, lane: Math.min(lastVisibleLane + 1, maxLanes) };
    }).filter(Boolean);

    return { segments: visible, overflow };
}

export function EventWrap({ href, ...props }) {
    return href ? <Link href={href} {...props} /> : <span {...props} />;
}

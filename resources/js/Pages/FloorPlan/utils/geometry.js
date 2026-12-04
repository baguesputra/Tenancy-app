export function calculateCentroid(points) {
    if (!points || points.length === 0) return [0, 0];
    let a = 0;
    let cx = 0;
    let cy = 0;
    const pts = points;
    const len = pts.length;

    for (let i = 0, j = len - 1; i < len; j = i++) {
        const p1 = pts[j];
        const p2 = pts[i];
        const f = p1[0] * p2[1] - p2[0] * p1[1];
        a += f;
        cx += (p1[0] + p2[0]) * f;
        cy += (p1[1] + p2[1]) * f;
    }

    if (Math.abs(a) < 1e-5) {
        return [
            pts.reduce((t, p) => t + p[0], 0) / len,
            pts.reduce((t, p) => t + p[1], 0) / len,
        ];
    }

    return [cx / (3 * a), cy / (3 * a)];
}

export function calculateBoundingBox(points) {
    if (!points || points.length === 0) {
        return { minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0 };
    }
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    return { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY };
}

/**
 * Deteksi apakah lantai merupakan level basement / bawah tanah secara dinamis
 * (berdasarkan `floor_order < 0` atau kode `B`, `B1`, `B2`, `LG`, `BASEMENT`).
 */
export function isBasementFloor(plan) {
    if (!plan) return false;
    if (typeof plan.floor_order === 'number' && plan.floor_order < 0) return true;
    const code = String(plan.floor ?? '').trim().toUpperCase();
    return /^B(\d*)$/.test(code) || code === 'LG' || code.startsWith('BASEMENT');
}

/**
 * Ringkas rentang lantai gedung secara dinamis (mis. "Basement – Lantai 5").
 */
export function formatFloorRange(floorPlans = []) {
    if (!Array.isArray(floorPlans) || floorPlans.length === 0) return 'Belum ada lantai';
    const sorted = [...floorPlans].sort((a, b) => (a.floor_order ?? 0) - (b.floor_order ?? 0));
    if (sorted.length === 1) return sorted[0].name || `Lantai ${sorted[0].floor}`;
    const lowest = sorted[0];
    const highest = sorted[sorted.length - 1];
    return `${lowest.name || lowest.floor} – ${highest.name || highest.floor}`;
}

/**
 * Pencocokan pencarian tunggal lintas komponen (Index, Rail, 2D, 3D, Daftar Unit).
 */
export function matchesUnitSearch(unit, rawQuery) {
    const q = String(rawQuery ?? '').trim().toLowerCase();
    if (!q) return true;
    return Boolean(
        unit.unit_code?.toLowerCase().includes(q)
        || unit.tenant?.name?.toLowerCase().includes(q)
        || unit.tenant?.trade_name?.toLowerCase().includes(q)
        || unit.group_name?.toLowerCase().includes(q)
        || unit.internal_department?.toLowerCase().includes(q)
    );
}

/**
 * Single source of truth warna status unit di 2D, 3D, legenda, tab filter, dan drawer.
 */
export const STATUS_COLORS = {
    Aktif: {
        fill: 'rgba(16, 185, 129, 0.34)',
        fillHover: 'rgba(16, 185, 129, 0.50)',
        stroke: '#059669',
        badgeColor: 'green',
        dot: 'bg-emerald-500',
        hex: 0x10b981,
    },
    LOO: {
        fill: 'rgba(245, 158, 11, 0.34)',
        fillHover: 'rgba(245, 158, 11, 0.52)',
        stroke: '#d97706',
        badgeColor: 'amber',
        dot: 'bg-amber-500',
        hex: 0xf59e0b,
    },
    Fitout: {
        fill: 'rgba(14, 165, 233, 0.34)',
        fillHover: 'rgba(14, 165, 233, 0.50)',
        stroke: '#0284c7',
        badgeColor: 'blue',
        dot: 'bg-sky-500',
        hex: 0x0ea5e9,
    },
    Kosong: {
        fill: 'rgba(148, 163, 184, 0.24)',
        fillHover: 'rgba(148, 163, 184, 0.40)',
        stroke: '#64748b',
        badgeColor: 'gray',
        dot: 'bg-slate-400',
        hex: 0x94a3b8,
    },
    Internal: {
        fill: 'rgba(99, 102, 241, 0.30)',
        fillHover: 'rgba(99, 102, 241, 0.46)',
        stroke: '#4f46e5',
        badgeColor: 'indigo',
        dot: 'bg-indigo-500',
        hex: 0x6366f1,
    },
    Fasilitas: {
        fill: 'rgba(139, 92, 246, 0.28)',
        fillHover: 'rgba(139, 92, 246, 0.44)',
        stroke: '#7c3aed',
        badgeColor: 'violet',
        dot: 'bg-violet-500',
        hex: 0x8b5cf6,
    },
};

/**
 * Daftar status inti & tambahan untuk tab filter, toolbar, dan legenda tunggal 2D/3D.
 */
export const STATUS_LEGEND = [
    { key: 'all', label: 'Semua', dot: 'bg-[#1B365D]', optional: false },
    { key: 'Aktif', label: 'Aktif', dot: 'bg-emerald-500', optional: false },
    { key: 'LOO', label: 'LOO', dot: 'bg-amber-500', optional: false },
    { key: 'Fitout', label: 'Fitout', dot: 'bg-sky-500', optional: false },
    { key: 'Kosong', label: 'Kosong', dot: 'bg-slate-400', optional: false },
    { key: 'Internal', label: 'Internal', dot: 'bg-indigo-500', optional: true },
    { key: 'Fasilitas', label: 'Fasilitas', dot: 'bg-violet-500', optional: true },
];

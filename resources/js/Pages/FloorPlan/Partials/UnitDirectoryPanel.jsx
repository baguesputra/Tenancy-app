import { useMemo } from 'react';
import { useFloorMapStore } from '@/Stores/useFloorMapStore';
import { IconX } from '@/Components/Icons';
import { matchesUnitSearch, STATUS_COLORS } from '../utils/geometry';

/**
 * Panel Daftar Unit Terdok di sisi kanan kanvas (bisa buka/tutup).
 * Menampilkan seluruh unit lantai aktif (termasuk unit yang belum dipetakan),
 * sinkron live hover dengan peta 2D/3D, serta auto-focus saat diklik.
 */
export default function UnitDirectoryPanel({
    currentPlan,
    units = [],
    onClose,
}) {
    const {
        selectedUnitId,
        hoveredUnitId,
        filterStatus,
        searchQuery,
        setSelectedUnitId,
        setHoveredUnitId,
        requestFocusUnit,
    } = useFloorMapStore();

    const filteredUnits = useMemo(() => {
        if (!currentPlan) return [];
        return units
            .filter((u) => {
                if (u.floor !== currentPlan.floor) return false;
                if (filterStatus !== 'all' && u.status !== filterStatus) return false;
                return matchesUnitSearch(u, searchQuery);
            })
            .sort((a, b) => String(a.unit_code || '').localeCompare(String(b.unit_code || ''), undefined, { numeric: true }));
    }, [units, currentPlan, filterStatus, searchQuery]);

    const mappedCount = useMemo(
        () => filteredUnits.filter((u) => Array.isArray(u.polygon_points) && u.polygon_points.length >= 3).length,
        [filteredUnits]
    );

    const handleSelect = (unit) => {
        setSelectedUnitId(unit.id);
        if (Array.isArray(unit.polygon_points) && unit.polygon_points.length >= 3) {
            requestFocusUnit(unit.id);
        }
    };

    return (
        <aside
            aria-label="Daftar unit lantai aktif"
            className="w-full lg:w-[276px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#E4EAF2] bg-white flex flex-col min-h-0 max-h-[300px] lg:max-h-none"
        >
            <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b border-[#EBF0F6] shrink-0">
                <div className="min-w-0">
                    <div className="text-[11px] font-semibold text-[#1B365D]/85 truncate">
                        Unit {currentPlan ? currentPlan.name || `Lantai ${currentPlan.floor}` : '—'}
                    </div>
                    <div className="text-[10.5px] text-slate-400 tabular-nums">
                        {filteredUnits.length} unit · {mappedCount} terpetakan
                    </div>
                </div>
                {onClose && (
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="Tutup daftar unit"
                        className="h-7 w-7 flex items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
                    >
                        <IconX className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto thin-scrollbar-light divide-y divide-[#EBF0F6]">
                {filteredUnits.length === 0 ? (
                    <div className="px-4 py-10 text-center">
                        <p className="text-xs font-medium text-slate-600">Tidak ada unit pada filter ini</p>
                        <p className="mt-1 text-[11px] text-slate-400">
                            Coba pilih lantai lain atau bersihkan filter status.
                        </p>
                    </div>
                ) : (
                    filteredUnits.map((unit) => {
                        const hasPoly = Array.isArray(unit.polygon_points) && unit.polygon_points.length >= 3;
                        const isSelected = selectedUnitId === unit.id;
                        const isHovered = hoveredUnitId === unit.id;
                        const cfg = STATUS_COLORS[unit.status] || STATUS_COLORS.Kosong;
                        const secondary = unit.tenant?.name
                            || unit.internal_department
                            || (unit.status === 'Fasilitas' ? 'Area Fasilitas' : 'Siap sewa');

                        return (
                            <button
                                key={unit.id}
                                type="button"
                                onClick={() => handleSelect(unit)}
                                onMouseEnter={() => setHoveredUnitId(unit.id)}
                                onMouseLeave={() => setHoveredUnitId(null)}
                                className={`w-full px-3.5 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${
                                    isSelected
                                        ? 'row-selected'
                                        : isHovered
                                            ? 'bg-[#1B365D]/[0.035] shadow-[inset_3px_0_0_0_#1B365D]'
                                            : 'hover:bg-[#1B365D]/[0.035]'
                                }`}
                            >
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-mono text-xs font-semibold text-slate-900 truncate">
                                        {unit.unit_code}
                                    </span>
                                    <span className="inline-flex items-center gap-1.5 shrink-0 text-[10.5px] font-medium text-slate-600">
                                        <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
                                        {unit.status}
                                    </span>
                                </div>
                                <div className="mt-0.5 flex items-center justify-between gap-2">
                                    <span className="text-[11.5px] text-slate-600 truncate">
                                        {secondary}
                                    </span>
                                    {unit.size && (
                                        <span className="shrink-0 font-mono text-[10.5px] tabular-nums text-slate-400">
                                            {unit.size} m²
                                        </span>
                                    )}
                                </div>
                                {!hasPoly && (
                                    <div className="mt-1">
                                        <span className="inline-flex items-center rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                            Belum dipetakan di denah
                                        </span>
                                    </div>
                                )}
                            </button>
                        );
                    })
                )}
            </div>
        </aside>
    );
}

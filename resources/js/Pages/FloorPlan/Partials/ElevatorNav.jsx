import { useMemo } from 'react';
import { useFloorMapStore } from '@/Stores/useFloorMapStore';
import { IconLayers } from '@/Components/Icons';
import { isBasementFloor, matchesUnitSearch } from '../utils/geometry';

/**
 * Rail Pemilih Lantai Terdok (Docked Floor Stack Rail).
 * Tidak lagi mengambang di atas peta — seluruh lantai ditampilkan dinamis dari `floor_order`
 * tertinggi ke terendah (termasuk pemisah otomatis untuk level Basement).
 */
export default function ElevatorNav({
    floorPlans = [],
    units = [],
    canManageFloors = false,
    onOpenFloorManager,
}) {
    const { activeFloor, setActiveFloor, filterStatus, searchQuery } = useFloorMapStore();

    const sortedPlans = useMemo(
        () => [...floorPlans].sort((a, b) => (b.floor_order ?? 0) - (a.floor_order ?? 0)),
        [floorPlans]
    );

    const hasFilter = filterStatus !== 'all' || searchQuery.trim().length > 0;

    // Hitung metrik okupansi (khusus unit sewa) dan jumlah kecocokan pencarian per lantai
    const floorStats = useMemo(() => {
        const map = new Map();
        for (const fp of sortedPlans) {
            const flUnits = units.filter((u) => u.floor === fp.floor);
            const leasable = flUnits.filter((u) => u.usage_type === 'tenant');
            const occupied = leasable.filter((u) => u.status === 'Aktif').length;
            const totalLeasable = leasable.length;
            const pct = totalLeasable > 0 ? Math.round((occupied / totalLeasable) * 100) : 0;

            const matchCount = hasFilter
                ? flUnits.filter((u) => {
                    const okStatus = filterStatus === 'all' || u.status === filterStatus;
                    return okStatus && matchesUnitSearch(u, searchQuery);
                }).length
                : 0;

            map.set(fp.floor, {
                total: flUnits.length,
                totalLeasable,
                occupied,
                pct,
                matchCount,
            });
        }
        return map;
    }, [sortedPlans, units, hasFilter, filterStatus, searchQuery]);

    // Temukan indeks pertama level basement agar dapat diberi garis pemisah permukaan tanah
    const firstBasementIdx = useMemo(() => {
        const idx = sortedPlans.findIndex((fp) => isBasementFloor(fp));
        return idx > 0 ? idx : -1;
    }, [sortedPlans]);

    if (sortedPlans.length === 0) {
        return (
            <aside
                aria-label="Pilih lantai"
                className="lg:w-[208px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#ECECEF] bg-white p-3 flex flex-col justify-between"
            >
                <div className="text-center py-6 px-2">
                    <p className="text-xs font-semibold text-slate-700">Belum ada lantai</p>
                    <p className="mt-1 text-[11px] text-slate-500">
                        Tambahkan lantai bangunan untuk cabang ini.
                    </p>
                    {canManageFloors && onOpenFloorManager && (
                        <button
                            type="button"
                            onClick={onOpenFloorManager}
                            className="mt-3 inline-flex items-center gap-1.5 rounded-lg border border-[#1B365D] px-2.5 py-1.5 text-[11px] font-semibold text-[#1B365D] hover:bg-[#1B365D] hover:text-white transition-colors"
                        >
                            <IconLayers className="w-3.5 h-3.5" aria-hidden="true" />
                            Tambah Lantai
                        </button>
                    )}
                </div>
            </aside>
        );
    }

    return (
        <aside
            aria-label="Pilih lantai"
            className="lg:w-[208px] shrink-0 border-b lg:border-b-0 lg:border-r border-[#ECECEF] bg-white flex flex-col min-h-0"
        >
            {/* Header rail desktop */}
            <div className="hidden lg:flex items-center justify-between px-3.5 py-2.5 border-b border-[#ECECEF] shrink-0">
                <span className="text-[11px] font-semibold text-slate-600 tracking-[0.01em]">
                    Lantai Gedung
                </span>
                <span className="font-mono text-[11px] font-medium tabular-nums text-slate-400">
                    {sortedPlans.length} lt
                </span>
            </div>

            {/* Strip horizontal di mobile/tablet (< lg) */}
            <div className="flex lg:hidden items-center gap-1.5 overflow-x-auto no-scrollbar px-3 py-2">
                {sortedPlans.map((fp) => {
                    const isActive = activeFloor === fp.floor;
                    const st = floorStats.get(fp.floor) || { total: 0, totalLeasable: 0, occupied: 0, pct: 0, matchCount: 0 };
                    const basement = isBasementFloor(fp);

                    return (
                        <button
                            key={fp.id}
                            type="button"
                            onClick={() => setActiveFloor(fp.floor)}
                            aria-current={isActive ? 'true' : undefined}
                            className={`shrink-0 inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D] ${
                                isActive
                                    ? 'border-[#1B365D] bg-[#1B365D] text-white'
                                    : basement
                                        ? 'border-[#E4E4E7] bg-[#FFFFFF] text-slate-700 hover:border-[#A1A1AA]'
                                        : 'border-[#E4E4E7] bg-white text-slate-700 hover:border-[#A1A1AA]'
                            }`}
                        >
                            <span className="font-mono">{fp.floor}</span>
                            <span className={`text-[11px] font-normal ${isActive ? 'text-white/80' : 'text-slate-500'}`}>
                                {fp.name}
                            </span>
                            {hasFilter && st.matchCount > 0 && (
                                <span
                                    className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums leading-none ${
                                        isActive ? 'bg-white/20 text-white' : 'bg-[#1B365D] text-white'
                                    }`}
                                >
                                    {st.matchCount}
                                </span>
                            )}
                        </button>
                    );
                })}
            </div>

            {/* Stack vertikal presisi di desktop (>= lg) */}
            <div className="hidden lg:flex flex-col flex-1 min-h-0 overflow-y-auto thin-scrollbar-light py-1.5">
                {sortedPlans.map((fp, idx) => {
                    const isActive = activeFloor === fp.floor;
                    const st = floorStats.get(fp.floor) || { total: 0, totalLeasable: 0, occupied: 0, pct: 0, matchCount: 0 };
                    const basement = isBasementFloor(fp);

                    const subtitle = st.totalLeasable > 0
                        ? `${st.occupied}/${st.totalLeasable} sewa`
                        : st.total > 0
                            ? `${st.total} non-sewa`
                            : 'Belum ada unit';

                    return (
                        <div key={fp.id}>
                            {idx === firstBasementIdx && (
                                <div className="mx-3 my-1.5 flex items-center gap-2" aria-hidden="true">
                                    <span className="h-px flex-1 bg-[#E4E4E7]" />
                                    <span className="text-[10px] font-medium text-slate-400">
                                        Bawah Tanah
                                    </span>
                                    <span className="h-px flex-1 bg-[#E4E4E7]" />
                                </div>
                            )}

                            <button
                                type="button"
                                onClick={() => setActiveFloor(fp.floor)}
                                aria-current={isActive ? 'true' : undefined}
                                aria-label={`Lantai ${fp.floor} — ${fp.name}, ${subtitle}`}
                                className={`group relative w-full px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${
                                    isActive
                                        ? 'bg-white text-[#1B365D] font-semibold'
                                        : 'text-slate-700 hover:bg-zinc-50'
                                }`}
                            >
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <span
                                        className={`h-7 min-w-[30px] px-1.5 shrink-0 flex items-center justify-center rounded-md font-mono text-[11px] font-bold transition-colors ${
                                            isActive
                                                ? 'bg-[#1B365D] text-white'
                                                : basement
                                                    ? 'border border-[#E4E4E7] bg-white text-slate-700 group-hover:border-[#D4D4D8]'
                                                    : 'border border-[#E4E4E7] bg-white text-slate-700 group-hover:border-[#A1A1AA] group-hover:text-[#1B365D]'
                                        }`}
                                    >
                                        {fp.floor}
                                    </span>

                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center justify-between gap-1.5">
                                            <span className={`text-xs truncate ${isActive ? 'font-semibold text-[#1B365D]' : 'font-medium text-slate-800'}`}>
                                                {fp.name}
                                            </span>
                                            {hasFilter && st.matchCount > 0 ? (
                                                <span
                                                    title={`${st.matchCount} unit cocok di lantai ini`}
                                                    className="shrink-0 rounded-full bg-[#1B365D] px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums leading-none text-white"
                                                >
                                                    {st.matchCount}
                                                </span>
                                            ) : st.totalLeasable > 0 ? (
                                                <span className={`shrink-0 font-mono text-[10px] tabular-nums ${isActive ? 'font-semibold text-[#1B365D]' : 'text-slate-400'}`}>
                                                    {st.pct}%
                                                </span>
                                            ) : null}
                                        </div>

                                        <div className="mt-1 flex items-center gap-2">
                                            <span className={`text-[10.5px] tabular-nums truncate ${isActive ? 'text-[#1B365D]/75' : 'text-slate-400'}`}>
                                                {subtitle}
                                            </span>
                                        </div>

                                        {st.totalLeasable > 0 && (
                                            <span
                                                className={`mt-1.5 block h-1 w-full overflow-hidden rounded-full ${
                                                    isActive ? 'bg-[#1B365D]/15' : 'bg-slate-100'
                                                }`}
                                                aria-hidden="true"
                                            >
                                                <span
                                                    className={`block h-full rounded-full transition-all duration-200 ${
                                                        isActive ? 'bg-[#1B365D]' : 'bg-emerald-500'
                                                    }`}
                                                    style={{ width: `${st.pct}%` }}
                                                />
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </button>
                        </div>
                    );
                })}
            </div>

            {/* Footer aksi cepat kelola lantai (desktop) */}
            {canManageFloors && onOpenFloorManager && (
                <div className="hidden lg:block border-t border-[#ECECEF] p-2 shrink-0">
                    <button
                        type="button"
                        onClick={onOpenFloorManager}
                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-md px-2.5 py-1.5 text-[11.5px] font-medium text-slate-600 hover:bg-[#FAFAFA] hover:text-[#1B365D] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D]"
                    >
                        <IconLayers className="w-3.5 h-3.5" aria-hidden="true" />
                        Kelola Lantai
                    </button>
                </div>
            )}
        </aside>
    );
}

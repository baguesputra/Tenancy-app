import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from '@inertiajs/react';
import { TransformWrapper, TransformComponent } from 'react-zoom-pan-pinch';
import Badge from '@/Components/Badge';
import { useFloorMapStore } from '@/Stores/useFloorMapStore';
import { IconExpand, IconMinus, IconPlus } from '@/Components/Icons';
import {
    calculateBoundingBox,
    calculateCentroid,
    matchesUnitSearch,
    STATUS_COLORS,
} from '../utils/geometry';

export default function FloorMap2D({
    currentPlan,
    floorPlans = [],
    units = [],
    activeBranchId,
    canEdit = false,
    onOpenFloorManager,
    onToggleFullscreen,
    isFullscreen = false,
}) {
    const {
        selectedUnitId,
        hoveredUnitId,
        filterStatus,
        searchQuery,
        focusRequest,
        setActiveFloor,
        setSelectedUnitId,
        setHoveredUnitId,
        setFilterStatus,
        setSearchQuery,
        setTarget3D,
    } = useFloorMapStore();

    const transformRef = useRef(null);
    const lastSyncRef = useRef(0);
    const [zoomPct, setZoomPct] = useState(100);

    const width = currentPlan?.image_width || 1000;
    const height = currentPlan?.image_height || 600;
    const viewBox = currentPlan?.viewbox || `0 0 ${width} ${height}`;

    const floorUnits = useMemo(
        () => (currentPlan ? units.filter((u) => u.floor === currentPlan.floor) : []),
        [units, currentPlan]
    );

    const mappedUnits = useMemo(
        () => floorUnits.filter((u) => Array.isArray(u.polygon_points) && u.polygon_points.length >= 3),
        [floorUnits]
    );

    const isFiltered = filterStatus !== 'all' || searchQuery.trim().length > 0;

    const matchesQuery = (unit) => {
        const matchesFilter = filterStatus === 'all' || unit.status === filterStatus;
        return matchesFilter && matchesUnitSearch(unit, searchQuery);
    };

    const matchCount = useMemo(
        () => mappedUnits.filter(matchesQuery).length,
        [mappedUnits, filterStatus, searchQuery]
    );

    // Cari kecocokan di lantai lain agar user tidak pernah menemui jalan buntu saat mencari lintas lantai
    const otherFloorMatches = useMemo(() => {
        if (!isFiltered || !currentPlan) return [];
        const counts = new Map();
        for (const u of units) {
            if (u.floor === currentPlan.floor) continue;
            const okStatus = filterStatus === 'all' || u.status === filterStatus;
            if (!okStatus || !matchesUnitSearch(u, searchQuery)) continue;
            counts.set(u.floor, (counts.get(u.floor) || 0) + 1);
        }
        return floorPlans
            .filter((fp) => counts.has(fp.floor))
            .map((fp) => ({ floor: fp.floor, name: fp.name, count: counts.get(fp.floor) }));
    }, [isFiltered, currentPlan, units, floorPlans, filterStatus, searchQuery]);

    const hoveredUnit = useMemo(
        () => floorUnits.find((u) => u.id === hoveredUnitId) || null,
        [floorUnits, hoveredUnitId]
    );

    // Reset posisi kamera saat ganti lantai (kecuali sedang ada permintaan fokus ke unit di lantai tersebut)
    useEffect(() => {
        if (focusRequest?.unitId && mappedUnits.some((u) => u.id === focusRequest.unitId)) {
            return;
        }
        transformRef.current?.resetTransform?.(150);
        setZoomPct(100);
    }, [currentPlan?.id]);

    // Auto-focus & zoom lembut ke poligon unit saat diklik dari Pencarian Lintas Lantai / Daftar Unit
    useEffect(() => {
        if (!focusRequest?.unitId || !currentPlan) return;
        const targetUnit = mappedUnits.find((u) => u.id === focusRequest.unitId);
        if (!targetUnit) return;

        const api = transformRef.current;
        const wrapper = api?.instance?.wrapperComponent;
        if (!api || !wrapper) return;

        const [cx, cy] = calculateCentroid(targetUnit.polygon_points);
        const vw = wrapper.clientWidth || 900;
        const vh = wrapper.clientHeight || 580;

        // Skala dasar fit SVG ke viewport (preserveAspectRatio xMidYMid meet)
        const baseScale = Math.min(vw / width, vh / height);
        const renderedW = width * baseScale;
        const renderedH = height * baseScale;
        const offsetX = (vw - renderedW) / 2;
        const offsetY = (vh - renderedH) / 2;

        const pointX = offsetX + cx * baseScale;
        const pointY = offsetY + cy * baseScale;

        const targetScale = 1.85;
        const posX = vw / 2 - pointX * targetScale;
        const posY = vh / 2 - pointY * targetScale;

        api.setTransform(posX, posY, targetScale, 260, 'easeOut');
        setZoomPct(Math.round(targetScale * 100));
        setTarget3D([(cx - width / 2) * 0.04, 0, (cy - height / 2) * 0.04]);
    }, [focusRequest, currentPlan?.id, mappedUnits, width, height, setTarget3D]);

    const resetFilters = () => {
        setFilterStatus('all');
        setSearchQuery('');
    };

    const editorHref = currentPlan
        ? `/floor-plans/editor/${encodeURIComponent(currentPlan.floor)}${activeBranchId ? `?branch_id=${activeBranchId}` : ''}`
        : `/floor-plans/editor${activeBranchId ? `?branch_id=${activeBranchId}` : ''}`;

    const zoomBtn =
        'w-7 h-7 flex items-center justify-center rounded-md hover:bg-[#EEF3FA] text-slate-600 hover:text-[#1B365D] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D]';

    if (!currentPlan) {
        return (
            <div className="relative w-full h-full bg-[#F7F9FC] flex items-center justify-center p-6">
                <div className="max-w-sm text-center bg-white border border-[#D8E1EC] rounded-lg px-6 py-5 shadow-[0_1px_2px_rgba(15,23,42,0.045)]">
                    <h3 className="text-sm font-semibold text-slate-900">Belum Ada Lantai Terdaftar</h3>
                    <p className="mt-1 text-xs text-slate-500">
                        Cabang ini belum memiliki konfigurasi lantai. Tambahkan lantai terlebih dahulu untuk mulai memetakan denah.
                    </p>
                    {canEdit && onOpenFloorManager && (
                        <button
                            type="button"
                            onClick={onOpenFloorManager}
                            className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1B365D] text-white hover:bg-[#142A4A] transition-colors"
                        >
                            Kelola Lantai
                        </button>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="relative w-full h-full bg-[#F7F9FC] overflow-hidden select-none">
            <TransformWrapper
                ref={transformRef}
                initialScale={1}
                minScale={0.5}
                maxScale={4}
                centerOnInit
                wheel={{ step: 0.12 }}
                doubleClick={{ disabled: true }}
                onTransformed={(_ref, state) => {
                    const nextPct = Math.round(state.scale * 100);
                    setZoomPct((prev) => (prev === nextPct ? prev : nextPct));

                    const now = performance.now();
                    if (now - lastSyncRef.current < 120) return;
                    lastSyncRef.current = now;

                    const wrapper = transformRef.current?.instance?.wrapperComponent;
                    const vw = wrapper?.clientWidth || 1000;
                    const vh = wrapper?.clientHeight || 600;
                    const centerSvgX = (vw / 2 - state.positionX) / state.scale;
                    const centerSvgY = (vh / 2 - state.positionY) / state.scale;

                    const SCALE = 0.04;
                    const worldX = (centerSvgX - width / 2) * SCALE;
                    const worldZ = (centerSvgY - height / 2) * SCALE;
                    setTarget3D([worldX, 0, worldZ]);
                }}
            >
                {({ zoomIn, zoomOut, resetTransform }) => (
                    <>
                        {/* Bilah Kontrol Zoom & Layar Penuh */}
                        <div className="absolute top-3 right-3 z-10 inline-flex items-center gap-0.5 bg-white/95 backdrop-blur-xs border border-[#D8E1EC] rounded-lg p-1 shadow-[0_2px_8px_-2px_rgba(15,23,42,0.10)]">
                            <button type="button" onClick={() => zoomOut(0.25)} aria-label="Perkecil" title="Perkecil" className={zoomBtn}>
                                <IconMinus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <span
                                className="min-w-[44px] text-center font-mono text-[11px] font-medium tabular-nums text-slate-600 select-none"
                                aria-label={`Skala ${zoomPct} persen`}
                            >
                                {zoomPct}%
                            </span>
                            <button type="button" onClick={() => zoomIn(0.25)} aria-label="Perbesar" title="Perbesar" className={zoomBtn}>
                                <IconPlus className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <span className="mx-0.5 h-4 w-px bg-[#E4EAF2]" aria-hidden="true" />
                            <button
                                type="button"
                                onClick={() => {
                                    resetTransform();
                                    setZoomPct(100);
                                }}
                                aria-label="Sesuaikan ke layar"
                                title="Sesuaikan ke layar"
                                className="h-7 px-2 flex items-center justify-center rounded-md hover:bg-[#EEF3FA] text-slate-600 hover:text-[#1B365D] text-[11px] font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D]"
                            >
                                Fit
                            </button>
                            {onToggleFullscreen && (
                                <button
                                    type="button"
                                    onClick={onToggleFullscreen}
                                    aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                                    title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                                    className={zoomBtn}
                                >
                                    <IconExpand className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                            )}
                        </div>

                        {/* Instant Hover HUD Card di sudut kiri bawah (gantikan native <title> yang lambat) */}
                        {hoveredUnit && (
                            <div
                                aria-live="polite"
                                className="pointer-events-none absolute bottom-3 left-3 z-10 max-w-xs rounded-lg border border-[#D8E1EC] bg-white/95 backdrop-blur-xs px-3 py-2 shadow-[0_6px_18px_-4px_rgba(15,23,42,0.14)]"
                            >
                                <div className="flex items-center gap-2">
                                    <span className="font-mono text-xs font-bold text-[#1B365D]">
                                        {hoveredUnit.unit_code}
                                    </span>
                                    <Badge
                                        size="sm"
                                        dot
                                        color={(STATUS_COLORS[hoveredUnit.status] || STATUS_COLORS.Kosong).badgeColor}
                                    >
                                        {hoveredUnit.status}
                                    </Badge>
                                    {hoveredUnit.size && (
                                        <span className="ml-auto font-mono text-[11px] tabular-nums text-slate-500">
                                            {hoveredUnit.size} m²
                                        </span>
                                    )}
                                </div>
                                <div className="mt-1 text-xs font-semibold text-slate-800 truncate">
                                    {hoveredUnit.tenant?.name
                                        || hoveredUnit.internal_department
                                        || (hoveredUnit.status === 'Fasilitas' ? 'Area Fasilitas Umum' : 'Unit Kosong / Siap Sewa')}
                                </div>
                                <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-500">
                                    <span className="truncate">
                                        {hoveredUnit.tenant?.category
                                            || (hoveredUnit.group_name ? `Area ${hoveredUnit.group_name}` : `Lantai ${hoveredUnit.floor}`)}
                                    </span>
                                    <span className="shrink-0 text-[#1B365D]/75 font-medium">Klik untuk detail</span>
                                </div>
                            </div>
                        )}

                        <TransformComponent wrapperClass="!w-full !h-full" contentClass="!w-full !h-full flex items-center justify-center">
                            <svg
                                viewBox={viewBox}
                                className="w-full h-full"
                                style={{ background: '#f7f9fc' }}
                            >
                                <defs>
                                    <pattern id="fp-blueprint-grid" width="40" height="40" patternUnits="userSpaceOnUse">
                                        <path d="M 40 0 L 0 0 0 40" fill="none" stroke="#e4eaf2" strokeWidth="0.8" />
                                    </pattern>
                                </defs>

                                {/* Latar grid arsitektural */}
                                <rect width={width} height={height} fill="url(#fp-blueprint-grid)" />

                                {/* Gambar denah dasar jika sudah diunggah */}
                                {currentPlan.image_url ? (
                                    <image
                                        href={currentPlan.image_url}
                                        x={0}
                                        y={0}
                                        width={width}
                                        height={height}
                                        preserveAspectRatio="xMidYMid meet"
                                        opacity={0.92}
                                    />
                                ) : (
                                    /* Placeholder koridor hanya muncul bila denah gambar belum diunggah */
                                    <g>
                                        <rect
                                            x={40}
                                            y={height / 2 - 40}
                                            width={Math.max(width - 80, 120)}
                                            height={80}
                                            rx={4}
                                            fill="#eef3fa"
                                            stroke="#cbd7e6"
                                            strokeDasharray="6 4"
                                            strokeWidth="1.25"
                                        />
                                        <text
                                            x={width / 2}
                                            y={height / 2 + 5}
                                            fill="#64748b"
                                            fontSize="13"
                                            fontWeight="600"
                                            letterSpacing="3.5"
                                            textAnchor="middle"
                                        >
                                            KORIDOR UTAMA · {(currentPlan.name || currentPlan.floor).toUpperCase()}
                                        </text>
                                    </g>
                                )}

                                {/* Layer Poligon Unit */}
                                {mappedUnits.map((unit) => {
                                    const isSelected = selectedUnitId === unit.id;
                                    const isHovered = hoveredUnitId === unit.id;
                                    const statusCfg = STATUS_COLORS[unit.status] || STATUS_COLORS.Kosong;
                                    const isDimmed = !matchesQuery(unit);

                                    const pointsString = unit.polygon_points
                                        .map((p) => `${p[0]},${p[1]}`)
                                        .join(' ');

                                    const [cx, cy] = calculateCentroid(unit.polygon_points);
                                    const bbox = calculateBoundingBox(unit.polygon_points);
                                    const isCompactPoly = bbox.width < 95 || bbox.height < 64;
                                    const canShowLogo = Boolean(unit.tenant?.logo_url) && bbox.width >= 96 && bbox.height >= 78;

                                    const selectUnit = () => {
                                        setSelectedUnitId(unit.id);
                                        setTarget3D([(cx - width / 2) * 0.04, 0, (cy - height / 2) * 0.04]);
                                    };

                                    const displaySub = unit.tenant?.name || unit.internal_department || '';
                                    const unitLabel = `Unit ${unit.unit_code}, ${displaySub || unit.status}, status ${unit.status}`;

                                    const polyFill = unit.custom_color
                                        ? `${unit.custom_color}${isHovered || isSelected ? 'bb' : '88'}`
                                        : (isHovered || isSelected ? statusCfg.fillHover : statusCfg.fill);

                                    return (
                                        <g
                                            key={unit.id}
                                            role="button"
                                            tabIndex={0}
                                            aria-label={unitLabel}
                                            className="cursor-pointer transition-opacity duration-150 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D]"
                                            opacity={isDimmed ? 0.18 : 1}
                                            onClick={selectUnit}
                                            onKeyDown={(e) => {
                                                if (e.key === 'Enter' || e.key === ' ') {
                                                    e.preventDefault();
                                                    selectUnit();
                                                }
                                            }}
                                            onMouseEnter={() => setHoveredUnitId(unit.id)}
                                            onMouseLeave={() => setHoveredUnitId(null)}
                                            onFocus={() => setHoveredUnitId(unit.id)}
                                            onBlur={() => setHoveredUnitId(null)}
                                        >
                                            <polygon
                                                points={pointsString}
                                                fill={polyFill}
                                                stroke={isSelected ? '#1B365D' : isHovered ? '#11284B' : statusCfg.stroke}
                                                strokeWidth={isSelected ? 3.2 : isHovered ? 2.4 : 1.5}
                                                strokeLinejoin="round"
                                                style={{ transition: 'fill 0.12s, stroke 0.12s, stroke-width 0.12s' }}
                                            />

                                            {/* Label adaptif sesuai ukuran poligon agar tidak meluber */}
                                            {canShowLogo ? (
                                                <g className="pointer-events-none select-none">
                                                    <rect
                                                        x={cx - 28}
                                                        y={cy - 32}
                                                        width="56"
                                                        height="34"
                                                        rx="6"
                                                        fill="#ffffff"
                                                        stroke={isSelected ? '#1B365D' : isHovered ? '#11284B' : '#cbd7e6'}
                                                        strokeWidth={isSelected ? '2' : '1'}
                                                        style={{ filter: 'drop-shadow(0 1px 2px rgba(15,23,42,0.10))' }}
                                                    />
                                                    <image
                                                        href={unit.tenant.logo_url}
                                                        x={cx - 24}
                                                        y={cy - 29}
                                                        width="48"
                                                        height="28"
                                                        preserveAspectRatio="xMidYMid meet"
                                                    />
                                                    <text
                                                        x={cx}
                                                        y={cy + 16}
                                                        textAnchor="middle"
                                                        fontSize="12.5"
                                                        fontWeight="700"
                                                        fill="#0f172a"
                                                        style={{
                                                            paintOrder: 'stroke',
                                                            stroke: '#ffffff',
                                                            strokeWidth: '3.2px',
                                                            strokeLinejoin: 'round',
                                                        }}
                                                    >
                                                        {unit.unit_code}
                                                    </text>
                                                    {displaySub && (
                                                        <text
                                                            x={cx}
                                                            y={cy + 30}
                                                            textAnchor="middle"
                                                            fontSize="10.5"
                                                            fontWeight="600"
                                                            fill="#334155"
                                                            style={{
                                                                paintOrder: 'stroke',
                                                                stroke: '#ffffff',
                                                                strokeWidth: '2.4px',
                                                                strokeLinejoin: 'round',
                                                            }}
                                                        >
                                                            {displaySub.length > 16 ? `${displaySub.slice(0, 14)}…` : displaySub}
                                                        </text>
                                                    )}
                                                </g>
                                            ) : (
                                                <g className="pointer-events-none select-none">
                                                    <text
                                                        x={cx}
                                                        y={displaySub && !isCompactPoly ? cy - 2 : cy + 4}
                                                        textAnchor="middle"
                                                        fontSize={isCompactPoly ? '10.5' : '13.5'}
                                                        fontWeight="700"
                                                        fill="#0f172a"
                                                        style={{
                                                            paintOrder: 'stroke',
                                                            stroke: '#ffffff',
                                                            strokeWidth: isCompactPoly ? '2.5px' : '3.5px',
                                                            strokeLinejoin: 'round',
                                                        }}
                                                    >
                                                        {unit.unit_code}
                                                    </text>

                                                    {displaySub && !isCompactPoly && (
                                                        <text
                                                            x={cx}
                                                            y={cy + 15}
                                                            textAnchor="middle"
                                                            fontSize="11"
                                                            fontWeight="600"
                                                            fill="#334155"
                                                            style={{
                                                                paintOrder: 'stroke',
                                                                stroke: '#ffffff',
                                                                strokeWidth: '2.4px',
                                                                strokeLinejoin: 'round',
                                                            }}
                                                        >
                                                            {displaySub.length > 16 ? `${displaySub.slice(0, 14)}…` : displaySub}
                                                        </text>
                                                    )}
                                                </g>
                                            )}
                                        </g>
                                    );
                                })}
                            </svg>
                        </TransformComponent>
                    </>
                )}
            </TransformWrapper>

            {/* Empty states kontekstual */}
            {mappedUnits.length === 0 ? (
                <div className="absolute inset-0 z-10 flex items-center justify-center p-6 pointer-events-none">
                    <div className="pointer-events-auto max-w-sm text-center bg-white/95 backdrop-blur-xs border border-[#D8E1EC] rounded-lg px-6 py-5 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.12)]">
                        <h3 className="text-sm font-semibold text-slate-900">
                            Belum Ada Unit Terpetakan
                        </h3>
                        <p className="mt-1 text-xs leading-relaxed text-slate-500">
                            {currentPlan.name || `Lantai ${currentPlan.floor}`} ({currentPlan.floor}) memiliki{' '}
                            <strong className="font-semibold text-slate-700">{floorUnits.length} unit</strong> terdaftar, namun belum ada poligon area pada denah ini.
                        </p>
                        {canEdit && (
                            <Link
                                href={editorHref}
                                className="mt-4 inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-[#1B365D] text-white hover:bg-[#142A4A] transition-colors"
                            >
                                Buka Editor Poligon
                            </Link>
                        )}
                    </div>
                </div>
            ) : (
                isFiltered && matchCount === 0 && (
                    <div className="absolute inset-0 z-10 flex items-center justify-center p-6 pointer-events-none">
                        <div className="pointer-events-auto max-w-md text-center bg-white/95 backdrop-blur-xs border border-[#D8E1EC] rounded-lg px-6 py-5 shadow-[0_8px_24px_-6px_rgba(15,23,42,0.12)]">
                            <h3 className="text-sm font-semibold text-slate-900">
                                Tidak Ada Unit Cocok di Lantai {currentPlan.floor}
                            </h3>
                            <p className="mt-1 text-xs text-slate-500">
                                {otherFloorMatches.length > 0
                                    ? 'Unit yang Anda cari ditemukan di lantai lain:'
                                    : 'Ubah kata kunci pencarian atau filter status untuk melihat unit lainnya.'}
                            </p>

                            {otherFloorMatches.length > 0 && (
                                <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
                                    {otherFloorMatches.map((m) => (
                                        <button
                                            key={m.floor}
                                            type="button"
                                            onClick={() => setActiveFloor(m.floor)}
                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B365D]/25 bg-[#EEF3FA] px-2.5 py-1.5 text-xs font-semibold text-[#1B365D] hover:bg-[#1B365D] hover:text-white transition-colors"
                                        >
                                            <span>{m.name || `Lantai ${m.floor}`}</span>
                                            <span className="font-mono text-[11px] opacity-80">({m.count})</span>
                                        </button>
                                    ))}
                                </div>
                            )}

                            <button
                                type="button"
                                onClick={resetFilters}
                                className="mt-4 inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold rounded-lg bg-white text-slate-700 border border-[#D8E1EC] hover:border-[#9FB3CC] hover:text-[#1B365D] transition-colors"
                            >
                                Bersihkan Filter
                            </button>
                        </div>
                    </div>
                )
            )}
        </div>
    );
}

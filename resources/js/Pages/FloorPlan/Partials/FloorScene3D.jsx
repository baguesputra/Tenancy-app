import { useEffect, useMemo, useState } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Grid } from '@react-three/drei';
import { useFloorMapStore } from '@/Stores/useFloorMapStore';
import { IconExpand } from '@/Components/Icons';
import FloorMesh3D from './FloorMesh3D';
import WalkController from './WalkController';

export default function FloorScene3D({
    floorPlans = [],
    units = [],
    onToggleFullscreen,
    isFullscreen = false,
}) {
    const {
        activeFloor,
        view3DType,
        cameraMode3D,
        buildingMode,
        explodedGap,
        target3D,
        hoveredUnitId,
        setSelectedUnitId,
        setView3DType,
        setCameraMode3D,
        setBuildingMode,
        setExplodedGap,
    } = useFloorMapStore();

    const [isPointerLocked, setIsPointerLocked] = useState(false);

    // Urutkan lantai secara dinamis dari terbawah (mis. Basement) hingga teratas
    const sortedPlans = useMemo(
        () => [...floorPlans].sort((a, b) => (a.floor_order ?? 0) - (b.floor_order ?? 0)),
        [floorPlans]
    );

    const currentPlan = sortedPlans.find((fp) => fp.floor === activeFloor) || sortedPlans[0];
    const hoveredUnit = useMemo(() => units.find((u) => u.id === hoveredUnitId) || null, [units, hoveredUnitId]);

    const floorCount = sortedPlans.length;
    const canShowBuilding = floorCount >= 2;
    const baseFloorHeight = 3.6;
    const gap = buildingMode === 'exploded' ? explodedGap : 0;
    const totalHeight = Math.max(floorCount - 1, 0) * (baseFloorHeight + gap) + 4;

    const isSingleFloor = !canShowBuilding || view3DType === 'single';
    const isWalkMode = isSingleFloor && cameraMode3D === 'walk';

    // Jika user berpindah ke tampilan Gedung saat mode walk, otomatis kembali ke orbit
    useEffect(() => {
        if (!isSingleFloor && cameraMode3D === 'walk') {
            setCameraMode3D('orbit');
        }
    }, [isSingleFloor, cameraMode3D, setCameraMode3D]);

    // Jika cabang hanya punya < 2 lantai, pastikan tetap di mode single
    useEffect(() => {
        if (!canShowBuilding && view3DType === 'building') {
            setView3DType('single');
        }
    }, [canShowBuilding, view3DType, setView3DType]);

    if (!currentPlan) {
        return (
            <div className="relative w-full h-full bg-gradient-to-b from-[#0B172B] to-[#0A1426] flex items-center justify-center p-6 text-center">
                <div className="max-w-sm rounded-lg border border-white/10 bg-[#0F213E]/90 px-6 py-5">
                    <p className="text-sm font-semibold text-white">Belum Ada Lantai untuk Ditampilkan</p>
                    <p className="mt-1 text-xs text-slate-400">
                        Tambahkan konfigurasi lantai melalui tombol Kelola Lantai agar tampilan 3D aktif.
                    </p>
                </div>
            </div>
        );
    }

    const pillGroup = 'inline-flex items-center p-0.5 bg-[#0B192E]/90 backdrop-blur-xs border border-white/15 rounded-lg text-[11.5px] font-semibold';

    return (
        <div
            id="floor-scene-container"
            className="relative w-full h-full bg-gradient-to-b from-[#0B172B] via-[#0F1F3A] to-[#0A1426] overflow-hidden select-none cursor-default"
        >
            {/* Crosshair di tengah layar untuk Mode Jalan (FPS) */}
            {isWalkMode && (
                <div className="absolute inset-0 pointer-events-none z-30 flex items-center justify-center">
                    <div className="relative flex items-center justify-center">
                        <div className="w-4 h-0.5 bg-white/80 shadow-xs" />
                        <div className="h-4 w-0.5 bg-white/80 shadow-xs absolute" />
                        <div className="w-1.5 h-1.5 rounded-full bg-sky-400 absolute" />
                    </div>

                    {hoveredUnit && (
                        <div className="absolute top-[54%] bg-[#0B192E]/95 backdrop-blur border border-sky-400/40 text-white text-[11px] px-3 py-1 rounded-full shadow-lg flex items-center gap-2">
                            <span className="font-mono font-bold text-sky-300">{hoveredUnit.unit_code}</span>
                            <span className="text-slate-200">
                                {hoveredUnit.tenant?.name || hoveredUnit.internal_department || hoveredUnit.status}
                            </span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-200">
                                {hoveredUnit.status}
                            </span>
                            <span className="text-[10px] text-slate-400">· Klik detail</span>
                        </div>
                    )}
                </div>
            )}

            {/* Hover HUD Ringkas saat mode Orbit (selaras dengan Hover HUD 2D) */}
            {!isWalkMode && hoveredUnit && (
                <div className="pointer-events-none absolute bottom-12 left-3 z-20 max-w-xs rounded-lg border border-white/15 bg-[#0B192E]/92 backdrop-blur-xs px-3 py-2 text-white shadow-lg">
                    <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-sky-300">{hoveredUnit.unit_code}</span>
                        <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200">
                            Lt. {hoveredUnit.floor}
                        </span>
                        <span className="ml-auto text-[10.5px] font-medium text-slate-300">{hoveredUnit.status}</span>
                    </div>
                    <div className="mt-0.5 text-xs font-medium text-white truncate">
                        {hoveredUnit.tenant?.name || hoveredUnit.internal_department || 'Unit Kosong / Siap Sewa'}
                    </div>
                </div>
            )}

            {/* Panel kontrol 3D terstruktur (kanan atas) */}
            <div className="absolute top-3 right-3 z-20 flex flex-wrap items-center justify-end gap-1.5 max-w-[calc(100%-1.5rem)]">
                {/* Cakupan tampilan: Lantai aktif vs Seluruh Gedung dinamis */}
                {canShowBuilding && (
                    <div role="group" aria-label="Cakupan tampilan 3D" className={pillGroup}>
                        <button
                            type="button"
                            aria-pressed={isSingleFloor}
                            onClick={() => setView3DType('single')}
                            className={`px-2.5 py-1 rounded-md transition-colors ${
                                isSingleFloor
                                    ? 'bg-[#2563EB] text-white'
                                    : 'text-slate-300 hover:text-white'
                            }`}
                        >
                            Lantai {currentPlan.floor}
                        </button>
                        <button
                            type="button"
                            aria-pressed={!isSingleFloor}
                            onClick={() => setView3DType('building')}
                            className={`px-2.5 py-1 rounded-md transition-colors ${
                                !isSingleFloor
                                    ? 'bg-[#2563EB] text-white'
                                    : 'text-slate-300 hover:text-white'
                            }`}
                        >
                            Gedung ({floorCount} Lt)
                        </button>
                    </div>
                )}

                {/* Mode kamera (hanya pada tampilan per lantai) */}
                {isSingleFloor && (
                    <div role="group" aria-label="Mode kamera" className={pillGroup}>
                        <button
                            type="button"
                            aria-pressed={cameraMode3D === 'orbit'}
                            onClick={() => setCameraMode3D('orbit')}
                            className={`px-2.5 py-1 rounded-md transition-colors ${
                                cameraMode3D === 'orbit'
                                    ? 'bg-white/15 text-white'
                                    : 'text-slate-300 hover:text-white'
                            }`}
                        >
                            Orbit
                        </button>
                        <button
                            type="button"
                            aria-pressed={cameraMode3D === 'walk'}
                            onClick={() => setCameraMode3D('walk')}
                            className={`px-2.5 py-1 rounded-md transition-colors ${
                                cameraMode3D === 'walk'
                                    ? 'bg-emerald-600 text-white'
                                    : 'text-slate-300 hover:text-white'
                            }`}
                        >
                            Mode Jalan
                        </button>
                    </div>
                )}

                {/* Bentuk tampilan gedung (hanya pada mode gedung) */}
                {!isSingleFloor && (
                    <div role="group" aria-label="Bentuk tampilan gedung" className={pillGroup}>
                        {[
                            { key: 'stacked', label: 'Utuh' },
                            { key: 'exploded', label: 'Renggang' },
                            { key: 'isolated', label: 'Fokus' },
                        ].map((m) => (
                            <button
                                key={m.key}
                                type="button"
                                aria-pressed={buildingMode === m.key}
                                onClick={() => setBuildingMode(m.key)}
                                className={`px-2.5 py-1 rounded-md transition-colors ${
                                    buildingMode === m.key
                                        ? 'bg-white/15 text-white'
                                        : 'text-slate-300 hover:text-white'
                                }`}
                            >
                                {m.label}
                            </button>
                        ))}
                    </div>
                )}

                {/* Slider jarak renggang */}
                {!isSingleFloor && buildingMode === 'exploded' && (
                    <div className="inline-flex items-center gap-2 bg-[#0B192E]/90 backdrop-blur-xs border border-white/15 rounded-lg px-2.5 py-1">
                        <label htmlFor="exploded-gap" className="text-[10.5px] font-medium text-slate-300">
                            Jarak
                        </label>
                        <input
                            id="exploded-gap"
                            type="range"
                            min="2"
                            max="12"
                            step="0.5"
                            value={explodedGap}
                            onChange={(e) => setExplodedGap(parseFloat(e.target.value))}
                            className="w-20 accent-[#38bdf8] cursor-pointer"
                        />
                        <span className="font-mono text-[11px] text-slate-200 tabular-nums w-5 text-right" aria-hidden="true">
                            {explodedGap}
                        </span>
                    </div>
                )}

                {/* Tombol layar penuh */}
                {onToggleFullscreen && (
                    <button
                        type="button"
                        onClick={onToggleFullscreen}
                        aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                        title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                        className="h-[30px] w-[30px] flex items-center justify-center rounded-lg bg-[#0B192E]/90 border border-white/15 text-slate-300 hover:text-white hover:border-white/30 transition-colors"
                    >
                        <IconExpand className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                )}
            </div>

            {/* 3D Canvas Scene */}
            <Canvas
                shadows
                dpr={[1, 1.75]}
                camera={{
                    position: isWalkMode ? [0, 1.6, 5] : [36, Math.max(28, floorCount * 4.5), 46],
                    fov: isWalkMode ? 65 : 42,
                }}
                onPointerMissed={() => setSelectedUnitId(null)}
            >
                <ambientLight intensity={isWalkMode ? 0.95 : 0.85} />
                <directionalLight
                    position={[25, 55, 30]}
                    intensity={1.35}
                    castShadow
                    shadow-mapSize={[1024, 1024]}
                />
                <pointLight position={[-20, 24, -20]} intensity={0.45} />

                <Grid
                    position={[0, -0.16, 0]}
                    args={[110, 110]}
                    sectionSize={10}
                    cellSize={2}
                    cellColor="#1e3a5f"
                    sectionColor="#2d4f7c"
                    fadeDistance={90}
                    fadeStrength={1.5}
                />

                {/* Mode 1: Single Floor 3D */}
                {isSingleFloor && currentPlan && (
                    <FloorMesh3D
                        key={`single-${currentPlan.id}`}
                        plan={currentPlan}
                        units={units}
                        elevationY={0}
                        isActiveFloor={true}
                        isSingleFloor={true}
                    />
                )}

                {/* Mode 2: Multi-Floor Building 3D Dinamis (berapapun jumlah lantainya, termasuk Basement) */}
                {!isSingleFloor && (
                    <>
                        {/* 4 Pilar Shaft Lift Vertikal mengikuti total tinggi dinamis gedung */}
                        {[
                            [-20, -11],
                            [20, -11],
                            [-20, 11],
                            [20, 11],
                        ].map(([x, z], idx) => (
                            <mesh key={idx} position={[x, totalHeight / 2 - 0.1, z]}>
                                <boxGeometry args={[1.4, totalHeight, 1.4]} />
                                <meshStandardMaterial
                                    color="#38bdf8"
                                    transparent
                                    opacity={0.28}
                                    metalness={0.75}
                                    roughness={0.25}
                                />
                            </mesh>
                        ))}

                        {sortedPlans.map((fp, idx) => {
                            const elevationY = idx * (baseFloorHeight + gap);
                            const isActive = activeFloor === fp.floor;

                            return (
                                <FloorMesh3D
                                    key={`building-${fp.id}`}
                                    plan={fp}
                                    units={units}
                                    elevationY={elevationY}
                                    isActiveFloor={isActive}
                                    isSingleFloor={false}
                                />
                            );
                        })}
                    </>
                )}

                {isWalkMode ? (
                    <WalkController
                        currentPlan={currentPlan}
                        units={units}
                        onLockChange={setIsPointerLocked}
                    />
                ) : (
                    <OrbitControls
                        enableDamping
                        dampingFactor={0.08}
                        maxPolarAngle={Math.PI / 2 - 0.05}
                        minDistance={8}
                        maxDistance={150}
                        target={
                            isSingleFloor
                                ? [target3D[0] || 0, 0, target3D[2] || 0]
                                : [0, Math.max((totalHeight - 4) / 2, 2), 0]
                        }
                    />
                )}
            </Canvas>

            {/* Status bar ringkas hanya saat Mode Jalan */}
            {isWalkMode && (
                <div className="absolute bottom-3 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
                    <div className="pointer-events-auto text-[11px] bg-[#0B192E]/92 backdrop-blur-xs px-3 py-1.5 rounded-lg border border-emerald-500/35 text-slate-300 shadow-lg flex items-center gap-2.5">
                        <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                        {isPointerLocked ? (
                            <span>
                                <strong className="text-white">WASD</strong> Jalan ·{' '}
                                <strong className="text-white">SHIFT</strong> Lari ·{' '}
                                <strong className="text-white">Mouse</strong> Menoleh ·{' '}
                                <strong className="text-white">Klik</strong> Detail ·{' '}
                                <strong className="text-white">ESC</strong> Lepas
                            </span>
                        ) : (
                            <span className="text-emerald-300 font-medium">
                                Klik area 3D untuk mengunci kursor &amp; mulai berjalan
                            </span>
                        )}
                    </div>

                    <button
                        type="button"
                        onClick={() => setCameraMode3D('orbit')}
                        className="pointer-events-auto px-3 py-1.5 bg-[#0B192E]/92 hover:bg-[#152B4D] text-white rounded-lg text-[11.5px] font-semibold border border-white/15 shadow-md transition-colors"
                    >
                        Kembali ke Orbit
                    </button>
                </div>
            )}
        </div>
    );
}

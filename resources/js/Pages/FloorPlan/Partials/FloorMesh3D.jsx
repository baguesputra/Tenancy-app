import { useEffect, useMemo, useState } from 'react';
import * as THREE from 'three';
import { useFloorMapStore } from '@/Stores/useFloorMapStore';
import { isBasementFloor, matchesUnitSearch, STATUS_COLORS } from '../utils/geometry';

// Scale factor: memetakan koordinat 1000px ke 40 unit di 3D world space
const SCALE = 0.04;
const UNIT_HEIGHT = 1.35;

// Helper: buat tekstur plat nama lantai pada tepi slab 3D
function createFloorPlateTexture(floorCode, floorName, isActive, isBasement) {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 384;
    canvas.height = 96;
    const ctx = canvas.getContext('2d');

    ctx.clearRect(0, 0, 384, 96);
    ctx.fillStyle = isActive ? '#1B365D' : isBasement ? '#334155' : '#1E293B';
    if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(4, 4, 376, 88, 16);
        ctx.fill();
        ctx.strokeStyle = isActive ? '#60A5FA' : '#64748B';
        ctx.lineWidth = 4;
        ctx.stroke();
    } else {
        ctx.fillRect(4, 4, 376, 88);
    }

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#FFFFFF';
    ctx.font = 'bold 34px system-ui, -apple-system, sans-serif';
    const label = floorName && floorName.toUpperCase() !== String(floorCode).toUpperCase()
        ? `${floorCode} · ${floorName}`
        : `Lantai ${floorCode}`;
    const clipped = label.length > 20 ? `${label.slice(0, 18)}…` : label;
    ctx.fillText(clipped, 192, 49);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

// Helper: buat tekstur papan nama / signboard billboard 3D dengan logo & teks unit
function createSignboardTexture(unitCode, tenantName, logoUrl) {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    const renderCard = (img = null) => {
        ctx.clearRect(0, 0, 512, 256);

        ctx.fillStyle = '#ffffff';
        if (ctx.roundRect) {
            ctx.beginPath();
            ctx.roundRect(8, 8, 496, 240, 20);
            ctx.fill();
            ctx.strokeStyle = '#1B365D';
            ctx.lineWidth = 5;
            ctx.stroke();
        } else {
            ctx.fillRect(8, 8, 496, 240);
            ctx.strokeStyle = '#1B365D';
            ctx.lineWidth = 5;
            ctx.strokeRect(8, 8, 496, 240);
        }

        if (img) {
            const maxLogoW = 320;
            const maxLogoH = 116;
            const aspect = (img.naturalWidth || img.width) / (img.naturalHeight || img.height || 1);
            let drawW = maxLogoW;
            let drawH = drawW / aspect;
            if (drawH > maxLogoH) {
                drawH = maxLogoH;
                drawW = drawH * aspect;
            }
            const drawX = 256 - drawW / 2;
            const drawY = 22 + (maxLogoH - drawH) / 2;

            try {
                ctx.drawImage(img, drawX, drawY, drawW, drawH);
            } catch (_e) {
                // Abaikan error CORS gambar logo
            }

            ctx.textAlign = 'center';
            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 36px system-ui, -apple-system, sans-serif';
            ctx.fillText(unitCode || '', 256, 184);

            if (tenantName) {
                ctx.fillStyle = '#475569';
                ctx.font = '600 24px system-ui, -apple-system, sans-serif';
                const display = tenantName.length > 20 ? `${tenantName.slice(0, 18)}…` : tenantName;
                ctx.fillText(display, 256, 222);
            }
        } else {
            ctx.textAlign = 'center';
            ctx.fillStyle = '#0f172a';
            ctx.font = 'bold 54px system-ui, -apple-system, sans-serif';
            ctx.fillText(unitCode || '', 256, 108);

            ctx.fillStyle = '#334155';
            ctx.font = '600 30px system-ui, -apple-system, sans-serif';
            const display = tenantName && tenantName !== '-' ? tenantName : 'Unit Kosong';
            const truncated = display.length > 22 ? `${display.slice(0, 20)}…` : display;
            ctx.fillText(truncated, 256, 170);

            ctx.fillStyle = '#cbd7e6';
            ctx.fillRect(108, 198, 296, 5);
        }
    };

    renderCard(null);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;

    if (logoUrl) {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => {
            renderCard(img);
            texture.needsUpdate = true;
        };
        img.onerror = () => {};
        img.src = logoUrl;
    }

    return texture;
}

// Helper: buat tekstur label atap datar
function createRoofLabelTexture(unitCode, tenantName) {
    if (typeof document === 'undefined') return null;
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = 'rgba(255, 255, 255, 0.94)';
    if (ctx.roundRect) {
        ctx.beginPath();
        ctx.roundRect(4, 4, 248, 120, 14);
        ctx.fill();
        ctx.strokeStyle = '#1B365D';
        ctx.lineWidth = 4;
        ctx.stroke();
    } else {
        ctx.fillRect(4, 4, 248, 120);
        ctx.strokeStyle = '#1B365D';
        ctx.lineWidth = 4;
        ctx.strokeRect(4, 4, 248, 120);
    }

    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f172a';
    ctx.font = 'bold 36px system-ui, -apple-system, sans-serif';
    ctx.fillText(unitCode || '', 128, tenantName ? 54 : 76);

    if (tenantName) {
        ctx.fillStyle = '#475569';
        ctx.font = '600 24px system-ui, -apple-system, sans-serif';
        const display = tenantName.length > 13 ? `${tenantName.slice(0, 11)}…` : tenantName;
        ctx.fillText(display, 128, 98);
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

export default function FloorMesh3D({
    plan,
    units = [],
    elevationY = 0,
    isActiveFloor = false,
    isSingleFloor = false,
}) {
    const {
        buildingMode,
        selectedUnitId,
        hoveredUnitId,
        filterStatus,
        searchQuery,
        setSelectedUnitId,
        setHoveredUnitId,
    } = useFloorMapStore();

    const isIsolated = buildingMode === 'isolated';
    const isDimmedFloor = !isSingleFloor && isIsolated && !isActiveFloor;
    const basement = isBasementFloor(plan);

    const imgW = plan?.image_width || 1000;
    const imgH = plan?.image_height || 600;

    const planeW = imgW * SCALE + 4;
    const planeH = imgH * SCALE + 2;

    const planFloor = plan?.floor;
    const floorUnits = useMemo(
        () => units.filter((u) => u.floor === planFloor),
        [units, planFloor]
    );

    const floorPlateTex = useMemo(
        () => createFloorPlateTexture(plan?.floor || '', plan?.name || '', isActiveFloor, basement),
        [plan?.floor, plan?.name, isActiveFloor, basement]
    );

    useEffect(() => {
        return () => {
            if (floorPlateTex) floorPlateTex.dispose();
        };
    }, [floorPlateTex]);

    // Tekstur denah dasar untuk mode Single Floor
    const [floorTexture, setFloorTexture] = useState(null);

    useEffect(() => {
        if (!plan?.image_url) {
            setFloorTexture(null);
            return;
        }

        const loader = new THREE.TextureLoader();
        let isCancelled = false;
        let loadedTex = null;

        loader.load(
            plan.image_url,
            (tex) => {
                if (isCancelled) {
                    tex.dispose();
                    return;
                }
                tex.colorSpace = THREE.SRGBColorSpace;
                tex.anisotropy = 4;
                tex.needsUpdate = true;
                loadedTex = tex;
                setFloorTexture(tex);
            },
            undefined,
            () => setFloorTexture(null)
        );

        return () => {
            isCancelled = true;
            if (loadedTex) loadedTex.dispose();
        };
    }, [plan?.image_url]);

    const unitGeometries = useMemo(() => {
        return floorUnits
            .filter((u) => Array.isArray(u.polygon_points) && u.polygon_points.length >= 3)
            .map((u) => {
                const pts = u.polygon_points;
                const shape = new THREE.Shape();

                const xs = pts.map((pt) => (pt[0] - imgW / 2) * SCALE);
                const zs = pts.map((pt) => (pt[1] - imgH / 2) * SCALE);

                pts.forEach((pt, idx) => {
                    const x = (pt[0] - imgW / 2) * SCALE;
                    const y = -(pt[1] - imgH / 2) * SCALE;
                    if (idx === 0) shape.moveTo(x, y);
                    else shape.lineTo(x, y);
                });
                shape.closePath();

                const geometry = new THREE.ExtrudeGeometry(shape, {
                    steps: 1,
                    depth: UNIT_HEIGHT,
                    bevelEnabled: true,
                    bevelThickness: 0.04,
                    bevelSize: 0.03,
                    bevelSegments: 2,
                });
                geometry.rotateX(-Math.PI / 2);

                const minX = Math.min(...xs);
                const maxX = Math.max(...xs);
                const minZ = Math.min(...zs);
                const maxZ = Math.max(...zs);

                const boxW = Math.max(maxX - minX, 0.4);
                const boxD = Math.max(maxZ - minZ, 0.4);
                const boxCenterX = (minX + maxX) / 2;
                const boxCenterZ = (minZ + maxZ) / 2;

                const displayLabel = u.tenant?.name || u.internal_department || null;
                const signboardTex = createSignboardTexture(u.unit_code, displayLabel, u.tenant?.logo_url);
                const roofTex = createRoofLabelTexture(u.unit_code, displayLabel);

                return {
                    unit: u,
                    id: u.id,
                    code: u.unit_code,
                    status: u.status,
                    customColor: u.custom_color,
                    geometry,
                    signboardTex,
                    roofTex,
                    boxW,
                    boxD,
                    boxCenterX,
                    boxCenterZ,
                };
            });
    }, [floorUnits, imgW, imgH]);

    useEffect(() => {
        return () => {
            unitGeometries.forEach((ug) => {
                ug.geometry.dispose();
                if (ug.signboardTex) ug.signboardTex.dispose();
                if (ug.roofTex) ug.roofTex.dispose();
            });
        };
    }, [unitGeometries]);

    const slabColor = basement
        ? (isActiveFloor ? '#cbd5e1' : '#94a3b8')
        : (isActiveFloor ? '#f4f7fb' : '#dbe4f0');

    return (
        <group position={[0, elevationY, 0]}>
            {/* Lantai / Slab Dasar (warna sedikit berbeda untuk Basement agar langsung dikenali) */}
            <mesh position={[0, isSingleFloor ? -0.15 : -0.05, 0]} receiveShadow>
                <boxGeometry args={[planeW, isSingleFloor ? 0.3 : 0.12, planeH]} />
                <meshStandardMaterial
                    color={slabColor}
                    roughness={0.75}
                    metalness={0.08}
                    transparent={isDimmedFloor}
                    opacity={isDimmedFloor ? 0.18 : 0.94}
                />
            </mesh>

            {/* Tekstur Denah Dasar (jika diunggah) */}
            {isSingleFloor && floorTexture && (
                <mesh
                    position={[0, 0.02, 0]}
                    rotation={[-Math.PI / 2, 0, 0]}
                    receiveShadow
                    raycast={() => null}
                >
                    <planeGeometry args={[planeW - 2, planeH - 2]} />
                    <meshBasicMaterial map={floorTexture} transparent opacity={0.9} />
                </mesh>
            )}

            {/* Koridor Default hanya jika belum ada gambar denah */}
            {isSingleFloor && !floorTexture && (
                <mesh position={[0, 0.01, 0]} rotation={[-Math.PI / 2, 0, 0]} raycast={() => null}>
                    <planeGeometry args={[planeW - 4, 3.2]} />
                    <meshBasicMaterial color="#cbd7e6" transparent opacity={0.55} />
                </mesh>
            )}

            {/* Plat Nama Lantai 3D Berteks (menggantikan balok ungu polos) */}
            {floorPlateTex && !isDimmedFloor && (
                <sprite
                    position={[-planeW / 2 + 4.2, 0.75, planeH / 2 + 0.9]}
                    scale={[5.6, 1.4, 1]}
                    raycast={() => null}
                >
                    <spriteMaterial map={floorPlateTex} transparent depthWrite={false} />
                </sprite>
            )}

            {/* Unit Tenant 3D */}
            {unitGeometries.map((ug) => {
                const isSelected = selectedUnitId === ug.id;
                const isHovered = hoveredUnitId === ug.id;
                const statusCfg = STATUS_COLORS[ug.status] || STATUS_COLORS.Kosong;

                const matchesFilter = filterStatus === 'all' || ug.status === filterStatus;
                const matchesSearch = matchesUnitSearch(ug.unit, searchQuery);
                const isUnitDimmed = isDimmedFloor || !matchesFilter || !matchesSearch;

                let meshColor = ug.customColor ? ug.customColor : statusCfg.hex;
                if (isSelected) meshColor = 0x2563eb;
                else if (isHovered) meshColor = 0x1b365d;

                return (
                    <group key={ug.id}>
                        <mesh
                            geometry={ug.geometry}
                            castShadow={!isUnitDimmed}
                            receiveShadow
                            raycast={() => null}
                        >
                            <meshStandardMaterial
                                color={meshColor}
                                roughness={0.42}
                                metalness={0.18}
                                transparent
                                opacity={isUnitDimmed ? 0.14 : isSelected ? 0.95 : 0.78}
                            />
                        </mesh>

                        <mesh
                            position={[ug.boxCenterX, UNIT_HEIGHT / 2, ug.boxCenterZ]}
                            userData={{ id: ug.id, code: ug.code }}
                            onClick={(e) => {
                                e.stopPropagation();
                                setSelectedUnitId(ug.id);
                            }}
                            onPointerOver={(e) => {
                                e.stopPropagation();
                                setHoveredUnitId(ug.id);
                            }}
                            onPointerOut={() => setHoveredUnitId(null)}
                        >
                            <boxGeometry args={[ug.boxW, UNIT_HEIGHT, ug.boxD]} />
                            <meshBasicMaterial visible={false} />
                        </mesh>

                        {!isUnitDimmed && (
                            <mesh
                                position={[ug.boxCenterX, UNIT_HEIGHT + 0.5, ug.boxCenterZ]}
                                raycast={() => null}
                            >
                                <boxGeometry args={[0.04, 1.0, 0.04]} />
                                <meshBasicMaterial color="#64748b" />
                            </mesh>
                        )}

                        {ug.signboardTex && !isUnitDimmed && (
                            <sprite
                                position={[ug.boxCenterX, UNIT_HEIGHT + 1.15, ug.boxCenterZ]}
                                scale={[2.8, 1.4, 1]}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedUnitId(ug.id);
                                }}
                                onPointerOver={(e) => {
                                    e.stopPropagation();
                                    setHoveredUnitId(ug.id);
                                }}
                                onPointerOut={() => setHoveredUnitId(null)}
                            >
                                <spriteMaterial
                                    map={ug.signboardTex}
                                    transparent
                                    depthWrite={false}
                                    opacity={isSelected ? 1 : 0.94}
                                />
                            </sprite>
                        )}

                        {ug.roofTex && !isUnitDimmed && (
                            <mesh
                                position={[ug.boxCenterX, UNIT_HEIGHT + 0.015, ug.boxCenterZ]}
                                rotation={[-Math.PI / 2, 0, 0]}
                                raycast={() => null}
                            >
                                <planeGeometry
                                    args={[
                                        Math.min(ug.boxW * 0.85, 3.2),
                                        Math.min(ug.boxD * 0.85, 1.6),
                                    ]}
                                />
                                <meshBasicMaterial map={ug.roofTex} transparent depthWrite={false} />
                            </mesh>
                        )}
                    </group>
                );
            })}
        </group>
    );
}

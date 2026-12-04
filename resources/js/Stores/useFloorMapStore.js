import { create } from 'zustand';

export const useFloorMapStore = create((set) => ({
    activeFloor: 'GF',
    viewMode: '2D', // '2D' | '3D'
    view3DType: 'single', // 'single' (3D per-lantai) | 'building' (3D seluruh gedung dinamis)
    cameraMode3D: 'orbit', // 'orbit' | 'walk' (First-Person Walkthrough)
    buildingMode: 'stacked', // 'stacked' | 'exploded' | 'isolated'
    explodedGap: 6, // 2 to 12
    selectedUnitId: null,
    hoveredUnitId: null,
    filterStatus: 'all', // 'all' | 'Aktif' | 'LOO' | 'Fitout' | 'Kosong' | 'Internal' | 'Fasilitas'
    searchQuery: '',
    viewport2D: { x: 0, y: 0, scale: 1 },
    target3D: [0, 0, 0], // Sinkronisasi koordinat 2D -> 3D
    focusRequest: null, // { unitId, nonce } untuk auto-focus / zoom ke poligon 2D

    setActiveFloor: (floor) => set({ activeFloor: floor }),
    setViewMode: (mode) => set({ viewMode: mode }),
    setView3DType: (type) => set({ view3DType: type }),
    setCameraMode3D: (mode) => set({ cameraMode3D: mode }),
    setBuildingMode: (mode) => set({ buildingMode: mode }),
    setExplodedGap: (gap) => set({ explodedGap: gap }),
    setSelectedUnitId: (id) => set({ selectedUnitId: id }),
    setHoveredUnitId: (id) => set({ hoveredUnitId: id }),
    setFilterStatus: (status) => set({ filterStatus: status }),
    setSearchQuery: (query) => set({ searchQuery: query }),
    setViewport2D: (viewport) => set({ viewport2D: viewport }),
    setTarget3D: (target) => set({ target3D: target }),
    requestFocusUnit: (unitId) => set({ focusRequest: { unitId, nonce: Date.now() + Math.random() } }),
    syncBranchFloor: (floor) => set({
        activeFloor: floor,
        selectedUnitId: null,
        hoveredUnitId: null,
        focusRequest: null,
    }),
    resetSelection: () => set({ selectedUnitId: null, hoveredUnitId: null }),
}));

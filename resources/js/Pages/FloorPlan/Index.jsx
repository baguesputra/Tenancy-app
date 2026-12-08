import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { Head, Link, router, useForm } from '@inertiajs/react';
import useCan from '@/hooks/useCan';
import PageHeader from '@/Components/Settings/PageHeader';
import Modal from '@/Components/Modal';
import Button from '@/Components/Form/Button';
import FileInput from '@/Components/Form/FileInput';
import UnitHubTabs from '@/Components/Units/UnitHubTabs';
import { useFloorMapStore } from '@/Stores/useFloorMapStore';
import {
    IconCube,
    IconEdit,
    IconLayers,
    IconMap,
    IconPanelRight,
    IconSearch,
    IconUpload,
    IconX,
} from '@/Components/Icons';
import ElevatorNav from './Partials/ElevatorNav';
import FloorMap2D from './Partials/FloorMap2D';
import TenantDrawer from './Partials/TenantDrawer';
import UnitDirectoryPanel from './Partials/UnitDirectoryPanel';
import FloorManagerModal from './Partials/FloorManagerModal';

const FloorScene3D = lazy(() => import('./Partials/FloorScene3D'));
import {
    formatFloorRange,
    matchesUnitSearch,
    STATUS_COLORS,
    STATUS_LEGEND,
} from './utils/geometry';

export default function Index({
    branches = [],
    activeBranchId,
    canPickBranch,
    floorPlans = [],
    activeFloor: initialFloor = '',
    focusUnitId = null,
    units = [],
    missingUnitFloors = [],
    summary = {},
}) {
    const { can } = useCan();
    const canEdit = can('units.edit');

    const {
        activeFloor,
        setActiveFloor,
        viewMode,
        setViewMode,
        filterStatus,
        setFilterStatus,
        searchQuery,
        setSearchQuery,
        setSelectedUnitId,
        requestFocusUnit,
        syncBranchFloor,
    } = useFloorMapStore();

    const [showDirectory, setShowDirectory] = useState(false);
    const [showUploadModal, setShowUploadModal] = useState(false);
    const [showFloorModal, setShowFloorModal] = useState(false);
    const [uploadError, setUploadError] = useState('');
    const [searchFocused, setSearchFocused] = useState(false);
    const [isFullscreen, setIsFullscreen] = useState(false);

    const searchBoxRef = useRef(null);
    const workbenchRef = useRef(null);
    const prevBranchRef = useRef(activeBranchId);
    const lastFocusedRef = useRef(null);

    // Sinkronkan lantai aktif saat inisialisasi, ganti cabang, atau lantai aktif dihapus
    useEffect(() => {
        const branchChanged = prevBranchRef.current !== activeBranchId;
        prevBranchRef.current = activeBranchId;

        const floorExists = floorPlans.some((fp) => fp.floor === activeFloor);
        if (branchChanged) {
            syncBranchFloor(initialFloor || floorPlans[0]?.floor || '');
            return;
        }
        if (!floorExists) {
            setActiveFloor(initialFloor || floorPlans[0]?.floor || '');
        }
    }, [activeBranchId, initialFloor, floorPlans, activeFloor, setActiveFloor, syncBranchFloor]);

    // Auto-fokus & buka TenantDrawer saat datang dari link ?unit=<id>
    useEffect(() => {
        if (!focusUnitId) return;
        const focusKey = `${activeBranchId}:${focusUnitId}`;
        if (lastFocusedRef.current === focusKey) return;

        const target = units.find((u) => Number(u.id) === Number(focusUnitId));
        if (!target) return;

        lastFocusedRef.current = focusKey;
        if (target.floor) {
            setActiveFloor(target.floor);
        }
        setFilterStatus('all');
        setViewMode('2D');
        setSelectedUnitId(target.id);
        if (Array.isArray(target.polygon_points) && target.polygon_points.length >= 3) {
            requestFocusUnit(target.id);
        }
    }, [focusUnitId, activeBranchId, units, setActiveFloor, setFilterStatus, setViewMode, setSelectedUnitId, requestFocusUnit]);

    // Tutup popover hasil pencarian lintas lantai saat klik di luar
    useEffect(() => {
        const onMouseDown = (e) => {
            if (searchBoxRef.current && !searchBoxRef.current.contains(e.target)) {
                setSearchFocused(false);
            }
        };
        document.addEventListener('mousedown', onMouseDown);
        return () => document.removeEventListener('mousedown', onMouseDown);
    }, []);

    // Sinkronkan state Fullscreen dengan browser API
    useEffect(() => {
        const onFsChange = () => {
            setIsFullscreen(Boolean(document.fullscreenElement));
        };
        document.addEventListener('fullscreenchange', onFsChange);
        return () => document.removeEventListener('fullscreenchange', onFsChange);
    }, []);

    const toggleFullscreen = () => {
        if (!workbenchRef.current) return;
        if (document.fullscreenElement) {
            document.exitFullscreen?.();
        } else {
            workbenchRef.current.requestFullscreen?.();
        }
    };

    const currentPlan = useMemo(
        () => floorPlans.find((fp) => fp.floor === activeFloor) || floorPlans[0] || null,
        [floorPlans, activeFloor]
    );

    const activeBranch = useMemo(
        () => branches.find((b) => Number(b.id) === Number(activeBranchId)) || null,
        [branches, activeBranchId]
    );

    const { data: uploadData, setData: setUploadData, post: postUpload, processing: uploading, errors, clearErrors } = useForm({
        floor_plan_id: currentPlan?.id || '',
        image: null,
    });

    // Hitungan unit di lantai aktif untuk tab ledger bar
    const floorUnits = useMemo(
        () => (currentPlan ? units.filter((u) => u.floor === currentPlan.floor) : []),
        [units, currentPlan]
    );

    const mappedFloorCount = useMemo(
        () => floorUnits.filter((u) => Array.isArray(u.polygon_points) && u.polygon_points.length >= 3).length,
        [floorUnits]
    );

    const floorStatusCounts = useMemo(() => {
        const counts = {
            all: floorUnits.length,
            Aktif: 0,
            LOO: 0,
            Fitout: 0,
            Kosong: 0,
            Internal: 0,
            Fasilitas: 0,
        };
        for (const u of floorUnits) {
            if (counts[u.status] !== undefined) counts[u.status] += 1;
        }
        return counts;
    }, [floorUnits]);

    // Tampilkan status opsional (Internal / Fasilitas) hanya jika cabang memiliki unit tersebut
    const visibleStatuses = useMemo(() => {
        const branchHas = {
            Internal: (summary.internal ?? 0) > 0 || floorStatusCounts.Internal > 0,
            Fasilitas: (summary.common ?? 0) > 0 || floorStatusCounts.Fasilitas > 0,
        };
        return STATUS_LEGEND.filter((st) => !st.optional || branchHas[st.key]);
    }, [summary.internal, summary.common, floorStatusCounts.Internal, floorStatusCounts.Fasilitas]);

    // Hasil pencarian cepat lintas semua lantai
    const crossFloorResults = useMemo(() => {
        const q = searchQuery.trim();
        if (!q) return [];
        return units
            .filter((u) => {
                const okStatus = filterStatus === 'all' || u.status === filterStatus;
                return okStatus && matchesUnitSearch(u, q);
            })
            .sort((a, b) => {
                // Prioritaskan unit di lantai aktif dulu, lalu urutan kode
                const aCur = a.floor === currentPlan?.floor ? 0 : 1;
                const bCur = b.floor === currentPlan?.floor ? 0 : 1;
                if (aCur !== bCur) return aCur - bCur;
                return String(a.unit_code || '').localeCompare(String(b.unit_code || ''), undefined, { numeric: true });
            });
    }, [units, searchQuery, filterStatus, currentPlan?.floor]);

    const hasLocalFilter = filterStatus !== 'all' || searchQuery.trim().length > 0;
    const resetFilters = () => {
        setFilterStatus('all');
        setSearchQuery('');
        setSearchFocused(false);
    };

    const handleJumpToUnit = (unit) => {
        setSearchFocused(false);
        if (unit.floor && unit.floor !== activeFloor) {
            setActiveFloor(unit.floor);
        }
        setSelectedUnitId(unit.id);
        if (Array.isArray(unit.polygon_points) && unit.polygon_points.length >= 3) {
            requestFocusUnit(unit.id);
        }
    };

    const occupiedPct = summary.total ? Math.round((summary.occupied / summary.total) * 100) : 0;

    const openUploadModal = () => {
        if (!currentPlan) return;
        clearErrors();
        setUploadError('');
        setUploadData({ floor_plan_id: currentPlan.id, image: null });
        setShowUploadModal(true);
    };

    const handleUploadSubmit = (e) => {
        e.preventDefault();
        setUploadError('');
        postUpload('/floor-plans/upload', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                setShowUploadModal(false);
                setUploadData('image', null);
            },
            onError: (err) => {
                setUploadError(Object.values(err).flat().join(' ') || 'Periksa kembali file denah yang diunggah.');
            },
        });
    };

    const handleBranchChange = (e) => {
        const branchId = e.target.value;
        router.get('/floor-plans', { branch_id: branchId }, { preserveState: true });
    };

    const editorHref = currentPlan
        ? `/floor-plans/editor/${encodeURIComponent(currentPlan.floor)}?branch_id=${activeBranchId}`
        : `/floor-plans/editor?branch_id=${activeBranchId}`;

    const secondaryAction =
        'inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 text-xs font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-[#A1A1AA] hover:text-[#1B365D] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D] disabled:opacity-45 disabled:cursor-not-allowed';

    const headerDescription = floorPlans.length > 0
        ? `${activeBranch ? `${activeBranch.name} · ` : ''}${floorPlans.length} lantai (${formatFloorRange(floorPlans)})`
        : `${activeBranch ? `${activeBranch.name} · ` : ''}Visualisasi spasial unit tenant terhubung kontrak & okupansi`;

    return (
        <>
            <Head title="Denah Lantai — Unit & Denah" />

            <div className="px-4 sm:px-6 lg:px-8 py-4 sm:py-5 flex-1 max-w-[1600px] w-full mx-auto flex flex-col">
                <PageHeader
                    title="Unit & Denah"
                    description={headerDescription}
                    actions={
                        <>
                            {canPickBranch && (
                                <select
                                    value={activeBranchId}
                                    onChange={handleBranchChange}
                                    aria-label="Pilih cabang"
                                    className="min-h-[38px] rounded-lg border border-[#E4E4E7] bg-white px-3 text-xs font-semibold text-slate-800 shadow-[0_1px_2px_rgba(15,23,42,0.04)] focus:outline-none focus:ring-2 focus:ring-[#1B365D]/15 focus:border-[#1B365D]"
                                >
                                    {branches.map((b) => (
                                        <option key={b.id} value={b.id}>
                                            {b.name} ({b.code})
                                        </option>
                                    ))}
                                </select>
                            )}

                            {canEdit && (
                                <>
                                    <button
                                        type="button"
                                        onClick={() => setShowFloorModal(true)}
                                        className={secondaryAction}
                                    >
                                        <IconLayers className="w-4 h-4 text-slate-500" aria-hidden="true" />
                                        <span>Kelola Lantai</span>
                                    </button>

                                    <button
                                        type="button"
                                        onClick={openUploadModal}
                                        disabled={!currentPlan}
                                        className={secondaryAction}
                                    >
                                        <IconUpload className="w-4 h-4 text-slate-500" aria-hidden="true" />
                                        <span>Upload Denah</span>
                                    </button>

                                    <Link
                                        href={editorHref}
                                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1B365D] px-3.5 text-xs font-semibold text-white hover:bg-[#142A4A] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D]"
                                    >
                                        <IconEdit className="w-3.5 h-3.5" aria-hidden="true" />
                                        <span>Editor Poligon</span>
                                    </Link>
                                </>
                            )}
                        </>
                    }
                />

                <UnitHubTabs active="floor-plans" />

                {/* Unified Spatial Operations Workbench Card */}
                <div
                    ref={workbenchRef}
                    className={`rounded-lg surface-card overflow-hidden flex flex-col ${
                        isFullscreen ? 'bg-white h-screen rounded-none border-0' : ''
                    }`}
                >
                    {/* Baris 1: Status Ledger Tabs (lantai aktif) + Okupansi Cabang (global) */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECECEF] bg-white px-3">
                        <div
                            role="group"
                            aria-label="Filter status unit pada lantai aktif"
                            className="flex items-center gap-x-0.5 overflow-x-auto no-scrollbar"
                        >
                            {visibleStatuses.map((st) => {
                                const active = filterStatus === st.key;
                                const count = floorStatusCounts[st.key] ?? 0;

                                return (
                                    <button
                                        key={st.key}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => setFilterStatus(active && st.key !== 'all' ? 'all' : st.key)}
                                        className={`relative -mb-px shrink-0 inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-[12.5px] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${
                                            active
                                                ? 'border-[#1B365D] font-semibold text-[#1B365D]'
                                                : 'border-transparent font-medium text-slate-500 hover:text-slate-900'
                                        }`}
                                    >
                                        {st.key !== 'all' && (
                                            <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} aria-hidden="true" />
                                        )}
                                        <span>{st.label}</span>
                                        <span
                                            className={`font-mono text-[11.5px] tabular-nums ${
                                                active ? 'font-semibold text-[#1B365D]' : 'text-slate-400'
                                            }`}
                                        >
                                            {count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {/* Meter Okupansi Global Cabang (ringkas, bebas duplikasi KPI) */}
                        <div className="hidden md:flex items-center gap-2.5 pr-1 py-2 text-xs shrink-0">
                            <span className="text-[11px] font-medium text-slate-500">Okupansi Cabang</span>
                            <span className="h-1.5 w-20 overflow-hidden rounded-full bg-[#ECECEF]" aria-hidden="true">
                                <span
                                    className="block h-full rounded-full bg-emerald-500 transition-all duration-300"
                                    style={{ width: `${occupiedPct}%` }}
                                />
                            </span>
                            <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                                {occupiedPct}%
                            </span>
                            <span className="font-mono text-[11px] tabular-nums text-slate-400">
                                ({summary.occupied ?? 0}/{summary.total ?? 0})
                            </span>
                        </div>
                    </div>

                    {/* Baris 2: Command Toolbar (Mode 2D/3D, Konteks Lantai, Pencarian Lintas Lantai, Daftar Unit) */}
                    <div className="border-b border-[#ECECEF] bg-white px-3.5 py-2.5 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
                        <div className="flex items-center gap-3 flex-wrap">
                            <div
                                role="group"
                                aria-label="Mode tampilan denah"
                                className="inline-flex p-0.5 rounded-lg segmented-sapphire"
                            >
                                <button
                                    type="button"
                                    aria-pressed={viewMode === '2D'}
                                    onClick={() => setViewMode('2D')}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D] ${
                                        viewMode === '2D'
                                            ? 'bg-white text-[#1B365D] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    <IconMap className="w-3.5 h-3.5" aria-hidden="true" />
                                    Denah 2D
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={viewMode === '3D'}
                                    onClick={() => setViewMode('3D')}
                                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D] ${
                                        viewMode === '3D'
                                            ? 'bg-white text-[#1B365D] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    <IconCube className="w-3.5 h-3.5" aria-hidden="true" />
                                    Tampilan 3D
                                </button>
                            </div>

                            {currentPlan && (
                                <div className="flex items-center gap-2 text-xs">
                                    <span className="font-semibold text-slate-800">
                                        {currentPlan.name || `Lantai ${currentPlan.floor}`}
                                    </span>
                                    <span className="text-slate-300" aria-hidden="true">·</span>
                                    <span className="font-mono text-[11px] tabular-nums text-slate-500">
                                        {mappedFloorCount}/{floorUnits.length} terpetakan
                                    </span>
                                </div>
                            )}
                        </div>

                        <div className="flex items-center gap-2 flex-wrap">
                            {/* Smart Cross-Floor Search */}
                            <div ref={searchBoxRef} className="relative min-w-0 flex-1 sm:flex-none sm:w-72">
                                <IconSearch
                                    className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                                    aria-hidden="true"
                                />
                                <input
                                    type="text"
                                    placeholder="Cari unit, tenant, atau departemen..."
                                    value={searchQuery}
                                    onFocus={() => setSearchFocused(true)}
                                    onChange={(e) => {
                                        setSearchQuery(e.target.value);
                                        setSearchFocused(true);
                                    }}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Escape') {
                                            setSearchFocused(false);
                                        } else if (e.key === 'Enter' && crossFloorResults.length > 0) {
                                            e.preventDefault();
                                            handleJumpToUnit(crossFloorResults[0]);
                                        }
                                    }}
                                    aria-label="Cari unit, tenant, atau departemen lintas lantai"
                                    className="w-full h-8.5 rounded-lg border border-[#E4E4E7] bg-white pl-8.5 pr-8 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1B365D]/15 focus:border-[#1B365D]"
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => setSearchQuery('')}
                                        aria-label="Bersihkan pencarian"
                                        className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded-md text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors"
                                    >
                                        <IconX className="w-3.5 h-3.5" aria-hidden="true" />
                                    </button>
                                )}

                                {/* Popover Hasil Cepat Lintas Lantai */}
                                {searchFocused && searchQuery.trim().length > 0 && (
                                    <div className="absolute right-0 left-0 mt-1.5 z-30 rounded-lg border border-[#E4E4E7] bg-white shadow-[0_12px_28px_-6px_rgba(15,23,42,0.16)] overflow-hidden">
                                        <div className="px-3 py-1.5 border-b border-[#ECECEF] flex items-center justify-between text-[10.5px] font-medium text-slate-500">
                                            <span>Hasil Lintas Lantai</span>
                                            <span className="font-mono tabular-nums">{crossFloorResults.length} unit</span>
                                        </div>
                                        {crossFloorResults.length === 0 ? (
                                            <div className="px-3 py-5 text-center text-xs text-slate-500">
                                                Tidak ada unit cocok di seluruh lantai cabang ini.
                                            </div>
                                        ) : (
                                            <div className="max-h-64 overflow-y-auto popover-scrollbar divide-y divide-[#ECECEF]">
                                                {crossFloorResults.slice(0, 12).map((u) => {
                                                    const cfg = STATUS_COLORS[u.status] || STATUS_COLORS.Kosong;
                                                    const labelSub = u.tenant?.name
                                                        || u.internal_department
                                                        || (u.status === 'Fasilitas' ? 'Fasilitas Umum' : 'Unit Kosong');
                                                    return (
                                                        <button
                                                            key={u.id}
                                                            type="button"
                                                            onClick={() => handleJumpToUnit(u)}
                                                            className="w-full px-3 py-2 text-left hover:bg-[#FAFAFA] transition-colors flex items-center gap-2.5"
                                                        >
                                                            <span className="h-6 min-w-[28px] px-1 shrink-0 flex items-center justify-center rounded border border-[#E4E4E7] bg-white font-mono text-[10.5px] font-bold text-slate-700">
                                                                {u.floor}
                                                            </span>
                                                            <div className="min-w-0 flex-1">
                                                                <div className="flex items-center justify-between gap-2">
                                                                    <span className="font-mono text-xs font-semibold text-slate-900 truncate">
                                                                        {u.unit_code}
                                                                    </span>
                                                                    <span className="inline-flex items-center gap-1 shrink-0 text-[10.5px] font-medium text-slate-600">
                                                                        <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
                                                                        {u.status}
                                                                    </span>
                                                                </div>
                                                                <div className="text-[11px] text-slate-500 truncate">{labelSub}</div>
                                                            </div>
                                                        </button>
                                                    );
                                                })}
                                                {crossFloorResults.length > 12 && (
                                                    <div className="px-3 py-1.5 text-center text-[10.5px] text-slate-400">
                                                        +{crossFloorResults.length - 12} unit lainnya — persempit kata kunci
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>

                            {hasLocalFilter && (
                                <button
                                    type="button"
                                    onClick={resetFilters}
                                    className="h-8.5 px-2.5 rounded-lg text-xs font-semibold text-[#1B365D] hover:bg-[#FAFAFA] transition-colors"
                                >
                                    Reset
                                </button>
                            )}

                            {/* Toggle Panel Daftar Unit Sisi Kanan */}
                            <button
                                type="button"
                                aria-pressed={showDirectory}
                                onClick={() => setShowDirectory((prev) => !prev)}
                                className={`inline-flex h-8.5 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D] ${
                                    showDirectory
                                        ? 'border-[#1B365D] bg-[#FAFAFA] text-[#1B365D]'
                                        : 'border-[#E4E4E7] bg-white text-slate-700 hover:border-[#A1A1AA] hover:text-[#1B365D]'
                                }`}
                            >
                                <IconPanelRight className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Daftar Unit</span>
                                <span className="font-mono text-[11px] tabular-nums opacity-75">
                                    ({floorUnits.length})
                                </span>
                            </button>
                        </div>
                    </div>

                    {/* Baris 3: 3-Zone Spatial Viewport (Docked Rail Kiri + Kanvas Bebas Halangan + Daftar Unit Kanan) */}
                    <div
                        className={`flex flex-col lg:flex-row min-h-0 ${
                            isFullscreen
                                ? 'flex-1'
                                : 'lg:h-[calc(100vh-256px)] lg:min-h-[540px] lg:max-h-[780px]'
                        }`}
                    >
                        <ElevatorNav
                            floorPlans={floorPlans}
                            units={units}
                            canManageFloors={canEdit}
                            onOpenFloorManager={() => setShowFloorModal(true)}
                        />

                        <div className="flex-1 min-w-0 relative h-[480px] sm:h-[540px] lg:h-full">
                            {viewMode === '2D' ? (
                                <FloorMap2D
                                    currentPlan={currentPlan}
                                    floorPlans={floorPlans}
                                    units={units}
                                    activeBranchId={activeBranchId}
                                    canEdit={canEdit}
                                    onOpenFloorManager={() => setShowFloorModal(true)}
                                    onToggleFullscreen={toggleFullscreen}
                                    isFullscreen={isFullscreen}
                                />
                            ) : (
                                <Suspense
                                    fallback={(
                                        <div className="h-full w-full flex flex-col items-center justify-center bg-white text-slate-500 text-xs gap-2">
                                            <span className="h-5 w-5 rounded-full border-2 border-[#E4E4E7] border-t-[#1B365D] animate-spin" aria-hidden="true" />
                                            <span>Memuat tampilan 3D…</span>
                                        </div>
                                    )}
                                >
                                    <FloorScene3D
                                        floorPlans={floorPlans}
                                        units={units}
                                        onToggleFullscreen={toggleFullscreen}
                                        isFullscreen={isFullscreen}
                                    />
                                </Suspense>
                            )}
                        </div>

                        {showDirectory && (
                            <UnitDirectoryPanel
                                currentPlan={currentPlan}
                                units={units}
                                onClose={() => setShowDirectory(false)}
                            />
                        )}
                    </div>

                    {/* Baris 4: Unified Spatial Footer Bar (Legenda tunggal untuk 2D & 3D + petunjuk navigasi) */}
                    <div className="border-t border-[#ECECEF] bg-white px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <ul className="flex flex-wrap items-center gap-x-4 gap-y-1" aria-label="Legenda warna status unit">
                            {visibleStatuses
                                .filter((st) => st.key !== 'all')
                                .map((st) => (
                                    <li key={st.key} className="inline-flex items-center gap-1.5 text-slate-600">
                                        <span className={`h-2.5 w-2.5 rounded-xs ${st.dot}`} aria-hidden="true" />
                                        <span>{st.label}</span>
                                    </li>
                                ))}
                        </ul>

                        <span className="text-slate-400">
                            {viewMode === '2D'
                                ? 'Scroll untuk zoom · Geser untuk pan · Klik unit untuk detail'
                                : 'Klik kiri + geser untuk orbit · Scroll untuk zoom · Klik kanan untuk pan'}
                        </span>
                    </div>
                </div>

                {/* Tenant & Unit Enterprise Inspector */}
                <TenantDrawer units={units} />

                {/* Modal Kelola Lantai Dinamis per Cabang */}
                {canEdit && (
                    <FloorManagerModal
                        open={showFloorModal}
                        onClose={() => setShowFloorModal(false)}
                        branchName={activeBranch?.name || ''}
                        activeBranchId={activeBranchId}
                        floorPlans={floorPlans}
                        units={units}
                        missingUnitFloors={missingUnitFloors}
                    />
                )}

                {/* Modal Upload Denah Dasar */}
                {canEdit && currentPlan && (
                    <Modal
                        open={showUploadModal}
                        onClose={() => setShowUploadModal(false)}
                        title={`Upload Denah ${currentPlan.name || `Lantai ${currentPlan.floor}`} (${currentPlan.floor})`}
                    >
                        <form onSubmit={handleUploadSubmit} className="space-y-4">
                            <input type="hidden" name="floor_plan_id" value={currentPlan.id} />
                            <p className="text-xs text-slate-500 leading-relaxed">
                                Unggah gambar denah arsitektur untuk <strong className="font-semibold text-slate-700">{currentPlan.name || `Lantai ${currentPlan.floor}`}</strong>. File SVG akan disanitasi otomatis demi keamanan.
                            </p>

                            <FileInput
                                name="image"
                                accept=".svg,.png,.jpg,.jpeg,.webp"
                                maxSize={30 * 1024 * 1024}
                                file={uploadData.image}
                                error={errors.image}
                                onClear={() => setUploadData('image', null)}
                                onChange={(e) => setUploadData('image', e.target.files?.[0] ?? null)}
                                hint="Format SVG, PNG, JPG, atau WebP — maksimal 30 MB."
                            />

                            {uploadError && !errors.image && (
                                <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
                                    {uploadError}
                                </div>
                            )}

                            <div className="flex justify-end gap-2 pt-2 border-t border-[#ECECEF]">
                                <Button type="button" variant="secondary" onClick={() => setShowUploadModal(false)}>
                                    Batal
                                </Button>
                                <Button type="submit" loading={uploading} disabled={uploading || !uploadData.image}>
                                    {uploading ? 'Mengunggah...' : 'Upload & Simpan'}
                                </Button>
                            </div>
                        </form>
                    </Modal>
                )}
            </div>
        </>
    );
}

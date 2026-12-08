import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Head, router, useForm } from '@inertiajs/react';
import PageHeader from '@/Components/Settings/PageHeader';
import Modal from '@/Components/Modal';
import ConfirmModal, { ConfirmRow } from '@/Components/ConfirmModal';
import Button from '@/Components/Form/Button';
import FileInput from '@/Components/Form/FileInput';
import {
    IconCheck,
    IconExpand,
    IconLayers,
    IconMinus,
    IconPlus,
    IconSearch,
    IconTrash,
    IconUpload,
    IconX,
} from '@/Components/Icons';
import CadImportModal from './Partials/CadImportModal';
import { calculateBoundingBox, calculateCentroid, isBasementFloor } from './utils/geometry';

const CUSTOM_COLOR_SWATCHES = [
    { value: null, label: 'Bawaan Status', cls: 'bg-white border-[#D4D4D8]' },
    { value: '#10b981', label: 'Emerald', cls: 'bg-emerald-500 border-emerald-600' },
    { value: '#0ea5e9', label: 'Sky', cls: 'bg-sky-500 border-sky-600' },
    { value: '#f59e0b', label: 'Amber', cls: 'bg-amber-500 border-amber-600' },
    { value: '#6366f1', label: 'Indigo', cls: 'bg-indigo-500 border-indigo-600' },
    { value: '#8b5cf6', label: 'Violet', cls: 'bg-violet-500 border-violet-600' },
    { value: '#64748b', label: 'Slate', cls: 'bg-slate-500 border-slate-600' },
];

const MAX_HISTORY = 40;

function clamp(val, min, max) {
    return Math.min(Math.max(val, min), max);
}

function parseInitialViewBox(currentPlan) {
    const fallbackW = currentPlan?.image_width || 1000;
    const fallbackH = currentPlan?.image_height || 600;
    if (currentPlan?.viewbox) {
        const parts = String(currentPlan.viewbox).trim().split(/[\s,]+/).map(Number);
        if (parts.length === 4 && parts.every((n) => Number.isFinite(n)) && parts[2] > 0 && parts[3] > 0) {
            return { x: parts[0], y: parts[1], w: parts[2], h: parts[3] };
        }
    }
    return { x: 0, y: 0, w: fallbackW, h: fallbackH };
}

function cloneUnits(list) {
    return list.map((u) => ({
        ...u,
        polygon_points: Array.isArray(u.polygon_points)
            ? u.polygon_points.map((p) => [p[0], p[1]])
            : null,
    }));
}

function constrainAngle(origin, pt) {
    const dx = pt[0] - origin[0];
    const dy = pt[1] - origin[1];
    const dist = Math.hypot(dx, dy);
    if (dist < 1) return pt;
    const angle = Math.atan2(dy, dx);
    const snappedAngle = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
    return [
        origin[0] + Math.cos(snappedAngle) * dist,
        origin[1] + Math.sin(snappedAngle) * dist,
    ];
}

export default function Editor({
    branches = [],
    activeBranchId,
    canPickBranch = false,
    floorPlans = [],
    activeFloor = '',
    currentPlan = null,
    units = [],
}) {
    const baseVb = useMemo(() => parseInitialViewBox(currentPlan), [currentPlan]);
    const width = baseVb.w;
    const height = baseVb.h;

    // State editor & history Undo/Redo atomik (aman untuk React StrictMode)
    const [editorTool, setEditorTool] = useState('select'); // 'select' | 'rect' | 'draw'
    const [historyState, setHistoryState] = useState(() => ({
        present: cloneUnits(units),
        past: [],
        future: [],
    }));
    const unitList = historyState.present;
    const [isDirty, setIsDirty] = useState(false);

    const [selectedUnitId, setSelectedUnitId] = useState(null);
    const [targetUnitId, setTargetUnitId] = useState(null);
    const [hoveredUnitId, setHoveredUnitId] = useState(null);

    // State menggambar (poligon bebas & kotak)
    const [draftPoints, setDraftPoints] = useState([]);
    const [rectAnchor, setRectAnchor] = useState(null);
    const [cursorPt, setCursorPt] = useState(null);
    const [shiftHeld, setShiftHeld] = useState(false);
    const [spaceHeld, setSpaceHeld] = useState(false);

    // Preferensi kanvas CAD
    const [vb, setVb] = useState(baseVb);
    const [snapGrid, setSnapGrid] = useState(true);
    const [bgOpacity, setBgOpacity] = useState(0.85);
    const [isFullscreen, setIsFullscreen] = useState(false);

    // Filter daftar unit panel kanan
    const [unitSearch, setUnitSearch] = useState('');
    const [unitFilter, setUnitFilter] = useState('all'); // 'all' | 'unmapped' | 'mapped'

    // Modal & feedback inline (0 window.alert / window.prompt)
    const [saving, setSaving] = useState(false);
    const [notice, setNotice] = useState(null); // { tone: 'success'|'info'|'error', text: string }
    const [showUploadModal, setShowUploadModal] = useState(false);
    const [uploadError, setUploadError] = useState('');
    const [showCadModal, setShowCadModal] = useState(false);
    const [confirmDeleteUnitId, setConfirmDeleteUnitId] = useState(null);
    const [pendingPolygon, setPendingPolygon] = useState(null);
    const [assignSearch, setAssignSearch] = useState('');
    const [pendingNavUrl, setPendingNavUrl] = useState(null);

    const svgRef = useRef(null);
    const workbenchRef = useRef(null);
    const dragRef = useRef(null); // { type: 'pan'|'vertex'|'polygon'|'rect', ... }

    const { data: uploadData, setData: setUploadData, post: postUpload, processing: uploading, errors: uploadErrors, clearErrors: clearUploadErrors } = useForm({
        floor_plan_id: currentPlan?.id || '',
        image: null,
    });

    // Sinkronkan seluruh state lokal ketika berpindah lantai / cabang lewat Inertia
    useEffect(() => {
        setHistoryState({
            present: cloneUnits(units),
            past: [],
            future: [],
        });
        setIsDirty(false);
        setSelectedUnitId(null);
        setTargetUnitId(null);
        setHoveredUnitId(null);
        setDraftPoints([]);
        setRectAnchor(null);
        setPendingPolygon(null);
        setVb(parseInitialViewBox(currentPlan));
        setNotice(null);
        setUploadData('floor_plan_id', currentPlan?.id || '');
    }, [activeBranchId, activeFloor, currentPlan?.id, units]);

    // Peringatkan tab browser saat keluar dengan perubahan belum disimpan
    useEffect(() => {
        if (!isDirty) return undefined;
        const onBeforeUnload = (e) => {
            e.preventDefault();
            e.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [isDirty]);

    // Sinkron state Fullscreen
    useEffect(() => {
        const onFs = () => setIsFullscreen(Boolean(document.fullscreenElement));
        document.addEventListener('fullscreenchange', onFs);
        return () => document.removeEventListener('fullscreenchange', onFs);
    }, []);

    // Helper mutasi dengan snapshot Undo/Redo atomik
    const commitUnits = useCallback((updater) => {
        setHistoryState((s) => {
            const next = typeof updater === 'function' ? updater(s.present) : updater;
            return {
                present: next,
                past: [...s.past.slice(-(MAX_HISTORY - 1)), cloneUnits(s.present)],
                future: [],
            };
        });
        setIsDirty(true);
    }, []);

    const setLiveUnits = useCallback((updater) => {
        setHistoryState((s) => ({
            ...s,
            present: typeof updater === 'function' ? updater(s.present) : updater,
        }));
    }, []);

    const pushDragSnapshot = useCallback((snapshot) => {
        setHistoryState((s) => ({
            ...s,
            past: [...s.past.slice(-(MAX_HISTORY - 1)), snapshot],
            future: [],
        }));
        setIsDirty(true);
    }, []);

    const handleUndo = useCallback(() => {
        setHistoryState((s) => {
            if (s.past.length === 0) return s;
            const previous = s.past[s.past.length - 1];
            return {
                present: previous,
                past: s.past.slice(0, -1),
                future: [cloneUnits(s.present), ...s.future.slice(0, MAX_HISTORY - 1)],
            };
        });
        setIsDirty(true);
    }, []);

    const handleRedo = useCallback(() => {
        setHistoryState((s) => {
            if (s.future.length === 0) return s;
            const next = s.future[0];
            return {
                present: next,
                past: [...s.past.slice(-(MAX_HISTORY - 1)), cloneUnits(s.present)],
                future: s.future.slice(1),
            };
        });
        setIsDirty(true);
    }, []);

    const activeBranch = useMemo(
        () => branches.find((b) => Number(b.id) === Number(activeBranchId)) || null,
        [branches, activeBranchId]
    );

    const sortedFloorPlans = useMemo(
        () => [...floorPlans].sort((a, b) => (a.floor_order ?? 0) - (b.floor_order ?? 0)),
        [floorPlans]
    );

    const mappedCount = useMemo(
        () => unitList.filter((u) => Array.isArray(u.polygon_points) && u.polygon_points.length >= 3).length,
        [unitList]
    );
    const mappedPct = unitList.length > 0 ? Math.round((mappedCount / unitList.length) * 100) : 0;

    const selectedUnit = useMemo(
        () => unitList.find((u) => u.id === selectedUnitId) || null,
        [unitList, selectedUnitId]
    );

    const targetUnit = useMemo(
        () => unitList.find((u) => u.id === targetUnitId) || null,
        [unitList, targetUnitId]
    );

    const visibleUnits = useMemo(() => {
        const q = unitSearch.trim().toLowerCase();
        return unitList.filter((u) => {
            const hasPoly = Array.isArray(u.polygon_points) && u.polygon_points.length >= 3;
            if (unitFilter === 'mapped' && !hasPoly) return false;
            if (unitFilter === 'unmapped' && hasPoly) return false;
            if (!q) return true;
            return (
                u.unit_code?.toLowerCase().includes(q)
                || u.tenant_name?.toLowerCase().includes(q)
            );
        });
    }, [unitList, unitSearch, unitFilter]);

    const zoomPct = Math.round((width / vb.w) * 100);
    const invScale = vb.w / width; // menjaga ukuran titik sudut & stroke tetap konstan di layar saat zoom

    // Konversi koordinat mouse ke koordinat viewBox SVG
    const getRawSvgCoords = useCallback((clientX, clientY) => {
        const svg = svgRef.current;
        if (!svg) return [0, 0];
        const ctm = svg.getScreenCTM();
        if (!ctm) return [0, 0];
        const pt = svg.createSVGPoint();
        pt.x = clientX;
        pt.y = clientY;
        const p = pt.matrixTransform(ctm.inverse());
        return [p.x, p.y];
    }, []);

    const formatSnappedPoint = useCallback((rawPt, prevPt = null, useShift = false) => {
        let [x, y] = rawPt;
        if (useShift && prevPt) {
            [x, y] = constrainAngle(prevPt, [x, y]);
        }
        if (snapGrid) {
            const step = zoomPct >= 200 ? 5 : 10;
            x = Math.round(x / step) * step;
            y = Math.round(y / step) * step;
        } else {
            x = Math.round(x * 10) / 10;
            y = Math.round(y * 10) / 10;
        }
        return [
            clamp(x, baseVb.x, baseVb.x + width),
            clamp(y, baseVb.y, baseVb.y + height),
        ];
    }, [snapGrid, zoomPct, baseVb.x, baseVb.y, width, height]);

    // Assign poligon ke unit tertentu (langsung tanpa window.prompt)
    const assignPolygonToUnit = useCallback((unitId, points, autoAdvance = false) => {
        const assignedUnit = unitList.find((u) => u.id === unitId);
        if (!assignedUnit) return;

        commitUnits((prev) =>
            prev.map((u) =>
                u.id === unitId ? { ...u, polygon_points: points, has_polygon: true } : u
            )
        );
        setSelectedUnitId(unitId);
        setDraftPoints([]);
        setRectAnchor(null);
        setPendingPolygon(null);
        setAssignSearch('');

        if (autoAdvance) {
            const nextUnmapped = unitList.find(
                (u) => u.id !== unitId && (!Array.isArray(u.polygon_points) || u.polygon_points.length < 3)
            );
            setTargetUnitId(nextUnmapped ? nextUnmapped.id : null);
            if (!nextUnmapped) setEditorTool('select');
            setNotice({
                tone: 'success',
                text: nextUnmapped
                    ? `Poligon ${assignedUnit.unit_code} diterapkan. Target otomatis lanjut ke ${nextUnmapped.unit_code}.`
                    : `Poligon ${assignedUnit.unit_code} diterapkan. Seluruh unit di lantai ini telah terpetakan.`,
            });
        } else {
            setTargetUnitId(null);
            setEditorTool('select');
            setNotice({
                tone: 'success',
                text: `Poligon diterapkan ke unit ${assignedUnit.unit_code}. Jangan lupa klik Simpan Perubahan.`,
            });
        }
    }, [unitList, commitUnits]);

    const finalizeShape = useCallback((points) => {
        if (!Array.isArray(points) || points.length < 3) {
            setNotice({ tone: 'error', text: 'Poligon membutuhkan minimal 3 titik sudut.' });
            return;
        }

        if (targetUnitId) {
            const target = unitList.find((u) => u.id === targetUnitId);
            const wasUnmapped = target && (!Array.isArray(target.polygon_points) || target.polygon_points.length < 3);
            assignPolygonToUnit(targetUnitId, points, Boolean(wasUnmapped));
            return;
        }

        // Jika tidak ada unit target terpilih, buka modal pemilihan unit yang rapi
        setPendingPolygon(points);
        setAssignSearch('');
        setDraftPoints([]);
        setRectAnchor(null);
    }, [targetUnitId, unitList, assignPolygonToUnit]);

    // Simpan ke database
    const handleSaveToDatabase = useCallback(() => {
        if (saving || unitList.length === 0) return;
        setSaving(true);
        setNotice(null);

        const payload = {
            units: unitList.map((u) => ({
                id: u.id,
                polygon_points: u.polygon_points,
                custom_color: u.custom_color || null,
            })),
        };

        router.post('/floor-plans/polygons', payload, {
            preserveScroll: true,
            onSuccess: () => {
                setSaving(false);
                setIsDirty(false);
                setHistoryState((s) => ({ present: s.present, past: [], future: [] }));
                setNotice({ tone: 'success', text: 'Seluruh koordinat poligon berhasil disimpan ke database.' });
            },
            onError: () => {
                setSaving(false);
                setNotice({ tone: 'error', text: 'Gagal menyimpan poligon. Periksa koneksi atau hak akses Anda.' });
            },
        });
    }, [saving, unitList]);

    // Shortcut keyboard studio CAD
    useEffect(() => {
        const isTyping = (el) =>
            el instanceof HTMLElement
            && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);

        const onKeyDown = (e) => {
            if (e.key === 'Shift') setShiftHeld(true);
            if (e.code === 'Space' && !isTyping(e.target)) {
                e.preventDefault();
                setSpaceHeld(true);
                return;
            }

            if (isTyping(e.target)) return;

            const mod = e.ctrlKey || e.metaKey;
            const k = e.key.toLowerCase();

            if (mod && k === 's') {
                e.preventDefault();
                handleSaveToDatabase();
                return;
            }
            if (mod && k === 'z' && !e.shiftKey) {
                e.preventDefault();
                handleUndo();
                return;
            }
            if ((mod && k === 'z' && e.shiftKey) || (mod && k === 'y')) {
                e.preventDefault();
                handleRedo();
                return;
            }

            if (e.key === 'Escape') {
                if (draftPoints.length > 0 || rectAnchor) {
                    setDraftPoints([]);
                    setRectAnchor(null);
                    return;
                }
                if (editorTool !== 'select') {
                    setEditorTool('select');
                    setTargetUnitId(null);
                    return;
                }
                setSelectedUnitId(null);
                return;
            }

            if (e.key === 'Enter' && editorTool === 'draw' && draftPoints.length >= 3) {
                e.preventDefault();
                finalizeShape(draftPoints);
                return;
            }

            if (e.key === 'Backspace' && editorTool === 'draw' && draftPoints.length > 0) {
                e.preventDefault();
                setDraftPoints((prev) => prev.slice(0, -1));
                return;
            }

            if ((e.key === 'Delete' || e.key === 'Backspace') && editorTool === 'select' && selectedUnit?.has_polygon) {
                e.preventDefault();
                setConfirmDeleteUnitId(selectedUnit.id);
                return;
            }

            // Nudge poligon terpilih dengan tombol panah
            if (
                editorTool === 'select'
                && selectedUnit?.polygon_points?.length >= 3
                && ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)
            ) {
                e.preventDefault();
                const step = e.shiftKey ? 10 : 1;
                const dx = e.key === 'ArrowRight' ? step : e.key === 'ArrowLeft' ? -step : 0;
                const dy = e.key === 'ArrowDown' ? step : e.key === 'ArrowUp' ? -step : 0;
                commitUnits((prev) =>
                    prev.map((u) =>
                        u.id === selectedUnit.id
                            ? {
                                ...u,
                                polygon_points: u.polygon_points.map(([px, py]) => [
                                    clamp(Math.round((px + dx) * 10) / 10, baseVb.x, baseVb.x + width),
                                    clamp(Math.round((py + dy) * 10) / 10, baseVb.y, baseVb.y + height),
                                ]),
                            }
                            : u
                    )
                );
                return;
            }

            if (!mod && !e.altKey) {
                if (k === 'v') {
                    setEditorTool('select');
                    setDraftPoints([]);
                    setRectAnchor(null);
                } else if (k === 'r') {
                    setEditorTool('rect');
                    setDraftPoints([]);
                } else if (k === 'p') {
                    setEditorTool('draw');
                    setRectAnchor(null);
                } else if (k === 'g') {
                    setSnapGrid((prev) => !prev);
                }
            }
        };

        const onKeyUp = (e) => {
            if (e.key === 'Shift') setShiftHeld(false);
            if (e.code === 'Space') setSpaceHeld(false);
        };

        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('keyup', onKeyUp);
        return () => {
            window.removeEventListener('keydown', onKeyDown);
            window.removeEventListener('keyup', onKeyUp);
        };
    }, [
        editorTool,
        draftPoints,
        rectAnchor,
        selectedUnit,
        handleUndo,
        handleRedo,
        handleSaveToDatabase,
        finalizeShape,
        commitUnits,
        baseVb.x,
        baseVb.y,
        width,
        height,
    ]);

    // Kontrol Zoom & Pan (native SVG viewBox + non-passive wheel listener)
    const zoomBy = useCallback((factor, anchorPt = null) => {
        setVb((prev) => {
            const nextW = clamp(prev.w * factor, width / 6, width * 2.2);
            const nextH = (nextW / width) * height;
            const ax = anchorPt ? anchorPt[0] : prev.x + prev.w / 2;
            const ay = anchorPt ? anchorPt[1] : prev.y + prev.h / 2;
            const rx = (ax - prev.x) / prev.w;
            const ry = (ay - prev.y) / prev.h;
            return {
                x: ax - rx * nextW,
                y: ay - ry * nextH,
                w: nextW,
                h: nextH,
            };
        });
    }, [width, height]);

    const resetZoom = () => setVb(baseVb);

    const focusUnitOnCanvas = (unit) => {
        if (!Array.isArray(unit?.polygon_points) || unit.polygon_points.length < 3) return;
        const bbox = calculateBoundingBox(unit.polygon_points);
        const [cx, cy] = calculateCentroid(unit.polygon_points);
        const pad = Math.max(bbox.width, bbox.height, 120) * 1.1;
        const nextW = clamp(Math.max(bbox.width + pad * 2, width * 0.3), width / 5, width);
        const nextH = (nextW / width) * height;
        setVb({
            x: cx - nextW / 2,
            y: cy - nextH / 2,
            w: nextW,
            h: nextH,
        });
    };

    // Pasang wheel listener non-passive agar scroll mouse langsung zoom kanvas tanpa menggulir halaman
    useEffect(() => {
        const svg = svgRef.current;
        if (!svg) return undefined;
        const onNativeWheel = (e) => {
            e.preventDefault();
            const pt = getRawSvgCoords(e.clientX, e.clientY);
            zoomBy(e.deltaY > 0 ? 1.14 : 1 / 1.14, pt);
        };
        svg.addEventListener('wheel', onNativeWheel, { passive: false });
        return () => svg.removeEventListener('wheel', onNativeWheel);
    }, [getRawSvgCoords, zoomBy]);

    // Pointer handlers pada kanvas SVG
    const handleSvgPointerDown = (e) => {
        // Middle click atau Space+drag = pan kanvas
        if (e.button === 1 || spaceHeld) {
            e.preventDefault();
            dragRef.current = {
                type: 'pan',
                startClientX: e.clientX,
                startClientY: e.clientY,
                startVb: { ...vb },
            };
            e.currentTarget.setPointerCapture?.(e.pointerId);
            return;
        }

        if (e.button !== 0) return;

        const raw = getRawSvgCoords(e.clientX, e.clientY);

        if (editorTool === 'select') {
            // Drag area kosong untuk menggeser kanvas
            dragRef.current = {
                type: 'pan',
                startClientX: e.clientX,
                startClientY: e.clientY,
                startVb: { ...vb },
                moved: false,
            };
            e.currentTarget.setPointerCapture?.(e.pointerId);
            return;
        }

        if (editorTool === 'rect') {
            const pt = formatSnappedPoint(raw);
            setRectAnchor(pt);
            setCursorPt(pt);
            dragRef.current = { type: 'rect', anchor: pt };
            e.currentTarget.setPointerCapture?.(e.pointerId);
            return;
        }

        if (editorTool === 'draw') {
            const prevPt = draftPoints.length > 0 ? draftPoints[draftPoints.length - 1] : null;
            const pt = formatSnappedPoint(raw, prevPt, e.shiftKey || shiftHeld);

            if (draftPoints.length >= 3) {
                const [x0, y0] = draftPoints[0];
                const dist = Math.hypot(raw[0] - x0, raw[1] - y0);
                if (dist <= 16 * invScale) {
                    finalizeShape(draftPoints);
                    return;
                }
            }

            setDraftPoints((prev) => [...prev, pt]);
        }
    };

    const handleSvgPointerMove = (e) => {
        const raw = getRawSvgCoords(e.clientX, e.clientY);
        const drag = dragRef.current;

        if (!drag) {
            const prevPt = editorTool === 'draw' && draftPoints.length > 0
                ? draftPoints[draftPoints.length - 1]
                : rectAnchor;
            setCursorPt(formatSnappedPoint(raw, prevPt, e.shiftKey || shiftHeld));
            return;
        }

        if (drag.type === 'pan') {
            const svg = svgRef.current;
            if (!svg) return;
            const rect = svg.getBoundingClientRect();
            const dxPx = e.clientX - drag.startClientX;
            const dyPx = e.clientY - drag.startClientY;
            if (Math.hypot(dxPx, dyPx) > 3) drag.moved = true;
            const dxSvg = dxPx * (drag.startVb.w / Math.max(rect.width, 1));
            const dySvg = dyPx * (drag.startVb.h / Math.max(rect.height, 1));
            setVb({
                ...drag.startVb,
                x: drag.startVb.x - dxSvg,
                y: drag.startVb.y - dySvg,
            });
            return;
        }

        if (drag.type === 'rect') {
            const pt = formatSnappedPoint(raw, drag.anchor, e.shiftKey || shiftHeld);
            setCursorPt(pt);
            return;
        }

        if (drag.type === 'vertex') {
            const snapped = formatSnappedPoint(raw);
            setCursorPt(snapped);
            drag.changed = true;
            setLiveUnits((prev) =>
                prev.map((u) => {
                    if (u.id !== drag.unitId || !Array.isArray(u.polygon_points)) return u;
                    const nextPts = u.polygon_points.map((p, idx) => (idx === drag.vertexIndex ? snapped : p));
                    return { ...u, polygon_points: nextPts };
                })
            );
            return;
        }

        if (drag.type === 'polygon') {
            let dx = raw[0] - drag.startRaw[0];
            let dy = raw[1] - drag.startRaw[1];
            if (snapGrid) {
                const step = zoomPct >= 200 ? 5 : 10;
                dx = Math.round(dx / step) * step;
                dy = Math.round(dy / step) * step;
            }
            if (Math.abs(dx) > 0.2 || Math.abs(dy) > 0.2) drag.changed = true;

            setLiveUnits((prev) =>
                prev.map((u) => {
                    if (u.id !== drag.unitId) return u;
                    return {
                        ...u,
                        polygon_points: drag.originPoints.map(([ox, oy]) => [
                            clamp(Math.round((ox + dx) * 10) / 10, baseVb.x, baseVb.x + width),
                            clamp(Math.round((oy + dy) * 10) / 10, baseVb.y, baseVb.y + height),
                        ]),
                    };
                })
            );
        }
    };

    const handleSvgPointerUp = (e) => {
        const drag = dragRef.current;
        if (!drag) return;
        dragRef.current = null;
        e.currentTarget.releasePointerCapture?.(e.pointerId);

        if (drag.type === 'pan' && !drag.moved && editorTool === 'select') {
            setSelectedUnitId(null);
            return;
        }

        if (drag.type === 'rect') {
            const raw = getRawSvgCoords(e.clientX, e.clientY);
            const endPt = formatSnappedPoint(raw, drag.anchor, e.shiftKey || shiftHeld);
            const [x1, y1] = drag.anchor;
            const [x2, y2] = endPt;
            const minX = Math.min(x1, x2);
            const maxX = Math.max(x1, x2);
            const minY = Math.min(y1, y2);
            const maxY = Math.max(y1, y2);

            if (maxX - minX >= 8 && maxY - minY >= 8) {
                finalizeShape([
                    [minX, minY],
                    [maxX, minY],
                    [maxX, maxY],
                    [minX, maxY],
                ]);
            } else {
                setRectAnchor(null);
            }
            return;
        }

        if ((drag.type === 'vertex' || drag.type === 'polygon') && drag.changed && drag.snapshot) {
            pushDragSnapshot(drag.snapshot);
        }
    };

    const handleStartVertexDrag = (e, unitId, vertexIndex) => {
        if (editorTool !== 'select' || spaceHeld) return;
        e.stopPropagation();
        dragRef.current = {
            type: 'vertex',
            unitId,
            vertexIndex,
            snapshot: cloneUnits(unitList),
            changed: false,
        };
        svgRef.current?.setPointerCapture?.(e.pointerId);
    };

    const handleStartPolygonDrag = (e, unit) => {
        if (editorTool !== 'select' || spaceHeld) return;
        e.stopPropagation();
        setSelectedUnitId(unit.id);
        if (!Array.isArray(unit.polygon_points) || unit.polygon_points.length < 3) return;
        const raw = getRawSvgCoords(e.clientX, e.clientY);
        dragRef.current = {
            type: 'polygon',
            unitId: unit.id,
            startRaw: raw,
            originPoints: unit.polygon_points.map((p) => [p[0], p[1]]),
            snapshot: cloneUnits(unitList),
            changed: false,
        };
        svgRef.current?.setPointerCapture?.(e.pointerId);
    };

    const handleInsertVertex = (e, unitId, edgeIndex, midpoint) => {
        e.stopPropagation();
        commitUnits((prev) =>
            prev.map((u) => {
                if (u.id !== unitId || !Array.isArray(u.polygon_points)) return u;
                const pts = [...u.polygon_points];
                pts.splice(edgeIndex + 1, 0, midpoint);
                return { ...u, polygon_points: pts };
            })
        );
    };

    const handleRemoveVertex = (e, unitId, vertexIndex) => {
        e.stopPropagation();
        const target = unitList.find((u) => u.id === unitId);
        if (!target || !Array.isArray(target.polygon_points) || target.polygon_points.length <= 3) {
            setNotice({ tone: 'info', text: 'Poligon membutuhkan minimal 3 titik sudut.' });
            return;
        }
        commitUnits((prev) =>
            prev.map((u) => {
                if (u.id !== unitId) return u;
                return {
                    ...u,
                    polygon_points: u.polygon_points.filter((_, idx) => idx !== vertexIndex),
                };
            })
        );
    };

    const confirmDeletePolygon = () => {
        if (!confirmDeleteUnitId) return;
        const deleted = unitList.find((u) => u.id === confirmDeleteUnitId);
        commitUnits((prev) =>
            prev.map((u) =>
                u.id === confirmDeleteUnitId ? { ...u, polygon_points: null, has_polygon: false } : u
            )
        );
        setConfirmDeleteUnitId(null);
        setNotice({
            tone: 'info',
            text: `Poligon unit ${deleted?.unit_code || ''} dihapus. Klik Simpan Perubahan untuk menerapkan.`,
        });
    };

    const handleUpdateCustomColor = (unitId, color) => {
        commitUnits((prev) =>
            prev.map((u) => (u.id === unitId ? { ...u, custom_color: color } : u))
        );
    };

    const startDrawingForUnit = (unit, tool = 'rect') => {
        setTargetUnitId(unit.id);
        setSelectedUnitId(unit.id);
        setDraftPoints([]);
        setRectAnchor(null);
        setEditorTool(tool);
        setNotice({
            tone: 'info',
            text: tool === 'rect'
                ? `Seret kotak di kanvas untuk memetakan unit ${unit.unit_code}.`
                : `Klik titik sudut di kanvas untuk memetakan unit ${unit.unit_code}.`,
        });
    };

    const handleSafeNavigate = (url) => {
        if (isDirty) {
            setPendingNavUrl(url);
            return;
        }
        router.visit(url);
    };

    const handleUploadSubmit = (e) => {
        e.preventDefault();
        setUploadError('');
        if (!uploadData.image || !currentPlan?.id) {
            setUploadError('Silakan pilih file gambar denah terlebih dahulu.');
            return;
        }
        postUpload('/floor-plans/upload', {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                setShowUploadModal(false);
                setUploadData('image', null);
            },
            onError: (err) => {
                setUploadError(Object.values(err).flat().join(' ') || 'Gagal mengunggah denah.');
            },
        });
    };

    const handleApplyCadMatches = (matchedItems) => {
        const matchMap = new Map(matchedItems.map((m) => [m.unit_id, m.polygon_points]));
        commitUnits((prev) =>
            prev.map((u) =>
                matchMap.has(u.id)
                    ? { ...u, polygon_points: matchMap.get(u.id), has_polygon: true }
                    : u
            )
        );
        setNotice({
            tone: 'success',
            text: `${matchedItems.length} poligon unit dari CAD berhasil diterapkan. Klik Simpan Perubahan untuk menyimpan ke database.`,
        });
    };

    const toggleFullscreen = () => {
        if (!workbenchRef.current) return;
        if (document.fullscreenElement) document.exitFullscreen?.();
        else workbenchRef.current.requestFullscreen?.();
    };

    // Preview kotak saat sedang drag dengan tool 'rect'
    const rectPreview = useMemo(() => {
        if (editorTool !== 'rect' || !rectAnchor || !cursorPt) return null;
        const x = Math.min(rectAnchor[0], cursorPt[0]);
        const y = Math.min(rectAnchor[1], cursorPt[1]);
        const w = Math.abs(cursorPt[0] - rectAnchor[0]);
        const h = Math.abs(cursorPt[1] - rectAnchor[1]);
        return { x, y, w, h };
    }, [editorTool, rectAnchor, cursorPt]);

    // Apakah kursor berada dalam radius tutup poligon?
    const isNearCloseVertex = useMemo(() => {
        if (editorTool !== 'draw' || draftPoints.length < 3 || !cursorPt) return false;
        const [x0, y0] = draftPoints[0];
        return Math.hypot(cursorPt[0] - x0, cursorPt[1] - y0) <= 16 * invScale;
    }, [editorTool, draftPoints, cursorPt, invScale]);

    const assignCandidates = useMemo(() => {
        const q = assignSearch.trim().toLowerCase();
        return [...unitList]
            .filter((u) => !q || u.unit_code?.toLowerCase().includes(q) || u.tenant_name?.toLowerCase().includes(q))
            .sort((a, b) => {
                const aUn = !a.has_polygon ? 0 : 1;
                const bUn = !b.has_polygon ? 0 : 1;
                if (aUn !== bUn) return aUn - bUn;
                return String(a.unit_code || '').localeCompare(String(b.unit_code || ''), undefined, { numeric: true });
            });
    }, [unitList, assignSearch]);

    const secondaryBtn =
        'inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 text-xs font-semibold text-slate-700 shadow-[0_1px_2px_rgba(15,23,42,0.04)] hover:border-[#A1A1AA] hover:text-[#1B365D] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D]';

    const toolBtn = (active) =>
        `inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D] ${
            active
                ? 'bg-white text-[#1B365D] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                : 'text-slate-600 hover:text-slate-900'
        }`;

    const cursorClass = spaceHeld
        ? 'cursor-grab active:cursor-grabbing'
        : editorTool === 'draw' || editorTool === 'rect'
            ? 'cursor-crosshair'
            : 'cursor-default';

    return (
        <>
            <Head title={`Editor Poligon · ${currentPlan?.name || activeFloor}`} />

            <div className="px-4 sm:px-6 lg:px-8 py-4 sm:py-5 flex-1 max-w-[1600px] w-full mx-auto flex flex-col">
                <PageHeader
                    eyebrow="Aset & Ruang · Denah Lantai"
                    title={`Editor Poligon · ${currentPlan?.name || `Lantai ${activeFloor}`}`}
                    description={`${activeBranch ? `${activeBranch.name} · ` : ''}${mappedCount} dari ${unitList.length} unit terpetakan (${mappedPct}%)`}
                    meta={
                        isDirty ? (
                            <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                                Ada perubahan koordinat yang belum disimpan
                            </span>
                        ) : null
                    }
                    actions={
                        <>
                            {canPickBranch && branches.length > 1 && (
                                <select
                                    value={activeBranchId}
                                    onChange={(e) => handleSafeNavigate(`/floor-plans/editor?branch_id=${e.target.value}`)}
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

                            <button
                                type="button"
                                onClick={() => {
                                    clearUploadErrors();
                                    setUploadError('');
                                    setUploadData({ floor_plan_id: currentPlan?.id || '', image: null });
                                    setShowUploadModal(true);
                                }}
                                disabled={!currentPlan}
                                className={`${secondaryBtn} disabled:opacity-45 disabled:cursor-not-allowed`}
                            >
                                <IconUpload className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                                <span>Upload Denah</span>
                            </button>

                            <button
                                type="button"
                                onClick={() => setShowCadModal(true)}
                                disabled={!currentPlan}
                                className={`${secondaryBtn} disabled:opacity-45 disabled:cursor-not-allowed`}
                            >
                                <IconLayers className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                                <span>Import CAD</span>
                            </button>

                            <Button
                                type="button"
                                loading={saving}
                                disabled={saving || unitList.length === 0}
                                onClick={handleSaveToDatabase}
                                className="min-h-[38px] text-xs font-semibold"
                            >
                                <IconCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{saving ? 'Menyimpan…' : isDirty ? 'Simpan Perubahan' : 'Simpan Denah'}</span>
                            </Button>
                        </>
                    }
                />

                {/* Inline Notice Banner (pengganti seluruh window.alert) */}
                {notice && (
                    <div
                        role={notice.tone === 'error' ? 'alert' : 'status'}
                        className={`mb-3 flex items-center justify-between gap-3 rounded-lg border px-3.5 py-2 text-xs font-medium ${
                            notice.tone === 'error'
                                ? 'border-red-200 bg-red-50 text-red-700'
                                : notice.tone === 'success'
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                    : 'border-[#D4D4D8] bg-[#FAFAFA] text-[#1B365D]'
                        }`}
                    >
                        <span>{notice.text}</span>
                        <button
                            type="button"
                            onClick={() => setNotice(null)}
                            aria-label="Tutup pesan"
                            className="p-1 rounded hover:bg-black/5 transition-colors"
                        >
                            <IconX className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                    </div>
                )}

                {/* Unified Spatial Editor Workbench Card */}
                <div
                    ref={workbenchRef}
                    className={`rounded-lg surface-card overflow-hidden flex flex-col ${
                        isFullscreen ? 'bg-white h-screen rounded-none border-0' : ''
                    }`}
                >
                    {/* Baris 1: Tab Lantai Dinamis (Basement → Lantai Teratas) + Progress Pemetaan */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECECEF] bg-white px-3">
                        <div
                            role="navigation"
                            aria-label="Pilih lantai editor"
                            className="flex items-center gap-x-0.5 overflow-x-auto no-scrollbar"
                        >
                            {sortedFloorPlans.map((fp) => {
                                const isActive = activeFloor === fp.floor;
                                const basement = isBasementFloor(fp);
                                const href = `/floor-plans/editor/${encodeURIComponent(fp.floor)}${activeBranchId ? `?branch_id=${activeBranchId}` : ''}`;

                                return (
                                    <button
                                        key={fp.id}
                                        type="button"
                                        onClick={() => {
                                            if (!isActive) handleSafeNavigate(href);
                                        }}
                                        aria-current={isActive ? 'page' : undefined}
                                        className={`relative -mb-px shrink-0 inline-flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-[12.5px] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${
                                            isActive
                                                ? 'border-[#1B365D] font-semibold text-[#1B365D]'
                                                : 'border-transparent font-medium text-slate-500 hover:text-slate-900'
                                        }`}
                                    >
                                        <span className={`font-mono text-[11px] font-bold px-1.5 py-0.5 rounded ${
                                            isActive
                                                ? 'bg-[#1B365D] text-white'
                                                : basement
                                                    ? 'border border-[#E4E4E7] bg-white text-slate-700'
                                                    : 'border border-[#E4E4E7] bg-white text-slate-700'
                                        }`}>
                                            {fp.floor}
                                        </span>
                                        <span className="hidden sm:inline">{fp.name}</span>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="hidden md:flex items-center gap-2.5 pr-1 py-2 text-xs shrink-0">
                            <span className="text-[11px] font-medium text-slate-500">Terpetakan</span>
                            <span className="h-1.5 w-20 overflow-hidden rounded-full bg-[#ECECEF]" aria-hidden="true">
                                <span
                                    className="block h-full rounded-full bg-[#1B365D] transition-all duration-300"
                                    style={{ width: `${mappedPct}%` }}
                                />
                            </span>
                            <span className="font-mono text-xs font-semibold tabular-nums text-slate-900">
                                {mappedCount}/{unitList.length}
                            </span>
                        </div>
                    </div>

                    {/* Baris 2: CAD Studio Command Toolbar */}
                    <div className="border-b border-[#ECECEF] bg-white px-3.5 py-2 flex flex-wrap items-center justify-between gap-2">
                        {/* Kiri: Pemilih Alat (Pilih / Kotak / Poligon) */}
                        <div className="flex items-center gap-2 flex-wrap">
                            <div role="group" aria-label="Alat gambar denah" className="inline-flex p-0.5 rounded-lg segmented-sapphire">
                                <button
                                    type="button"
                                    aria-pressed={editorTool === 'select'}
                                    onClick={() => {
                                        setEditorTool('select');
                                        setDraftPoints([]);
                                        setRectAnchor(null);
                                        setTargetUnitId(null);
                                    }}
                                    title="Pilih & ubah titik sudut (V)"
                                    className={toolBtn(editorTool === 'select')}
                                >
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 3.75l6.75 16.5 2.4-6.1 6.1-2.4L4.5 3.75z" />
                                    </svg>
                                    <span>Pilih &amp; Edit</span>
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={editorTool === 'rect'}
                                    onClick={() => {
                                        setEditorTool('rect');
                                        setDraftPoints([]);
                                    }}
                                    title="Gambar kotak cepat (R)"
                                    className={toolBtn(editorTool === 'rect')}
                                >
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                                        <rect x="4" y="5" width="16" height="14" rx="1.5" />
                                    </svg>
                                    <span>Kotak</span>
                                </button>
                                <button
                                    type="button"
                                    aria-pressed={editorTool === 'draw'}
                                    onClick={() => {
                                        setEditorTool('draw');
                                        setRectAnchor(null);
                                    }}
                                    title="Gambar poligon bebas (P)"
                                    className={toolBtn(editorTool === 'draw')}
                                >
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.9} aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 17L9 6l8 3 2 9-14-1z" />
                                    </svg>
                                    <span>Poligon</span>
                                </button>
                            </div>

                            {/* Undo / Redo */}
                            <div className="inline-flex items-center rounded-lg border border-[#E4E4E7] bg-white p-0.5">
                                <button
                                    type="button"
                                    disabled={historyState.past.length === 0}
                                    onClick={handleUndo}
                                    title="Urungkan (Ctrl+Z)"
                                    aria-label="Urungkan"
                                    className="h-7 w-7 flex items-center justify-center rounded-md text-slate-600 hover:bg-[#FAFAFA] hover:text-[#1B365D] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                                >
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 15L3 9m0 0l6-6M3 9h12a6 6 0 010 12h-3" />
                                    </svg>
                                </button>
                                <button
                                    type="button"
                                    disabled={historyState.future.length === 0}
                                    onClick={handleRedo}
                                    title="Ulangi (Ctrl+Shift+Z)"
                                    aria-label="Ulangi"
                                    className="h-7 w-7 flex items-center justify-center rounded-md text-slate-600 hover:bg-[#FAFAFA] hover:text-[#1B365D] disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                                >
                                    <svg className="w-3.5 h-3.5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                                        <path strokeLinecap="round" strokeLinejoin="round" d="M15 15l6-6m0 0l-6-6m6 6H9a6 6 0 000 12h3" />
                                    </svg>
                                </button>
                            </div>

                            {/* Snap Grid Toggle */}
                            <button
                                type="button"
                                aria-pressed={snapGrid}
                                onClick={() => setSnapGrid((prev) => !prev)}
                                title="Kunci koordinat ke grid (G)"
                                className={`h-8 px-2.5 rounded-lg border text-[11.5px] font-semibold transition-colors ${
                                    snapGrid
                                        ? 'border-[#1B365D] bg-[#FAFAFA] text-[#1B365D]'
                                        : 'border-[#E4E4E7] bg-white text-slate-600 hover:border-[#A1A1AA]'
                                }`}
                            >
                                Snap Grid
                            </button>

                            {/* Kontrol Draft saat sedang menggambar poligon */}
                            {editorTool === 'draw' && draftPoints.length > 0 && (
                                <div className="inline-flex items-center gap-1.5 pl-1">
                                    <span className="font-mono text-[11px] font-semibold text-[#1B365D]">
                                        {draftPoints.length} titik
                                    </span>
                                    {draftPoints.length >= 3 && (
                                        <button
                                            type="button"
                                            onClick={() => finalizeShape(draftPoints)}
                                            className="h-7 px-2.5 rounded-md bg-[#1B365D] text-white text-[11px] font-semibold hover:bg-[#142A4A] transition-colors"
                                        >
                                            Tutup Poligon
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => setDraftPoints((prev) => prev.slice(0, -1))}
                                        className="h-7 px-2 rounded-md border border-[#E4E4E7] bg-white text-slate-600 text-[11px] font-medium hover:text-slate-900"
                                    >
                                        Hapus Titik
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setDraftPoints([])}
                                        className="h-7 px-2 rounded-md text-red-600 text-[11px] font-semibold hover:bg-red-50"
                                    >
                                        Batal
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Kanan: Opacity Denah + Kontrol Zoom */}
                        <div className="flex items-center gap-2 flex-wrap">
                            {currentPlan?.image_url && (
                                <div className="hidden xl:inline-flex items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-2.5 h-8">
                                    <label htmlFor="bg-opacity" className="text-[11px] font-medium text-slate-500">
                                        Denah
                                    </label>
                                    <input
                                        id="bg-opacity"
                                        type="range"
                                        min="0.2"
                                        max="1"
                                        step="0.05"
                                        value={bgOpacity}
                                        onChange={(e) => setBgOpacity(parseFloat(e.target.value))}
                                        className="w-16 accent-[#1B365D] cursor-pointer"
                                    />
                                    <span className="font-mono text-[10.5px] tabular-nums text-slate-500 w-7 text-right">
                                        {Math.round(bgOpacity * 100)}%
                                    </span>
                                </div>
                            )}

                            <div className="inline-flex items-center gap-0.5 rounded-lg border border-[#E4E4E7] bg-white p-0.5">
                                <button
                                    type="button"
                                    onClick={() => zoomBy(1.22)}
                                    aria-label="Perkecil"
                                    title="Perkecil"
                                    className="h-7 w-7 flex items-center justify-center rounded-md text-slate-600 hover:bg-[#FAFAFA] hover:text-[#1B365D] transition-colors"
                                >
                                    <IconMinus className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <span className="min-w-[42px] text-center font-mono text-[11px] font-medium tabular-nums text-slate-600">
                                    {zoomPct}%
                                </span>
                                <button
                                    type="button"
                                    onClick={() => zoomBy(1 / 1.22)}
                                    aria-label="Perbesar"
                                    title="Perbesar"
                                    className="h-7 w-7 flex items-center justify-center rounded-md text-slate-600 hover:bg-[#FAFAFA] hover:text-[#1B365D] transition-colors"
                                >
                                    <IconPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <span className="mx-0.5 h-4 w-px bg-[#ECECEF]" aria-hidden="true" />
                                <button
                                    type="button"
                                    onClick={resetZoom}
                                    className="h-7 px-2 rounded-md text-[11px] font-semibold text-slate-600 hover:bg-[#FAFAFA] hover:text-[#1B365D] transition-colors"
                                >
                                    Fit
                                </button>
                                <button
                                    type="button"
                                    onClick={toggleFullscreen}
                                    aria-label={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                                    title={isFullscreen ? 'Keluar layar penuh' : 'Layar penuh'}
                                    className="h-7 w-7 flex items-center justify-center rounded-md text-slate-600 hover:bg-[#FAFAFA] hover:text-[#1B365D] transition-colors"
                                >
                                    <IconExpand className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Baris 3: 2-Zone Editor Workspace (Kanvas CAD Interaktif + Panel Unit & Inspector Kanan) */}
                    <div
                        className={`flex flex-col lg:flex-row min-h-0 ${
                            isFullscreen
                                ? 'flex-1'
                                : 'lg:h-[calc(100vh-268px)] lg:min-h-[540px] lg:max-h-[800px]'
                        }`}
                    >
                        {/* Kanvas CAD SVG */}
                        <div className="flex-1 min-w-0 relative bg-[#FAFAFA] overflow-hidden h-[480px] sm:h-[540px] lg:h-full select-none">
                            {/* Pill Target Unit Aktif saat mode menggambar */}
                            {(editorTool === 'rect' || editorTool === 'draw') && (
                                <div className="absolute top-3 left-3 z-10 inline-flex items-center gap-2 rounded-lg border border-[#1B365D]/25 bg-white/95 backdrop-blur-xs px-3 py-1.5 text-xs shadow-[0_2px_8px_-2px_rgba(15,23,42,0.12)]">
                                    <span className="h-2 w-2 rounded-full bg-[#1B365D]" aria-hidden="true" />
                                    {targetUnit ? (
                                        <>
                                            <span className="text-slate-500">Target:</span>
                                            <span className="font-mono font-bold text-[#1B365D]">{targetUnit.unit_code}</span>
                                            <button
                                                type="button"
                                                onClick={() => setTargetUnitId(null)}
                                                className="ml-1 text-[11px] font-medium text-slate-400 hover:text-slate-700"
                                                title="Lepas target (pilih unit setelah gambar selesai)"
                                            >
                                                Lepas
                                            </button>
                                        </>
                                    ) : (
                                        <span className="text-slate-600">
                                            Mode bebas — pilih unit dari panel kanan atau tetapkan setelah gambar selesai
                                        </span>
                                    )}
                                </div>
                            )}

                            {/* Live Cursor Coordinates Readout */}
                            {cursorPt && (
                                <div className="pointer-events-none absolute bottom-3 left-3 z-10 rounded-md border border-[#E4E4E7] bg-white/92 backdrop-blur-xs px-2.5 py-1 font-mono text-[10.5px] tabular-nums text-slate-600 shadow-2xs">
                                    X {cursorPt[0].toFixed(1)} · Y {cursorPt[1].toFixed(1)}
                                    {rectPreview && rectPreview.w > 0 && rectPreview.h > 0 && (
                                        <span className="ml-2 font-semibold text-[#1B365D]">
                                            {Math.round(rectPreview.w)} × {Math.round(rectPreview.h)}
                                        </span>
                                    )}
                                </div>
                            )}

                            <svg
                                ref={svgRef}
                                viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
                                onPointerDown={handleSvgPointerDown}
                                onPointerMove={handleSvgPointerMove}
                                onPointerUp={handleSvgPointerUp}
                                onDoubleClick={() => {
                                    if (editorTool === 'draw' && draftPoints.length >= 3) {
                                        finalizeShape(draftPoints);
                                    }
                                }}
                                className={`w-full h-full touch-none ${cursorClass}`}
                            >
                                <defs>
                                    <pattern id="cad-grid-minor" width="20" height="20" patternUnits="userSpaceOnUse">
                                        <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#edf2f7" strokeWidth={0.6 * invScale} />
                                    </pattern>
                                    <pattern id="cad-grid-major" width="100" height="100" patternUnits="userSpaceOnUse">
                                        <rect width="100" height="100" fill="url(#cad-grid-minor)" />
                                        <path d="M 100 0 L 0 0 0 100" fill="none" stroke="#dce4ef" strokeWidth={0.9 * invScale} />
                                    </pattern>
                                </defs>

                                {/* Area kerja denah */}
                                <rect
                                    x={baseVb.x}
                                    y={baseVb.y}
                                    width={width}
                                    height={height}
                                    fill="url(#cad-grid-major)"
                                    stroke="#D4D4D8"
                                    strokeWidth={1.2 * invScale}
                                />

                                {/* Gambar Denah Arsitektur Dasar */}
                                {currentPlan?.image_url && (
                                    <image
                                        href={currentPlan.image_url}
                                        x={baseVb.x}
                                        y={baseVb.y}
                                        width={width}
                                        height={height}
                                        preserveAspectRatio="xMidYMid meet"
                                        opacity={bgOpacity}
                                    />
                                )}

                                {/* Layer Poligon Unit yang Sudah Ada */}
                                {unitList
                                    .filter((u) => Array.isArray(u.polygon_points) && u.polygon_points.length >= 3)
                                    .map((u) => {
                                        const isSel = selectedUnitId === u.id;
                                        const isHov = hoveredUnitId === u.id;
                                        const ptsStr = u.polygon_points.map((p) => `${p[0]},${p[1]}`).join(' ');
                                        const [cx, cy] = calculateCentroid(u.polygon_points);

                                        const fillColor = isSel
                                            ? 'rgba(27, 54, 93, 0.30)'
                                            : u.custom_color
                                                ? `${u.custom_color}${isHov ? '66' : '44'}`
                                                : isHov
                                                    ? 'rgba(27, 54, 93, 0.22)'
                                                    : 'rgba(14, 165, 233, 0.22)';
                                        const strokeColor = isSel
                                            ? '#1B365D'
                                            : u.custom_color || (isHov ? '#11284B' : '#0284c7');

                                        return (
                                            <g key={u.id}>
                                                <polygon
                                                    points={ptsStr}
                                                    fill={fillColor}
                                                    stroke={strokeColor}
                                                    strokeWidth={(isSel ? 2.4 : isHov ? 2 : 1.3) * invScale}
                                                    strokeLinejoin="round"
                                                    className={editorTool === 'select' && !spaceHeld ? 'cursor-move' : 'pointer-events-none'}
                                                    onPointerDown={(e) => handleStartPolygonDrag(e, u)}
                                                    onPointerEnter={() => setHoveredUnitId(u.id)}
                                                    onPointerLeave={() => setHoveredUnitId(null)}
                                                />
                                                <text
                                                    x={cx}
                                                    y={cy + 3.5 * invScale}
                                                    textAnchor="middle"
                                                    fontSize={11.5 * invScale}
                                                    fontWeight="700"
                                                    fill="#0f172a"
                                                    className="pointer-events-none select-none"
                                                    style={{
                                                        paintOrder: 'stroke',
                                                        stroke: '#ffffff',
                                                        strokeWidth: `${2.8 * invScale}px`,
                                                        strokeLinejoin: 'round',
                                                    }}
                                                >
                                                    {u.unit_code}
                                                </text>

                                                {/* Handle Titik Sudut & Midpoint Interaktif pada Unit Terpilih (Mode Select) */}
                                                {isSel && editorTool === 'select' && !spaceHeld && (
                                                    <g>
                                                        {/* Midpoint (+) untuk menyisipkan titik sudut baru */}
                                                        {u.polygon_points.map((p, idx) => {
                                                            const next = u.polygon_points[(idx + 1) % u.polygon_points.length];
                                                            const mx = Math.round(((p[0] + next[0]) / 2) * 10) / 10;
                                                            const my = Math.round(((p[1] + next[1]) / 2) * 10) / 10;
                                                            if (Math.hypot(next[0] - p[0], next[1] - p[1]) < 24 * invScale) {
                                                                return null;
                                                            }
                                                            return (
                                                                <g
                                                                    key={`mid-${idx}`}
                                                                    className="cursor-pointer opacity-75 hover:opacity-100"
                                                                    onPointerDown={(e) => handleInsertVertex(e, u.id, idx, [mx, my])}
                                                                >
                                                                    <circle
                                                                        cx={mx}
                                                                        cy={my}
                                                                        r={4.2 * invScale}
                                                                        fill="#FAFAFA"
                                                                        stroke="#1B365D"
                                                                        strokeWidth={1.2 * invScale}
                                                                    />
                                                                    <path
                                                                        d={`M ${mx - 2 * invScale} ${my} H ${mx + 2 * invScale} M ${mx} ${my - 2 * invScale} V ${my + 2 * invScale}`}
                                                                        stroke="#1B365D"
                                                                        strokeWidth={1.2 * invScale}
                                                                        strokeLinecap="round"
                                                                    />
                                                                </g>
                                                            );
                                                        })}

                                                        {/* Vertex handles — drag untuk ubah bentuk, double-click untuk hapus titik */}
                                                        {u.polygon_points.map((p, idx) => (
                                                            <circle
                                                                key={`v-${idx}`}
                                                                cx={p[0]}
                                                                cy={p[1]}
                                                                r={5.2 * invScale}
                                                                fill="#ffffff"
                                                                stroke="#1B365D"
                                                                strokeWidth={2 * invScale}
                                                                className="cursor-move"
                                                                onPointerDown={(e) => handleStartVertexDrag(e, u.id, idx)}
                                                                onDoubleClick={(e) => handleRemoveVertex(e, u.id, idx)}
                                                            />
                                                        ))}
                                                    </g>
                                                )}
                                            </g>
                                        );
                                    })}

                                {/* Live Preview: Alat Kotak */}
                                {rectPreview && (
                                    <rect
                                        x={rectPreview.x}
                                        y={rectPreview.y}
                                        width={rectPreview.w}
                                        height={rectPreview.h}
                                        fill="rgba(27, 54, 93, 0.16)"
                                        stroke="#1B365D"
                                        strokeWidth={1.8 * invScale}
                                        strokeDasharray={`${5 * invScale} ${3 * invScale}`}
                                        className="pointer-events-none"
                                    />
                                )}

                                {/* Live Preview: Alat Poligon Bebas + Rubber-band */}
                                {editorTool === 'draw' && draftPoints.length > 0 && (
                                    <g className="pointer-events-none">
                                        {draftPoints.length >= 2 && (
                                            <polyline
                                                points={draftPoints.map((p) => `${p[0]},${p[1]}`).join(' ')}
                                                fill="rgba(27, 54, 93, 0.14)"
                                                stroke="#1B365D"
                                                strokeWidth={1.8 * invScale}
                                                strokeLinejoin="round"
                                            />
                                        )}

                                        {/* Garis karet (rubber-band) dari titik terakhir ke kursor */}
                                        {cursorPt && (
                                            <line
                                                x1={draftPoints[draftPoints.length - 1][0]}
                                                y1={draftPoints[draftPoints.length - 1][1]}
                                                x2={isNearCloseVertex ? draftPoints[0][0] : cursorPt[0]}
                                                y2={isNearCloseVertex ? draftPoints[0][1] : cursorPt[1]}
                                                stroke="#1B365D"
                                                strokeWidth={1.5 * invScale}
                                                strokeDasharray={`${4 * invScale} ${3 * invScale}`}
                                            />
                                        )}

                                        {/* Halo snap-to-close pada titik awal */}
                                        {isNearCloseVertex && (
                                            <circle
                                                cx={draftPoints[0][0]}
                                                cy={draftPoints[0][1]}
                                                r={11 * invScale}
                                                fill="rgba(16, 185, 129, 0.18)"
                                                stroke="#059669"
                                                strokeWidth={1.6 * invScale}
                                            />
                                        )}

                                        {draftPoints.map((p, idx) => (
                                            <circle
                                                key={idx}
                                                cx={p[0]}
                                                cy={p[1]}
                                                r={(idx === 0 ? 5.5 : 4.2) * invScale}
                                                fill={idx === 0 ? (isNearCloseVertex ? '#059669' : '#1B365D') : '#ffffff'}
                                                stroke={idx === 0 && isNearCloseVertex ? '#059669' : '#1B365D'}
                                                strokeWidth={1.8 * invScale}
                                            />
                                        ))}
                                    </g>
                                )}
                            </svg>
                        </div>

                        {/* Panel Kanan: Daftar Unit Searchable + Inspector Unit Terpilih */}
                        <aside
                            aria-label="Daftar unit dan properti poligon"
                            className="w-full lg:w-[308px] shrink-0 border-t lg:border-t-0 lg:border-l border-[#ECECEF] bg-white flex flex-col min-h-0 max-h-[420px] lg:max-h-none"
                        >
                            {/* Pencarian & Filter Terplot/Belum */}
                            <div className="p-3 border-b border-[#ECECEF] space-y-2 shrink-0">
                                <div className="relative">
                                    <IconSearch
                                        className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                                        aria-hidden="true"
                                    />
                                    <input
                                        type="text"
                                        value={unitSearch}
                                        onChange={(e) => setUnitSearch(e.target.value)}
                                        placeholder="Cari kode unit atau tenant…"
                                        aria-label="Cari unit di lantai ini"
                                        className="w-full h-8 rounded-lg border border-[#E4E4E7] bg-white pl-8 pr-7 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1B365D]/15 focus:border-[#1B365D]"
                                    />
                                    {unitSearch && (
                                        <button
                                            type="button"
                                            onClick={() => setUnitSearch('')}
                                            aria-label="Bersihkan pencarian unit"
                                            className="absolute right-1.5 top-1/2 -translate-y-1/2 p-1 rounded text-slate-400 hover:text-slate-700"
                                        >
                                            <IconX className="w-3 h-3" aria-hidden="true" />
                                        </button>
                                    )}
                                </div>

                                <div role="group" aria-label="Filter status pemetaan unit" className="grid grid-cols-3 gap-1 p-0.5 rounded-lg segmented-sapphire text-[11px] font-semibold">
                                    {[
                                        { key: 'all', label: `Semua (${unitList.length})` },
                                        { key: 'unmapped', label: `Belum (${unitList.length - mappedCount})` },
                                        { key: 'mapped', label: `Terplot (${mappedCount})` },
                                    ].map((tab) => (
                                        <button
                                            key={tab.key}
                                            type="button"
                                            aria-pressed={unitFilter === tab.key}
                                            onClick={() => setUnitFilter(tab.key)}
                                            className={`py-1 rounded-md transition-colors ${
                                                unitFilter === tab.key
                                                    ? 'bg-white text-[#1B365D] shadow-[0_1px_2px_rgba(15,23,42,0.06)]'
                                                    : 'text-slate-600 hover:text-slate-900'
                                            }`}
                                        >
                                            {tab.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Daftar Unit Lantai Aktif */}
                            <div className="flex-1 min-h-0 overflow-y-auto thin-scrollbar-light divide-y divide-[#ECECEF]">
                                {visibleUnits.length === 0 ? (
                                    <div className="px-4 py-10 text-center text-xs text-slate-500">
                                        {unitList.length === 0
                                            ? `Belum ada unit terdaftar di Lantai ${activeFloor}.`
                                            : 'Tidak ada unit cocok dengan filter ini.'}
                                    </div>
                                ) : (
                                    visibleUnits.map((u) => {
                                        const hasPoly = Array.isArray(u.polygon_points) && u.polygon_points.length >= 3;
                                        const isSel = selectedUnitId === u.id;
                                        const isTarget = targetUnitId === u.id;

                                        return (
                                            <div
                                                key={u.id}
                                                onClick={() => {
                                                    setSelectedUnitId(u.id);
                                                    if (hasPoly) focusUnitOnCanvas(u);
                                                }}
                                                onMouseEnter={() => setHoveredUnitId(u.id)}
                                                onMouseLeave={() => setHoveredUnitId(null)}
                                                className={`px-3 py-2 cursor-pointer transition-colors flex items-center justify-between gap-2 ${
                                                    isSel || isTarget
                                                        ? 'row-selected'
                                                        : 'hover:bg-[#1B365D]/[0.035]'
                                                }`}
                                            >
                                                <div className="min-w-0 flex-1">
                                                    <div className="flex items-center gap-1.5">
                                                        <span
                                                            className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                                                                hasPoly ? 'bg-emerald-500' : 'bg-slate-300'
                                                            }`}
                                                            aria-hidden="true"
                                                        />
                                                        <span className="font-mono text-xs font-semibold text-slate-900 truncate">
                                                            {u.unit_code}
                                                        </span>
                                                        {isTarget && (
                                                            <span className="rounded bg-[#1B365D] px-1.5 py-0.5 text-[9.5px] font-semibold text-white leading-none">
                                                                Target
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div className="mt-0.5 text-[11px] text-slate-500 truncate">
                                                        {u.tenant_name || 'Unit Kosong'}
                                                        {u.size ? ` · ${u.size} m²` : ''}
                                                    </div>
                                                </div>

                                                <div className="flex items-center gap-1 shrink-0">
                                                    {!hasPoly ? (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                startDrawingForUnit(u, 'rect');
                                                            }}
                                                            className="rounded-md border border-[#1B365D]/30 bg-[#FAFAFA] px-2 py-1 text-[10.5px] font-semibold text-[#1B365D] hover:bg-[#1B365D] hover:text-white transition-colors"
                                                        >
                                                            Gambar
                                                        </button>
                                                    ) : (
                                                        <button
                                                            type="button"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setConfirmDeleteUnitId(u.id);
                                                            }}
                                                            aria-label={`Hapus poligon ${u.unit_code}`}
                                                            title="Hapus poligon"
                                                            className="h-7 w-7 flex items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                                                        >
                                                            <IconTrash className="w-3.5 h-3.5" aria-hidden="true" />
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                            </div>

                            {/* Inspector Unit Terpilih (bawah panel kanan) */}
                            {selectedUnit && (
                                <div className="border-t border-[#E4E4E7] bg-white p-3 space-y-2.5 shrink-0">
                                    <div className="flex items-center justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="font-mono text-xs font-bold text-[#1B365D] truncate">
                                                {selectedUnit.unit_code}
                                            </div>
                                            <div className="text-[11px] text-slate-500 truncate">
                                                {selectedUnit.has_polygon
                                                    ? `${selectedUnit.polygon_points?.length || 0} titik sudut · Drag sudut untuk edit`
                                                    : 'Belum memiliki poligon area'}
                                            </div>
                                        </div>
                                        {selectedUnit.has_polygon && (
                                            <button
                                                type="button"
                                                onClick={() => focusUnitOnCanvas(selectedUnit)}
                                                className="text-[11px] font-semibold text-[#1B365D] hover:underline shrink-0"
                                            >
                                                Fokus
                                            </button>
                                        )}
                                    </div>

                                    {/* Aksi cepat gambar / ulang */}
                                    <div className="grid grid-cols-2 gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => startDrawingForUnit(selectedUnit, 'rect')}
                                            className="rounded-md border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-[#1B365D] hover:text-[#1B365D] transition-colors"
                                        >
                                            {selectedUnit.has_polygon ? 'Ulang (Kotak)' : 'Gambar Kotak'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => startDrawingForUnit(selectedUnit, 'draw')}
                                            className="rounded-md border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 hover:border-[#1B365D] hover:text-[#1B365D] transition-colors"
                                        >
                                            {selectedUnit.has_polygon ? 'Ulang (Poligon)' : 'Gambar Poligon'}
                                        </button>
                                    </div>

                                    {/* Warna kustom opsional */}
                                    <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#ECECEF]">
                                        <span className="text-[10.5px] font-medium text-slate-500">Warna Khusus</span>
                                        <div className="flex items-center gap-1">
                                            {CUSTOM_COLOR_SWATCHES.map((sw) => {
                                                const active = (selectedUnit.custom_color || null) === sw.value;
                                                return (
                                                    <button
                                                        key={sw.label}
                                                        type="button"
                                                        title={sw.label}
                                                        aria-label={`Warna ${sw.label}`}
                                                        onClick={() => handleUpdateCustomColor(selectedUnit.id, sw.value)}
                                                        className={`h-4.5 w-4.5 rounded-full border transition-transform ${sw.cls} ${
                                                            active ? 'ring-2 ring-offset-1 ring-[#1B365D] scale-110' : 'hover:scale-105'
                                                        }`}
                                                    />
                                                );
                                            })}
                                        </div>
                                    </div>
                                </div>
                            )}
                        </aside>
                    </div>

                    {/* Baris 4: Footer Petunjuk Shortcut Studio CAD */}
                    <div className="border-t border-[#ECECEF] bg-white px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                        <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
                            <span><strong className="font-mono text-slate-700">V</strong> Pilih</span>
                            <span><strong className="font-mono text-slate-700">R</strong> Kotak</span>
                            <span><strong className="font-mono text-slate-700">P</strong> Poligon</span>
                            <span><strong className="font-mono text-slate-700">Space+Geser</strong> Pan</span>
                            <span><strong className="font-mono text-slate-700">Shift</strong> Kunci Sudut</span>
                            <span><strong className="font-mono text-slate-700">Ctrl+Z</strong> Undo</span>
                            <span><strong className="font-mono text-slate-700">Ctrl+S</strong> Simpan</span>
                        </span>
                        <span className="font-mono text-[10.5px] text-slate-400 tabular-nums">
                            Kanvas {width} × {height}
                        </span>
                    </div>
                </div>
            </div>

            {/* Modal Pilih Unit untuk Poligon Baru (pengganti window.prompt) */}
            <Modal
                open={Boolean(pendingPolygon)}
                onClose={() => setPendingPolygon(null)}
                title="Tetapkan Unit untuk Poligon Ini"
                maxWidth="max-w-md"
            >
                <div className="space-y-3">
                    <p className="text-xs text-slate-500">
                        Pilih unit pada <strong className="font-semibold text-slate-700">{currentPlan?.name || `Lantai ${activeFloor}`}</strong> yang akan dipasangkan dengan poligon baru ({pendingPolygon?.length || 0} titik).
                    </p>

                    <div className="relative">
                        <IconSearch className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" aria-hidden="true" />
                        <input
                            type="text"
                            data-autofocus
                            value={assignSearch}
                            onChange={(e) => setAssignSearch(e.target.value)}
                            placeholder="Cari kode unit atau nama tenant…"
                            className="w-full h-9 rounded-lg border border-[#E4E4E7] bg-white pl-9 pr-3 text-xs text-slate-800 focus:outline-none focus:ring-2 focus:ring-[#1B365D]/15 focus:border-[#1B365D]"
                        />
                    </div>

                    <div className="max-h-64 overflow-y-auto thin-scrollbar-light rounded-lg border border-[#E4E4E7] divide-y divide-[#ECECEF]">
                        {assignCandidates.length === 0 ? (
                            <div className="px-4 py-6 text-center text-xs text-slate-500">
                                Tidak ada unit ditemukan di lantai ini.
                            </div>
                        ) : (
                            assignCandidates.map((u) => (
                                <button
                                    key={u.id}
                                    type="button"
                                    onClick={() => assignPolygonToUnit(u.id, pendingPolygon, false)}
                                    className="w-full px-3.5 py-2.5 text-left hover:bg-[#FAFAFA] transition-colors flex items-center justify-between gap-2"
                                >
                                    <div className="min-w-0">
                                        <div className="font-mono text-xs font-semibold text-slate-900">{u.unit_code}</div>
                                        <div className="text-[11px] text-slate-500 truncate">{u.tenant_name || 'Unit Kosong'}</div>
                                    </div>
                                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                                        u.has_polygon
                                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                            : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                    }`}>
                                        {u.has_polygon ? 'Timpa Poligon' : 'Belum Terplot'}
                                    </span>
                                </button>
                            ))
                        )}
                    </div>

                    <div className="flex justify-end pt-1">
                        <Button type="button" variant="secondary" onClick={() => setPendingPolygon(null)}>
                            Batal
                        </Button>
                    </div>
                </div>
            </Modal>

            {/* Modal Upload Denah Dasar (pakai FileInput standar) */}
            <Modal
                open={showUploadModal}
                onClose={() => setShowUploadModal(false)}
                title={`Upload Denah ${currentPlan?.name || `Lantai ${activeFloor}`} (${activeFloor})`}
            >
                <form onSubmit={handleUploadSubmit} className="space-y-4">
                    <input type="hidden" name="floor_plan_id" value={currentPlan?.id || ''} />
                    <p className="text-xs text-slate-500 leading-relaxed">
                        Unggah gambar denah arsitektur untuk lantai ini. File SVG akan disanitasi otomatis demi keamanan.
                    </p>

                    <FileInput
                        name="image"
                        accept=".svg,.png,.jpg,.jpeg,.webp"
                        maxSize={30 * 1024 * 1024}
                        file={uploadData.image}
                        error={uploadErrors.image}
                        onClear={() => setUploadData('image', null)}
                        onChange={(e) => setUploadData('image', e.target.files?.[0] ?? null)}
                        hint="Format SVG, PNG, JPG, atau WebP — maksimal 30 MB."
                    />

                    {uploadError && !uploadErrors.image && (
                        <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
                            {uploadError}
                        </div>
                    )}

                    <div className="flex justify-end gap-2 pt-2 border-t border-[#ECECEF]">
                        <Button type="button" variant="secondary" onClick={() => setShowUploadModal(false)}>
                            Batal
                        </Button>
                        <Button type="submit" loading={uploading} disabled={uploading || !uploadData.image}>
                            {uploading ? 'Mengunggah…' : 'Upload & Simpan'}
                        </Button>
                    </div>
                </form>
            </Modal>

            {/* Modal Import CAD */}
            <CadImportModal
                open={showCadModal}
                onClose={() => setShowCadModal(false)}
                activeBranchId={activeBranchId}
                activeFloor={activeFloor}
                floorName={currentPlan?.name || ''}
                onApplyMatches={handleApplyCadMatches}
            />

            {/* Konfirmasi Hapus Poligon */}
            <ConfirmModal
                open={Boolean(confirmDeleteUnitId)}
                onClose={() => setConfirmDeleteUnitId(null)}
                onConfirm={confirmDeletePolygon}
                title="Hapus Poligon Unit?"
                confirmLabel="Hapus Poligon"
                confirmVariant="danger"
                note="Koordinat area pada denah akan dikosongkan. Perubahan tersimpan permanen setelah Anda menekan Simpan Perubahan."
            >
                <ConfirmRow
                    label="Unit"
                    value={unitList.find((u) => u.id === confirmDeleteUnitId)?.unit_code ?? '—'}
                />
                <ConfirmRow label="Lantai" value={currentPlan?.name || activeFloor || '—'} />
            </ConfirmModal>

            {/* Konfirmasi Pindah Lantai / Cabang saat ada perubahan belum disimpan */}
            <ConfirmModal
                open={Boolean(pendingNavUrl)}
                onClose={() => setPendingNavUrl(null)}
                onConfirm={() => {
                    const url = pendingNavUrl;
                    setPendingNavUrl(null);
                    setIsDirty(false);
                    if (url) router.visit(url);
                }}
                title="Perubahan Belum Disimpan"
                confirmLabel="Lanjut Tanpa Menyimpan"
                confirmVariant="danger"
                note="Anda memiliki perubahan poligon yang belum disimpan ke database. Pindah halaman akan membatalkan perubahan tersebut."
            />
        </>
    );
}

import { useEffect, useMemo, useState } from 'react';
import { router, useForm } from '@inertiajs/react';
import Modal from '@/Components/Modal';
import Button from '@/Components/Form/Button';
import { IconEdit, IconPlus, IconTrash, IconX } from '@/Components/Icons';
import { isBasementFloor } from '../utils/geometry';

const FLOOR_PRESETS = [
    { floor: 'B2', name: 'Basement 2', floor_order: -2 },
    { floor: 'B1', name: 'Basement 1', floor_order: -1 },
    { floor: 'B', name: 'Basement', floor_order: -1 },
    { floor: 'LG', name: 'Lower Ground', floor_order: -1 },
    { floor: 'GF', name: 'Ground Floor', floor_order: 0 },
    { floor: 'UG', name: 'Upper Ground', floor_order: 1 },
    { floor: '1', name: 'Lantai 1', floor_order: 1 },
    { floor: '2', name: 'Lantai 2', floor_order: 2 },
    { floor: '3', name: 'Lantai 3', floor_order: 3 },
    { floor: '4', name: 'Lantai 4', floor_order: 4 },
    { floor: '5', name: 'Lantai 5', floor_order: 5 },
    { floor: '6', name: 'Lantai 6', floor_order: 6 },
    { floor: 'RF', name: 'Rooftop', floor_order: 10 },
];

function guessFloorMeta(code) {
    const clean = String(code || '').trim();
    const upper = clean.toUpperCase();
    const preset = FLOOR_PRESETS.find((p) => p.floor.toUpperCase() === upper);
    if (preset) return preset;
    if (/^B(\d+)$/.test(upper)) {
        const n = parseInt(upper.slice(1), 10) || 1;
        return { floor: clean, name: `Basement ${n}`, floor_order: -n };
    }
    if (/^\d+$/.test(upper)) {
        const n = parseInt(upper, 10);
        return { floor: clean, name: `Lantai ${n}`, floor_order: n };
    }
    return { floor: clean, name: `Lantai ${clean}`, floor_order: 1 };
}

/**
 * Modal Kelola Lantai Dinamis per Cabang (Basement hingga lantai teratas bebas per bangunan).
 */
export default function FloorManagerModal({
    open,
    onClose,
    branchName = '',
    activeBranchId,
    floorPlans = [],
    units = [],
    missingUnitFloors = [],
}) {
    const [editingId, setEditingId] = useState(null);
    const [deletingId, setDeletingId] = useState(null);
    const [deleteError, setDeleteError] = useState('');

    const sortedPlans = useMemo(
        () => [...floorPlans].sort((a, b) => (b.floor_order ?? 0) - (a.floor_order ?? 0)),
        [floorPlans]
    );

    const existingCodes = useMemo(
        () => new Set(floorPlans.map((fp) => String(fp.floor || '').trim().toLowerCase())),
        [floorPlans]
    );

    const availablePresets = useMemo(
        () => FLOOR_PRESETS.filter((p) => !existingCodes.has(p.floor.toLowerCase())),
        [existingCodes]
    );

    const nextTopOrder = useMemo(() => {
        if (floorPlans.length === 0) return 0;
        const maxOrder = Math.max(...floorPlans.map((fp) => fp.floor_order ?? 0));
        return maxOrder + 1;
    }, [floorPlans]);

    const { data, setData, post, put, processing, errors, reset, clearErrors } = useForm({
        branch_id: activeBranchId || '',
        floor: '',
        name: '',
        floor_order: nextTopOrder,
    });

    useEffect(() => {
        if (!open) return;
        setEditingId(null);
        clearErrors();
        setDeleteError('');
        setData({
            branch_id: activeBranchId || '',
            floor: '',
            name: '',
            floor_order: nextTopOrder,
        });
    }, [open, activeBranchId]);

    const resetFormToCreate = () => {
        setEditingId(null);
        clearErrors();
        setDeleteError('');
        setData({
            branch_id: activeBranchId || '',
            floor: '',
            name: '',
            floor_order: nextTopOrder,
        });
    };

    const startEdit = (fp) => {
        setEditingId(fp.id);
        clearErrors();
        setDeleteError('');
        setData({
            branch_id: activeBranchId || fp.branch_id,
            floor: fp.floor,
            name: fp.name,
            floor_order: fp.floor_order ?? 0,
        });
    };

    const applyPreset = (preset) => {
        setEditingId(null);
        clearErrors();
        setDeleteError('');
        setData({
            branch_id: activeBranchId || '',
            floor: preset.floor,
            name: preset.name,
            floor_order: preset.floor_order,
        });
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        setDeleteError('');

        if (editingId) {
            put(`/floor-plans/floors/${editingId}`, {
                preserveScroll: true,
                onSuccess: () => resetFormToCreate(),
            });
            return;
        }

        post('/floor-plans/floors', {
            preserveScroll: true,
            onSuccess: () => {
                reset('floor', 'name');
                setData({
                    branch_id: activeBranchId || '',
                    floor: '',
                    name: '',
                    floor_order: nextTopOrder + 1,
                });
            },
        });
    };

    const handleDelete = (fp) => {
        setDeleteError('');
        setDeletingId(fp.id);
        router.delete(`/floor-plans/floors/${fp.id}`, {
            preserveScroll: true,
            onError: (err) => {
                setDeleteError(Object.values(err).flat().join(' ') || 'Gagal menghapus lantai.');
            },
            onFinish: () => setDeletingId(null),
        });
    };

    const unitCountByFloor = useMemo(() => {
        const map = new Map();
        for (const u of units) {
            map.set(u.floor, (map.get(u.floor) || 0) + 1);
        }
        return map;
    }, [units]);

    const inputClass =
        'w-full rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#1B365D]/15 focus:border-[#1B365D]';

    return (
        <Modal
            open={open}
            onClose={() => {
                resetFormToCreate();
                onClose();
            }}
            title={`Kelola Lantai${branchName ? ` · ${branchName}` : ''}`}
            maxWidth="max-w-2xl"
        >
            <div className="space-y-4">
                <p className="text-xs text-slate-500 leading-relaxed">
                    Konfigurasi susunan lantai bersifat dinamis per cabang. Gunakan urutan negatif untuk{' '}
                    <strong className="font-semibold text-slate-700">Basement</strong> (mis. <code className="font-mono">-2</code>, <code className="font-mono">-1</code>),{' '}
                    <code className="font-mono">0</code> untuk <strong className="font-semibold text-slate-700">Ground Floor</strong>, dan positif untuk lantai atas.
                </p>

                {/* Lantai yang sudah ada di Master Unit tapi belum terdaftar di denah */}
                {missingUnitFloors.length > 0 && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5">
                        <div className="text-[11px] font-semibold text-amber-900">
                            Ditemukan kode lantai dari Master Unit yang belum punya denah:
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5">
                            {missingUnitFloors.map((code) => (
                                <button
                                    key={code}
                                    type="button"
                                    onClick={() => applyPreset(guessFloorMeta(code))}
                                    className="inline-flex items-center gap-1 rounded-md border border-amber-300 bg-white px-2 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 transition-colors"
                                >
                                    <IconPlus className="w-3 h-3" aria-hidden="true" />
                                    <span className="font-mono">{code}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Form Tambah / Ubah Lantai */}
                <form
                    onSubmit={handleSubmit}
                    className="rounded-lg border border-[#E4E4E7] bg-[#FFFFFF] p-3.5 space-y-3"
                >
                    <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900">
                            {editingId ? 'Ubah Konfigurasi Lantai' : 'Tambah Lantai Baru'}
                        </span>
                        {editingId && (
                            <button
                                type="button"
                                onClick={resetFormToCreate}
                                className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800"
                            >
                                <IconX className="w-3 h-3" aria-hidden="true" />
                                Batal ubah
                            </button>
                        )}
                    </div>

                    {/* Preset cepat saat mode tambah */}
                    {!editingId && availablePresets.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1">
                            <span className="text-[10.5px] font-medium text-slate-500 mr-1">Preset cepat:</span>
                            {availablePresets.slice(0, 9).map((p) => (
                                <button
                                    key={p.floor}
                                    type="button"
                                    onClick={() => applyPreset(p)}
                                    className="inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-[#1B365D] hover:text-[#1B365D] transition-colors"
                                >
                                    <span className="font-mono font-semibold">{p.floor}</span>
                                    <span className="text-slate-400">·</span>
                                    <span>{p.name}</span>
                                </button>
                            ))}
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                        <div className="sm:col-span-3">
                            <label htmlFor="fp-code" className="block text-[11px] font-medium text-slate-600 mb-1">
                                Kode Lantai
                            </label>
                            <input
                                id="fp-code"
                                type="text"
                                required
                                maxLength={20}
                                placeholder="mis. B, B1, GF, 4"
                                value={data.floor}
                                onChange={(e) => setData('floor', e.target.value)}
                                className={`${inputClass} font-mono`}
                            />
                            {errors.floor && <p className="mt-1 text-[11px] text-red-600">{errors.floor}</p>}
                        </div>

                        <div className="sm:col-span-5">
                            <label htmlFor="fp-name" className="block text-[11px] font-medium text-slate-600 mb-1">
                                Nama Tampilan
                            </label>
                            <input
                                id="fp-name"
                                type="text"
                                required
                                maxLength={100}
                                placeholder="mis. Basement, Lantai 4"
                                value={data.name}
                                onChange={(e) => setData('name', e.target.value)}
                                className={inputClass}
                            />
                            {errors.name && <p className="mt-1 text-[11px] text-red-600">{errors.name}</p>}
                        </div>

                        <div className="sm:col-span-2">
                            <label htmlFor="fp-order" className="block text-[11px] font-medium text-slate-600 mb-1">
                                Urutan
                            </label>
                            <input
                                id="fp-order"
                                type="number"
                                required
                                min={-20}
                                max={100}
                                value={data.floor_order}
                                onChange={(e) => setData('floor_order', e.target.value === '' ? '' : parseInt(e.target.value, 10))}
                                className={`${inputClass} font-mono tabular-nums`}
                            />
                            {errors.floor_order && <p className="mt-1 text-[11px] text-red-600">{errors.floor_order}</p>}
                        </div>

                        <div className="sm:col-span-2 flex items-end">
                            <Button
                                type="submit"
                                loading={processing}
                                disabled={processing || !data.floor.trim() || !data.name.trim()}
                                className="w-full justify-center py-2 text-xs"
                            >
                                {editingId ? 'Simpan' : 'Tambah'}
                            </Button>
                        </div>
                    </div>
                </form>

                {deleteError && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700" role="alert">
                        {deleteError}
                    </div>
                )}

                {/* Daftar Lantai Terdaftar di Cabang Aktif */}
                <div className="rounded-lg border border-[#E4E4E7] bg-white overflow-hidden">
                    <div className="flex items-center justify-between px-3.5 py-2 border-b border-[#D4D4D8] bg-white">
                        <span className="text-[11.5px] font-semibold text-slate-600">
                            Susunan Lantai Aktif (Atas → Bawah)
                        </span>
                        <span className="font-mono text-[11px] text-slate-400 tabular-nums">
                            {sortedPlans.length} lantai
                        </span>
                    </div>

                    {sortedPlans.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-slate-500">
                            Belum ada lantai terdaftar pada cabang ini.
                        </div>
                    ) : (
                        <div className="max-h-64 overflow-y-auto thin-scrollbar-light divide-y divide-[#ECECEF]">
                            {sortedPlans.map((fp) => {
                                const unitCnt = unitCountByFloor.get(fp.floor) || 0;
                                const basement = isBasementFloor(fp);
                                const isEditingRow = editingId === fp.id;

                                return (
                                    <div
                                        key={fp.id}
                                        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs ${
                                            isEditingRow ? 'bg-[#FAFAFA]' : 'bg-white'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2.5 min-w-0">
                                            <span
                                                className={`h-7 min-w-[34px] px-1.5 shrink-0 flex items-center justify-center rounded-md font-mono text-[11px] font-bold ${
                                                    basement
                                                        ? 'border border-[#E4E4E7] bg-white text-slate-700'
                                                        : 'border border-[#E4E4E7] bg-white text-slate-700'
                                                }`}
                                            >
                                                {fp.floor}
                                            </span>
                                            <div className="min-w-0">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-semibold text-slate-800 truncate">{fp.name}</span>
                                                    {basement && (
                                                        <span className="rounded border border-[#E4E4E7] bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                                            Basement
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="text-[11px] text-slate-400 tabular-nums">
                                                    Urutan <span className="font-mono text-slate-600">{fp.floor_order}</span> ·{' '}
                                                    {unitCnt} unit · {fp.image_url ? 'Denah terunggah' : 'Belum ada gambar denah'}
                                                </div>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => startEdit(fp)}
                                                aria-label={`Ubah lantai ${fp.floor}`}
                                                title="Ubah lantai"
                                                className="h-7 w-7 flex items-center justify-center rounded-md text-slate-500 hover:bg-[#FAFAFA] hover:text-[#1B365D] transition-colors"
                                            >
                                                <IconEdit className="w-3.5 h-3.5" aria-hidden="true" />
                                            </button>
                                            <button
                                                type="button"
                                                disabled={unitCnt > 0 || deletingId === fp.id}
                                                onClick={() => handleDelete(fp)}
                                                aria-label={`Hapus lantai ${fp.floor}`}
                                                title={unitCnt > 0 ? `Tidak bisa dihapus (${unitCnt} unit aktif)` : 'Hapus lantai'}
                                                className="h-7 w-7 flex items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-600 disabled:opacity-35 disabled:cursor-not-allowed transition-colors"
                                            >
                                                <IconTrash className="w-3.5 h-3.5" aria-hidden="true" />
                                            </button>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                <div className="flex justify-end pt-1">
                    <Button
                        type="button"
                        variant="secondary"
                        onClick={() => {
                            resetFormToCreate();
                            onClose();
                        }}
                    >
                        Tutup
                    </Button>
                </div>
            </div>
        </Modal>
    );
}

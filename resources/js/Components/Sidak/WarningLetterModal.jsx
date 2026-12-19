import { useEffect, useMemo, useState } from 'react';
import Modal from '@/Components/Modal';
import Badge from '@/Components/Badge';
import Button from '@/Components/Form/Button';
import DateInput from '@/Components/Form/DateInput';
import FormField from '@/Components/Form/FormField';
import TextInput from '@/Components/Form/TextInput';
import Textarea from '@/Components/Form/Textarea';
import { IconDocument, IconPlus, IconRefresh, IconTrash } from '@/Components/Icons';

const csrfToken = () => document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ?? '';

function addDaysToIso(isoDate, days) {
    if (!isoDate) return '';
    const [y, m, d] = isoDate.split('-').map(Number);
    if (!y || !m || !d) return '';
    const dt = new Date(Date.UTC(y, m - 1, d + days));
    return dt.toISOString().slice(0, 10);
}

function normalizeItems(rawItems, isLevelTwo) {
    if (Array.isArray(rawItems) && rawItems.length > 0) {
        return rawItems.map((item) => ({
            text: item.text ?? '',
            photo_title: item.photo_title ?? '',
            source_type: item.source_type ?? 'manual',
            source_id: item.source_id ?? null,
            photo_paths: Array.isArray(item.photo_paths) ? [...item.photo_paths] : [],
        }));
    }

    if (isLevelTwo) {
        return [];
    }

    return [{ text: '', photo_title: '', source_type: 'manual', source_id: null, photo_paths: [] }];
}

function createFormState(targetLevel, existingLetter, draft) {
    const isLevelTwo = Number(targetLevel) === 2;
    const base = existingLetter ?? draft ?? {};
    const ccList = Array.isArray(base.cc_list) ? base.cc_list : [];

    return {
        letter_number: base.letter_number ?? '',
        subject: base.subject ?? '',
        warning_level: isLevelTwo ? 2 : 1,
        issued_date: base.issued_date ?? '',
        due_date: base.due_date ?? '',
        previous_letter_number: base.previous_letter_number ?? '',
        previous_letter_date: base.previous_letter_date ?? '',
        previous_letter_subject: base.previous_letter_subject ?? '',
        city: base.city ?? '',
        mall_name: base.mall_name ?? '',
        tenant_name_snapshot: base.tenant_name_snapshot ?? '',
        tenant_category_label: base.tenant_category_label ?? '',
        unit_location_snapshot: base.unit_location_snapshot ?? '',
        office_phone: base.office_phone ?? '',
        signer_left_name: base.signer_left_name ?? '',
        signer_left_position: base.signer_left_position ?? '',
        signer_right_name: base.signer_right_name ?? '',
        signer_right_position: base.signer_right_position ?? '',
        cc_text: ccList.join('\n'),
        letterhead_mode: base.letterhead_mode ?? 'preprinted',
        sync_capa_due_date: base.sync_capa_due_date ?? true,
        items: normalizeItems(base.items, isLevelTwo),
    };
}

const SOURCE_BADGE = {
    finding: { label: 'Temuan Checklist', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
    extra_photo: { label: 'Foto Lain-lain', cls: 'bg-sky-50 text-sky-800 border-sky-200' },
    manual: { label: 'Manual', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
};

export default function WarningLetterModal({
    open,
    onClose,
    inspectionId,
    targetLevel = 1,
    existingLetter = null,
    draft = null,
    level1Letter = null,
    openCapaCount = 0,
    availablePhotos = [],
    onSaved,
}) {
    const level = Number(targetLevel) === 2 ? 2 : 1;
    const isLevelTwo = level === 2;

    const [form, setForm] = useState(() => createFormState(level, existingLetter, draft));
    const [photoPickerIndex, setPhotoPickerIndex] = useState(null);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        if (!open) return;
        setForm(createFormState(level, existingLetter, draft));
        setPhotoPickerIndex(null);
        setError('');
    }, [open, level, existingLetter, draft]);

    const photoMap = useMemo(() => {
        const map = {};
        availablePhotos.forEach((p) => {
            map[p.path] = p;
        });
        return map;
    }, [availablePhotos]);

    const todayIso = useMemo(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Makassar' }), []);
    const level1NotYetOverdue = Boolean(
        isLevelTwo && !existingLetter && level1Letter?.due_date && level1Letter.due_date >= todayIso
    );
    const allCapaVerified = Boolean(isLevelTwo && !existingLetter && openCapaCount === 0);

    const setField = (key, value) => {
        setForm((prev) => ({ ...prev, [key]: value }));
    };

    const updateItem = (idx, patch) => {
        setForm((prev) => ({
            ...prev,
            items: prev.items.map((row, i) => (i === idx ? { ...row, ...patch } : row)),
        }));
    };

    const moveItem = (idx, dir) => {
        setForm((prev) => {
            const target = idx + dir;
            if (target < 0 || target >= prev.items.length) return prev;
            const next = [...prev.items];
            const [picked] = next.splice(idx, 1);
            next.splice(target, 0, picked);
            return { ...prev, items: next };
        });
        setPhotoPickerIndex((prevIdx) => (prevIdx === idx ? idx + dir : prevIdx === idx + dir ? idx : prevIdx));
    };

    const removeItem = (idx) => {
        setForm((prev) => {
            if (!isLevelTwo && prev.items.length <= 1) return prev;
            return { ...prev, items: prev.items.filter((_, i) => i !== idx) };
        });
        setPhotoPickerIndex((prevIdx) => (prevIdx === idx ? null : prevIdx));
    };

    const addManualItem = () => {
        setForm((prev) => ({
            ...prev,
            items: [
                ...prev.items,
                { text: '', photo_title: '', source_type: 'manual', source_id: null, photo_paths: [] },
            ],
        }));
    };

    const reloadFromDraft = () => {
        if (!draft) return;
        setForm((prev) => ({
            ...prev,
            items: normalizeItems(draft.items, isLevelTwo),
        }));
        setPhotoPickerIndex(null);
    };

    const toggleItemPhoto = (idx, path) => {
        setForm((prev) => ({
            ...prev,
            items: prev.items.map((row, i) => {
                if (i !== idx) return row;
                const exists = row.photo_paths.includes(path);
                const nextPaths = exists
                    ? row.photo_paths.filter((p) => p !== path)
                    : [...row.photo_paths, path];
                const meta = photoMap[path];
                const nextTitle = !exists && !row.photo_title && meta?.label
                    ? `Kondisi ${meta.label}`
                    : row.photo_title;

                return { ...row, photo_paths: nextPaths, photo_title: nextTitle };
            }),
        }));
    };

    const handleSubmit = async (openPreviewAfterSave) => {
        let cleanedItems;

        if (isLevelTwo) {
            cleanedItems = form.items
                .map((row) => {
                    const photoPaths = Array.isArray(row.photo_paths) ? row.photo_paths : [];
                    const photoTitle = (row.photo_title ?? '').trim();
                    return {
                        text: photoTitle || (row.text ?? '').trim() || 'Kondisi Temuan',
                        photo_title: photoTitle,
                        source_type: row.source_type ?? 'manual',
                        source_id: row.source_id ?? null,
                        photo_paths: photoPaths,
                    };
                })
                .filter((row) => row.photo_paths.length > 0);
        } else {
            cleanedItems = form.items
                .map((row) => ({
                    text: (row.text ?? '').trim(),
                    photo_title: (row.photo_title ?? '').trim(),
                    source_type: row.source_type ?? 'manual',
                    source_id: row.source_id ?? null,
                    photo_paths: Array.isArray(row.photo_paths) ? row.photo_paths : [],
                }))
                .filter((row) => row.text !== '');

            if (cleanedItems.length === 0) {
                setError('Minimal harus ada 1 poin temuan yang terisi.');
                return;
            }
        }

        if (isLevelTwo) {
            if (!form.previous_letter_number.trim() || !form.previous_letter_date || !form.previous_letter_subject.trim()) {
                setError('Nomor, tanggal, dan perihal Surat Teguran Ke-I wajib diisi.');
                return;
            }
        }

        setSaving(true);
        setError('');

        try {
            const payload = {
                letter_number: form.letter_number.trim() || null,
                subject: form.subject.trim() || null,
                warning_level: level,
                issued_date: form.issued_date,
                due_date: form.due_date,
                previous_letter_number: isLevelTwo ? form.previous_letter_number.trim() : null,
                previous_letter_date: isLevelTwo ? form.previous_letter_date : null,
                previous_letter_subject: isLevelTwo ? form.previous_letter_subject.trim() : null,
                city: form.city,
                mall_name: form.mall_name,
                tenant_name_snapshot: form.tenant_name_snapshot,
                tenant_category_label: form.tenant_category_label || null,
                unit_location_snapshot: form.unit_location_snapshot || null,
                office_phone: form.office_phone || null,
                signer_left_name: form.signer_left_name,
                signer_left_position: form.signer_left_position,
                signer_right_name: form.signer_right_name,
                signer_right_position: form.signer_right_position,
                cc_list: form.cc_text.split('\n').map((l) => l.trim()).filter(Boolean),
                letterhead_mode: form.letterhead_mode,
                sync_capa_due_date: Boolean(form.sync_capa_due_date),
                items: cleanedItems,
            };

            const res = await fetch(`/inspections/${inspectionId}/warning-letter`, {
                method: 'POST',
                body: JSON.stringify(payload),
                credentials: 'same-origin',
                headers: {
                    'Accept': 'application/json',
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': csrfToken(),
                },
            });

            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                const firstErr = data?.errors ? Object.values(data.errors).flat()[0] : null;
                setError(firstErr || data?.message || 'Gagal menyimpan surat teguran sidak.');
                return;
            }

            onSaved?.(data.letter, openPreviewAfterSave);
        } catch {
            setError('Koneksi bermasalah saat menyimpan surat teguran.');
        } finally {
            setSaving(false);
        }
    };

    const selectedPhotoCount = form.items.reduce((sum, item) => sum + (item.photo_paths?.length ?? 0), 0);
    const modalTitle = existingLetter
        ? `Edit Surat Teguran Sidak Ke-${isLevelTwo ? 'II' : 'I'}`
        : isLevelTwo
            ? 'Eskalasi ke Surat Teguran Sidak Ke-II'
            : 'Buat Surat Teguran Sidak Ke-I';

    return (
        <Modal
            open={open}
            onClose={() => !saving && onClose?.()}
            title={modalTitle}
            icon={<IconDocument className={`h-4 w-4 ${isLevelTwo ? 'text-rose-700' : 'text-[#1B365D]'}`} aria-hidden="true" />}
            maxWidth="max-w-4xl"
        >
            <div className="space-y-5">
                {error && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700" role="alert">
                        {error}
                    </div>
                )}

                {(level1NotYetOverdue || allCapaVerified) && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 space-y-1">
                        {level1NotYetOverdue && (
                            <p>
                                Batas perbaikan Teguran Ke-I ({level1Letter.due_date_formatted}) belum terlewati. Anda tetap dapat menerbitkan Teguran Ke-II bila diperlukan.
                            </p>
                        )}
                        {allCapaVerified && (
                            <p>
                                Seluruh temuan CAPA pada sidak ini sudah berstatus terverifikasi. Pastikan eskalasi Teguran Ke-II memang diperlukan.
                            </p>
                        )}
                    </div>
                )}

                {/* Identitas Surat & Tenggat */}
                <section className="rounded-lg border border-[#E4E4E7] bg-[#FFFFFF] p-4 space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div className="flex items-center gap-2">
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                                Identitas Surat &amp; Batas Waktu
                            </h3>
                            <Badge color={isLevelTwo ? 'red' : 'yellow'} size="sm">
                                Teguran Ke-{isLevelTwo ? 'II' : 'I'}
                            </Badge>
                        </div>
                        <div className="inline-flex rounded-lg border border-[#E4E4E7] bg-[#F8FAFC] p-0.5 text-xs">
                            {[
                                { value: 'preprinted', label: 'Kertas Kop Fisik' },
                                { value: 'digital', label: 'Kop Surat Digital' },
                            ].map((opt) => (
                                <button
                                    key={opt.value}
                                    type="button"
                                    onClick={() => setField('letterhead_mode', opt.value)}
                                    className={`rounded-md px-2.5 py-1 text-xs font-semibold transition-colors ${
                                        form.letterhead_mode === opt.value
                                            ? 'bg-[#1B365D] text-white'
                                            : 'text-slate-600 hover:text-slate-900'
                                    }`}
                                >
                                    {opt.label}
                                </button>
                            ))}
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                        <div className="sm:col-span-4">
                            <FormField label="Nomor Surat" hint="Otomatis dari counter bulanan, tetap bisa diedit">
                                <TextInput
                                    value={form.letter_number}
                                    onChange={(e) => setField('letter_number', e.target.value)}
                                    placeholder="001 / TC / XII / 26"
                                    className="font-mono"
                                />
                            </FormField>
                        </div>
                        <div className="sm:col-span-4">
                            <FormField label="Tanggal Surat" required>
                                <DateInput
                                    value={form.issued_date}
                                    onChange={(e) => setField('issued_date', e.target.value)}
                                />
                            </FormField>
                        </div>
                        <div className="sm:col-span-4">
                            <FormField label="Batas Perbaikan" required>
                                <DateInput
                                    value={form.due_date}
                                    minDate={form.issued_date}
                                    onChange={(e) => setField('due_date', e.target.value)}
                                />
                            </FormField>
                            <div className="mt-1.5 flex flex-wrap gap-1">
                                {[
                                    { label: '+7 Hari', days: 7 },
                                    { label: '+2 Minggu', days: 14 },
                                    { label: '+30 Hari', days: 30 },
                                ].map((preset) => (
                                    <button
                                        key={preset.days}
                                        type="button"
                                        onClick={() => setField('due_date', addDaysToIso(form.issued_date, preset.days))}
                                        className="rounded border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 hover:border-[#1B365D] hover:text-[#1B365D]"
                                    >
                                        {preset.label}
                                    </button>
                                ))}
                            </div>
                        </div>
                    </div>

                    <FormField label="Perihal Surat" required>
                        <TextInput
                            value={form.subject}
                            onChange={(e) => setField('subject', e.target.value)}
                            placeholder={
                                isLevelTwo
                                    ? `Teguran Ke-II Tindak Lanjut Hasil Sidak Tenant ${form.tenant_name_snapshot}`
                                    : `Teguran Sidak Ke- I Tenant ${form.tenant_category_label}`
                            }
                        />
                    </FormField>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                        <div className="sm:col-span-4">
                            <FormField label="Nama Tenant" required>
                                <TextInput
                                    value={form.tenant_name_snapshot}
                                    onChange={(e) => setField('tenant_name_snapshot', e.target.value)}
                                />
                            </FormField>
                        </div>
                        <div className="sm:col-span-3">
                            <FormField label="Kategori Sidak Tenant">
                                <TextInput
                                    value={form.tenant_category_label}
                                    onChange={(e) => setField('tenant_category_label', e.target.value)}
                                    placeholder="Food & Beverage"
                                />
                            </FormField>
                        </div>
                        <div className="sm:col-span-5">
                            <FormField label="Lokasi Unit">
                                <TextInput
                                    value={form.unit_location_snapshot}
                                    onChange={(e) => setField('unit_location_snapshot', e.target.value)}
                                    placeholder="Lantai 1 Blok B No. 009, 010"
                                />
                            </FormField>
                        </div>
                    </div>
                </section>

                {/* Rujukan Surat Teguran Ke-I (khusus Teguran II) */}
                {isLevelTwo && (
                    <section className="rounded-lg border border-rose-200/80 bg-rose-50/40 p-4 space-y-3">
                        <div className="border-b border-rose-200/60 pb-2">
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-rose-800">
                                Rujukan Surat Teguran Ke-I
                            </h3>
                            <p className="mt-0.5 text-[11px] text-rose-700/90">
                                Data ini otomatis dirujuk pada badan Surat Teguran Ke-II (tanpa mengulang daftar bernomor).
                            </p>
                        </div>
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                            <div className="sm:col-span-4">
                                <FormField label="No. Surat Teguran I" required>
                                    <TextInput
                                        value={form.previous_letter_number}
                                        onChange={(e) => setField('previous_letter_number', e.target.value)}
                                        className="font-mono bg-white"
                                    />
                                </FormField>
                            </div>
                            <div className="sm:col-span-3">
                                <FormField label="Tanggal Surat I" required>
                                    <DateInput
                                        value={form.previous_letter_date}
                                        onChange={(e) => setField('previous_letter_date', e.target.value)}
                                    />
                                </FormField>
                            </div>
                            <div className="sm:col-span-5">
                                <FormField label="Perihal Surat I" required>
                                    <TextInput
                                        value={form.previous_letter_subject}
                                        onChange={(e) => setField('previous_letter_subject', e.target.value)}
                                        className="bg-white"
                                    />
                                </FormField>
                            </div>
                        </div>
                    </section>
                )}

                {/* Poin Temuan (Teguran I) / Kelompok Lampiran Foto (Teguran II) */}
                <section className="rounded-lg border border-[#E4E4E7] bg-[#FFFFFF] p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-2.5">
                        <div>
                            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                                {isLevelTwo
                                    ? `Lampiran Foto Kondisi Review Sidak (${form.items.length} kelompok · ${selectedPhotoCount} foto)`
                                    : `Daftar Poin Temuan (${form.items.length} poin · ${selectedPhotoCount} foto lampiran)`}
                            </h3>
                            <p className="mt-0.5 text-[11px] text-slate-500">
                                {isLevelTwo
                                    ? 'Otomatis menyaring sisa temuan yang belum terverifikasi dari Teguran Ke-I. Badan surat mengikuti format Teguran Ke-II tanpa daftar bernomor.'
                                    : 'Otomatis ditarik dari temuan & foto sidak. Edit redaksi kalimat agar baku untuk surat resmi.'}
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {draft && (
                                <button
                                    type="button"
                                    onClick={reloadFromDraft}
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                >
                                    <IconRefresh className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>{isLevelTwo ? 'Tarik Ulang Sisa Foto' : 'Tarik Ulang Sidak'}</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={addManualItem}
                                className="inline-flex items-center gap-1 rounded-lg bg-[#1B365D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#142A4A]"
                            >
                                <IconPlus className="h-3.5 w-3.5" aria-hidden="true" />
                                <span>{isLevelTwo ? 'Tambah Kelompok Foto' : 'Tambah Poin'}</span>
                            </button>
                        </div>
                    </div>

                    {form.items.length === 0 ? (
                        <div className="rounded-lg border border-dashed border-[#D4D4D8] bg-[#F8FAFC] px-4 py-6 text-center text-xs text-slate-500">
                            Belum ada lampiran foto dipilih. Klik <strong>Tambah Kelompok Foto</strong> untuk melampirkan foto kondisi review sidak.
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {form.items.map((item, idx) => {
                                const badge = SOURCE_BADGE[item.source_type] ?? SOURCE_BADGE.manual;
                                const isPicking = photoPickerIndex === idx;

                                return (
                                    <div key={idx} className="rounded-lg border border-[#E4E4E7] bg-[#F8FAFC]/60 p-3 space-y-2.5">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2">
                                                <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-[#1B365D] text-[11px] font-bold text-white tabular-nums">
                                                    {idx + 1}
                                                </span>
                                                <span className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${badge.cls}`}>
                                                    {badge.label}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    disabled={idx === 0}
                                                    onClick={() => moveItem(idx, -1)}
                                                    className="rounded border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                                                    title="Geser naik"
                                                >
                                                    ↑
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={idx === form.items.length - 1}
                                                    onClick={() => moveItem(idx, 1)}
                                                    className="rounded border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] text-slate-600 hover:bg-slate-50 disabled:opacity-40"
                                                    title="Geser turun"
                                                >
                                                    ↓
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={!isLevelTwo && form.items.length <= 1}
                                                    onClick={() => removeItem(idx)}
                                                    className="inline-flex items-center gap-1 rounded border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-700 hover:bg-rose-100 disabled:opacity-40"
                                                    title={isLevelTwo ? 'Hapus kelompok foto' : 'Hapus poin'}
                                                >
                                                    <IconTrash className="h-3 w-3" aria-hidden="true" />
                                                    <span>Hapus</span>
                                                </button>
                                            </div>
                                        </div>

                                        {!isLevelTwo && (
                                            <Textarea
                                                rows={2}
                                                value={item.text}
                                                onChange={(e) => updateItem(idx, { text: e.target.value })}
                                                placeholder="cth. Plafon dalam kondisi rusak dan perlu perbaikan"
                                            />
                                        )}

                                        <div className="flex flex-wrap items-center gap-2">
                                            {(isLevelTwo || item.photo_paths.length > 0) && (
                                                <div className="flex-1 min-w-[200px]">
                                                    <TextInput
                                                        value={item.photo_title}
                                                        onChange={(e) => updateItem(idx, { photo_title: e.target.value })}
                                                        placeholder="Judul lampiran foto (cth. Kondisi Lampu / Dinding)"
                                                        className="!py-1.5 text-xs"
                                                    />
                                                </div>
                                            )}
                                            {availablePhotos.length > 0 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setPhotoPickerIndex(isPicking ? null : idx)}
                                                    className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors ${
                                                        isPicking
                                                            ? 'border-[#1B365D] bg-[#1B365D] text-white'
                                                            : 'border-[#D4D4D8] bg-white text-slate-700 hover:bg-slate-50'
                                                    }`}
                                                >
                                                    {isPicking
                                                        ? 'Tutup Pemilih Foto'
                                                        : `Pilih Foto Sidak (${item.photo_paths.length})`}
                                                </button>
                                            )}
                                        </div>

                                        {item.photo_paths.length > 0 && (
                                            <div className="flex flex-wrap gap-2 pt-1">
                                                {item.photo_paths.map((path) => {
                                                    const meta = photoMap[path];
                                                    return (
                                                        <div key={path} className="relative h-14 w-16 overflow-hidden rounded border border-[#D4D4D8] bg-white">
                                                            <img
                                                                src={meta?.url || `/storage/${path}`}
                                                                alt={meta?.label || 'Foto temuan'}
                                                                className="h-full w-full object-cover"
                                                            />
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleItemPhoto(idx, path)}
                                                                aria-label="Lepas foto"
                                                                className="absolute top-0.5 right-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-black/70 text-[10px] leading-none text-white hover:bg-black"
                                                            >
                                                                ×
                                                            </button>
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {isPicking && availablePhotos.length > 0 && (
                                            <div className="rounded-lg border border-[#D4D4D8] bg-white p-2.5">
                                                <p className="mb-2 text-[11px] font-medium text-slate-600">
                                                    Klik foto di bawah untuk menyertakan / melepas dari lampiran #{idx + 1}:
                                                </p>
                                                <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                                                    {availablePhotos.map((photo) => {
                                                        const checked = item.photo_paths.includes(photo.path);
                                                        return (
                                                            <button
                                                                key={photo.path}
                                                                type="button"
                                                                onClick={() => toggleItemPhoto(idx, photo.path)}
                                                                className={`group relative overflow-hidden rounded-md border text-left transition-all ${
                                                                    checked
                                                                        ? 'border-[#1B365D] ring-2 ring-[#1B365D]/30'
                                                                        : 'border-[#E4E4E7] opacity-80 hover:opacity-100'
                                                                }`}
                                                            >
                                                                <img src={photo.url} alt={photo.label} className="aspect-[4/3] w-full object-cover" />
                                                                <span className="block truncate bg-white px-1.5 py-1 text-[10px] text-slate-700">
                                                                    {photo.label}
                                                                </span>
                                                                {checked && (
                                                                    <span className="absolute top-1 right-1 flex h-4 w-4 items-center justify-center rounded-full bg-[#1B365D] text-[10px] font-bold text-white">
                                                                        ✓
                                                                    </span>
                                                                )}
                                                            </button>
                                                        );
                                                    })}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* Penandatangan, Cabang & Tembusan */}
                <details className="rounded-lg border border-[#E4E4E7] bg-[#FFFFFF] p-4">
                    <summary className="cursor-pointer text-xs font-semibold uppercase tracking-wider text-slate-600 select-none">
                        Pengaturan Penandatangan, Cabang &amp; Tembusan (CC)
                    </summary>
                    <div className="mt-3.5 space-y-3 border-t border-slate-100 pt-3.5">
                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                            <FormField label="Kota Surat" required>
                                <TextInput value={form.city} onChange={(e) => setField('city', e.target.value)} />
                            </FormField>
                            <FormField label="Nama Mall / Pengelola" required>
                                <TextInput value={form.mall_name} onChange={(e) => setField('mall_name', e.target.value)} />
                            </FormField>
                            <FormField label="Telepon / Ext Kantor">
                                <TextInput value={form.office_phone} onChange={(e) => setField('office_phone', e.target.value)} />
                            </FormField>
                        </div>

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            <FormField label="Penandatangan 1 (Hormat kami)" required>
                                <TextInput value={form.signer_left_name} onChange={(e) => setField('signer_left_name', e.target.value)} />
                            </FormField>
                            <FormField label="Jabatan Penandatangan 1" required>
                                <TextInput value={form.signer_left_position} onChange={(e) => setField('signer_left_position', e.target.value)} />
                            </FormField>
                            <FormField label="Penandatangan 2 (Mengetahui)" required>
                                <TextInput value={form.signer_right_name} onChange={(e) => setField('signer_right_name', e.target.value)} />
                            </FormField>
                            <FormField label="Jabatan Penandatangan 2" required>
                                <TextInput value={form.signer_right_position} onChange={(e) => setField('signer_right_position', e.target.value)} />
                            </FormField>
                        </div>

                        <FormField label="Tembusan / CC (1 baris per penerima)">
                            <Textarea
                                rows={3}
                                value={form.cc_text}
                                onChange={(e) => setField('cc_text', e.target.value)}
                            />
                        </FormField>
                    </div>
                </details>

                {/* Sinkronisasi CAPA */}
                <label className="flex items-start gap-2.5 rounded-lg border border-[#E4E4E7] bg-[#F8FAFC] px-3.5 py-2.5 text-xs text-slate-700 cursor-pointer">
                    <input
                        type="checkbox"
                        checked={Boolean(form.sync_capa_due_date)}
                        onChange={(e) => setField('sync_capa_due_date', e.target.checked)}
                        className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1B365D] focus:ring-[#1B365D]"
                    />
                    <span>
                        <strong className="font-semibold text-slate-900">Samakan tenggat temuan CAPA terbuka</strong> ke tanggal batas perbaikan surat ini ({form.due_date || '—'}). Temuan yang sudah terverifikasi tidak berubah.
                    </span>
                </label>

                <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                    <Button type="button" variant="secondary" disabled={saving} onClick={onClose}>
                        Batal
                    </Button>
                    <Button type="button" variant="secondary" loading={saving} onClick={() => handleSubmit(false)}>
                        {isLevelTwo && !existingLetter ? 'Terbitkan Teguran II' : 'Simpan Surat'}
                    </Button>
                    <Button type="button" loading={saving} onClick={() => handleSubmit(true)}>
                        {isLevelTwo && !existingLetter ? 'Terbitkan & Pratinjau PDF' : 'Simpan & Pratinjau PDF'}
                    </Button>
                </div>
            </div>
        </Modal>
    );
}

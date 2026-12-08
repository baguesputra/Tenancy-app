import { router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import Button from '@/Components/Form/Button';
import DateInput from '@/Components/Form/DateInput';
import FileInput from '@/Components/Form/FileInput';
import FormField from '@/Components/Form/FormField';
import SelectInput from '@/Components/Form/SelectInput';
import TextInput from '@/Components/Form/TextInput';
import Textarea from '@/Components/Form/Textarea';
import { IconDocument } from '@/Components/Icons';
import SlideOver from '@/Components/SlideOver';
import { ADDENDUM_STATUS_LABELS, CHANGE_TYPE_LABELS, toRoman } from '@/Constants/psmMeta';

const EMPTY_ADDENDUM = {
    addendum_number: '',
    change_type: 'penyesuaian_luas',
    title: '',
    summary: '',
    clause_details: '',
    status: 'draft',
    effective_date: '',
    signed_date: '',
    archive_location: '',
    notes: '',
};

export default function PsmAddendumModal({
    open,
    onClose,
    psmId,
    nextSequenceNo = 1,
    addendum = null,
    meta = null,
}) {
    const isEdit = Boolean(addendum?.id);
    const romanLabel = addendum?.roman_sequence ?? toRoman(nextSequenceNo);

    const [form, setForm] = useState(EMPTY_ADDENDUM);
    const [draftFile, setDraftFile] = useState(null);
    const [signedFile, setSignedFile] = useState(null);
    const [removeDraft, setRemoveDraft] = useState(false);
    const [removeSigned, setRemoveSigned] = useState(false);
    const [errors, setErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!open) return;

        if (addendum) {
            setForm({
                addendum_number: addendum.addendum_number ?? '',
                change_type: addendum.change_type ?? 'penyesuaian_luas',
                title: addendum.title ?? '',
                summary: addendum.summary ?? '',
                clause_details: addendum.clause_details ?? '',
                status: addendum.status ?? 'draft',
                effective_date: addendum.effective_date ?? '',
                signed_date: addendum.signed_date ?? '',
                archive_location: addendum.archive_location ?? '',
                notes: addendum.notes ?? '',
            });
        } else {
            setForm(EMPTY_ADDENDUM);
        }

        setDraftFile(null);
        setSignedFile(null);
        setRemoveDraft(false);
        setRemoveSigned(false);
        setErrors({});
    }, [open, addendum?.id]);

    const setField = (key, value) => {
        setForm((prev) => ({ ...prev, [key]: value }));
    };

    const statuses = meta?.addendum_statuses
        ? Object.entries(meta.addendum_statuses).map(([value, cfg]) => ({ value, label: cfg.label }))
        : Object.entries(ADDENDUM_STATUS_LABELS).map(([value, label]) => ({ value, label }));

    const changeTypes = meta?.change_types
        ? Object.entries(meta.change_types).map(([value, label]) => ({ value, label }))
        : Object.entries(CHANGE_TYPE_LABELS).map(([value, label]) => ({ value, label }));

    const handleSubmit = (e) => {
        e.preventDefault();
        setSubmitting(true);
        setErrors({});

        const fd = new FormData();
        Object.entries(form).forEach(([k, v]) => {
            if (v !== null && v !== undefined && v !== '') {
                fd.append(k, String(v));
            }
        });

        if (draftFile) fd.append('draft_file', draftFile);
        if (signedFile) fd.append('signed_file', signedFile);
        if (removeDraft) fd.append('remove_draft_file', '1');
        if (removeSigned) fd.append('remove_signed_file', '1');

        const url = isEdit
            ? `/psm-contracts/${psmId}/addendums/${addendum.id}`
            : `/psm-contracts/${psmId}/addendums`;

        router.post(url, fd, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                onClose?.();
            },
            onError: (err) => {
                setErrors(err ?? {});
            },
            onFinish: () => setSubmitting(false),
        });
    };

    return (
        <SlideOver
            open={open}
            onClose={onClose}
            maxWidth="max-w-2xl"
            title={isEdit ? `Edit Adendum ${romanLabel}` : `Tambah Adendum ${romanLabel}`}
            subtitle="Catat perubahan pasal terhadap PSM Induk. Draft Word/PDF dapat di-generate langsung setelah disimpan."
            icon={<IconDocument className="w-5 h-5" />}
            footer={(
                <div className="flex items-center justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
                        Batal
                    </Button>
                    <Button type="submit" form="psm-addendum-form" loading={submitting}>
                        {isEdit ? 'Simpan Adendum' : 'Tambah Adendum'}
                    </Button>
                </div>
            )}
        >
            <form id="psm-addendum-form" onSubmit={handleSubmit} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField
                        label="Nomor Adendum"
                        hint="Kosongkan untuk nomor otomatis"
                        error={errors.addendum_number}
                        compact
                    >
                        <TextInput
                            value={form.addendum_number ?? ''}
                            onChange={(e) => setField('addendum_number', e.target.value)}
                            placeholder="Otomatis jika dikosongkan"
                        />
                    </FormField>
                    <FormField label="Status" required error={errors.status} compact>
                        <SelectInput value={form.status ?? 'draft'} onChange={(e) => setField('status', e.target.value)}>
                            {statuses.map((s) => (
                                <option key={s.value} value={s.value}>{s.label}</option>
                            ))}
                        </SelectInput>
                    </FormField>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField label="Kategori Perubahan" required error={errors.change_type} compact>
                        <SelectInput value={form.change_type ?? 'penyesuaian_luas'} onChange={(e) => setField('change_type', e.target.value)}>
                            {changeTypes.map((c) => (
                                <option key={c.value} value={c.value}>{c.label}</option>
                            ))}
                        </SelectInput>
                    </FormField>
                    <FormField label="Perihal / Judul Adendum" required error={errors.title} compact>
                        <TextInput
                            value={form.title ?? ''}
                            onChange={(e) => setField('title', e.target.value)}
                            placeholder="Mis. Penyesuaian Luas Ruang Hasil Ukur Ulang"
                        />
                    </FormField>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField label="Tanggal Efektif" error={errors.effective_date} compact>
                        <DateInput value={form.effective_date ?? ''} onChange={(e) => setField('effective_date', e.target.value)} />
                    </FormField>
                    <FormField label="Tanggal TTD Final" error={errors.signed_date} compact>
                        <DateInput value={form.signed_date ?? ''} onChange={(e) => setField('signed_date', e.target.value)} />
                    </FormField>
                </div>

                <FormField label="Ringkasan Perubahan" required error={errors.summary} compact>
                    <Textarea
                        rows={3}
                        value={form.summary ?? ''}
                        onChange={(e) => setField('summary', e.target.value)}
                        placeholder="Jelaskan poin perubahan utama (mis. luas berubah dari 120 m² menjadi 126 m²)."
                    />
                </FormField>

                <FormField
                    label="Redaksi Perubahan Pasal (untuk Generate Draft DOCX & PDF)"
                    error={errors.clause_details}
                    compact
                >
                    <Textarea
                        rows={4}
                        value={form.clause_details ?? ''}
                        onChange={(e) => setField('clause_details', e.target.value)}
                        placeholder="Tuliskan redaksi bunyi pasal pengganti jika ingin dicetak lengkap di draft Adendum."
                    />
                </FormField>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField label="Lokasi Arsip Fisik" error={errors.archive_location} compact>
                        <TextInput value={form.archive_location ?? ''} onChange={(e) => setField('archive_location', e.target.value)} />
                    </FormField>
                    <FormField label="Catatan Internal Legal" error={errors.notes} compact>
                        <TextInput value={form.notes ?? ''} onChange={(e) => setField('notes', e.target.value)} />
                    </FormField>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <FormField label="Upload Draft Adendum (PDF/DOCX)" error={errors.draft_file} compact>
                        <FileInput
                            accept=".pdf,.doc,.docx"
                            maxSize={15 * 1024 * 1024}
                            file={draftFile}
                            currentFile={!removeDraft && addendum?.draft_file ? { name: addendum.draft_file.name, type: addendum.draft_file.type } : null}
                            canDeleteCurrent={!removeDraft && Boolean(addendum?.draft_file)}
                            onChange={(e) => {
                                setDraftFile(e.target.files?.[0] ?? null);
                                setRemoveDraft(false);
                            }}
                            onClear={() => {
                                setDraftFile(null);
                                if (addendum?.draft_file) setRemoveDraft(true);
                            }}
                        />
                    </FormField>
                    <FormField label="Upload Scan TTD Final (PDF)" error={errors.signed_file} compact>
                        <FileInput
                            accept=".pdf"
                            maxSize={15 * 1024 * 1024}
                            file={signedFile}
                            currentFile={!removeSigned && addendum?.signed_file ? { name: addendum.signed_file.name, type: 'pdf' } : null}
                            canDeleteCurrent={!removeSigned && Boolean(addendum?.signed_file)}
                            onChange={(e) => {
                                setSignedFile(e.target.files?.[0] ?? null);
                                setRemoveSigned(false);
                            }}
                            onClear={() => {
                                setSignedFile(null);
                                if (addendum?.signed_file) setRemoveSigned(true);
                            }}
                        />
                    </FormField>
                </div>
            </form>
        </SlideOver>
    );
}

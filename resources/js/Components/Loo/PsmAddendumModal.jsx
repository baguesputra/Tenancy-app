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

const EMPTY_PROFILE_CHANGES = {
    brand_name: '',
    trade_name: '',
    legal_entity_name: '',
    entity_type: '',
    akta_date: '',
    akta_perubahan_date: '',
    legal_pic_name: '',
    legal_pic_phone: '',
    legal_pic_email: '',
};

const LEGAL_DOC_SLOTS = [
    { key: 'npwp', label: 'NPWP' },
    { key: 'nib', label: 'NIB' },
    { key: 'sk_pendirian', label: 'SK Pendirian' },
    { key: 'akta_perubahan_terakhir', label: 'Akta Perubahan Terakhir' },
    { key: 'surat_kuasa', label: 'Surat Kuasa' },
    { key: 'ktp', label: 'KTP' },
    { key: 'ktp_badan_hukum', label: 'KTP Penerima Kuasa' },
];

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
    const isSignedLocked = Boolean(addendum?.id && addendum?.status === 'signed');
    const romanLabel = addendum?.roman_sequence ?? toRoman(nextSequenceNo);

    const [form, setForm] = useState(EMPTY_ADDENDUM);
    const [profileChanges, setProfileChanges] = useState(EMPTY_PROFILE_CHANGES);
    const [legalDocFiles, setLegalDocFiles] = useState({});
    const [removeLegalDocs, setRemoveLegalDocs] = useState({});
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
            const pc = addendum.profile_changes ?? {};
            setProfileChanges({
                brand_name: pc.brand_name ?? '',
                trade_name: pc.trade_name ?? '',
                legal_entity_name: pc.legal_entity_name ?? '',
                entity_type: pc.entity_type ?? '',
                akta_date: pc.akta_date ?? '',
                akta_perubahan_date: pc.akta_perubahan_date ?? '',
                legal_pic_name: pc.legal_pic_name ?? '',
                legal_pic_phone: pc.legal_pic_phone ?? '',
                legal_pic_email: pc.legal_pic_email ?? '',
            });
        } else {
            setForm(EMPTY_ADDENDUM);
            setProfileChanges(EMPTY_PROFILE_CHANGES);
        }

        setLegalDocFiles({});
        setRemoveLegalDocs({});
        setDraftFile(null);
        setSignedFile(null);
        setRemoveDraft(false);
        setRemoveSigned(false);
        setErrors({});
    }, [open, addendum?.id]);

    const setField = (key, value) => {
        setForm((prev) => ({ ...prev, [key]: value }));
    };

    const setProfileField = (key, value) => {
        setProfileChanges((prev) => ({ ...prev, [key]: value }));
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

        if (form.change_type === 'perubahan_badan_hukum') {
            Object.entries(profileChanges).forEach(([k, v]) => {
                if (isEdit || (v !== null && v !== undefined && String(v).trim() !== '')) {
                    fd.append(`profile_changes[${k}]`, v ?? '');
                }
            });
            Object.entries(legalDocFiles).forEach(([docKey, file]) => {
                if (file) fd.append(`legal_doc_files[${docKey}]`, file);
            });
            Object.entries(removeLegalDocs).forEach(([docKey, removed]) => {
                if (removed) fd.append('remove_legal_docs[]', docKey);
            });
        }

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

                {form.change_type === 'perubahan_badan_hukum' && (
                    <div className="rounded-lg border border-[#E4E4E7] bg-white p-4 space-y-3.5">
                        <div>
                            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                                Pembaruan Profil &amp; Berkas Legalitas Tenant (Opsional)
                            </h3>
                            <p className="mt-0.5 text-[11px] text-slate-500 leading-relaxed">
                                Isi hanya data atau berkas yang berubah. Perubahan baru otomatis diterapkan ke Profil Tenant saat status Adendum = Ditandatangani; data LOO awal tetap terjaga sebagai arsip.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <FormField compact label="Nama Brand / Toko Baru" error={errors['profile_changes.brand_name']} className="mb-0">
                                <TextInput
                                    value={profileChanges.brand_name}
                                    onChange={(e) => setProfileField('brand_name', e.target.value)}
                                    placeholder="Kosongkan jika tetap"
                                />
                            </FormField>
                            <FormField compact label="Nama Dagang / Merk Baru" error={errors['profile_changes.trade_name']} className="mb-0">
                                <TextInput
                                    value={profileChanges.trade_name}
                                    onChange={(e) => setProfileField('trade_name', e.target.value)}
                                    placeholder="Kosongkan jika tetap"
                                />
                            </FormField>
                            <FormField compact label="Nama Badan Hukum Baru" error={errors['profile_changes.legal_entity_name']} className="mb-0">
                                <TextInput
                                    value={profileChanges.legal_entity_name}
                                    onChange={(e) => setProfileField('legal_entity_name', e.target.value)}
                                    placeholder="Mis. PT Baru Sejahtera"
                                />
                            </FormField>
                            <FormField compact label="Jenis Badan Hukum Baru" error={errors['profile_changes.entity_type']} className="mb-0">
                                <SelectInput
                                    value={profileChanges.entity_type}
                                    onChange={(e) => setProfileField('entity_type', e.target.value)}
                                >
                                    <option value="">Tidak berubah...</option>
                                    <option value="PT">PT</option>
                                    <option value="CV">CV</option>
                                    <option value="Perorangan">Perorangan</option>
                                </SelectInput>
                            </FormField>
                            <FormField compact label="Tgl SK Pendirian" error={errors['profile_changes.akta_date']} className="mb-0">
                                <DateInput
                                    value={profileChanges.akta_date}
                                    onChange={(e) => setProfileField('akta_date', e.target.value)}
                                />
                            </FormField>
                            <FormField compact label="Tgl Akta Perubahan Terakhir" error={errors['profile_changes.akta_perubahan_date']} className="mb-0">
                                <DateInput
                                    value={profileChanges.akta_perubahan_date}
                                    onChange={(e) => setProfileField('akta_perubahan_date', e.target.value)}
                                />
                            </FormField>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <FormField compact label="PIC Legal Nama" error={errors['profile_changes.legal_pic_name']} className="mb-0">
                                <TextInput
                                    value={profileChanges.legal_pic_name}
                                    onChange={(e) => setProfileField('legal_pic_name', e.target.value)}
                                    placeholder="Opsional"
                                />
                            </FormField>
                            <FormField compact label="PIC Legal Telp" error={errors['profile_changes.legal_pic_phone']} className="mb-0">
                                <TextInput
                                    value={profileChanges.legal_pic_phone}
                                    onChange={(e) => setProfileField('legal_pic_phone', e.target.value)}
                                    placeholder="Opsional"
                                />
                            </FormField>
                            <FormField compact label="PIC Legal Email" error={errors['profile_changes.legal_pic_email']} className="mb-0">
                                <TextInput
                                    type="email"
                                    value={profileChanges.legal_pic_email}
                                    onChange={(e) => setProfileField('legal_pic_email', e.target.value)}
                                    placeholder="Opsional"
                                />
                            </FormField>
                        </div>

                        <div className="pt-1 border-t border-[#ECECEF] space-y-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                Berkas Legalitas Pengganti (PDF / JPG / PNG, maks 5 MB)
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {LEGAL_DOC_SLOTS.map((slot) => {
                                    const existingDoc = addendum?.profile_changes?.legal_docs?.[slot.key] ?? null;
                                    const activeExisting = !removeLegalDocs[slot.key] ? existingDoc : null;

                                    return (
                                        <FormField
                                            key={slot.key}
                                            compact
                                            label={slot.label}
                                            error={errors[`legal_doc_files.${slot.key}`]}
                                            className="mb-0"
                                        >
                                            <FileInput
                                                compact
                                                accept=".pdf,.jpg,.jpeg,.png"
                                                maxSize={5 * 1024 * 1024}
                                                file={legalDocFiles[slot.key] ?? null}
                                                currentFile={activeExisting ? { name: activeExisting.name, type: activeExisting.is_pdf ? 'pdf' : 'image' } : null}
                                                readOnly={isSignedLocked && Boolean(activeExisting)}
                                                canDeleteCurrent={!isSignedLocked && Boolean(activeExisting)}
                                                onChange={(e) => {
                                                    const picked = e.target.files?.[0] ?? null;
                                                    setLegalDocFiles((prev) => ({ ...prev, [slot.key]: picked }));
                                                    if (picked) {
                                                        setRemoveLegalDocs((prev) => ({ ...prev, [slot.key]: false }));
                                                    }
                                                }}
                                                onClear={() => {
                                                    setLegalDocFiles((prev) => ({ ...prev, [slot.key]: null }));
                                                    if (existingDoc && !isSignedLocked) {
                                                        setRemoveLegalDocs((prev) => ({ ...prev, [slot.key]: true }));
                                                    }
                                                }}
                                            />
                                        </FormField>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                )}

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

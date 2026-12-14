import { router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import Button from '@/Components/Form/Button';
import DateInput from '@/Components/Form/DateInput';
import FileInput from '@/Components/Form/FileInput';
import FormField from '@/Components/Form/FormField';
import SelectInput from '@/Components/Form/SelectInput';
import TextInput from '@/Components/Form/TextInput';
import Textarea from '@/Components/Form/Textarea';
import { IconDocument, IconLock } from '@/Components/Icons';
import SlideOver from '@/Components/SlideOver';
import {
    ADDENDUM_STATUS_LABELS,
    CHANGE_TYPE_LABELS,
    TERMINATION_REASON_LABELS,
    TRANSFER_TYPE_LABELS,
    toRoman,
} from '@/Constants/psmMeta';
import { formatDateID } from '@/utils/format';

const EMPTY_PROFILE_CHANGES = {
    brand_name: '',
    trade_name: '',
    legal_entity_name: '',
    entity_type: '',
    akta_pendirian_date: '',
    akta_date: '',
    akta_perubahan_date: '',
    sk_akta_perubahan_date: '',
    legal_pic_name: '',
    legal_pic_phone: '',
    legal_pic_email: '',
    second_party_name: '',
    second_party_position: '',
    second_party_address: '',
};

const EMPTY_CHANGE_PAYLOAD = {
    new_end_date: '',
    duration_label: '',
    rent_notes: '',
    transfer_type: '',
    termination_reason: '',
    handover_notes: '',
};

const LEGAL_DOC_SLOTS = [
    { key: 'npwp', label: 'NPWP' },
    { key: 'nib', label: 'NIB' },
    { key: 'akta_pendirian', label: 'Akta Pendirian' },
    { key: 'sk_pendirian', label: 'SK Pendirian' },
    { key: 'akta_perubahan_terakhir', label: 'Akta Perubahan Terakhir' },
    { key: 'sk_akta_perubahan', label: 'SK Akta Perubahan' },
    { key: 'ktp', label: 'KTP' },
    { key: 'surat_kuasa', label: 'Surat Kuasa' },
    { key: 'ktp_badan_hukum', label: 'KTP Penerima Kuasa' },
];

const EMPTY_ADDENDUM = {
    addendum_number: '',
    change_type: 'perpanjangan_sewa',
    title: '',
    summary: '',
    clause_details: '',
    status: 'draft',
    effective_date: '',
    signed_date: '',
    archive_location: '',
    notes: '',
};

const TITLE_PLACEHOLDERS = {
    perpanjangan_sewa: 'Mis. Perpanjangan Masa Sewa s.d. 31 Desember 2029',
    perubahan_badan_hukum: 'Mis. Pengalihan Badan Hukum / Pemilik ke PT Baru',
    pemberhentian_tenant: 'Mis. Kesepakatan Pengakhiran Sewa Lebih Awal',
    perubahan_pasal_lainnya: 'Mis. Penyesuaian Ketentuan Tambahan',
};

const SUMMARY_PLACEHOLDERS = {
    perpanjangan_sewa: 'Jelaskan periode perpanjangan baru dan catatan penyesuaian sewa bila ada.',
    perubahan_badan_hukum: 'Jelaskan alasan pengalihan PT / Pemilik / Brand dan pihak penerimanya.',
    pemberhentian_tenant: 'Jelaskan kesepakatan pengakhiran kontrak, tanggal keluar efektif, dan penyelesaian kewajiban.',
    perubahan_pasal_lainnya: 'Jelaskan poin perubahan ketentuan terhadap PSM Induk.',
};

export default function PsmAddendumModal({
    open,
    onClose,
    psmId,
    psm = null,
    nextSequenceNo = 1,
    addendum = null,
    meta = null,
}) {
    const isEdit = Boolean(addendum?.id);
    const isSignedLocked = Boolean(addendum?.id && addendum?.status === 'signed');
    const romanLabel = addendum?.roman_sequence ?? toRoman(nextSequenceNo);
    const resolvedPsmId = psm?.id ?? psmId;

    const [form, setForm] = useState(EMPTY_ADDENDUM);
    const [changePayload, setChangePayload] = useState(EMPTY_CHANGE_PAYLOAD);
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
                change_type: addendum.change_type ?? 'perpanjangan_sewa',
                title: addendum.title ?? '',
                summary: addendum.summary ?? '',
                clause_details: addendum.clause_details ?? '',
                status: addendum.status ?? 'draft',
                effective_date: addendum.effective_date ?? '',
                signed_date: addendum.signed_date ?? '',
                archive_location: addendum.archive_location ?? '',
                notes: addendum.notes ?? '',
            });
            const cp = addendum.change_payload ?? {};
            setChangePayload({
                new_end_date: cp.new_end_date ?? '',
                duration_label: cp.duration_label ?? '',
                rent_notes: cp.rent_notes ?? '',
                transfer_type: cp.transfer_type ?? '',
                termination_reason: cp.termination_reason ?? '',
                handover_notes: cp.handover_notes ?? '',
            });
            const pc = addendum.profile_changes ?? {};
            setProfileChanges({
                brand_name: pc.brand_name ?? '',
                trade_name: pc.trade_name ?? '',
                legal_entity_name: pc.legal_entity_name ?? '',
                entity_type: pc.entity_type ?? '',
                akta_pendirian_date: pc.akta_pendirian_date ?? '',
                akta_date: pc.akta_date ?? '',
                akta_perubahan_date: pc.akta_perubahan_date ?? '',
                sk_akta_perubahan_date: pc.sk_akta_perubahan_date ?? '',
                legal_pic_name: pc.legal_pic_name ?? '',
                legal_pic_phone: pc.legal_pic_phone ?? '',
                legal_pic_email: pc.legal_pic_email ?? '',
                second_party_name: pc.second_party_name ?? '',
                second_party_position: pc.second_party_position ?? '',
                second_party_address: pc.second_party_address ?? '',
            });
        } else {
            setForm(EMPTY_ADDENDUM);
            setChangePayload(EMPTY_CHANGE_PAYLOAD);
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

    const setPayloadField = (key, value) => {
        setChangePayload((prev) => ({ ...prev, [key]: value }));
    };

    const setProfileField = (key, value) => {
        setProfileChanges((prev) => ({ ...prev, [key]: value }));
    };

    const statuses = meta?.addendum_statuses
        ? Object.entries(meta.addendum_statuses).map(([value, cfg]) => ({ value, label: cfg.label }))
        : Object.entries(ADDENDUM_STATUS_LABELS).map(([value, label]) => ({ value, label }));

    const baseChangeTypes = meta?.change_types
        ? Object.entries(meta.change_types).map(([value, label]) => ({ value, label }))
        : Object.entries(CHANGE_TYPE_LABELS).map(([value, label]) => ({ value, label }));

    const changeTypes = addendum?.change_type && !baseChangeTypes.some((c) => c.value === addendum.change_type)
        ? [...baseChangeTypes, { value: addendum.change_type, label: addendum.change_type_label || addendum.change_type }]
        : baseChangeTypes;

    const transferTypes = meta?.transfer_types
        ? Object.entries(meta.transfer_types).map(([value, label]) => ({ value, label }))
        : Object.entries(TRANSFER_TYPE_LABELS).map(([value, label]) => ({ value, label }));

    const terminationReasons = meta?.termination_reasons
        ? Object.entries(meta.termination_reasons).map(([value, label]) => ({ value, label }))
        : Object.entries(TERMINATION_REASON_LABELS).map(([value, label]) => ({ value, label }));

    const payloadKeysForType = (changeType) => {
        if (changeType === 'perpanjangan_sewa') return ['new_end_date', 'duration_label', 'rent_notes'];
        if (changeType === 'perubahan_badan_hukum') return ['transfer_type'];
        if (changeType === 'pemberhentian_tenant') return ['termination_reason', 'handover_notes'];
        return [];
    };

    const handleSubmit = (e) => {
        e.preventDefault();
        setSubmitting(true);
        setErrors({});

        const fd = new FormData();

        if (isSignedLocked) {
            fd.append('status', addendum.status ?? 'signed');
            fd.append('change_type', addendum.change_type);
            fd.append('title', addendum.title ?? '');
            fd.append('summary', addendum.summary ?? '');
            fd.append('archive_location', form.archive_location ?? '');
            fd.append('notes', form.notes ?? '');
            if (!addendum?.signed_file && signedFile) {
                fd.append('signed_file', signedFile);
            }
        } else {
            const nullableKeys = new Set([
                'addendum_number',
                'clause_details',
                'effective_date',
                'signed_date',
                'archive_location',
                'notes',
            ]);

            Object.entries(form).forEach(([k, v]) => {
                if (isEdit && nullableKeys.has(k)) {
                    fd.append(k, v ?? '');
                } else if (v !== null && v !== undefined && v !== '') {
                    fd.append(k, String(v));
                }
            });

            if (draftFile) fd.append('draft_file', draftFile);
            if (signedFile) fd.append('signed_file', signedFile);
            if (removeDraft) fd.append('remove_draft_file', '1');
            if (removeSigned) fd.append('remove_signed_file', '1');

            const activePayloadKeys = payloadKeysForType(form.change_type);
            activePayloadKeys.forEach((k) => {
                const v = changePayload[k];
                if (isEdit || (v !== null && v !== undefined && String(v).trim() !== '')) {
                    fd.append(`change_payload[${k}]`, v ?? '');
                }
            });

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
        }

        const url = isEdit
            ? `/psm-contracts/${resolvedPsmId}/addendums/${addendum.id}`
            : `/psm-contracts/${resolvedPsmId}/addendums`;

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

    const modalTitle = isSignedLocked
        ? `Detail & Arsip Adendum ${romanLabel}`
        : (isEdit ? `Edit Adendum ${romanLabel}` : `Tambah Adendum ${romanLabel}`);

    return (
        <SlideOver
            open={open}
            onClose={onClose}
            maxWidth="max-w-2xl"
            title={modalTitle}
            subtitle={isSignedLocked
                ? 'Adendum sudah ditandatangani; substansi dikunci untuk menjaga keutuhan riwayat kontrak.'
                : 'Catat perubahan kontrak terhadap PSM Induk. Draft Word/PDF dapat di-generate langsung setelah disimpan.'}
            icon={<IconDocument className="w-5 h-5" />}
            footer={(
                <div className="flex items-center justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
                        Batal
                    </Button>
                    <Button type="submit" form="psm-addendum-form" loading={submitting}>
                        {isSignedLocked ? 'Simpan Arsip' : (isEdit ? 'Simpan Adendum' : 'Tambah Adendum')}
                    </Button>
                </div>
            )}
        >
            <form id="psm-addendum-form" onSubmit={handleSubmit} className="space-y-4">
                {isSignedLocked && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900 flex items-start gap-2.5">
                        <IconLock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                            Substansi Adendum <strong>Ditandatangani</strong> terkunci. Hanya <strong>Lokasi Arsip Fisik</strong>, <strong>Catatan Internal Legal</strong>, dan unggah perdana <strong>Scan TTD Final</strong> yang dapat diperbarui. Untuk perubahan baru, buat Adendum berikutnya.
                        </span>
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField
                        label="Nomor Adendum"
                        hint="Kosongkan untuk nomor otomatis"
                        error={errors.addendum_number}
                        compact
                    >
                        <TextInput
                            value={form.addendum_number ?? ''}
                            disabled={isSignedLocked}
                            onChange={(e) => setField('addendum_number', e.target.value)}
                            placeholder="Otomatis jika dikosongkan"
                        />
                    </FormField>
                    <FormField label="Status" required error={errors.status} compact>
                        <SelectInput
                            value={form.status ?? 'draft'}
                            disabled={isSignedLocked}
                            onChange={(e) => setField('status', e.target.value)}
                        >
                            {statuses.map((s) => (
                                <option key={s.value} value={s.value}>{s.label}</option>
                            ))}
                        </SelectInput>
                    </FormField>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField label="Kategori Adendum" required error={errors.change_type} compact>
                        <SelectInput
                            value={form.change_type ?? 'perpanjangan_sewa'}
                            disabled={isSignedLocked}
                            onChange={(e) => setField('change_type', e.target.value)}
                        >
                            {changeTypes.map((c) => (
                                <option key={c.value} value={c.value}>{c.label}</option>
                            ))}
                        </SelectInput>
                    </FormField>
                    <FormField label="Perihal / Judul Adendum" required error={errors.title} compact>
                        <TextInput
                            value={form.title ?? ''}
                            disabled={isSignedLocked}
                            onChange={(e) => setField('title', e.target.value)}
                            placeholder={TITLE_PLACEHOLDERS[form.change_type] ?? 'Tuliskan perihal Adendum'}
                        />
                    </FormField>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField
                        label="Tanggal Efektif"
                        required={form.change_type === 'pemberhentian_tenant' && form.status === 'signed'}
                        error={errors.effective_date}
                        compact
                    >
                        <DateInput
                            value={form.effective_date ?? ''}
                            disabled={isSignedLocked}
                            onChange={(e) => setField('effective_date', e.target.value)}
                        />
                    </FormField>
                    <FormField label="Tanggal TTD Final" error={errors.signed_date} compact>
                        <DateInput
                            value={form.signed_date ?? ''}
                            disabled={isSignedLocked}
                            onChange={(e) => setField('signed_date', e.target.value)}
                        />
                    </FormField>
                </div>

                <FormField label="Ringkasan Perubahan" required error={errors.summary} compact>
                    <Textarea
                        rows={3}
                        value={form.summary ?? ''}
                        disabled={isSignedLocked}
                        onChange={(e) => setField('summary', e.target.value)}
                        placeholder={SUMMARY_PLACEHOLDERS[form.change_type] ?? 'Jelaskan poin perubahan utama.'}
                    />
                </FormField>

                {/* Panel khusus: Perpanjangan Sewa */}
                {form.change_type === 'perpanjangan_sewa' && (
                    <div className="rounded-lg border border-[#E4E4E7] bg-white p-4 space-y-3">
                        <div>
                            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                                Detail Perpanjangan Sewa
                            </h3>
                            <p className="mt-0.5 text-[11px] text-slate-500 leading-relaxed">
                                {psm?.effective_end_date
                                    ? `Masa berakhir kontrak saat ini: ${formatDateID(psm.effective_end_date)}. `
                                    : ''}
                                Saat Adendum berstatus <strong>Ditandatangani</strong>, tanggal berakhir PSM &amp; data sewa aktif otomatis diperpanjang.
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField
                                compact
                                label="Tanggal Berakhir Baru"
                                required={form.status === 'signed'}
                                error={errors['change_payload.new_end_date']}
                                className="mb-0"
                            >
                                <DateInput
                                    value={changePayload.new_end_date}
                                    disabled={isSignedLocked}
                                    onChange={(e) => setPayloadField('new_end_date', e.target.value)}
                                />
                            </FormField>
                            <FormField
                                compact
                                label="Durasi / Keterangan Periode"
                                error={errors['change_payload.duration_label']}
                                className="mb-0"
                            >
                                <TextInput
                                    value={changePayload.duration_label}
                                    disabled={isSignedLocked}
                                    onChange={(e) => setPayloadField('duration_label', e.target.value)}
                                    placeholder="Mis. 2 Tahun (Opsional)"
                                />
                            </FormField>
                        </div>

                        <FormField
                            compact
                            label="Catatan Ketentuan Sewa / Harga"
                            error={errors['change_payload.rent_notes']}
                            className="mb-0"
                        >
                            <Textarea
                                rows={2}
                                value={changePayload.rent_notes}
                                disabled={isSignedLocked}
                                onChange={(e) => setPayloadField('rent_notes', e.target.value)}
                                placeholder="Opsional: catat tarif sewa, eskalasi, atau penyesuaian termin periode baru."
                            />
                        </FormField>
                    </div>
                )}

                {/* Panel khusus: Perubahan PT / Pemilik */}
                {form.change_type === 'perubahan_badan_hukum' && (
                    <div className="rounded-lg border border-[#E4E4E7] bg-white p-4 space-y-3.5">
                        <div>
                            <h3 className="text-xs font-bold uppercase tracking-wide text-slate-800">
                                Pembaruan PT / Pemilik &amp; Berkas Legalitas (Opsional)
                            </h3>
                            <p className="mt-0.5 text-[11px] text-slate-500 leading-relaxed">
                                Isi hanya data atau berkas yang berubah. Saat status Adendum = <strong>Ditandatangani</strong>, perubahan otomatis memperbarui Profil Tenant serta data Pihak Kedua di PSM Induk; arsip LOO awal tetap terjaga.
                            </p>
                        </div>

                        <FormField
                            compact
                            label="Jenis Pengalihan"
                            error={errors['change_payload.transfer_type']}
                            className="mb-0"
                        >
                            <SelectInput
                                value={changePayload.transfer_type}
                                disabled={isSignedLocked}
                                onChange={(e) => setPayloadField('transfer_type', e.target.value)}
                            >
                                <option value="">Pilih jenis pengalihan (opsional)...</option>
                                {transferTypes.map((t) => (
                                    <option key={t.value} value={t.value}>{t.label}</option>
                                ))}
                            </SelectInput>
                        </FormField>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <FormField compact label="Nama Brand / Toko Baru" error={errors['profile_changes.brand_name']} className="mb-0">
                                <TextInput
                                    value={profileChanges.brand_name}
                                    disabled={isSignedLocked}
                                    onChange={(e) => setProfileField('brand_name', e.target.value)}
                                    placeholder="Kosongkan jika tetap"
                                />
                            </FormField>
                            <FormField compact label="Nama Dagang / Merk Baru" error={errors['profile_changes.trade_name']} className="mb-0">
                                <TextInput
                                    value={profileChanges.trade_name}
                                    disabled={isSignedLocked}
                                    onChange={(e) => setProfileField('trade_name', e.target.value)}
                                    placeholder="Kosongkan jika tetap"
                                />
                            </FormField>
                            <FormField compact label="Nama Badan Hukum Baru" error={errors['profile_changes.legal_entity_name']} className="mb-0">
                                <TextInput
                                    value={profileChanges.legal_entity_name}
                                    disabled={isSignedLocked}
                                    onChange={(e) => setProfileField('legal_entity_name', e.target.value)}
                                    placeholder={psm?.second_party_entity ? `Saat ini: ${psm.second_party_entity}` : 'Mis. PT Baru Sejahtera'}
                                />
                            </FormField>
                            <FormField compact label="Jenis Badan Hukum Baru" error={errors['profile_changes.entity_type']} className="mb-0">
                                <SelectInput
                                    value={profileChanges.entity_type}
                                    disabled={isSignedLocked}
                                    onChange={(e) => setProfileField('entity_type', e.target.value)}
                                >
                                    <option value="">Tidak berubah...</option>
                                    <option value="PT">PT</option>
                                    <option value="CV">CV</option>
                                    <option value="Perorangan">Perorangan</option>
                                </SelectInput>
                            </FormField>
                            <FormField compact label="Tgl Akta Pendirian" error={errors['profile_changes.akta_pendirian_date']} className="mb-0">
                                <DateInput
                                    value={profileChanges.akta_pendirian_date}
                                    disabled={isSignedLocked}
                                    onChange={(e) => setProfileField('akta_pendirian_date', e.target.value)}
                                />
                            </FormField>
                            <FormField compact label="Tgl SK Pendirian" error={errors['profile_changes.akta_date']} className="mb-0">
                                <DateInput
                                    value={profileChanges.akta_date}
                                    disabled={isSignedLocked}
                                    onChange={(e) => setProfileField('akta_date', e.target.value)}
                                />
                            </FormField>
                            <FormField compact label="Tgl Akta Perubahan Terakhir" error={errors['profile_changes.akta_perubahan_date']} className="mb-0">
                                <DateInput
                                    value={profileChanges.akta_perubahan_date}
                                    disabled={isSignedLocked}
                                    onChange={(e) => setProfileField('akta_perubahan_date', e.target.value)}
                                />
                            </FormField>
                            <FormField compact label="Tgl SK Akta Perubahan" error={errors['profile_changes.sk_akta_perubahan_date']} className="mb-0">
                                <DateInput
                                    value={profileChanges.sk_akta_perubahan_date}
                                    disabled={isSignedLocked}
                                    onChange={(e) => setProfileField('sk_akta_perubahan_date', e.target.value)}
                                />
                            </FormField>
                        </div>

                        <div className="pt-1 border-t border-[#ECECEF] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <FormField compact label="Nama Pemilik / Penandatangan Baru" error={errors['profile_changes.second_party_name']} className="mb-0">
                                <TextInput
                                    value={profileChanges.second_party_name}
                                    disabled={isSignedLocked}
                                    onChange={(e) => setProfileField('second_party_name', e.target.value)}
                                    placeholder={psm?.second_party_name ? `Saat ini: ${psm.second_party_name}` : 'Opsional'}
                                />
                            </FormField>
                            <FormField compact label="Jabatan Baru (Pihak II)" error={errors['profile_changes.second_party_position']} className="mb-0">
                                <TextInput
                                    value={profileChanges.second_party_position}
                                    disabled={isSignedLocked}
                                    onChange={(e) => setProfileField('second_party_position', e.target.value)}
                                    placeholder={psm?.second_party_position ? `Saat ini: ${psm.second_party_position}` : 'Mis. Direktur Utama'}
                                />
                            </FormField>
                            <FormField compact label="Alamat Perusahaan Baru" error={errors['profile_changes.second_party_address']} className="mb-0 sm:col-span-2">
                                <TextInput
                                    value={profileChanges.second_party_address}
                                    disabled={isSignedLocked}
                                    onChange={(e) => setProfileField('second_party_address', e.target.value)}
                                    placeholder={psm?.second_party_address ? `Saat ini: ${psm.second_party_address}` : 'Kosongkan jika tetap'}
                                />
                            </FormField>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                            <FormField compact label="PIC Legal Nama" error={errors['profile_changes.legal_pic_name']} className="mb-0">
                                <TextInput
                                    value={profileChanges.legal_pic_name}
                                    disabled={isSignedLocked}
                                    onChange={(e) => setProfileField('legal_pic_name', e.target.value)}
                                    placeholder="Opsional"
                                />
                            </FormField>
                            <FormField compact label="PIC Legal Telp" error={errors['profile_changes.legal_pic_phone']} className="mb-0">
                                <TextInput
                                    value={profileChanges.legal_pic_phone}
                                    disabled={isSignedLocked}
                                    onChange={(e) => setProfileField('legal_pic_phone', e.target.value)}
                                    placeholder="Opsional"
                                />
                            </FormField>
                            <FormField compact label="PIC Legal Email" error={errors['profile_changes.legal_pic_email']} className="mb-0">
                                <TextInput
                                    type="email"
                                    value={profileChanges.legal_pic_email}
                                    disabled={isSignedLocked}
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
                                                readOnly={isSignedLocked}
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

                {/* Panel khusus: Pemberhentian Tenant */}
                {form.change_type === 'pemberhentian_tenant' && (
                    <div className="rounded-lg border border-rose-200 bg-rose-50/40 p-4 space-y-3">
                        <div>
                            <h3 className="text-xs font-bold uppercase tracking-wide text-rose-900">
                                Detail Pemberhentian Tenant / Pengakhiran Sewa
                            </h3>
                            <p className="mt-0.5 text-[11px] text-rose-800/90 leading-relaxed">
                                Isi <strong>Tanggal Efektif</strong> di atas sebagai tanggal keluar resmi. Saat berstatus <strong>Ditandatangani</strong>, PSM Induk &amp; unit terkait otomatis berubah menjadi <strong>Diakhiri</strong> (mengunci pembuatan Adendum baru tanpa memengaruhi unit lain jika tenant multi-unit).
                            </p>
                        </div>

                        <FormField
                            compact
                            label="Alasan Pemberhentian"
                            error={errors['change_payload.termination_reason']}
                            className="mb-0"
                        >
                            <SelectInput
                                value={changePayload.termination_reason}
                                disabled={isSignedLocked}
                                onChange={(e) => setPayloadField('termination_reason', e.target.value)}
                            >
                                <option value="">Pilih alasan (opsional)...</option>
                                {terminationReasons.map((r) => (
                                    <option key={r.value} value={r.value}>{r.label}</option>
                                ))}
                            </SelectInput>
                        </FormField>

                        <FormField
                            compact
                            label="Catatan Penyelesaian / Handover Unit"
                            error={errors['change_payload.handover_notes']}
                            className="mb-0"
                        >
                            <Textarea
                                rows={2}
                                value={changePayload.handover_notes}
                                disabled={isSignedLocked}
                                onChange={(e) => setPayloadField('handover_notes', e.target.value)}
                                placeholder="Opsional: nomor BA serah terima, pengosongan unit, penyelesaian deposit atau tunggakan."
                            />
                        </FormField>
                    </div>
                )}

                <FormField
                    label="Redaksi Perubahan Pasal (untuk Generate Draft DOCX & PDF)"
                    error={errors.clause_details}
                    compact
                >
                    <Textarea
                        rows={4}
                        value={form.clause_details ?? ''}
                        disabled={isSignedLocked}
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
                            readOnly={isSignedLocked}
                            canDeleteCurrent={!isSignedLocked && !removeDraft && Boolean(addendum?.draft_file)}
                            onChange={(e) => {
                                setDraftFile(e.target.files?.[0] ?? null);
                                setRemoveDraft(false);
                            }}
                            onClear={() => {
                                setDraftFile(null);
                                if (addendum?.draft_file && !isSignedLocked) setRemoveDraft(true);
                            }}
                        />
                    </FormField>
                    <FormField label="Upload Scan TTD Final (PDF)" error={errors.signed_file} compact>
                        <FileInput
                            accept=".pdf"
                            maxSize={15 * 1024 * 1024}
                            file={signedFile}
                            currentFile={!removeSigned && addendum?.signed_file ? { name: addendum.signed_file.name, type: 'pdf' } : null}
                            readOnly={isSignedLocked && Boolean(addendum?.signed_file)}
                            canDeleteCurrent={!isSignedLocked && !removeSigned && Boolean(addendum?.signed_file)}
                            onChange={(e) => {
                                setSignedFile(e.target.files?.[0] ?? null);
                                setRemoveSigned(false);
                            }}
                            onClear={() => {
                                setSignedFile(null);
                                if (addendum?.signed_file && !isSignedLocked) setRemoveSigned(true);
                            }}
                        />
                    </FormField>
                </div>
            </form>
        </SlideOver>
    );
}

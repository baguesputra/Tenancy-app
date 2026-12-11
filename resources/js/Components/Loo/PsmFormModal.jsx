import { router } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import Button from '@/Components/Form/Button';
import DateInput from '@/Components/Form/DateInput';
import DateRangeInput, { CONTRACT_RANGE_PRESETS } from '@/Components/Form/DateRangeInput';
import FileInput from '@/Components/Form/FileInput';
import FormField from '@/Components/Form/FormField';
import SelectInput from '@/Components/Form/SelectInput';
import TextInput from '@/Components/Form/TextInput';
import Textarea from '@/Components/Form/Textarea';
import { IconContract, IconLock } from '@/Components/Icons';
import SlideOver from '@/Components/SlideOver';
import { PSM_STATUS_LABELS } from '@/Constants/psmMeta';

const EMPTY_FORM = {
    branch_id: '',
    loo_id: '',
    tenant_id: '',
    psm_number: '',
    title: '',
    status: 'draft',
    drafted_at: '',
    sent_to_tenant_at: '',
    signed_date: '',
    effective_start_date: '',
    effective_end_date: '',
    signing_city: '',
    first_party_company: '',
    first_party_name: '',
    first_party_position: '',
    first_party_address: '',
    second_party_entity: '',
    second_party_name: '',
    second_party_position: '',
    second_party_address: '',
    archive_location: '',
    special_clauses: '',
    notes: '',
};

function buildInitialState(psm, prefill, defaultBranchId = '') {
    if (psm) {
        return {
            branch_id: psm.branch_id ?? '',
            loo_id: psm.loo_id ?? '',
            tenant_id: psm.tenant_id ?? '',
            psm_number: psm.psm_number ?? '',
            title: psm.title ?? '',
            status: psm.status ?? 'draft',
            drafted_at: psm.drafted_at ?? '',
            sent_to_tenant_at: psm.sent_to_tenant_at ?? '',
            signed_date: psm.signed_date ?? '',
            effective_start_date: psm.effective_start_date ?? '',
            effective_end_date: psm.effective_end_date ?? '',
            signing_city: psm.signing_city ?? '',
            first_party_company: psm.first_party_company ?? '',
            first_party_name: psm.first_party_name ?? '',
            first_party_position: psm.first_party_position ?? '',
            first_party_address: psm.first_party_address ?? '',
            second_party_entity: psm.second_party_entity ?? '',
            second_party_name: psm.second_party_name ?? '',
            second_party_position: psm.second_party_position ?? '',
            second_party_address: psm.second_party_address ?? '',
            archive_location: psm.archive_location ?? '',
            special_clauses: psm.special_clauses ?? '',
            notes: psm.notes ?? '',
        };
    }

    return {
        ...EMPTY_FORM,
        branch_id: defaultBranchId || '',
        ...(prefill ?? {}),
    };
}

export default function PsmFormModal({
    open,
    onClose,
    psm = null,
    prefill = null,
    eligibleLoos = [],
    branches = [],
    tenants = [],
    meta = null,
    redirectToShow = false,
}) {
    const isEdit = Boolean(psm?.id);
    const showSourcePicker = !isEdit && !prefill?.loo_id;
    const isSubstanceLocked = isEdit && Boolean(
        psm?.is_substance_locked ?? ['signed', 'expired', 'terminated'].includes(psm?.status)
    );
    const defaultLockedStatuses = psm?.status === 'signed'
        ? ['signed', 'expired', 'terminated']
        : psm?.status === 'expired'
            ? ['expired', 'terminated']
            : ['terminated'];
    const allowedStatusValues = isSubstanceLocked
        ? (psm?.allowed_statuses ?? defaultLockedStatuses)
        : null;

    const [form, setForm] = useState(() => buildInitialState(psm, prefill, branches[0]?.id));
    const [sourceMode, setSourceMode] = useState('loo');
    const [draftFile, setDraftFile] = useState(null);
    const [signedFile, setSignedFile] = useState(null);
    const [removeDraft, setRemoveDraft] = useState(false);
    const [removeSigned, setRemoveSigned] = useState(false);
    const [errors, setErrors] = useState({});
    const [submitting, setSubmitting] = useState(false);

    useEffect(() => {
        if (!open) return;

        const firstEligible = !psm && !prefill?.loo_id && eligibleLoos.length > 0 ? eligibleLoos[0] : null;
        const initialSourceMode = firstEligible ? 'loo' : (prefill?.loo_id || psm?.loo_id ? 'loo' : 'standalone');
        setSourceMode(initialSourceMode);

        if (firstEligible) {
            setForm(buildInitialState(null, firstEligible.prefill, branches[0]?.id));
        } else {
            setForm(buildInitialState(psm, prefill, branches[0]?.id));
        }

        setDraftFile(null);
        setSignedFile(null);
        setRemoveDraft(false);
        setRemoveSigned(false);
        setErrors({});
    }, [open, psm?.id]);

    const setField = (key, value) => {
        setForm((prev) => ({ ...prev, [key]: value }));
    };

    const handleSelectEligibleLoo = (looId) => {
        const chosen = eligibleLoos.find((l) => String(l.id) === String(looId));
        if (chosen?.prefill) {
            setForm((prev) => ({
                ...prev,
                ...buildInitialState(null, chosen.prefill),
            }));
        } else {
            setField('loo_id', looId);
        }
    };

    const handleSelectTenant = (tenantId) => {
        const chosen = tenants.find((t) => String(t.id) === String(tenantId));
        setForm((prev) => ({
            ...prev,
            tenant_id: tenantId,
            branch_id: chosen?.branch_id ?? prev.branch_id,
            second_party_entity: chosen?.legal_entity_name || chosen?.name || prev.second_party_entity,
            second_party_name: chosen?.pic_name || prev.second_party_name,
            second_party_position: chosen?.pic_position || prev.second_party_position,
            second_party_address: chosen?.company_address || prev.second_party_address,
            title: chosen?.name ? `PSM ${chosen.name}` : prev.title,
        }));
    };

    const allStatuses = meta?.statuses
        ? Object.entries(meta.statuses).map(([value, cfg]) => ({ value, label: cfg.label }))
        : Object.entries(PSM_STATUS_LABELS).map(([value, label]) => ({ value, label }));
    const statuses = allowedStatusValues
        ? allStatuses.filter((s) => allowedStatusValues.includes(s.value))
        : allStatuses;

    const handleSubmit = (e) => {
        e.preventDefault();
        setSubmitting(true);
        setErrors({});

        const fd = new FormData();
        if (isSubstanceLocked) {
            fd.append('status', String(form.status ?? psm.status ?? 'signed'));
            fd.append('archive_location', String(form.archive_location ?? ''));
            fd.append('notes', String(form.notes ?? ''));
            if (!psm?.signed_file && signedFile) {
                fd.append('signed_file', signedFile);
            }
        } else {
            Object.entries(form).forEach(([k, v]) => {
                if (showSourcePicker && sourceMode === 'standalone' && k === 'loo_id') return;
                if (v !== null && v !== undefined && v !== '') {
                    fd.append(k, String(v));
                }
            });

            if (draftFile) fd.append('draft_file', draftFile);
            if (signedFile) fd.append('signed_file', signedFile);
            if (removeDraft) fd.append('remove_draft_file', '1');
            if (removeSigned) fd.append('remove_signed_file', '1');
        }
        if (redirectToShow) fd.append('redirect_to_show', '1');

        const url = isEdit ? `/psm-contracts/${psm.id}` : '/psm-contracts';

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
            title={isSubstanceLocked
                ? `Kelola Arsip & Status PSM ${psm?.psm_number ?? ''}`
                : isEdit
                    ? `Edit PSM ${psm?.psm_number ?? ''}`
                    : 'Buat Perjanjian Sewa Menyewa (PSM)'}
            subtitle={isSubstanceLocked
                ? 'Substansi kontrak sudah ditandatangani dan terkunci. Untuk perubahan klausul/masa sewa, buat Adendum.'
                : isEdit
                    ? 'Perbarui status, nomor arsip, klausul draft, atau unggah scan tanda tangan final.'
                    : 'Catat PSM baru dan manfaatkan data LOO untuk auto-generate draft Word & PDF.'}
            icon={<IconContract className="w-5 h-5" />}
            footer={(
                <div className="flex items-center justify-end gap-2">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={submitting}>
                        Batal
                    </Button>
                    <Button type="submit" form="psm-contract-form" loading={submitting}>
                        {isEdit ? 'Simpan Perubahan' : 'Simpan PSM'}
                    </Button>
                </div>
            )}
        >
            <form id="psm-contract-form" onSubmit={handleSubmit} className="space-y-6">
                {isSubstanceLocked && (
                    <div className="rounded-lg border border-amber-200 bg-amber-50/80 px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2.5">
                        <IconLock className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>
                            <strong>Substansi PSM Induk terkunci (sudah ditandatangani).</strong> Hanya Status Akhir, Lokasi Arsip Fisik, Catatan Internal Legal, dan unggah Scan TTD (jika belum tersimpan) yang dapat diperbarui.
                        </span>
                    </div>
                )}
                {showSourcePicker && (
                    <section className="rounded-lg border border-[#E4E4E7] bg-white p-4 space-y-3">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                Sumber Kontrak PSM
                            </span>
                            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSourceMode('loo');
                                        if (eligibleLoos.length > 0 && !form.loo_id) {
                                            handleSelectEligibleLoo(eligibleLoos[0].id);
                                        }
                                    }}
                                    className={`px-2.5 py-1 rounded text-xs font-medium ${
                                        sourceMode === 'loo' ? 'bg-[#1B365D] text-white' : 'text-slate-600 hover:bg-slate-50'
                                    }`}
                                >
                                    Dari LOO ({eligibleLoos.length})
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setSourceMode('standalone');
                                        setField('loo_id', '');
                                    }}
                                    className={`px-2.5 py-1 rounded text-xs font-medium ${
                                        sourceMode === 'standalone' ? 'bg-[#1B365D] text-white' : 'text-slate-600 hover:bg-slate-50'
                                    }`}
                                >
                                    Kontrak Legacy / Mandiri
                                </button>
                            </div>
                        </div>

                        {sourceMode === 'loo' ? (
                            <FormField label="Pilih LOO" required error={errors.loo_id} compact>
                                <SelectInput value={form.loo_id ?? ''} onChange={(e) => handleSelectEligibleLoo(e.target.value)}>
                                    <option value="">Pilih LOO yang belum memiliki PSM...</option>
                                    {eligibleLoos.map((l) => (
                                        <option key={l.id} value={l.id}>
                                            {l.loo_number} · {l.tenant_name} ({l.branch_name})
                                        </option>
                                    ))}
                                </SelectInput>
                            </FormField>
                        ) : (
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <FormField label="Cabang" required error={errors.branch_id} compact>
                                    <SelectInput value={form.branch_id ?? ''} onChange={(e) => setField('branch_id', e.target.value)}>
                                        <option value="">Pilih cabang...</option>
                                        {branches.map((b) => (
                                            <option key={b.id} value={b.id}>{b.name} ({b.code})</option>
                                        ))}
                                    </SelectInput>
                                </FormField>
                                <FormField label="Tenant (opsional)" error={errors.tenant_id} compact>
                                    <SelectInput value={form.tenant_id ?? ''} onChange={(e) => handleSelectTenant(e.target.value)}>
                                        <option value="">Pilih tenant terdaftar...</option>
                                        {tenants.map((t) => (
                                            <option key={t.id} value={t.id}>{t.name}</option>
                                        ))}
                                    </SelectInput>
                                </FormField>
                            </div>
                        )}
                    </section>
                )}

                <section className="space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200 pb-1.5">
                        Identitas &amp; Status PSM
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div inert={isSubstanceLocked || undefined} className={isSubstanceLocked ? 'opacity-65' : ''}>
                            <FormField
                                label="Nomor PSM"
                                hint={isSubstanceLocked ? undefined : 'Kosongkan agar sistem membuat nomor otomatis (001 / PSM / ...)'}
                                error={errors.psm_number}
                                compact
                            >
                                <TextInput
                                    value={form.psm_number ?? ''}
                                    onChange={(e) => setField('psm_number', e.target.value)}
                                    disabled={isSubstanceLocked}
                                    placeholder="Otomatis jika dikosongkan"
                                />
                            </FormField>
                        </div>
                        <FormField label="Status PSM" required error={errors.status} compact>
                            <SelectInput value={form.status ?? 'draft'} onChange={(e) => setField('status', e.target.value)}>
                                {statuses.map((s) => (
                                    <option key={s.value} value={s.value}>{s.label}</option>
                                ))}
                            </SelectInput>
                        </FormField>
                    </div>

                    <div inert={isSubstanceLocked || undefined} className={`space-y-3 ${isSubstanceLocked ? 'opacity-65' : ''}`}>
                        <FormField label="Judul / Perihal Kontrak" error={errors.title} compact>
                            <TextInput
                                value={form.title ?? ''}
                                onChange={(e) => setField('title', e.target.value)}
                                disabled={isSubstanceLocked}
                                placeholder="Mis. PSM Unit GF-12 — Brand Contoh"
                            />
                        </FormField>

                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <FormField label="Tgl Mulai Draft" error={errors.drafted_at} compact>
                                <DateInput value={form.drafted_at ?? ''} onChange={(e) => setField('drafted_at', e.target.value)} disabled={isSubstanceLocked} />
                            </FormField>
                            <FormField label="Tgl Kirim ke Tenant" error={errors.sent_to_tenant_at} compact>
                                <DateInput value={form.sent_to_tenant_at ?? ''} onChange={(e) => setField('sent_to_tenant_at', e.target.value)} disabled={isSubstanceLocked} />
                            </FormField>
                            <FormField label="Tgl TTD Final" error={errors.signed_date} compact>
                                <DateInput value={form.signed_date ?? ''} onChange={(e) => setField('signed_date', e.target.value)} disabled={isSubstanceLocked} />
                            </FormField>
                        </div>

                        <FormField
                            label="Periode Berlaku"
                            error={errors.effective_start_date || errors.effective_end_date}
                            compact
                        >
                            <DateRangeInput
                                startDate={form.effective_start_date ?? ''}
                                endDate={form.effective_end_date ?? ''}
                                startPlaceholder="Mulai berlaku"
                                endPlaceholder="Berakhir berlaku"
                                presets={CONTRACT_RANGE_PRESETS}
                                disabled={isSubstanceLocked}
                                error={Boolean(errors.effective_start_date || errors.effective_end_date)}
                                onChange={({ start, end }) => setForm((prev) => ({
                                    ...prev,
                                    effective_start_date: start,
                                    effective_end_date: end,
                                }))}
                            />
                        </FormField>
                    </div>
                </section>

                <section inert={isSubstanceLocked || undefined} className={`space-y-3 ${isSubstanceLocked ? 'opacity-65' : ''}`}>
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200 pb-1.5">
                        Para Pihak (Untuk Auto-Generate Draft DOCX &amp; PDF)
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <FormField label="Perusahaan Pihak Pertama (Pengelola)" error={errors.first_party_company} compact>
                            <TextInput value={form.first_party_company ?? ''} onChange={(e) => setField('first_party_company', e.target.value)} />
                        </FormField>
                        <FormField label="Kota Penandatanganan" error={errors.signing_city} compact>
                            <TextInput value={form.signing_city ?? ''} onChange={(e) => setField('signing_city', e.target.value)} />
                        </FormField>
                        <FormField label="Nama Penandatangan Pihak I" error={errors.first_party_name} compact>
                            <TextInput value={form.first_party_name ?? ''} onChange={(e) => setField('first_party_name', e.target.value)} />
                        </FormField>
                        <FormField label="Jabatan Pihak I" error={errors.first_party_position} compact>
                            <TextInput value={form.first_party_position ?? ''} onChange={(e) => setField('first_party_position', e.target.value)} />
                        </FormField>
                    </div>
                    <FormField label="Alamat Pihak Pertama" error={errors.first_party_address} compact>
                        <TextInput value={form.first_party_address ?? ''} onChange={(e) => setField('first_party_address', e.target.value)} />
                    </FormField>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
                        <FormField label="Badan Hukum / Penyewa (Pihak II)" error={errors.second_party_entity} compact>
                            <TextInput value={form.second_party_entity ?? ''} onChange={(e) => setField('second_party_entity', e.target.value)} />
                        </FormField>
                        <FormField label="Nama Penandatangan Pihak II" error={errors.second_party_name} compact>
                            <TextInput value={form.second_party_name ?? ''} onChange={(e) => setField('second_party_name', e.target.value)} />
                        </FormField>
                        <FormField label="Jabatan Pihak II" error={errors.second_party_position} compact>
                            <TextInput value={form.second_party_position ?? ''} onChange={(e) => setField('second_party_position', e.target.value)} />
                        </FormField>
                        <FormField label="Alamat Pihak Kedua" error={errors.second_party_address} compact>
                            <TextInput value={form.second_party_address ?? ''} onChange={(e) => setField('second_party_address', e.target.value)} />
                        </FormField>
                    </div>
                </section>

                <section className="space-y-3">
                    <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 border-b border-slate-200 pb-1.5">
                        Arsip, Klausul Khusus, &amp; Berkas Private
                    </h3>
                    <FormField label="Lokasi Arsip Fisik (Ordner / Lemari)" error={errors.archive_location} compact>
                        <TextInput
                            value={form.archive_location ?? ''}
                            onChange={(e) => setField('archive_location', e.target.value)}
                            placeholder="Mis. Lemari Legal 2 · Ordner B-14"
                        />
                    </FormField>
                    <div inert={isSubstanceLocked || undefined} className={isSubstanceLocked ? 'opacity-65' : ''}>
                        <FormField
                            label="Ketentuan / Klausul Khusus (Opsional)"
                            hint="Jika diisi, ikut tercetak pada Pasal Ketentuan Khusus di draft Word & PDF."
                            error={errors.special_clauses}
                            compact
                        >
                            <Textarea
                                rows={3}
                                value={form.special_clauses ?? ''}
                                onChange={(e) => setField('special_clauses', e.target.value)}
                                disabled={isSubstanceLocked}
                            />
                        </FormField>
                    </div>
                    <FormField label="Catatan Internal Legal" error={errors.notes} compact>
                        <Textarea
                            rows={2}
                            value={form.notes ?? ''}
                            onChange={(e) => setField('notes', e.target.value)}
                        />
                    </FormField>

                    {isSubstanceLocked ? (
                        <div className="pt-1">
                            {psm?.signed_file ? (
                                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 text-xs text-emerald-950 flex items-center gap-2">
                                    <IconLock className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
                                    <span className="truncate">
                                        Scan TTD final terkunci: <strong>{psm.signed_file.name}</strong>
                                    </span>
                                </div>
                            ) : (
                                <FormField
                                    label="Upload Scan TTD Final (PDF)"
                                    hint="Lengkapi scan PDF yang telah ditandatangani (setelah diunggah akan terkunci)."
                                    error={errors.signed_file}
                                    compact
                                >
                                    <FileInput
                                        accept=".pdf"
                                        maxSize={15 * 1024 * 1024}
                                        file={signedFile}
                                        onChange={(e) => setSignedFile(e.target.files?.[0] ?? null)}
                                        onClear={() => setSignedFile(null)}
                                    />
                                </FormField>
                            )}
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                            <FormField label="Upload Draft / Redline (PDF/DOCX)" error={errors.draft_file} compact>
                                <FileInput
                                    accept=".pdf,.doc,.docx"
                                    maxSize={15 * 1024 * 1024}
                                    file={draftFile}
                                    currentFile={!removeDraft && psm?.draft_file ? { name: psm.draft_file.name, type: psm.draft_file.type } : null}
                                    canDeleteCurrent={!removeDraft && Boolean(psm?.draft_file)}
                                    onChange={(e) => {
                                        setDraftFile(e.target.files?.[0] ?? null);
                                        setRemoveDraft(false);
                                    }}
                                    onClear={() => {
                                        setDraftFile(null);
                                        if (psm?.draft_file) setRemoveDraft(true);
                                    }}
                                />
                            </FormField>
                            <FormField label="Upload Scan TTD Final (PDF)" error={errors.signed_file} compact>
                                <FileInput
                                    accept=".pdf"
                                    maxSize={15 * 1024 * 1024}
                                    file={signedFile}
                                    currentFile={!removeSigned && psm?.signed_file ? { name: psm.signed_file.name, type: 'pdf' } : null}
                                    canDeleteCurrent={!removeSigned && Boolean(psm?.signed_file)}
                                    onChange={(e) => {
                                        setSignedFile(e.target.files?.[0] ?? null);
                                        setRemoveSigned(false);
                                    }}
                                    onClear={() => {
                                        setSignedFile(null);
                                        if (psm?.signed_file) setRemoveSigned(true);
                                    }}
                                />
                            </FormField>
                        </div>
                    )}
                </section>
            </form>
        </SlideOver>
    );
}

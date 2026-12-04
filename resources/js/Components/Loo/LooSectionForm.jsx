import { useEffect, useState } from 'react';
import { usePage } from '@inertiajs/react';
import Badge from '@/Components/Badge';
import FormField from '@/Components/Form/FormField';
import TextInput from '@/Components/Form/TextInput';
import Textarea from '@/Components/Form/Textarea';
import SelectInput from '@/Components/Form/SelectInput';
import SearchableSelect from '@/Components/Form/SearchableSelect';
import MultiSelect from '@/Components/Form/MultiSelect';
import DateInput from '@/Components/Form/DateInput';
import FileInput from '@/Components/Form/FileInput';
import Checkbox from '@/Components/Form/Checkbox';
import Button from '@/Components/Form/Button';
import ConfirmModal, { ConfirmRow } from '@/Components/ConfirmModal';
import { IconLock, IconShieldCheck } from '@/Components/Icons';
import FilePreviewModal from '@/Components/Loo/FilePreviewModal';
import RoomPhotoUploader from '@/Components/Loo/RoomPhotoUploader';
import { formatDateID, formatDateTimeShortID } from '@/utils/format';

// Nilai "tersimpan" untuk field prasyarat: string path, array path, atau nilai skalar.
function hasStoredValue(v) {
    if (Array.isArray(v)) return v.length > 0;
    return v !== null && v !== undefined && v !== '';
}

// Cache paket tenant dari opsi unit yang sudah dimuat. MultiSelect hanya
// mengirim daftar nilai, jadi detail paket diambil dari cache ini. Kunci
// memakai looId supaya paket LOO lain tidak terbawa.
const unitPackageRegistry = new Map();

function rememberPackages(looId, options = []) {
    if (!looId) return;

    options.forEach((o) => {
        if (Array.isArray(o.package) && o.package.length >= 2) {
            unitPackageRegistry.set(`${looId}:${String(o.value)}`, o.package.map(String));
        }
    });
}

function packageForUnit(looId, unitId) {
    return unitPackageRegistry.get(`${looId}:${String(unitId)}`) ?? [];
}

// Pencarian unit server-side (dipakai select tunggal & multi).
function fetchUnitOptions(looId) {
    return async (q) => {
        const res = await fetch(`/loos/${looId}/units?search=${encodeURIComponent(q)}`, {
            headers: { Accept: 'application/json' },
        });
        if (!res.ok) return [];
        const mapped = (await res.json()).map((o) => ({
            value: String(o.id),
            label: o.tenant_name ? `${o.name} · ${o.tenant_name}` : o.name,
            package: (o.package ?? []).map((p) => String(p.id)),
            packageLabels: Object.fromEntries((o.package ?? []).map((p) => [String(p.id), p.name])),
        }));
        rememberPackages(looId, mapped);

        return mapped;
    };
}

function Field({
    field,
    value,
    error,
    onChange,
    options,
    looId,
    sectionKey,
    readOnly = false,
    savedFilePath = null,
    fileRemoved = false,
    onSelectFile = null,
    onRemoveFile = null,
    onUndoRemoveFile = null,
}) {
    const common = { error };
    const sourceOptions = field.source ? (options?.[field.source] ?? []) : null;

    switch (field.type) {
        case 'textarea':
            return <Textarea {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} rows={3} />;
        case 'select':
            return (
                <SelectInput {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)}>
                    <option value="">Pilih...</option>
                    {sourceOptions
                        ? sourceOptions.map((o) => (
                            <option key={o.id} value={o.id}>
                                {o.units_label ? `${o.name} · ${o.units_label}` : o.name}
                            </option>
                        ))
                        : (field.options ?? []).map((o) => (
                            <option key={o} value={o}>{o.replaceAll('_', ' ')}</option>
                        ))}
                </SelectInput>
            );
        case 'searchable_select':
            return (
                <SearchableSelect
                    {...common}
                    value={value ?? ''}
                    options={(sourceOptions ?? []).map((o) => ({ value: o.id, label: o.name }))}
                    onChange={(e) => onChange(e.target.value)}
                    fetchOptions={field.source === 'units' && looId
                        ? fetchUnitOptions(looId)
                        : null}
                />
            );
        case 'date':
            return <DateInput {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
        case 'time':
            return <TextInput {...common} type="time" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
        case 'number':
            return <TextInput {...common} type="number" step={field.step ?? 'any'} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
        case 'email':
            return <TextInput {...common} type="email" value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
        case 'checkbox':
            return <Checkbox {...common} label={field.label} checked={!!value} onChange={(e) => onChange(e.target.checked)} />;
        case 'multiselect': {
            const list = Array.isArray(value) ? value : [];

            if (field.source === 'units') {
                rememberPackages(looId, sourceOptions ?? []);
            }

            if (field.searchable) {
                return (
                    <MultiSelect
                        {...common}
                        value={list.map(String)}
                        options={(sourceOptions ?? []).map((o) => ({
                            value: String(o.id),
                            label: o.tenant_name ? `${o.name} · ${o.tenant_name}` : o.name,
                            package: (o.package ?? []).map((p) => String(p.id)),
                            packageLabels: Object.fromEntries((o.package ?? []).map((p) => [String(p.id), p.name])),
                        }))}
                        onChange={onChange}
                        fetchOptions={field.source === 'units' && looId
                            ? fetchUnitOptions(looId)
                            : null}
                    />
                );
            }

            return (
                <div className="flex flex-wrap gap-2">
                    {(options?.[field.source] ?? []).map((o) => {
                        const on = list.includes(o.id);
                        return (
                            <button
                                key={o.id}
                                type="button"
                                onClick={() => onChange(on ? list.filter((v) => v !== o.id) : [...list, o.id])}
                                className={`px-2.5 py-1.5 rounded-full text-xs font-medium border ${on ? 'bg-[#0F1E36] text-white border-[#0F1E36]' : 'bg-white text-gray-600 border-gray-200 hover:border-gray-300'}`}
                            >
                                {o.name}
                            </button>
                        );
                    })}
                </div>
            );
        }
        case 'group':
            return (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {field.fields.map((sub) => (
                        <FormField key={sub.name} label={sub.label} compact>
                            <TextInput
                                value={value?.[sub.name] ?? ''}
                                onChange={(e) => onChange({ ...(value ?? {}), [sub.name]: e.target.value })}
                            />
                        </FormField>
                    ))}
                </div>
            );
        case 'repeater':
            return <Repeater field={field} rows={value ?? []} onChange={onChange} />;
        case 'checklist_table':
            return <ChecklistTable field={field} value={value} onChange={onChange} />;
        case 'file':
            return (
                <FileField
                    field={field}
                    value={value}
                    savedPath={savedFilePath}
                    removed={fileRemoved}
                    readOnly={readOnly}
                    onSelectFile={onSelectFile}
                    onRemoveFile={onRemoveFile}
                    onUndoRemoveFile={onUndoRemoveFile}
                    onChange={onChange}
                    looId={looId}
                    sectionKey={sectionKey}
                />
            );
        case 'file_multiple':
            return <FileMultipleField field={field} value={value} onChange={onChange} looId={looId} sectionKey={sectionKey} readOnly={readOnly} />;
        default:
            return <TextInput {...common} value={value ?? ''} onChange={(e) => onChange(e.target.value)} />;
    }
}

function filePreviewType(path) {
    return /\.pdf$/i.test(String(path)) ? 'pdf' : 'image';
}

function sectionFileUrl(looId, sectionKey, path) {
    return `/loos/${looId}/sections/${sectionKey}/file?path=${encodeURIComponent(path)}`;
}

function FileField({
    field,
    value,
    savedPath = null,
    removed = false,
    readOnly = false,
    onSelectFile = null,
    onRemoveFile = null,
    onUndoRemoveFile = null,
    onChange,
    looId,
    sectionKey,
}) {
    const [preview, setPreview] = useState(null);
    const selected = value instanceof File ? value : null;
    const stored = !removed
        ? (typeof savedPath === 'string' && savedPath !== ''
            ? savedPath
            : (typeof value === 'string' && value !== '' ? value : null))
        : null;
    const name = selected?.name ?? stored?.split('/').pop() ?? '';

    const closePreview = () => {
        if (preview?.temporary) URL.revokeObjectURL(preview.url);
        setPreview(null);
    };

    useEffect(() => {
        return () => {
            if (preview?.temporary) URL.revokeObjectURL(preview.url);
        };
    }, [preview]);

    const openPreview = () => {
        if (preview?.temporary) URL.revokeObjectURL(preview.url);
        if (selected) {
            setPreview({ url: URL.createObjectURL(selected), label: selected.name, type: filePreviewType(selected.name), temporary: true });
        } else if (stored && looId && sectionKey) {
            setPreview({ url: sectionFileUrl(looId, sectionKey, stored), label: name, type: filePreviewType(stored), temporary: false });
        }
    };

    const handleFileChange = (e) => {
        const nextFile = e.target.files?.[0];
        if (!nextFile) return;
        if (onSelectFile) onSelectFile(nextFile);
        else onChange?.(nextFile);
    };

    const handleClear = () => {
        if (onRemoveFile) onRemoveFile();
        else onChange?.(null);
    };

    return (
        <div className="space-y-1.5">
            {preview && <FilePreviewModal open onClose={closePreview} label={preview.label} url={preview.url} type={preview.type} />}
            <FileInput
                accept={field.accept}
                maxSize={(field.max_kb ?? 0) * 1024}
                file={selected}
                currentFile={stored ? { name: stored.split('/').pop(), type: filePreviewType(stored) } : null}
                onPreview={selected || (stored && looId && sectionKey) ? openPreview : null}
                readOnly={readOnly}
                canDeleteCurrent={!readOnly && Boolean(stored)}
                replaceLabel="Pilih ulang"
                onClear={handleClear}
                onChange={handleFileChange}
            />
            {!readOnly && removed && savedPath && !selected && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/75 px-3 py-1.5 text-xs text-amber-900">
                    <span className="truncate">
                        File <strong>{savedPath.split('/').pop()}</strong> akan dihapus saat Simpan Draft.
                    </span>
                    {onUndoRemoveFile && (
                        <button
                            type="button"
                            onClick={onUndoRemoveFile}
                            className="shrink-0 font-semibold text-[#1B365D] hover:underline"
                        >
                            Batal hapus
                        </button>
                    )}
                </div>
            )}
        </div>
    );
}

function FileMultipleField({ field, value, onChange, looId, sectionKey, readOnly = false }) {
    const [previews, setPreviews] = useState(value ?? []);
    const [preview, setPreview] = useState(null);
    const storedPreviews = previews.filter((path) => typeof path === 'string');

    useEffect(() => setPreviews(value ?? []), [value]);

    return (
        <div className="space-y-2">
            {storedPreviews.length > 0 ? (
                <ul className="space-y-1">
                    {storedPreviews.map((p) => (
                        <li key={p} className="flex items-center justify-between gap-2 text-xs">
                            <button type="button" onClick={() => setPreview(p)} className="min-w-0 truncate text-left text-[#0F1E36] underline">{p.split('/').pop()}</button>
                            {!readOnly && (
                                <button type="button" className="text-red-500 shrink-0" onClick={() => onChange(previews.filter((item) => item !== p))}>Hapus</button>
                            )}
                        </li>
                    ))}
                </ul>
            ) : readOnly ? (
                <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-3.5 py-2.5 text-xs text-slate-400">
                    Tidak ada dokumen yang diunggah.
                </div>
            ) : null}
            {preview && (
                <FilePreviewModal open onClose={() => setPreview(null)} label={preview.split('/').pop()} url={sectionFileUrl(looId, sectionKey, preview)} type={filePreviewType(preview)} />
            )}
            {!readOnly && (
                <FileInput
                    multiple
                    accept={field.accept}
                    onChange={(e) => onChange([...storedPreviews, ...Array.from(e.target.files ?? [])])}
                />
            )}
        </div>
    );
}

function Repeater({ field, rows, onChange }) {
    const update = (idx, name, val) => {
        const next = [...rows];
        next[idx] = { ...next[idx], [name]: val };
        onChange(next);
    };

    return (
        <div className="space-y-3">
            {rows.map((row, idx) => (
                <div key={idx} className="border border-gray-100 rounded-lg p-3 bg-gray-50/50 space-y-2">
                    {field.fields.map((sub) => (
                        <div key={sub.name} className="grid grid-cols-1 sm:grid-cols-3 gap-2 items-center">
                            <span className="text-xs text-gray-600">{sub.label}</span>
                            <div className="sm:col-span-2">
                                {sub.type === 'select' ? (
                                    <SelectInput value={row[sub.name] ?? ''} onChange={(e) => update(idx, sub.name, e.target.value)}>
                                        <option value="">Pilih...</option>
                                        {(sub.options ?? []).map((o) => <option key={o} value={o}>{o}</option>)}
                                    </SelectInput>
                                ) : sub.type === 'textarea' ? (
                                    <TextInput value={row[sub.name] ?? ''} onChange={(e) => update(idx, sub.name, e.target.value)} />
                                ) : sub.type === 'file' ? (
                                    <FileField field={sub} value={row[sub.name]} onChange={(v) => update(idx, sub.name, v)} />
                                ) : sub.type === 'checkbox' ? (
                                    <Checkbox label={sub.label} checked={!!row[sub.name]} onChange={(e) => update(idx, sub.name, e.target.checked)} />
                                ) : (
                                    <TextInput value={row[sub.name] ?? ''} onChange={(e) => update(idx, sub.name, e.target.value)} />
                                )}
                            </div>
                        </div>
                    ))}
                    <button type="button" className="text-xs text-red-500" onClick={() => onChange(rows.filter((_, i) => i !== idx))}>Hapus item</button>
                </div>
            ))}
            <Button type="button" variant="secondary" className="text-xs" onClick={() => onChange([...rows, {}])}>+ Tambah Item</Button>
        </div>
    );
}

function VerifiedDigitalStamp({
    badgeLabel = 'Disahkan Digital',
    name,
    role,
    timestampText,
    verificationCode,
    extraNote = null,
    canRevoke = false,
    onRevoke = null,
    disabled = false,
}) {
    return (
        <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 space-y-2">
            <div className="flex items-center gap-1.5 text-emerald-800">
                <IconShieldCheck className="w-4 h-4 shrink-0 text-emerald-700" aria-hidden="true" />
                <span className="text-[11px] font-semibold uppercase tracking-wide">{badgeLabel}</span>
            </div>

            <div className="min-w-0">
                <p className="text-xs font-semibold text-slate-900 leading-snug truncate">{name || '—'}</p>
                {role && <p className="text-[11px] text-slate-600 truncate mt-0.5">{role}</p>}
            </div>

            <div className="border-t border-emerald-200/70 pt-2 space-y-1.5">
                {timestampText && (
                    <p className="text-[11px] text-slate-600 tabular-nums">{timestampText}</p>
                )}
                {extraNote && (
                    <p className="text-[11px] text-slate-500">{extraNote}</p>
                )}
                {verificationCode && (
                    <span className="inline-block rounded border border-emerald-200 bg-white px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-900 tabular-nums">
                        {verificationCode}
                    </span>
                )}
            </div>

            {canRevoke && onRevoke && (
                <div className="pt-1 border-t border-emerald-200/60">
                    <button
                        type="button"
                        disabled={disabled}
                        onClick={onRevoke}
                        className="text-[11px] font-medium text-slate-500 hover:text-red-600 underline underline-offset-2 disabled:opacity-50"
                    >
                        Batalkan pengesahan
                    </button>
                </div>
            )}
        </div>
    );
}

function ChecklistTable({
    field,
    value,
    onChange,
    editableDepartments = null,
    legacySignatures = {},
    idPrefix = '',
    looId = null,
    sectionKey = null,
    readOnly = false,
    submitting = false,
    sectionSubmitted = false,
    onSignoff = null,
    defaultTenantName = '',
    canGmAcknowledge = false,
    gmBlockedByPriceAdjustment = false,
    onGmAcknowledge = null,
}) {
    const { auth } = usePage().props;
    const authUserName = auth?.user?.name ?? 'Pengguna aktif';
    const v = value ?? {};
    const [revokeTarget, setRevokeTarget] = useState(null);
    const [signTarget, setSignTarget] = useState(null);
    const [gmConfirmOpen, setGmConfirmOpen] = useState(false);
    const [deptValidationErrors, setDeptValidationErrors] = useState({});
    const [tenantValidationError, setTenantValidationError] = useState(null);

    const footer = v.footer ?? {};
    const gmApproved = Boolean(footer.gm_approved);
    const todayLocal = new Date().toLocaleDateString('en-CA');
    const tenantNameInput = footer.tenant_name ?? defaultTenantName ?? '';
    const footerDateInput = footer.date ?? todayLocal;

    const isDeptEditable = (deptKey) => !readOnly && !gmApproved && (!editableDepartments || editableDepartments.includes(deptKey));
    const canEditTenant = !readOnly && !gmApproved && (!editableDepartments || editableDepartments.includes('tenancy'));

    const updateItem = (deptKey, itemKey, patch) => {
        const dept = v[deptKey] ?? {};
        const items = dept.items ?? {};
        onChange({
            ...v,
            [deptKey]: { ...dept, items: { ...items, [itemKey]: { ...(items[itemKey] ?? {}), ...patch } } },
        });
        setDeptValidationErrors((prev) => {
            if (!prev[deptKey]) return prev;
            const next = { ...prev };
            delete next[deptKey];
            return next;
        });
    };

    const updateFooter = (patch) => {
        onChange({ ...v, footer: { ...(v.footer ?? {}), ...patch } });
        if (patch.tenant_name !== undefined && tenantValidationError) {
            setTenantValidationError(null);
        }
    };

    const handleRequestDeptSignoff = (dept, data, itemEntries) => {
        const totalCount = itemEntries.length;
        const okCount = itemEntries.filter(([k]) => data.items?.[k]?.status === 'Ok').length;
        const tidakCount = itemEntries.filter(([k]) => data.items?.[k]?.status === 'Tidak').length;
        const filledCount = okCount + tidakCount;

        if (totalCount > 0 && filledCount < totalCount) {
            setDeptValidationErrors((prev) => ({
                ...prev,
                [dept.key]: `Lengkapi semua item (${filledCount}/${totalCount} terisi) sebelum mengesahkan.`,
            }));
            return;
        }

        setDeptValidationErrors((prev) => {
            if (!prev[dept.key]) return prev;
            const next = { ...prev };
            delete next[dept.key];
            return next;
        });

        setSignTarget({
            type: 'department',
            key: dept.key,
            label: dept.label,
            filledCount,
            totalCount,
            okCount,
            tidakCount,
            items: data.items ?? {},
        });
    };

    const handleRequestTenantSignoff = () => {
        if (tenantNameInput.trim() === '') {
            setTenantValidationError('Nama Pihak Penyewa wajib diisi sebelum mencatat pengesahan.');
            return;
        }
        setTenantValidationError(null);
        setSignTarget({
            type: 'tenant',
            key: 'tenant',
            label: 'Pihak Penyewa',
            tenantName: tenantNameInput.trim(),
            footerDate: footerDateInput,
        });
    };

    const confirmSignoff = () => {
        if (!signTarget || !onSignoff) return;
        if (signTarget.type === 'tenant') {
            onSignoff({
                department: 'tenant',
                action: 'sign',
                tenant_name: signTarget.tenantName,
                footer_date: signTarget.footerDate,
            });
        } else {
            onSignoff({
                department: signTarget.key,
                action: 'sign',
                items: signTarget.items,
            });
        }
        setSignTarget(null);
    };

    const confirmRevoke = () => {
        if (!revokeTarget || !onSignoff) return;
        onSignoff({ department: revokeTarget.key, action: 'revoke' });
        setRevokeTarget(null);
    };

    const confirmGmApprove = () => {
        if (!onGmAcknowledge) return;
        onGmAcknowledge();
        setGmConfirmOpen(false);
    };

    return (
        <div className="space-y-4">
            {(field.departments ?? []).map((dept) => {
                const data = v[dept.key] ?? {};
                const signoff = data.signoff ?? {};
                const isSigned = Boolean(signoff.signed);
                const deptEditable = isDeptEditable(dept.key);
                const legacySigPath = legacySignatures[dept.key];
                const blockId = idPrefix !== '' ? `${idPrefix}-${dept.key}` : null;

                const itemEntries = Object.entries(dept.items ?? {});
                const totalCount = itemEntries.length;
                const filledCount = itemEntries.filter(([itemKey]) => {
                    const st = data.items?.[itemKey]?.status;
                    return st === 'Ok' || st === 'Tidak';
                }).length;
                const allFilled = totalCount > 0 && filledCount >= totalCount;

                const focusFirstControl = () => {
                    if (!blockId) return;
                    const el = document.getElementById(blockId);
                    if (!el) return;
                    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    window.setTimeout(() => {
                        el.querySelector('input, textarea, select')?.focus({ preventScroll: true });
                    }, 450);
                };

                const timestampText = signoff.signed_at
                    ? `${signoff.day ? `${signoff.day}, ` : ''}${formatDateTimeShortID(signoff.signed_at)}`
                    : (signoff.date ? `${signoff.day ? `${signoff.day}, ` : ''}${formatDateID(signoff.date)}` : null);

                return (
                    <div
                        key={dept.key}
                        id={blockId ?? undefined}
                        className={`border border-[#D8E1EC] rounded-lg overflow-hidden bg-white scroll-mt-24 ${deptEditable ? '' : 'opacity-85'}`}
                    >
                        <div className={`px-3.5 py-2 text-xs font-semibold uppercase tracking-wide flex items-center justify-between gap-2 border-b ${deptEditable ? 'bg-[#F7F9FC] text-[#1B365D] border-[#D8E1EC]' : 'bg-slate-50 text-slate-600 border-slate-200'}`}>
                            <div className="flex items-center gap-2 min-w-0">
                                <span className="truncate">{dept.label}</span>
                                {isSigned && (
                                    <Badge color="green" size="sm">Disahkan</Badge>
                                )}
                            </div>
                            {deptEditable ? (
                                <span className="flex items-center gap-2 shrink-0">
                                    <Badge color="blue" size="sm">Dapat diisi</Badge>
                                    <button
                                        type="button"
                                        onClick={focusFirstControl}
                                        className="normal-case font-medium text-xs text-[#1B365D] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B365D] rounded"
                                    >
                                        Isi ↓
                                    </button>
                                </span>
                            ) : (
                                <span className="flex items-center gap-1.5 shrink-0">
                                    <IconLock className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                                    <Badge color="gray" size="sm">Lihat saja</Badge>
                                </span>
                            )}
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_250px]">
                            <div inert={!deptEditable || isSigned} className={`min-w-0 ${(!deptEditable || isSigned) ? 'cursor-not-allowed' : ''}`}>
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="text-left text-xs text-slate-500 border-b border-slate-200 bg-white">
                                            <th className="px-3.5 py-2 font-medium">Uraian</th>
                                            <th className="px-2 py-2 font-medium text-center w-14">Ok</th>
                                            <th className="px-2 py-2 font-medium text-center w-16">Tidak</th>
                                            <th className="px-3 py-2 font-medium">Keterangan</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {itemEntries.map(([itemKey, label]) => {
                                            const item = data.items?.[itemKey] ?? {};
                                            const isUnchecked = item.status !== 'Ok' && item.status !== 'Tidak';
                                            const highlightMissing = Boolean(deptValidationErrors[dept.key]) && isUnchecked;
                                            const radio = `${field.name}-${dept.key}-${itemKey}`;
                                            return (
                                                <tr
                                                    key={itemKey}
                                                    className={`border-b border-slate-100 last:border-0 ${highlightMissing ? 'bg-amber-50/75' : ''}`}
                                                >
                                                    <td className="px-3.5 py-2 text-slate-800">
                                                        <span>{label}</span>
                                                        {highlightMissing && (
                                                            <span className="block text-[10.5px] font-medium text-amber-800 mt-0.5">
                                                                Pilih Ok atau Tidak
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="px-2 py-2 text-center">
                                                        <input
                                                            type="radio"
                                                            name={radio}
                                                            checked={item.status === 'Ok'}
                                                            onChange={() => updateItem(dept.key, itemKey, { status: 'Ok' })}
                                                            className="h-4 w-4 accent-[#1B365D]"
                                                            aria-label={`${label} Ok`}
                                                        />
                                                    </td>
                                                    <td className="px-2 py-2 text-center">
                                                        <input
                                                            type="radio"
                                                            name={radio}
                                                            checked={item.status === 'Tidak'}
                                                            onChange={() => updateItem(dept.key, itemKey, { status: 'Tidak' })}
                                                            className="h-4 w-4 accent-red-500"
                                                            aria-label={`${label} Tidak`}
                                                        />
                                                    </td>
                                                    <td className="px-3 py-2">
                                                        <TextInput
                                                            value={item.keterangan ?? ''}
                                                            onChange={(e) => updateItem(dept.key, itemKey, { keterangan: e.target.value })}
                                                            placeholder="Keterangan"
                                                        />
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>

                            {/* Kolom Kanan: 1-Click Digital Sign-Off Stamp */}
                            <div className="border-t lg:border-t-0 lg:border-l border-[#E4EAF2] p-3 bg-[#FAFBFD] flex flex-col justify-between gap-2.5">
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between gap-2">
                                        <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                                            Pengesahan
                                        </p>
                                        <span className={`font-mono text-[11px] tabular-nums font-medium ${allFilled ? 'text-emerald-700' : 'text-slate-500'}`}>
                                            {filledCount}/{totalCount}
                                        </span>
                                    </div>

                                    {isSigned ? (
                                        <VerifiedDigitalStamp
                                            badgeLabel="Disahkan Digital"
                                            name={signoff.name}
                                            role={signoff.position || dept.label}
                                            timestampText={timestampText}
                                            verificationCode={signoff.verification_code}
                                            extraNote={deptEditable ? 'Item terkunci selama disahkan.' : null}
                                            canRevoke={deptEditable && Boolean(onSignoff)}
                                            onRevoke={() => setRevokeTarget({ key: dept.key, label: dept.label })}
                                            disabled={submitting}
                                        />
                                    ) : (
                                        <div className={`rounded-lg border border-dashed bg-white p-3 space-y-2.5 ${deptValidationErrors[dept.key] ? 'border-amber-400' : 'border-[#CBD7E6]'}`}>
                                            <p className="text-xs font-medium text-slate-700">Belum disahkan</p>

                                            {deptEditable && onSignoff ? (
                                                <>
                                                    <p className="text-[11px] text-slate-500 leading-relaxed">
                                                        Nama akun &amp; waktu server tercatat otomatis.
                                                    </p>
                                                    <button
                                                        type="button"
                                                        disabled={submitting}
                                                        onClick={() => handleRequestDeptSignoff(dept, data, itemEntries)}
                                                        className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1B365D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#142A4A] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                                                    >
                                                        <IconShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                                        <span>Sahkan {dept.label}</span>
                                                    </button>
                                                    {deptValidationErrors[dept.key] ? (
                                                        <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1.5" role="alert">
                                                            {deptValidationErrors[dept.key]}
                                                        </p>
                                                    ) : !allFilled && (
                                                        <p className="text-[10.5px] text-slate-500">
                                                            Lengkapi seluruh item ({filledCount}/{totalCount}) sebelum mengesahkan.
                                                        </p>
                                                    )}
                                                </>
                                            ) : (
                                                <p className="text-[11px] text-slate-500">
                                                    Menunggu pengesahan dari {dept.label}.
                                                </p>
                                            )}

                                            {/* Arsip kompatibilitas untuk data TTD lama */}
                                            {(signoff.name || (typeof legacySigPath === 'string' && legacySigPath !== '')) && (
                                                <div className="pt-2 border-t border-slate-100 text-[11px] text-slate-500 space-y-0.5">
                                                    {signoff.name && <p className="truncate">Arsip lama: {signoff.name}</p>}
                                                    {typeof legacySigPath === 'string' && legacySigPath !== '' && (
                                                        <a
                                                            href={looId && sectionKey ? sectionFileUrl(looId, sectionKey, legacySigPath) : `/storage/${legacySigPath}`}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="text-[#1B365D] underline"
                                                        >
                                                            Lihat file TTD lama
                                                        </a>
                                                    )}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div>
                );
            })}

            {/* Blok Mengetahui & Pengesahan Akhir (khusus Setelah Fitout) */}
            {field.show_footer !== false && (
                <div className="rounded-lg border border-[#D8E1EC] bg-white p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-[#1B365D] uppercase tracking-wide">
                            Mengetahui &amp; Pengesahan Akhir
                        </p>
                        {footer.date && (
                            <span className="text-xs text-slate-500 tabular-nums">
                                Tanggal: {formatDateID(footer.date)}
                            </span>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {/* Pihak Penyewa */}
                        <div className="space-y-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                Pihak Penyewa
                            </p>
                            {footer.tenant_signed ? (
                                <VerifiedDigitalStamp
                                    badgeLabel="Dikonfirmasi Penyewa"
                                    name={footer.tenant_name}
                                    role="Pihak Penyewa / Tenant"
                                    timestampText={footer.tenant_signed_at ? formatDateTimeShortID(footer.tenant_signed_at) : (footer.date ? formatDateID(footer.date) : null)}
                                    extraNote={footer.tenant_recorded_by_name ? `Dicatat oleh ${footer.tenant_recorded_by_name}` : null}
                                    verificationCode={footer.tenant_verification_code}
                                    canRevoke={canEditTenant && Boolean(onSignoff)}
                                    onRevoke={() => setRevokeTarget({ key: 'tenant', label: 'Pihak Penyewa' })}
                                    disabled={submitting}
                                />
                            ) : (
                                <div className="rounded-lg border border-dashed border-[#CBD7E6] bg-[#F7F9FC] p-3 space-y-2.5">
                                    {canEditTenant && onSignoff ? (
                                        <>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                <TextInput
                                                    value={tenantNameInput}
                                                    onChange={(e) => updateFooter({ tenant_name: e.target.value })}
                                                    placeholder="Nama Pihak Penyewa"
                                                    aria-label="Nama Pihak Penyewa"
                                                />
                                                <DateInput
                                                    value={footerDateInput}
                                                    onChange={(e) => updateFooter({ date: e.target.value })}
                                                    aria-label="Tanggal Mengetahui"
                                                />
                                            </div>
                                            <button
                                                type="button"
                                                disabled={submitting}
                                                onClick={handleRequestTenantSignoff}
                                                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1B365D] px-3 py-2 text-xs font-semibold text-white hover:bg-[#142A4A] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                                            >
                                                <IconShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                                <span>Catat Pengesahan Penyewa</span>
                                            </button>
                                            {tenantValidationError && (
                                                <p className="text-[11px] font-medium text-amber-800 bg-amber-50 border border-amber-200 rounded px-2 py-1.5" role="alert">
                                                    {tenantValidationError}
                                                </p>
                                            )}
                                        </>
                                    ) : (
                                        <div className="space-y-1">
                                            <p className="text-xs font-medium text-slate-700">
                                                {footer.tenant_name || 'Belum dikonfirmasi'}
                                            </p>
                                            <p className="text-[11px] text-slate-500">
                                                Dicatat secara digital oleh tim Tenancy bersama penyewa.
                                            </p>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* Deputy General Manager */}
                        <div className="space-y-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                Deputy General Manager
                            </p>
                            {gmApproved ? (
                                <VerifiedDigitalStamp
                                    badgeLabel="Disetujui Deputy GM"
                                    name={footer.gm_name || 'Deputy General Manager'}
                                    role={footer.gm_position || 'Deputy General Manager'}
                                    timestampText={footer.gm_approved_at ? formatDateTimeShortID(footer.gm_approved_at) : null}
                                    verificationCode={footer.gm_verification_code || null}
                                />
                            ) : (
                                <div className={`rounded-lg border p-3 space-y-2.5 ${gmBlockedByPriceAdjustment ? 'border-amber-200 bg-amber-50/70' : 'border-dashed border-[#CBD7E6] bg-[#F7F9FC]'}`}>
                                    <p className={`text-xs font-medium ${gmBlockedByPriceAdjustment ? 'text-amber-900' : 'text-slate-700'}`}>
                                        {gmBlockedByPriceAdjustment
                                            ? 'Tertahan penyesuaian harga Accounting'
                                            : !sectionSubmitted
                                                ? 'Menunggu submit Checklist Setelah Fitout'
                                                : 'Menunggu persetujuan akhir Deputy GM'}
                                    </p>
                                    <p className={`text-[11px] leading-relaxed ${gmBlockedByPriceAdjustment ? 'text-amber-800' : 'text-slate-500'}`}>
                                        {gmBlockedByPriceAdjustment
                                            ? 'Accounting harus mengonfirmasi penyesuaian harga terlebih dahulu sebelum persetujuan akhir diberikan.'
                                            : !sectionSubmitted
                                                ? 'Submit checklist terlebih dahulu agar Deputy GM dapat memberikan persetujuan digital.'
                                                : 'Persetujuan digital Deputy GM akan menyelesaikan LOO secara otomatis.'}
                                    </p>
                                    {canGmAcknowledge && onGmAcknowledge && (
                                        <Button
                                            type="button"
                                            variant="primary"
                                            size="sm"
                                            loading={submitting}
                                            disabled={gmBlockedByPriceAdjustment || !sectionSubmitted}
                                            onClick={() => setGmConfirmOpen(true)}
                                            className="w-full justify-center"
                                        >
                                            <IconShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                            Approve Checklist Fitout
                                        </Button>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            <ConfirmModal
                open={Boolean(signTarget)}
                onClose={() => setSignTarget(null)}
                onConfirm={confirmSignoff}
                title={signTarget?.type === 'tenant'
                    ? 'Catat Pengesahan Pihak Penyewa?'
                    : `Sahkan Bagian ${signTarget?.label ?? ''} secara digital?`}
                confirmLabel={signTarget?.type === 'tenant' ? 'Ya, Catat Pengesahan' : 'Ya, Sahkan Digital'}
                confirmVariant="success"
                loading={submitting}
                note={signTarget?.type === 'tenant'
                    ? 'Pencatatan pengesahan Pihak Penyewa akan diterbitkan dengan stempel digital, waktu server, dan kode verifikasi audit.'
                    : 'Seluruh isian checklist bagian ini akan disimpan otomatis, dikunci, dan dibubuhi stempel digital beserta kode verifikasi pada riwayat audit LOO.'}
            >
                {signTarget?.type === 'tenant' ? (
                    <>
                        <ConfirmRow label="Pihak Penyewa" value={signTarget.tenantName} />
                        <ConfirmRow label="Tanggal" value={signTarget.footerDate ? formatDateID(signTarget.footerDate) : '—'} />
                        <ConfirmRow label="Dicatat oleh" value={authUserName} />
                    </>
                ) : signTarget ? (
                    <>
                        <ConfirmRow label="Bagian" value={signTarget.label} />
                        <ConfirmRow
                            label="Kelengkapan"
                            value={`${signTarget.filledCount}/${signTarget.totalCount} item (Ok: ${signTarget.okCount} · Tidak: ${signTarget.tidakCount})`}
                        />
                        <ConfirmRow label="Pengesah" value={authUserName} />
                    </>
                ) : null}
            </ConfirmModal>

            <ConfirmModal
                open={gmConfirmOpen}
                onClose={() => setGmConfirmOpen(false)}
                onConfirm={confirmGmApprove}
                title="Setujui Checklist Setelah Fitout?"
                confirmLabel="Ya, Setujui & Selesaikan"
                confirmVariant="success"
                loading={submitting}
                note="Persetujuan digital Deputy General Manager bersifat final dan akan mengubah status LOO menjadi Selesai serta menyinkronkan data ke master Tenant."
            >
                <ConfirmRow label="Penyetuju" value={authUserName} />
                <ConfirmRow label="Jabatan" value="Deputy General Manager" />
            </ConfirmModal>

            <ConfirmModal
                open={Boolean(revokeTarget)}
                onClose={() => setRevokeTarget(null)}
                onConfirm={confirmRevoke}
                title="Batalkan pengesahan digital?"
                confirmLabel="Ya, Batalkan"
                confirmVariant="danger"
                loading={submitting}
                note="Pembatalan pengesahan akan dicatat pada riwayat audit LOO. Anda dapat mengesahkan ulang kapan saja sebelum persetujuan akhir."
            >
                <ConfirmRow label="Bagian" value={revokeTarget?.label} />
            </ConfirmModal>
        </div>
    );
}

/**
 * Tampilan nilai read-only (tanpa input) untuk sebagian field section —
 * dipakai mis. role tenant yang boleh melihat data badan hukum Legal tapi
 * tidak boleh mengisi. File dibuka lewat modal preview, sama seperti kartu
 * Dokumen, dan dilayani endpoint ter-auth section file.
 */
function PreviewField({ field, value, looId, sectionKey }) {
    const [preview, setPreview] = useState(null);

    if (field.type === 'file' || field.type === 'file_multiple') {
        const list = field.type === 'file' ? (value ? [value] : []) : (Array.isArray(value) ? value : []);
        return (
            <FormField label={field.label}>
                {list.length
                    ? (
                        <ul className="space-y-1">
                            {list.map((p, i) => (
                                <li key={p}>
                                    <button
                                        type="button"
                                        onClick={() => setPreview(p)}
                                        className="text-sm text-[#0F1E36] underline text-left focus-visible:outline-2 focus-visible:outline-[#0F1E36]"
                                    >
                                        {list.length > 1 ? `Lihat dokumen ${i + 1}` : 'Lihat dokumen'}
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )
                    : <span className="text-sm text-gray-400">—</span>}
                {preview && (
                    <FilePreviewModal
                        open
                        onClose={() => setPreview(null)}
                        label={preview.split('/').pop()}
                        url={sectionFileUrl(looId, sectionKey, preview)}
                        type={filePreviewType(preview)}
                    />
                )}
            </FormField>
        );
    }

    if (field.type === 'checkbox') {
        return <FormField label={field.label}><span className="text-sm text-gray-900">{value ? 'Ya' : 'Tidak'}</span></FormField>;
    }

    if (field.type === 'select') {
        const label = value == null || value === '' ? '—' : String(value).replaceAll('_', ' ');
        return <FormField label={field.label}><span className="text-sm text-gray-900">{label}</span></FormField>;
    }

    const text = value == null || value === '' ? '—' : String(value);
    return <FormField label={field.label}><span className="text-sm text-gray-900 whitespace-pre-line">{text}</span></FormField>;
}

export default function LooSectionForm({
    looId,
    sectionKey,
    config,
    section,
    options,
    submitting,
    onSubmit,
    readOnly = false,
    editableDepartments = null,
    previewFields = null,
    renderExtra = null,
    hideSubmit = false,
    onSignoff = null,
    defaultTenantName = '',
    canGmAcknowledge = false,
    gmBlockedByPriceAdjustment = false,
    onGmAcknowledge = null,
}) {
    const { errors = {} } = usePage().props;
    const initial = section?.data ?? {};

    const buildInitialData = (src) => {
        const next = { ...(src ?? {}) };
        (config.fields ?? []).forEach((f) => {
            if (f.type === 'file_multiple' && f.max_files) {
                next[`${f.name}_existing`] = Array.isArray(src?.[f.name])
                    ? src[f.name].filter((p) => typeof p === 'string' && p !== '')
                    : [];
                delete next[f.name];
            }
        });
        return next;
    };

    const [data, setData] = useState(() => buildInitialData(initial));
    const [files, setFiles] = useState({});

    useEffect(() => {
        setData(buildInitialData(section?.data ?? {}));
        setFiles({});
    }, [section?.id, section?.filled_at, section?.submitted_at, section?.data]);

    const patchData = (patch) => setData((prev) => ({ ...prev, ...patch }));

    // Mode preview: hanya field terpilih, tampil sebagai nilai statis.
    if (Array.isArray(previewFields)) {
        const previewList = (config.fields ?? []).filter((f) => previewFields.includes(f.name));
        return (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {previewList.map((field) => (
                    <PreviewField key={field.name} field={field} value={initial[field.name]} looId={looId} sectionKey={sectionKey} />
                ))}
            </div>
        );
    }

    // Kunci per field: TTD `signature_{dept}` hanya milik dept-nya;
    // field bersama ikut terkunci kalau user tak pegang dept manapun.
    // `depends_on`: field baru aktif setelah field prasyaratnya TERSIMPAN
    // (nilai persisted di `initial`, bukan file yang baru dipilih di sesi ini).
    const isFieldLocked = (field) => {
        if (readOnly) return true;
        if (field.depends_on && !hasStoredValue(initial[field.depends_on])) return true;
        if (!editableDepartments) return false;
        const m = field.name.match(/^signature_(legal|finance|tenancy|engineering|kontraktor)$/);
        if (m) return !editableDepartments.includes(m[1]);
        return editableDepartments.length === 0;
    };

    const wideTypes = ['textarea', 'repeater', 'group', 'checklist_table'];
    const spanClass = (field) => (wideTypes.includes(field.type) || field.type.startsWith('file') ? 'sm:col-span-2' : '');

    const setValue = (name, value) => {
        setData((prev) => ({ ...prev, [name]: value }));
        if (value instanceof File || (Array.isArray(value) && value.some((v) => v instanceof File))) {
            setFiles((prev) => ({ ...prev, [name]: value }));
        } else if (value === null || value === undefined) {
            setFiles((prev) => {
                if (!(name in prev)) return prev;
                const next = { ...prev };
                delete next[name];
                return next;
            });
        }
    };

    const selectSingleFile = (name, nextFile) => {
        setData((prev) => {
            const next = { ...prev, [name]: nextFile };
            delete next[`${name}_remove`];
            return next;
        });
        setFiles((prev) => ({ ...prev, [name]: nextFile }));
    };

    const removeSingleFile = (name) => {
        setFiles((prev) => {
            if (!(name in prev)) return prev;
            const next = { ...prev };
            delete next[name];
            return next;
        });
        const hasPersisted = typeof initial[name] === 'string' && initial[name] !== '';
        setData((prev) => {
            const next = { ...prev, [name]: null };
            if (hasPersisted) next[`${name}_remove`] = '1';
            else delete next[`${name}_remove`];
            return next;
        });
    };

    const undoRemoveSingleFile = (name) => {
        setData((prev) => {
            const next = { ...prev, [name]: initial[name] ?? null };
            delete next[`${name}_remove`];
            return next;
        });
    };

    // Pilih area gabungan → unit anggota otomatis terisi dan dikunci.
    const changeField = (field) => (value) => {
        if (field.name === 'unit_group_id') {
            const group = (options?.unitGroups ?? []).find((g) => String(g.id) === String(value));
            setData((prev) => ({
                ...prev,
                unit_group_id: value,
                unit_ids: group ? (group.unit_ids ?? []).map(String) : [],
            }));
            return;
        }

        // Paket tenant: pilih satu unit → semua unit tenant ikut; hapus satu →
        // semua ikut terlepas. Backend tetap menegakkan aturan yang sama.
        if (field.name === 'unit_ids') {
            const prev = (Array.isArray(data.unit_ids) ? data.unit_ids : []).map(String);
            const next = (Array.isArray(value) ? value : []).map(String);
            const nextSet = new Set(next);
            const removed = prev.filter((id) => !nextSet.has(id));
            let result = [...next];

            if (removed.length > 0 && next.length < prev.length) {
                removed.forEach((id) => {
                    const pkg = packageForUnit(looId, id);
                    if (pkg.length < 2) return;
                    const drop = new Set(pkg);
                    result = result.filter((v) => !drop.has(v));
                });
            } else {
                next.forEach((id) => {
                    const pkg = packageForUnit(looId, id);
                    if (pkg.length < 2) return;
                    pkg.forEach((p) => {
                        if (!result.includes(p)) result.push(p);
                    });
                });
            }

            setValue('unit_ids', result);
            return;
        }

        setValue(field.name, value);
    };

    const missingRequired = (config.fields ?? []).filter((f) => {
        if (!f.required || f.type.match(/file|checkbox|repeater/)) return false;
        const val = data[f.name];
        const empty = Array.isArray(val)
            ? val.length === 0
            : (val === null || val === undefined || val === '');
        if (empty) return true;
        if (f.min_positive) {
            const num = Number(val);
            return Number.isNaN(num) || num <= 0;
        }
        return false;
    });

    const sectionServerErrors = (config.fields ?? [])
        .map((f) => errors[f.name])
        .filter(Boolean);

    // Ambil arsip file TTD legacy jika ada di data lama agar tidak hilang.
    const legacySignatures = Object.fromEntries(
        ['legal', 'finance', 'tenancy', 'engineering', 'kontraktor']
            .map((k) => [k, data[`signature_${k}`]])
            .filter(([, val]) => typeof val === 'string' && val !== '')
    );

    return (
        <div className="space-y-4">
            {sectionServerErrors.length > 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700" role="alert">
                    <p className="font-semibold mb-1">Periksa kembali isian berikut:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                        {sectionServerErrors.map((msg, i) => <li key={i}>{msg}</li>)}
                    </ul>
                </div>
            )}
            {renderExtra && (
                <div>
                    {typeof renderExtra === 'function' ? renderExtra({ data, patchData }) : renderExtra}
                </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(config.fields ?? []).map((field) => {
                    const locked = isFieldLocked(field) || (field.name === 'unit_ids' && Boolean(data.unit_group_id));
                    const isChecklistTable = field.type === 'checklist_table';
                    const isPhotoGallery = field.type === 'file_multiple' && Boolean(field.max_files);
                    const isGmLocked = Boolean(data?.checklist?.footer?.gm_approved);
                    const depLocked = Boolean(field.depends_on) && !hasStoredValue(initial[field.depends_on]);
                    const depLabel = field.depends_on
                        ? (config.fields ?? []).find((f) => f.name === field.depends_on)?.label ?? field.depends_on
                        : null;
                    const clientError = missingRequired.includes(field)
                        ? (field.min_positive && data[field.name] !== '' && data[field.name] !== null && data[field.name] !== undefined
                            ? 'Harus lebih besar dari 0.'
                            : 'Wajib diisi.')
                        : null;

                    if (isPhotoGallery) {
                        const existingPaths = Array.isArray(data[`${field.name}_existing`]) ? data[`${field.name}_existing`] : [];
                        const newPhotoFiles = Array.isArray(files[field.name]) ? files[field.name] : [];
                        const totalPhotoCount = existingPaths.length + newPhotoFiles.length;
                        const photoReadOnly = locked || isGmLocked;

                        return (
                            <div key={field.name} className={spanClass(field)}>
                                <div className="rounded-lg border border-[#D8E1EC] bg-white p-4 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div>
                                            <p className="text-xs font-semibold uppercase tracking-wide text-[#1B365D]">
                                                {field.label}
                                            </p>
                                            <p className="text-[11px] text-slate-500 mt-0.5">
                                                Unggah atau ambil foto dokumentasi hasil fit out (maks. {field.max_files} foto) untuk lampiran PDF Setelah Fit Out.
                                            </p>
                                        </div>
                                        <Badge color={totalPhotoCount > 0 ? 'blue' : 'gray'} size="sm">
                                            {totalPhotoCount}/{field.max_files} foto
                                        </Badge>
                                    </div>
                                    {errors[field.name] && (
                                        <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">
                                            {errors[field.name]}
                                        </p>
                                    )}
                                    <RoomPhotoUploader
                                        looId={looId}
                                        sectionKey={sectionKey}
                                        existingPaths={existingPaths}
                                        newFiles={newPhotoFiles}
                                        maxPhotos={field.max_files}
                                        emptyText="Belum ada foto dokumentasi Setelah Fit Out."
                                        onChangeExisting={(next) => setData((prev) => ({ ...prev, [`${field.name}_existing`]: next }))}
                                        onChangeNewFiles={(next) => setFiles((prev) => ({ ...prev, [field.name]: next }))}
                                        readOnly={photoReadOnly}
                                    />
                                    {!photoReadOnly && newPhotoFiles.length > 0 && (
                                        <p className="text-[11px] font-medium text-amber-800">
                                            {newPhotoFiles.length} foto baru siap disimpan — klik Simpan Draft atau Submit Section di bawah agar tersimpan di server.
                                        </p>
                                    )}
                                </div>
                            </div>
                        );
                    }

                    const isFileField = field.type === 'file' || field.type === 'file_multiple';
                    const isInteractiveReadOnly = isChecklistTable || isFileField;
                    const savedFilePath = typeof initial[field.name] === 'string' && initial[field.name] !== ''
                        ? initial[field.name]
                        : null;
                    const fileRemoved = data[`${field.name}_remove`] === '1';

                    return (
                        <div
                            key={field.name}
                            inert={isInteractiveReadOnly ? undefined : locked}
                            className={`${spanClass(field)} ${!isInteractiveReadOnly && locked ? 'opacity-70' : ''}`}
                        >
                            <FormField
                                label={field.label}
                                error={errors[field.name] || clientError}
                                required={field.required}
                                hint={depLocked ? `Aktif setelah "${depLabel}" tersimpan.` : undefined}
                            >
                                {isChecklistTable ? (
                                    <ChecklistTable
                                        field={field}
                                        value={data[field.name]}
                                        onChange={(v) => setValue(field.name, v)}
                                        editableDepartments={locked ? [] : editableDepartments}
                                        legacySignatures={legacySignatures}
                                        idPrefix={sectionKey}
                                        looId={looId}
                                        sectionKey={sectionKey}
                                        readOnly={readOnly}
                                        submitting={submitting}
                                        sectionSubmitted={Boolean(section?.is_submitted)}
                                        onSignoff={onSignoff}
                                        defaultTenantName={defaultTenantName}
                                        canGmAcknowledge={canGmAcknowledge}
                                        gmBlockedByPriceAdjustment={gmBlockedByPriceAdjustment}
                                        onGmAcknowledge={onGmAcknowledge}
                                    />
                                ) : (
                                    <Field
                                        field={field}
                                        value={data[field.name]}
                                        onChange={changeField(field)}
                                        options={options}
                                        looId={looId}
                                        sectionKey={sectionKey}
                                        readOnly={locked}
                                        savedFilePath={savedFilePath}
                                        fileRemoved={fileRemoved}
                                        onSelectFile={(f) => selectSingleFile(field.name, f)}
                                        onRemoveFile={() => removeSingleFile(field.name)}
                                        onUndoRemoveFile={() => undoRemoveSingleFile(field.name)}
                                    />
                                )}
                            </FormField>
                        </div>
                    );
                })}
            </div>

            {!readOnly && (
                <div className="flex flex-wrap gap-2 pt-2 border-t border-gray-100">
                    <Button type="button" onClick={() => onSubmit({ data, files }, false)} loading={submitting}>
                        Simpan Draft
                    </Button>
                    {!hideSubmit && (
                        <Button type="button" variant="success" onClick={() => onSubmit({ data, files }, true)} loading={submitting}>
                            Submit Section
                        </Button>
                    )}
                </div>
            )}
        </div>
    );
}

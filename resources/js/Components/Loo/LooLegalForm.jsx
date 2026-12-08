import { useEffect, useRef, useState } from 'react';
import { usePage } from '@inertiajs/react';
import Badge from '@/Components/Badge';
import Button from '@/Components/Form/Button';
import DateInput from '@/Components/Form/DateInput';
import FormField from '@/Components/Form/FormField';
import SelectInput from '@/Components/Form/SelectInput';
import TextInput from '@/Components/Form/TextInput';
import Textarea from '@/Components/Form/Textarea';
import ConfirmModal, { ConfirmRow } from '@/Components/ConfirmModal';
import { IconBuilding, IconFileText, IconTrash, IconUpload, IconUsers } from '@/Components/Icons';
import FilePreviewModal from '@/Components/Loo/FilePreviewModal';
import { formatDateID } from '@/utils/format';

const ENTITY_TYPES = ['PT', 'CV', 'Perorangan'];
const ACCEPT_FILES = '.pdf,.jpg,.jpeg,.png';
const MAX_FILE_BYTES = 5120 * 1024;

const LEGAL_FIELD_KEYS = [
    'entity_name',
    'entity_type',
    'npwp',
    'nib',
    'sk_pendirian',
    'tgl_sk_pendirian',
    'akta_perubahan_terakhir',
    'tgl_akta_terakhir',
    'surat_kuasa',
    'ktp',
    'ktp_badan_hukum',
    'pic_legal_name',
    'pic_legal_phone',
    'pic_legal_email',
    'legal_notes',
];

const DOC_GROUPS = [
    {
        key: 'identitas_usaha',
        title: 'Identitas Usaha',
        items: [
            { name: 'npwp', label: 'NPWP' },
            { name: 'nib', label: 'NIB' },
        ],
    },
    {
        key: 'akta_pendirian',
        title: 'Akta & Pendirian',
        items: [
            {
                name: 'sk_pendirian',
                label: 'SK Pendirian',
                dateField: 'tgl_sk_pendirian',
                dateLabel: 'Tgl SK Pendirian',
                shortDateLabel: 'Tgl SK',
            },
            {
                name: 'akta_perubahan_terakhir',
                label: 'Akta Perubahan Terakhir',
                dateField: 'tgl_akta_terakhir',
                dateLabel: 'Tgl Akta Terakhir',
                shortDateLabel: 'Tgl Akta',
            },
        ],
    },
    {
        key: 'penandatangan_kuasa',
        title: 'Penandatangan & Kuasa',
        items: [
            { name: 'ktp', label: 'KTP' },
            { name: 'surat_kuasa', label: 'Surat Kuasa', optionalNote: 'Opsional · jika diwakilkan' },
            { name: 'ktp_badan_hukum', label: 'KTP Penerima Kuasa', optionalNote: 'Opsional · jika diwakilkan' },
        ],
    },
];

const ALL_DOCS = DOC_GROUPS.flatMap((g) => g.items);

function filePreviewType(path) {
    return /\.pdf$/i.test(String(path)) ? 'pdf' : 'image';
}

function sectionFileUrl(looId, path) {
    return `/loos/${looId}/sections/legalitas/file?path=${encodeURIComponent(path)}`;
}

function resolveDocDisplay(docName, data, initial) {
    const raw = data?.[docName];
    const selected = raw instanceof File ? raw : null;
    const removed = data?.[`${docName}_remove`] === '1';
    const savedPath = typeof initial?.[docName] === 'string' && initial[docName] !== ''
        ? initial[docName]
        : null;
    const stored = !removed
        ? (savedPath ?? (typeof raw === 'string' && raw !== '' ? raw : null))
        : null;
    const fileName = selected?.name ?? stored?.split('/').pop() ?? '';

    return {
        selected,
        savedPath,
        removed,
        stored,
        fileName,
        hasFile: Boolean(selected || stored),
    };
}

function LegalDocRow({
    doc,
    looId,
    data,
    initial,
    errors,
    fileClientErrors,
    onSelectFile,
    onRemoveFile,
    onUndoRemoveFile,
    onFieldChange,
    onPreviewFile,
}) {
    const inputRef = useRef(null);
    const [dragging, setDragging] = useState(false);

    const { selected, savedPath, removed, stored, fileName, hasFile } = resolveDocDisplay(doc.name, data, initial);
    const docError = errors[doc.name] || fileClientErrors[doc.name] || null;
    const dateError = doc.dateField ? errors[doc.dateField] : null;

    const triggerPick = () => {
        if (inputRef.current) {
            inputRef.current.value = '';
            inputRef.current.click();
        }
    };

    const handleDrop = (e) => {
        e.preventDefault();
        setDragging(false);
        const dropped = e.dataTransfer?.files?.[0];
        if (dropped) onSelectFile(doc.name, dropped);
    };

    return (
        <div
            onDragOver={(e) => { e.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={handleDrop}
            className={`transition-colors ${dragging ? 'bg-[#F0F5FB] ring-1 ring-inset ring-[#1B365D]/40' : ''}`}
        >
            <input
                ref={inputRef}
                type="file"
                accept={ACCEPT_FILES}
                aria-label={`Unggah ${doc.label}`}
                className="sr-only"
                onChange={(e) => {
                    const nextFile = e.target.files?.[0];
                    if (nextFile) onSelectFile(doc.name, nextFile);
                }}
            />

            <div className="px-4 py-2.5 flex flex-col sm:flex-row sm:items-center gap-2.5 sm:gap-3">
                {/* Kiri: status + label + nama file */}
                <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                        <span
                            className={`w-2 h-2 rounded-full shrink-0 ${
                                hasFile
                                    ? 'bg-emerald-500'
                                    : removed
                                        ? 'bg-amber-400'
                                        : 'bg-slate-300'
                            }`}
                            aria-hidden="true"
                        />
                        <span className="text-xs font-semibold text-slate-800">{doc.label}</span>
                        {doc.optionalNote && (
                            <span className="inline-flex items-center rounded border border-[#E4E4E7] bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-500">
                                {doc.optionalNote}
                            </span>
                        )}
                        {selected && (
                            <Badge color="yellow" size="sm">Baru</Badge>
                        )}
                    </div>
                    <p className="mt-0.5 pl-3.5 text-[11px] truncate">
                        {hasFile ? (
                            <span className="text-slate-600">{fileName}</span>
                        ) : (
                            <span className="text-slate-400">
                                Belum ada berkas — klik Unggah atau seret file ke baris ini
                            </span>
                        )}
                    </p>
                </div>

                {/* Tengah: Tanggal inline untuk SK Pendirian / Akta Perubahan */}
                {doc.dateField && (
                    <div className="w-full sm:w-44 shrink-0 pl-3.5 sm:pl-0">
                        <label
                            htmlFor={`legal-${doc.dateField}`}
                            className="block text-[10px] font-medium text-slate-500 mb-0.5"
                        >
                            {doc.shortDateLabel}
                        </label>
                        <DateInput
                            id={`legal-${doc.dateField}`}
                            value={data[doc.dateField] ?? ''}
                            onChange={(e) => onFieldChange(doc.dateField, e.target.value)}
                            error={dateError}
                            className="!py-1.5 text-xs"
                        />
                    </div>
                )}

                {/* Kanan: Aksi ringkas */}
                <div className="flex items-center gap-1.5 shrink-0 pl-3.5 sm:pl-0">
                    {hasFile ? (
                        <>
                            {(selected || (stored && looId)) && (
                                <button
                                    type="button"
                                    onClick={() => onPreviewFile(doc.label, selected, stored)}
                                    className="inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-[#A1A1AA] hover:text-[#1B365D] transition-colors"
                                >
                                    <IconFileText className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Preview</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={triggerPick}
                                className="inline-flex items-center rounded-md border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-[#A1A1AA] hover:text-[#1B365D] transition-colors"
                            >
                                Ganti
                            </button>
                            <button
                                type="button"
                                onClick={() => onRemoveFile(doc.name)}
                                aria-label={`Hapus ${doc.label}`}
                                title={`Hapus ${doc.label}`}
                                className="inline-flex items-center justify-center rounded-md border border-slate-200 bg-white p-1.5 text-slate-400 hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600 transition-colors"
                            >
                                <IconTrash className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                        </>
                    ) : (
                        <button
                            type="button"
                            onClick={triggerPick}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#D4D4D8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#1B365D] hover:bg-[#1B365D] hover:text-white transition-colors"
                        >
                            <IconUpload className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Unggah</span>
                        </button>
                    )}
                </div>
            </div>

            {removed && savedPath && !selected && (
                <div className="mx-4 mb-2.5 flex flex-wrap items-center justify-between gap-2 rounded-md border border-amber-200 bg-amber-50/75 px-3 py-1.5 text-xs text-amber-900">
                    <span className="truncate">
                        File <strong>{savedPath.split('/').pop()}</strong> akan dihapus saat Simpan Draft.
                    </span>
                    <button
                        type="button"
                        onClick={() => onUndoRemoveFile(doc.name)}
                        className="shrink-0 font-semibold text-[#1B365D] hover:underline"
                    >
                        Batal hapus
                    </button>
                </div>
            )}

            {(docError || dateError) && (
                <div className="px-4 pb-2.5 space-y-0.5">
                    {docError && (
                        <p className="text-xs text-red-600 flex items-center gap-1" role="alert">
                            <span aria-hidden="true">⚠</span> {docError}
                        </p>
                    )}
                    {dateError && (
                        <p className="text-xs text-red-600 flex items-center gap-1" role="alert">
                            <span aria-hidden="true">⚠</span> {dateError}
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}

export default function LooLegalForm({
    looId,
    section = null,
    submitting = false,
    readOnly = false,
    previewFields = null,
    onSubmit = null,
}) {
    const { errors = {} } = usePage().props;
    const initial = section?.data ?? {};

    const [data, setData] = useState(() => ({ ...initial }));
    const [files, setFiles] = useState({});
    const [fileClientErrors, setFileClientErrors] = useState({});
    const [clientRequiredErrors, setClientRequiredErrors] = useState({});
    const [preview, setPreview] = useState(null);
    const [confirmOpen, setConfirmOpen] = useState(false);

    useEffect(() => {
        setData({ ...(section?.data ?? {}) });
        setFiles({});
        setFileClientErrors({});
        setClientRequiredErrors({});
    }, [section?.id, section?.filled_at, section?.submitted_at, section?.data]);

    const closePreview = () => {
        if (preview?.temporary) URL.revokeObjectURL(preview.url);
        setPreview(null);
    };

    useEffect(() => {
        return () => {
            if (preview?.temporary) URL.revokeObjectURL(preview.url);
        };
    }, [preview]);

    const openPreview = (label, selectedFile, storedPath) => {
        if (preview?.temporary) URL.revokeObjectURL(preview.url);
        if (selectedFile) {
            setPreview({
                url: URL.createObjectURL(selectedFile),
                label: `${label} · ${selectedFile.name}`,
                type: filePreviewType(selectedFile.name),
                temporary: true,
            });
            return;
        }
        if (storedPath && looId) {
            const name = storedPath.split('/').pop();
            setPreview({
                url: sectionFileUrl(looId, storedPath),
                label: `${label} · ${name}`,
                type: filePreviewType(storedPath),
                temporary: false,
            });
        }
    };

    const setField = (key, value) => {
        setData((prev) => ({ ...prev, [key]: value }));
        if (clientRequiredErrors[key] && String(value ?? '').trim() !== '') {
            setClientRequiredErrors((prev) => {
                const next = { ...prev };
                delete next[key];
                return next;
            });
        }
    };

    const selectSingleFile = (name, nextFile) => {
        if (!/\.(pdf|jpe?g|png)$/i.test(nextFile.name)) {
            setFileClientErrors((prev) => ({ ...prev, [name]: 'Format file harus PDF, JPG, JPEG, atau PNG.' }));
            return;
        }
        if (nextFile.size > MAX_FILE_BYTES) {
            setFileClientErrors((prev) => ({ ...prev, [name]: 'Ukuran file maksimal 5 MB.' }));
            return;
        }

        setFileClientErrors((prev) => {
            if (!(name in prev)) return prev;
            const next = { ...prev };
            delete next[name];
            return next;
        });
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
        setFileClientErrors((prev) => {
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

    // Mode A: previewFields (ketat hanya field yg diizinkan pada `readOnlySections.legalitas`)
    if (Array.isArray(previewFields)) {
        const allowed = new Set(previewFields);
        const showEntityCard = allowed.has('entity_name') || allowed.has('entity_type');
        const showPicCard = allowed.has('pic_legal_name') || allowed.has('pic_legal_phone') || allowed.has('pic_legal_email');
        const allowedDocs = ALL_DOCS.filter((doc) => allowed.has(doc.name));

        return (
            <div className="space-y-4">
                {(showEntityCard || showPicCard) && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-0 sm:divide-x sm:divide-[#ECECEF] pb-4 border-b border-[#ECECEF]">
                        {showEntityCard && (
                            <div className={showPicCard ? 'sm:pr-5 space-y-2.5' : 'space-y-2.5'}>
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                    Identitas Badan Hukum
                                </p>
                                <dl className="divide-y divide-slate-100 text-xs">
                                    {allowed.has('entity_name') && (
                                        <div className="flex items-center justify-between gap-3 py-1.5">
                                            <dt className="text-slate-500">Nama Badan Hukum</dt>
                                            <dd className="font-semibold text-slate-900 text-right">
                                                {initial.entity_name || '—'}
                                            </dd>
                                        </div>
                                    )}
                                    {allowed.has('entity_type') && (
                                        <div className="flex items-center justify-between gap-3 py-1.5">
                                            <dt className="text-slate-500">Jenis Badan Hukum</dt>
                                            <dd className="text-right">
                                                {initial.entity_type ? (
                                                    <Badge color="blue" size="sm">{initial.entity_type}</Badge>
                                                ) : (
                                                    <span className="text-slate-400">—</span>
                                                )}
                                            </dd>
                                        </div>
                                    )}
                                </dl>
                            </div>
                        )}

                        {showPicCard && (
                            <div className={showEntityCard ? 'sm:pl-5 space-y-2.5' : 'space-y-2.5'}>
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                    PIC Legal
                                </p>
                                <dl className="divide-y divide-slate-100 text-xs">
                                    {allowed.has('pic_legal_name') && (
                                        <div className="flex items-center justify-between gap-3 py-1.5">
                                            <dt className="text-slate-500">Nama</dt>
                                            <dd className="font-medium text-slate-900 text-right">
                                                {initial.pic_legal_name || '—'}
                                            </dd>
                                        </div>
                                    )}
                                    {allowed.has('pic_legal_phone') && (
                                        <div className="flex items-center justify-between gap-3 py-1.5">
                                            <dt className="text-slate-500">Telepon</dt>
                                            <dd className="font-mono font-medium text-slate-900 tabular-nums text-right">
                                                {initial.pic_legal_phone || '—'}
                                            </dd>
                                        </div>
                                    )}
                                    {allowed.has('pic_legal_email') && (
                                        <div className="flex items-center justify-between gap-3 py-1.5">
                                            <dt className="text-slate-500">Email</dt>
                                            <dd className="font-medium text-slate-900 text-right break-all">
                                                {initial.pic_legal_email || '—'}
                                            </dd>
                                        </div>
                                    )}
                                </dl>
                            </div>
                        )}
                    </div>
                )}

                {allowedDocs.length > 0 && (
                    <div className="overflow-hidden rounded-lg border border-[#E4E4E7] bg-white">
                        <div className="border-b-[1.5px] border-[#D4D4D8] bg-white px-4 py-2.5 flex items-center justify-between gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                Dokumen Legalitas
                            </p>
                            <span className="text-[11px] text-slate-500">Akses baca</span>
                        </div>
                        <div className="divide-y divide-slate-100">
                            {allowedDocs.map((doc) => {
                                const path = typeof initial[doc.name] === 'string' && initial[doc.name] !== ''
                                    ? initial[doc.name]
                                    : null;
                                return (
                                    <div key={doc.name} className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span
                                                className={`w-2 h-2 rounded-full shrink-0 ${path ? 'bg-emerald-500' : 'bg-slate-300'}`}
                                                aria-hidden="true"
                                            />
                                            <span className="font-semibold text-slate-800 shrink-0">{doc.label}</span>
                                            <span className="text-slate-400 truncate">
                                                {path ? path.split('/').pop() : 'Belum diunggah'}
                                            </span>
                                        </div>
                                        {path ? (
                                            <button
                                                type="button"
                                                onClick={() => openPreview(doc.label, null, path)}
                                                className="inline-flex items-center gap-1 shrink-0 rounded-md border border-[#E4E4E7] bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-[#A1A1AA] hover:text-[#1B365D] transition-colors"
                                            >
                                                <IconFileText className="w-3.5 h-3.5" aria-hidden="true" />
                                                <span>Preview</span>
                                            </button>
                                        ) : (
                                            <span className="text-[11px] text-slate-400 shrink-0">—</span>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                <FilePreviewModal
                    open={Boolean(preview)}
                    onClose={closePreview}
                    label={preview?.label ?? ''}
                    url={preview?.url ?? ''}
                    type={preview?.type ?? 'image'}
                />
            </div>
        );
    }

    const uploadedDocCount = ALL_DOCS.filter((doc) => resolveDocDisplay(doc.name, data, initial).hasFile).length;
    const missingDocLabels = ALL_DOCS.filter((doc) => !resolveDocDisplay(doc.name, data, initial).hasFile).map((d) => d.label);

    // Mode B: Read-Only ringkas pasca-submit / terminal agar LooPsmPanel di bawah langsung terlihat
    if (readOnly) {
        return (
            <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-0 sm:divide-x sm:divide-[#ECECEF] pb-4 border-b border-[#ECECEF]">
                    <div className="sm:pr-5 space-y-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            <IconBuilding className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                            <span>Badan Hukum</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <p className="text-sm font-semibold text-slate-900">
                                {initial.entity_name || '—'}
                            </p>
                            {initial.entity_type && (
                                <Badge color="blue" size="sm">{initial.entity_type}</Badge>
                            )}
                        </div>
                        {initial.legal_notes && (
                            <div className="pt-2 border-t border-[#ECECEF] text-xs text-slate-600 leading-relaxed">
                                <span className="font-semibold text-slate-700">Catatan Legal: </span>
                                <span className="whitespace-pre-line">{initial.legal_notes}</span>
                            </div>
                        )}
                    </div>

                    <div className="sm:pl-5 space-y-2.5">
                        <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            <IconUsers className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                            <span>PIC Legal</span>
                        </div>
                        <dl className="divide-y divide-slate-100 text-xs">
                            <div className="flex items-center justify-between gap-3 py-1.5">
                                <dt className="text-slate-500">Nama</dt>
                                <dd className="font-medium text-slate-900 text-right">{initial.pic_legal_name || '—'}</dd>
                            </div>
                            <div className="flex items-center justify-between gap-3 py-1.5">
                                <dt className="text-slate-500">Telepon</dt>
                                <dd className="font-mono font-medium text-slate-900 tabular-nums text-right">
                                    {initial.pic_legal_phone || '—'}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3 py-1.5">
                                <dt className="text-slate-500">Email</dt>
                                <dd className="font-medium text-slate-900 text-right break-all">
                                    {initial.pic_legal_email || '—'}
                                </dd>
                            </div>
                        </dl>
                    </div>
                </div>

                <div className="overflow-hidden rounded-lg border border-[#E4E4E7] bg-white">
                    <div className="border-b-[1.5px] border-[#D4D4D8] bg-white px-4 py-2.5 flex items-center justify-between gap-2">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Berkas Legalitas
                        </p>
                        <Badge color={uploadedDocCount === ALL_DOCS.length ? 'green' : uploadedDocCount > 0 ? 'blue' : 'gray'} size="sm">
                            <span className="font-mono tabular-nums">{uploadedDocCount}/{ALL_DOCS.length}</span> terunggah
                        </Badge>
                    </div>
                    <div className="divide-y divide-slate-100">
                        {DOC_GROUPS.map((group) => (
                            <div key={group.key}>
                                <div className="bg-white px-4 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 border-b border-[#ECECEF]">
                                    {group.title}
                                </div>
                                <div className="divide-y divide-slate-100">
                                    {group.items.map((doc) => {
                                        const path = typeof initial[doc.name] === 'string' && initial[doc.name] !== ''
                                            ? initial[doc.name]
                                            : null;
                                        const dateVal = doc.dateField ? initial[doc.dateField] : null;
                                        return (
                                            <div key={doc.name} className="px-4 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                                                <div className="flex flex-wrap items-center gap-2 min-w-0">
                                                    <span
                                                        className={`w-2 h-2 rounded-full shrink-0 ${path ? 'bg-emerald-500' : 'bg-slate-300'}`}
                                                        aria-hidden="true"
                                                    />
                                                    <span className="font-semibold text-slate-800">{doc.label}</span>
                                                    {doc.dateField && (
                                                        <span className="inline-flex items-center rounded border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] text-slate-600 tabular-nums">
                                                            {doc.shortDateLabel}: {dateVal ? formatDateID(dateVal) : '—'}
                                                        </span>
                                                    )}
                                                    {doc.optionalNote && !path && (
                                                        <span className="text-[11px] text-slate-400">Opsional</span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0 max-w-full">
                                                    {path ? (
                                                        <>
                                                            <span className="text-[11px] text-slate-500 truncate max-w-[180px] sm:max-w-[260px]">
                                                                {path.split('/').pop()}
                                                            </span>
                                                            <button
                                                                type="button"
                                                                onClick={() => openPreview(doc.label, null, path)}
                                                                className="inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-[#A1A1AA] hover:text-[#1B365D] transition-colors"
                                                            >
                                                                <IconFileText className="w-3.5 h-3.5" aria-hidden="true" />
                                                                <span>Preview</span>
                                                            </button>
                                                        </>
                                                    ) : (
                                                        <span className="text-[11px] text-slate-400">Belum diunggah</span>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                <FilePreviewModal
                    open={Boolean(preview)}
                    onClose={closePreview}
                    label={preview?.label ?? ''}
                    url={preview?.url ?? ''}
                    type={preview?.type ?? 'image'}
                />
            </div>
        );
    }

    // Mode C: Edit Mode
    const serverErrorList = LEGAL_FIELD_KEYS.map((k) => errors[k]).filter(Boolean);

    const handleSubmitClick = () => {
        const missing = {};
        if (!String(data.entity_name ?? '').trim()) missing.entity_name = 'Wajib diisi.';
        if (!String(data.pic_legal_name ?? '').trim()) missing.pic_legal_name = 'Wajib diisi.';
        if (!String(data.pic_legal_phone ?? '').trim()) missing.pic_legal_phone = 'Wajib diisi.';

        if (Object.keys(missing).length > 0) {
            setClientRequiredErrors(missing);
            return;
        }
        setConfirmOpen(true);
    };

    return (
        <div className="space-y-4">
            {serverErrorList.length > 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700" role="alert">
                    <p className="font-semibold mb-1">Periksa kembali isian berikut:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                        {serverErrorList.map((msg, i) => (
                            <li key={i}>{msg}</li>
                        ))}
                    </ul>
                </div>
            )}

            {/* KPI Strip Ringkas */}
            <div className="grid grid-cols-1 sm:grid-cols-3 rounded-lg border border-[#E4E4E7] bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#ECECEF]">
                <div className="min-w-0 p-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Badan Hukum</p>
                    <div className="mt-0.5 flex items-center gap-1.5 min-w-0">
                        <p className={`text-sm font-semibold truncate ${data.entity_name ? 'text-slate-900' : 'text-slate-400'}`}>
                            {data.entity_name || 'Belum diisi'}
                        </p>
                        {data.entity_type && <Badge color="blue" size="sm">{data.entity_type}</Badge>}
                    </div>
                </div>

                <div className="min-w-0 p-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Kelengkapan Berkas</p>
                    <div className="mt-0.5 flex items-baseline gap-2">
                        <span className="text-sm font-mono font-semibold text-slate-900 tabular-nums">
                            {uploadedDocCount} / {ALL_DOCS.length}
                        </span>
                        <span className={`text-[11px] font-medium ${uploadedDocCount === ALL_DOCS.length ? 'text-emerald-700' : 'text-slate-500'}`}>
                            {uploadedDocCount === ALL_DOCS.length
                                ? 'Semua terunggah'
                                : `${ALL_DOCS.length - uploadedDocCount} belum diunggah`}
                        </span>
                    </div>
                </div>

                <div className="min-w-0 p-3.5">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">PIC Legal</p>
                    <p className={`mt-0.5 text-sm font-semibold truncate ${data.pic_legal_name ? 'text-slate-900' : 'text-slate-400'}`}>
                        {data.pic_legal_name || 'Belum diisi'}
                    </p>
                    {data.pic_legal_phone && (
                        <p className="text-[11px] font-mono text-slate-500 tabular-nums truncate">
                            {data.pic_legal_phone}
                        </p>
                    )}
                </div>
            </div>

            {/* Blok 1: Identitas Badan Hukum */}
            <div className="space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Identitas Badan Hukum
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <FormField
                        label="Nama Badan Hukum"
                        required
                        compact
                        className="mb-0 sm:col-span-2"
                        error={errors.entity_name || clientRequiredErrors.entity_name}
                        id="legal-entity_name"
                    >
                        <TextInput
                            id="legal-entity_name"
                            value={data.entity_name ?? ''}
                            onChange={(e) => setField('entity_name', e.target.value)}
                            error={errors.entity_name || clientRequiredErrors.entity_name}
                            placeholder="Contoh: PT Sumber Makmur Jaya"
                        />
                    </FormField>

                    <FormField
                        label="Jenis Badan Hukum"
                        compact
                        className="mb-0 sm:col-span-1"
                        error={errors.entity_type}
                        id="legal-entity_type"
                    >
                        <SelectInput
                            id="legal-entity_type"
                            value={data.entity_type ?? ''}
                            onChange={(e) => setField('entity_type', e.target.value)}
                            error={errors.entity_type}
                        >
                            <option value="">Pilih...</option>
                            {ENTITY_TYPES.map((opt) => (
                                <option key={opt} value={opt}>{opt}</option>
                            ))}
                        </SelectInput>
                    </FormField>
                </div>
            </div>

            {/* Blok 2: Checklist & Unggah Berkas Legalitas (Opsi 1A + Opsi 3A) */}
            <div className="overflow-hidden rounded-lg border border-[#E4E4E7] bg-white">
                <div className="border-b-[1.5px] border-[#D4D4D8] bg-white px-4 py-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Berkas Legalitas
                        </p>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                            Format PDF, JPG, JPEG, PNG · Maks. 5 MB per berkas
                        </p>
                    </div>
                    <Badge color={uploadedDocCount === ALL_DOCS.length ? 'green' : uploadedDocCount > 0 ? 'blue' : 'gray'} size="sm">
                        <span className="font-mono tabular-nums">{uploadedDocCount}/{ALL_DOCS.length}</span> terunggah
                    </Badge>
                </div>

                <div>
                    {DOC_GROUPS.map((group) => (
                        <div key={group.key}>
                            <div className="bg-white px-4 py-1.5 text-[10.5px] font-semibold uppercase tracking-wider text-slate-500 border-y border-[#ECECEF] first:border-t-0">
                                {group.title}
                            </div>
                            <div className="divide-y divide-slate-100">
                                {group.items.map((doc) => (
                                    <LegalDocRow
                                        key={doc.name}
                                        doc={doc}
                                        looId={looId}
                                        data={data}
                                        initial={initial}
                                        errors={errors}
                                        fileClientErrors={fileClientErrors}
                                        onSelectFile={selectSingleFile}
                                        onRemoveFile={removeSingleFile}
                                        onUndoRemoveFile={undoRemoveSingleFile}
                                        onFieldChange={setField}
                                        onPreviewFile={openPreview}
                                    />
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            {/* Blok 3: PIC Legal & Catatan */}
            <div className="border-t border-[#ECECEF] pt-5 space-y-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    PIC Legal &amp; Catatan
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <FormField
                        label="PIC Legal Nama"
                        required
                        compact
                        className="mb-0"
                        error={errors.pic_legal_name || clientRequiredErrors.pic_legal_name}
                        id="legal-pic_legal_name"
                    >
                        <TextInput
                            id="legal-pic_legal_name"
                            value={data.pic_legal_name ?? ''}
                            onChange={(e) => setField('pic_legal_name', e.target.value)}
                            error={errors.pic_legal_name || clientRequiredErrors.pic_legal_name}
                        />
                    </FormField>

                    <FormField
                        label="PIC Legal Telp"
                        required
                        compact
                        className="mb-0"
                        error={errors.pic_legal_phone || clientRequiredErrors.pic_legal_phone}
                        id="legal-pic_legal_phone"
                    >
                        <TextInput
                            id="legal-pic_legal_phone"
                            inputMode="tel"
                            value={data.pic_legal_phone ?? ''}
                            onChange={(e) => setField('pic_legal_phone', e.target.value)}
                            error={errors.pic_legal_phone || clientRequiredErrors.pic_legal_phone}
                        />
                    </FormField>

                    <FormField
                        label="PIC Legal Email"
                        compact
                        className="mb-0"
                        error={errors.pic_legal_email}
                        id="legal-pic_legal_email"
                    >
                        <TextInput
                            id="legal-pic_legal_email"
                            type="email"
                            value={data.pic_legal_email ?? ''}
                            onChange={(e) => setField('pic_legal_email', e.target.value)}
                            error={errors.pic_legal_email}
                        />
                    </FormField>
                </div>

                <FormField
                    label="Catatan Legal"
                    compact
                    className="mb-0"
                    error={errors.legal_notes}
                    id="legal-legal_notes"
                >
                    <Textarea
                        id="legal-legal_notes"
                        value={data.legal_notes ?? ''}
                        onChange={(e) => setField('legal_notes', e.target.value)}
                        rows={2}
                        error={errors.legal_notes}
                    />
                </FormField>
            </div>

            {/* Footer Aksi */}
            <div className="border-t border-[#E4E4E7] pt-4 flex flex-wrap gap-2">
                <Button type="button" onClick={() => onSubmit?.({ data, files }, false)} loading={submitting}>
                    Simpan Draft
                </Button>
                <Button type="button" variant="success" onClick={handleSubmitClick} loading={submitting}>
                    Submit Section
                </Button>
            </div>

            <ConfirmModal
                open={confirmOpen}
                onClose={() => setConfirmOpen(false)}
                onConfirm={() => {
                    setConfirmOpen(false);
                    onSubmit?.({ data, files }, true);
                }}
                loading={submitting}
                title="Submit & Kunci Final Legalitas?"
                confirmLabel="Ya, Submit & Kunci Final"
                confirmVariant="success"
                note="Section Legalitas akan dikunci permanen (final) setelah disubmit dan tidak dapat diubah lagi. Pastikan data badan hukum, PIC, dan dokumen sudah benar."
            >
                <ConfirmRow
                    label="Badan Hukum"
                    value={`${data.entity_name || '—'}${data.entity_type ? ` (${data.entity_type})` : ''}`}
                />
                <ConfirmRow
                    label="PIC Legal"
                    value={[data.pic_legal_name, data.pic_legal_phone].filter(Boolean).join(' · ') || '—'}
                />
                <ConfirmRow
                    label="Kelengkapan Berkas"
                    value={`${uploadedDocCount} / ${ALL_DOCS.length} berkas terunggah`}
                />
                {missingDocLabels.length > 0 && (
                    <div className="mt-2 rounded-md border border-amber-200 bg-amber-50 px-2.5 py-2 text-xs text-amber-900">
                        Berkas belum diunggah: <strong>{missingDocLabels.join(', ')}</strong> (tetap bisa disubmit jika memang belum tersedia).
                    </div>
                )}
            </ConfirmModal>

            <FilePreviewModal
                open={Boolean(preview)}
                onClose={closePreview}
                label={preview?.label ?? ''}
                url={preview?.url ?? ''}
                type={preview?.type ?? 'image'}
            />
        </div>
    );
}

import { Link, router } from '@inertiajs/react';
import { useState } from 'react';
import Badge from '@/Components/Badge';
import ConfirmModal, { ConfirmRow } from '@/Components/ConfirmModal';
import Button from '@/Components/Form/Button';
import {
    IconContract,
    IconDownload,
    IconEdit,
    IconExternalLink,
    IconFileText,
    IconLock,
    IconPlus,
    IconTrash,
} from '@/Components/Icons';
import FilePreviewModal from '@/Components/Loo/FilePreviewModal';
import PsmAddendumModal from '@/Components/Loo/PsmAddendumModal';
import PsmFormModal from '@/Components/Loo/PsmFormModal';
import {
    ADDENDUM_STATUS_COLORS,
    ADDENDUM_STATUS_LABELS,
    CHANGE_TYPE_BADGE_CLASSES,
    PSM_STATUS_COLORS,
    PSM_STATUS_LABELS,
} from '@/Constants/psmMeta';
import { formatDateID } from '@/utils/format';

function InfoRow({ label, value }) {
    return (
        <div>
            <dt className="text-[11px] font-medium text-slate-500">{label}</dt>
            <dd className="mt-0.5 text-sm font-medium text-slate-900">{value || '—'}</dd>
        </div>
    );
}

function formatDiffSide(value, isDate) {
    if (!value) return '—';
    return isDate ? formatDateID(value) : value;
}

export default function LooPsmPanel({
    psm = null,
    prefill = null,
    permissions = {},
    meta = null,
    locked = false,
    showDetailLink = true,
    withTopDivider = true,
}) {
    const canManage = Boolean(permissions?.canManage) && !locked;
    const canViewDocs = Boolean(permissions?.canViewDocuments || permissions?.canManage);

    const [psmModalOpen, setPsmModalOpen] = useState(false);
    const [addendumModal, setAddendumModal] = useState({ open: false, item: null });
    const [preview, setPreview] = useState(null);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const handleConfirmDelete = () => {
        if (!deleteTarget) return;
        setDeleting(true);

        const url = deleteTarget.kind === 'psm'
            ? `/psm-contracts/${deleteTarget.id}`
            : `/psm-contracts/${psm.id}/addendums/${deleteTarget.id}`;

        router.delete(url, {
            preserveScroll: true,
            onSuccess: () => setDeleteTarget(null),
            onFinish: () => setDeleting(false),
        });
    };

    // Role non-dokumen (tenancy_staff, tenant_mgmt, marketing): tampilkan status ringkas saja.
    if (!canViewDocs) {
        return (
            <section className={withTopDivider ? 'mt-6 pt-5 border-t border-slate-200 space-y-3' : 'space-y-3'} aria-label="Status PSM">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                        <IconContract className="w-4 h-4 text-slate-600" aria-hidden="true" />
                        <h3 className="text-sm font-semibold text-slate-900">Status PSM</h3>
                    </div>
                    {psm && (
                        <Badge color={PSM_STATUS_COLORS[psm.status] ?? 'gray'} size="sm" dot>
                            {psm.status_label ?? PSM_STATUS_LABELS[psm.status] ?? psm.status}
                        </Badge>
                    )}
                </div>

                {!psm ? (
                    <div className="rounded-lg border border-[#E4E4E7] bg-white px-4 py-3 text-xs text-slate-600 flex items-center gap-2">
                        <span className="h-1.5 w-1.5 rounded-full bg-slate-400 shrink-0" aria-hidden="true" />
                        <span>PSM belum dibuat oleh tim Legal.</span>
                    </div>
                ) : (
                    <div className="rounded-lg border border-[#E4E4E7] bg-white p-4 space-y-3">
                        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <InfoRow label="No. PSM" value={psm.psm_number} />
                            <InfoRow label="Tgl TTD Final" value={psm.signed_date ? formatDateID(psm.signed_date) : 'Belum TTD'} />
                            <InfoRow label="Masa Berlaku" value={psm.effective_end_date ? `${formatDateID(psm.effective_start_date)} – ${formatDateID(psm.effective_end_date)}` : '—'} />
                            <InfoRow label="Adendum" value={`${psm.addendum_count ?? 0} total (${psm.signed_addendum_count ?? 0} TTD)`} />
                        </dl>
                        <p className="flex items-center gap-1.5 text-[11px] text-slate-500">
                            <IconLock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            <span>Detail klausul dan berkas PDF kontrak hanya dapat diakses oleh tim Legal, Accounting/Finance, dan Manajemen.</span>
                        </p>
                    </div>
                )}
            </section>
        );
    }

    const addendums = psm?.addendums ?? [];
    const nextSequenceNo = addendums.reduce((max, a) => Math.max(max, Number(a.sequence_no || 0)), 0) + 1;
    const isSubstanceLocked = Boolean(psm?.is_substance_locked ?? ['signed', 'expired', 'terminated'].includes(psm?.status));
    const canAddAddendum = canManage && Boolean(psm?.can_add_addendum);
    const canDeletePsm = canManage
        && psm
        && ['draft', 'cancelled'].includes(psm.status)
        && Number(psm.signed_addendum_count ?? 0) === 0;

    const openAddendumRecord = psm?.open_addendum
        ? addendums.find((a) => a.id === psm.open_addendum.id) ?? null
        : null;

    const baseline = psm?.baseline ?? {};
    const showTimeline = Boolean(psm) && (psm.status === 'signed' || addendums.length > 0);

    return (
        <section className={withTopDivider ? 'mt-6 pt-5 border-t border-slate-200 space-y-4' : 'space-y-4'} aria-label="PSM">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                    <div className="flex items-center gap-2 flex-wrap">
                        <IconContract className="w-4 h-4 text-slate-600" aria-hidden="true" />
                        <h3 className="text-sm font-semibold text-slate-900">PSM</h3>
                        {psm && (
                            <Badge color={PSM_STATUS_COLORS[psm.status] ?? 'gray'} size="sm" dot>
                                {psm.status_label ?? PSM_STATUS_LABELS[psm.status] ?? psm.status}
                            </Badge>
                        )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">
                        Perjanjian Sewa Menyewa beserta riwayat Adendum berurutan. Adendum terbuka setelah PSM Induk ditandatangani.
                    </p>
                </div>

                {psm && (
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                        {showDetailLink && psm.detail_url && (
                            <Link href={psm.detail_url}>
                                <Button type="button" variant="secondary" size="sm">
                                    <IconExternalLink className="w-3.5 h-3.5 mr-1" />
                                    Halaman PSM
                                </Button>
                            </Link>
                        )}
                        {canManage && (
                            <Button type="button" variant="secondary" size="sm" onClick={() => setPsmModalOpen(true)}>
                                <IconEdit className="w-3.5 h-3.5 mr-1" />
                                {isSubstanceLocked ? 'Kelola Arsip & Status' : 'Edit PSM'}
                            </Button>
                        )}
                        {canAddAddendum && (
                            <Button type="button" size="sm" onClick={() => setAddendumModal({ open: true, item: null })}>
                                <IconPlus className="w-3.5 h-3.5 mr-1" />
                                Tambah Adendum
                            </Button>
                        )}
                    </div>
                )}
            </div>

            {!psm ? (
                <div className="rounded-lg border border-dashed border-[#D4D4D8] bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="space-y-1">
                        <p className="text-sm font-semibold text-slate-800">Belum ada PSM Induk untuk LOO ini</p>
                        <p className="text-xs text-slate-500">
                            {canManage
                                ? 'Buat PSM sekarang untuk menghasilkan draft otomatis (.docx & .pdf) dari data LOO serta mengunggah berkas revisi dan scan TTD.'
                                : 'Menunggu tim Legal membuat dan mengunggah PSM Induk.'}
                        </p>
                    </div>
                    {canManage && (
                        <Button type="button" size="sm" onClick={() => setPsmModalOpen(true)} className="shrink-0">
                            <IconPlus className="w-4 h-4 mr-1" />
                            Buat PSM dari LOO Ini
                        </Button>
                    )}
                </div>
            ) : (
                <>
                    {/* Kartu PSM Induk */}
                    <div className="rounded-lg border border-[#E4E4E7] bg-white p-4 space-y-4">
                        <dl className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                            <InfoRow label="No. PSM" value={psm.psm_number} />
                            <InfoRow label="Pihak Kedua" value={psm.second_party_entity} />
                            <InfoRow label="Tgl TTD Final" value={psm.signed_date ? formatDateID(psm.signed_date) : 'Belum TTD'} />
                            <InfoRow
                                label="Periode Kontrak"
                                value={psm.effective_start_date && psm.effective_end_date
                                    ? `${formatDateID(psm.effective_start_date)} – ${formatDateID(psm.effective_end_date)}`
                                    : (psm.effective_end_date ? `s.d. ${formatDateID(psm.effective_end_date)}` : '—')}
                            />
                            <InfoRow label="Tgl Mulai Draft" value={psm.drafted_at ? formatDateID(psm.drafted_at) : '—'} />
                            <InfoRow label="Tgl Kirim ke Tenant" value={psm.sent_to_tenant_at ? formatDateID(psm.sent_to_tenant_at) : '—'} />
                            <InfoRow label="Lokasi Arsip Fisik" value={psm.archive_location} />
                            <InfoRow label="Penandatangan Pihak II" value={psm.second_party_name} />
                        </dl>

                        {psm.latest_signed_addendum && (
                            <div className="rounded-md border border-[#E4E4E7] bg-slate-50/70 px-3 py-2 text-xs text-slate-700 flex items-center justify-between gap-2 flex-wrap">
                                <span>
                                    Posisi terkini mengikuti{' '}
                                    <strong className="text-[#1B365D]">
                                        Adendum {psm.latest_signed_addendum.roman_sequence}
                                    </strong>{' '}
                                    ({psm.latest_signed_addendum.change_type_label})
                                </span>
                                {psm.latest_signed_addendum.signed_date && (
                                    <span className="text-[11px] text-slate-500">
                                        TTD {formatDateID(psm.latest_signed_addendum.signed_date)}
                                    </span>
                                )}
                            </div>
                        )}

                        {psm.special_clauses && (
                            <div className="rounded-md border border-[#E4E4E7] bg-white px-3 py-2 text-xs text-slate-700">
                                <span className="font-semibold text-slate-800">Ketentuan Khusus: </span>
                                {psm.special_clauses}
                            </div>
                        )}

                        {psm.notes && (
                            <div className="text-xs text-slate-600">
                                <span className="font-semibold text-slate-700">Catatan Legal: </span>
                                {psm.notes}
                            </div>
                        )}

                        {/* Baris Dokumen Hybrid */}
                        <div className="pt-3 border-t border-[#ECECEF] grid grid-cols-1 lg:grid-cols-2 gap-3">
                            {/* Generator Draft Otomatis */}
                            <div className="rounded-lg border border-[#E4E4E7] bg-white p-3 flex flex-col justify-between gap-2.5">
                                <div>
                                    <p className="text-xs font-semibold text-slate-900">Generate Draft Otomatis (Data LOO)</p>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                        Membuat naskah standar PSM terisi otomatis dengan unit, luas final, harga sewa, dan data badan hukum.
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center gap-2">
                                    <Button
                                        type="button"
                                        size="sm"
                                        onClick={() => setPreview({
                                            label: `Draft PSM ${psm.psm_number ?? ''}`,
                                            subtitle: 'Pratinjau draft hasil auto-generate dari data LOO',
                                            url: psm.generate_pdf_url,
                                            downloadUrl: `${psm.generate_pdf_url}?download=1`,
                                            type: 'pdf',
                                        })}
                                    >
                                        <IconFileText className="w-3.5 h-3.5 mr-1" />
                                        Preview Draft PDF
                                    </Button>
                                    <a
                                        href={psm.generate_docx_url}
                                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#A1A1AA] hover:text-slate-900 transition-colors"
                                    >
                                        <IconDownload className="w-3.5 h-3.5" />
                                        Unduh Draft Word (.docx)
                                    </a>
                                </div>
                            </div>

                            {/* Berkas Terunggah */}
                            <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                                <p className="text-xs font-semibold text-slate-800">Berkas Kontrak Tersimpan (Private)</p>
                                <div className="space-y-2 text-xs">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-slate-600 truncate">
                                            <strong className="font-medium text-slate-800">Draft Upload:</strong>{' '}
                                            {psm.draft_file ? psm.draft_file.name : <span className="text-slate-400">Belum diunggah</span>}
                                        </span>
                                        {psm.draft_file && (
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                {psm.draft_file.is_pdf && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setPreview({
                                                            label: `Draft Upload — ${psm.draft_file.name}`,
                                                            url: psm.draft_file.url,
                                                            downloadUrl: psm.draft_file.download_url,
                                                            type: 'pdf',
                                                        })}
                                                        className="px-2 py-1 rounded border border-[#D4D4D8] text-[11px] font-semibold text-slate-700 hover:border-[#A1A1AA] hover:text-slate-900 hover:bg-zinc-50"
                                                    >
                                                        Preview
                                                    </button>
                                                )}
                                                <a
                                                    href={psm.draft_file.download_url}
                                                    className="px-2 py-1 rounded border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                                >
                                                    Unduh
                                                </a>
                                            </div>
                                        )}
                                    </div>
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="text-slate-600 truncate">
                                            <strong className="font-medium text-slate-800">Scan TTD Final:</strong>{' '}
                                            {psm.signed_file ? psm.signed_file.name : <span className="text-amber-600">Belum diunggah</span>}
                                        </span>
                                        {psm.signed_file && (
                                            <div className="flex items-center gap-1.5 shrink-0">
                                                <button
                                                    type="button"
                                                    onClick={() => setPreview({
                                                        label: `Scan TTD PSM — ${psm.psm_number ?? ''}`,
                                                        url: psm.signed_file.url,
                                                        downloadUrl: psm.signed_file.download_url,
                                                        type: 'pdf',
                                                    })}
                                                    className="px-2 py-1 rounded border border-emerald-200 bg-emerald-50 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                                                >
                                                    Preview PDF
                                                </button>
                                                <a
                                                    href={psm.signed_file.download_url}
                                                    className="px-2 py-1 rounded border border-slate-200 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                                >
                                                    Unduh
                                                </a>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {canDeletePsm && (
                            <div className="flex justify-end pt-1">
                                <button
                                    type="button"
                                    onClick={() => setDeleteTarget({
                                        kind: 'psm',
                                        id: psm.id,
                                        label: psm.psm_number || psm.title || 'PSM',
                                    })}
                                    className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 hover:text-rose-700"
                                >
                                    <IconTrash className="w-3.5 h-3.5" />
                                    Hapus PSM Draft
                                </button>
                            </div>
                        )}
                    </div>

                    {/* Daftar & Timeline Kronologis Adendum */}
                    <div className="space-y-3">
                        <div className="flex items-center justify-between gap-2">
                            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                                Riwayat Adendum ({addendums.length})
                            </h4>
                        </div>

                        {psm.status === 'signed' && psm.open_addendum && (
                            <div className="rounded-lg border border-amber-200 bg-amber-50/70 px-3.5 py-2.5 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
                                <span>
                                    <strong>Adendum {psm.open_addendum.roman_sequence}</strong> masih berstatus{' '}
                                    <strong>{psm.open_addendum.status_label}</strong>. Selesaikan hingga Ditandatangani atau Batalkan sebelum membuat Adendum berikutnya.
                                </span>
                                {canManage && openAddendumRecord && (
                                    <button
                                        type="button"
                                        onClick={() => setAddendumModal({ open: true, item: openAddendumRecord })}
                                        className="font-semibold text-[#1B365D] hover:underline shrink-0"
                                    >
                                        Lanjutkan Adendum {psm.open_addendum.roman_sequence}
                                    </button>
                                )}
                            </div>
                        )}

                        {psm.status === 'terminated' && psm.terminating_addendum && (
                            <div className="rounded-lg border border-rose-200 bg-rose-50/60 px-3.5 py-2.5 text-xs text-rose-900 flex items-center gap-2.5">
                                <IconLock className="w-3.5 h-3.5 text-rose-600 shrink-0" aria-hidden="true" />
                                <span>
                                    PSM Induk telah diakhiri melalui <strong>Adendum {psm.terminating_addendum.roman_sequence}</strong>
                                    {psm.terminating_addendum.effective_date ? ` (efektif ${formatDateID(psm.terminating_addendum.effective_date)})` : ''}. Tidak dapat menambahkan Adendum baru.
                                </span>
                            </div>
                        )}

                        {!showTimeline ? (
                            ['draft', 'review', 'ready_to_sign'].includes(psm.status) ? (
                                <div className="rounded-lg border border-[#E4E4E7] bg-white px-4 py-3 text-xs text-slate-600 flex items-start gap-2.5">
                                    <IconLock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>
                                        Adendum baru dapat dibuat setelah PSM Induk berstatus <strong>Ditandatangani</strong>. Untuk perubahan luas, harga, atau klausul sebelum TTD, perbarui langsung pada Draft PSM.
                                    </span>
                                </div>
                            ) : (
                                <div className="rounded-lg border border-[#E4E4E7] bg-white px-4 py-3 text-xs text-slate-600 flex items-center gap-2.5">
                                    <IconLock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                                    <span>
                                        PSM Induk berstatus {psm.status_label ?? PSM_STATUS_LABELS[psm.status] ?? psm.status}, sehingga Adendum baru tidak dapat ditambahkan.
                                    </span>
                                </div>
                            )
                        ) : (
                            <ol className="relative pl-5 space-y-3 before:content-[''] before:absolute before:left-[7px] before:top-2 before:bottom-2 before:w-px before:bg-slate-200">
                                {/* Node Pangkal: PSM Induk (Baseline) */}
                                <li className="relative">
                                    <span
                                        className="absolute -left-5 top-3.5 h-3.5 w-3.5 rounded-full bg-[#1B365D] ring-4 ring-white"
                                        aria-hidden="true"
                                    />
                                    <div className="rounded-lg border border-[#E4E4E7] bg-slate-50/60 px-3.5 py-2.5 text-xs">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <span className="font-semibold text-[#1B365D]">PSM Induk (Baseline)</span>
                                                <span className="font-mono text-slate-600">{psm.psm_number || '—'}</span>
                                            </div>
                                            {psm.signed_date && (
                                                <span className="text-[11px] text-slate-500">
                                                    TTD {formatDateID(psm.signed_date)}
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-[11px] text-slate-600 mt-1">
                                            Periode awal:{' '}
                                            {baseline.effective_start_date && baseline.effective_end_date
                                                ? `${formatDateID(baseline.effective_start_date)} – ${formatDateID(baseline.effective_end_date)}`
                                                : (baseline.effective_end_date ? `s.d. ${formatDateID(baseline.effective_end_date)}` : '—')}
                                            {baseline.second_party_entity ? ` · ${baseline.second_party_entity}` : ''}
                                            {baseline.second_party_name ? ` (${baseline.second_party_name})` : ''}
                                        </p>
                                        {addendums.length === 0 && canAddAddendum && (
                                            <div className="mt-2.5 pt-2 border-t border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                                                <span className="text-slate-500">Belum ada Adendum yang dicatat pada PSM ini.</span>
                                                <button
                                                    type="button"
                                                    onClick={() => setAddendumModal({ open: true, item: null })}
                                                    className="inline-flex items-center gap-1 font-semibold text-[#1B365D] hover:underline"
                                                >
                                                    <IconPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                                    <span>Buat Adendum I</span>
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </li>

                                {/* Node Adendum I, II, III... */}
                                {addendums.map((add) => {
                                    const canDeleteAddendum = canManage && ['draft', 'cancelled'].includes(add.status);
                                    const isCancelled = add.status === 'cancelled';
                                    const isSigned = add.status === 'signed';
                                    const isTermination = add.change_type === 'pemberhentian_tenant';
                                    const payload = add.change_payload ?? {};
                                    const legalDocs = Object.values(add.profile_changes?.legal_docs ?? {});
                                    const hasStructuredSection = (add.diffs?.length ?? 0) > 0
                                        || Boolean(add.transfer_type_label)
                                        || Boolean(add.termination_reason_label)
                                        || Boolean(payload.duration_label)
                                        || Boolean(payload.rent_notes)
                                        || Boolean(payload.handover_notes)
                                        || legalDocs.length > 0;

                                    const nodeDotClass = isCancelled
                                        ? 'bg-slate-300'
                                        : isSigned
                                            ? (isTermination ? 'bg-rose-600' : 'bg-emerald-600')
                                            : 'bg-white border-2 border-[#1B365D]';

                                    const typePillClass = CHANGE_TYPE_BADGE_CLASSES[add.change_type]
                                        ?? 'border-[#E4E4E7] bg-white text-slate-700';

                                    return (
                                        <li key={add.id} className="relative">
                                            <span
                                                className={`absolute -left-5 top-4 h-3.5 w-3.5 rounded-full ring-4 ring-white ${nodeDotClass}`}
                                                aria-hidden="true"
                                            />
                                            <div className={`rounded-lg border border-slate-200 bg-white p-3.5 space-y-2.5 ${isCancelled ? 'opacity-75' : ''}`}>
                                                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                                                    <div className="min-w-0 space-y-1">
                                                        <div className="flex items-center gap-2 flex-wrap">
                                                            <span className="inline-flex items-center rounded bg-[#1B365D] px-2 py-0.5 text-[11px] font-semibold text-white">
                                                                Adendum {add.roman_sequence}
                                                            </span>
                                                            <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-semibold ${typePillClass}`}>
                                                                {add.change_type_label}
                                                            </span>
                                                            <span className="text-sm font-semibold text-slate-900">
                                                                {add.title}
                                                            </span>
                                                            <Badge color={ADDENDUM_STATUS_COLORS[add.status] ?? 'gray'} size="sm">
                                                                {add.status_label ?? ADDENDUM_STATUS_LABELS[add.status] ?? add.status}
                                                            </Badge>
                                                            {add.is_substance_locked && (
                                                                <span className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-500">
                                                                    <IconLock className="w-3 h-3" aria-hidden="true" />
                                                                    Terkunci
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="text-xs text-slate-500">
                                                            {add.addendum_number || 'Tanpa nomor'}
                                                            {add.effective_date ? ` · Efektif ${formatDateID(add.effective_date)}` : ''}
                                                            {add.signed_date ? ` · TTD ${formatDateID(add.signed_date)}` : ''}
                                                        </p>
                                                    </div>

                                                    {canManage && (
                                                        <div className="flex items-center gap-2 shrink-0">
                                                            <button
                                                                type="button"
                                                                onClick={() => setAddendumModal({ open: true, item: add })}
                                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
                                                            >
                                                                <IconEdit className="w-3.5 h-3.5" />
                                                                {add.is_substance_locked ? 'Lihat / Arsip' : 'Edit'}
                                                            </button>
                                                            {canDeleteAddendum && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => setDeleteTarget({
                                                                        kind: 'addendum',
                                                                        id: add.id,
                                                                        label: `Adendum ${add.roman_sequence} — ${add.title}`,
                                                                    })}
                                                                    className="inline-flex items-center gap-1 px-2 py-1 rounded border border-rose-200 text-xs font-medium text-rose-600 hover:bg-rose-50"
                                                                >
                                                                    <IconTrash className="w-3.5 h-3.5" />
                                                                </button>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>

                                                <p className="text-xs text-slate-700 leading-relaxed">{add.summary}</p>

                                                {hasStructuredSection && (
                                                    <div className="rounded-lg border border-[#ECECEF] bg-slate-50/50 px-3 py-2.5 space-y-2 text-xs">
                                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                                            <span className="font-semibold text-slate-800">
                                                                Rincian Perubahan ({add.change_type_label})
                                                            </span>
                                                            {!isCancelled && (
                                                                <Badge
                                                                    color={add.is_applied ? (isTermination ? 'red' : 'green') : 'gray'}
                                                                    size="sm"
                                                                >
                                                                    {add.is_applied
                                                                        ? (isTermination
                                                                            ? 'Kontrak Diakhiri'
                                                                            : (add.profile_applied_at ? 'Diterapkan ke Profil & PSM' : 'Diterapkan ke Kontrak'))
                                                                        : 'Menunggu TTD'}
                                                                </Badge>
                                                            )}
                                                        </div>

                                                        {(add.diffs?.length ?? 0) > 0 && (
                                                            <div className="flex flex-wrap gap-1.5 text-[11px] text-slate-700">
                                                                {add.diffs.map((d) => (
                                                                    <span key={d.key} className="rounded border border-[#E4E4E7] bg-white px-2 py-0.5">
                                                                        <strong className="font-semibold text-slate-800">{d.label}:</strong>{' '}
                                                                        <span className="text-slate-500">{formatDiffSide(d.before, d.is_date)}</span>
                                                                        {' → '}
                                                                        <strong className="font-semibold text-slate-900">{formatDiffSide(d.after, d.is_date)}</strong>
                                                                    </span>
                                                                ))}
                                                            </div>
                                                        )}

                                                        {(payload.duration_label || payload.rent_notes || add.transfer_type_label || add.termination_reason_label || payload.handover_notes) && (
                                                            <div className="space-y-0.5 text-[11px] text-slate-600">
                                                                {payload.duration_label && (
                                                                    <p><strong className="text-slate-700">Durasi:</strong> {payload.duration_label}</p>
                                                                )}
                                                                {payload.rent_notes && (
                                                                    <p><strong className="text-slate-700">Ketentuan Sewa:</strong> {payload.rent_notes}</p>
                                                                )}
                                                                {add.transfer_type_label && (
                                                                    <p><strong className="text-slate-700">Jenis Pengalihan:</strong> {add.transfer_type_label}</p>
                                                                )}
                                                                {add.termination_reason_label && (
                                                                    <p><strong className="text-slate-700">Alasan Pemberhentian:</strong> {add.termination_reason_label}</p>
                                                                )}
                                                                {payload.handover_notes && (
                                                                    <p><strong className="text-slate-700">Penyelesaian / Handover:</strong> {payload.handover_notes}</p>
                                                                )}
                                                            </div>
                                                        )}

                                                        {legalDocs.length > 0 && (
                                                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                                                {legalDocs.map((doc) => (
                                                                    <button
                                                                        key={doc.key}
                                                                        type="button"
                                                                        onClick={() => setPreview({
                                                                            label: `${doc.label} — Adendum ${add.roman_sequence}`,
                                                                            subtitle: doc.name,
                                                                            url: doc.url,
                                                                            downloadUrl: doc.download_url,
                                                                            type: doc.is_pdf ? 'pdf' : 'image',
                                                                        })}
                                                                        className="inline-flex items-center gap-1 rounded border border-[#D4D4D8] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1B365D] hover:border-[#A1A1AA] hover:bg-zinc-50"
                                                                    >
                                                                        <IconFileText className="w-3 h-3" />
                                                                        <span>{doc.label}</span>
                                                                    </button>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                )}

                                                <div className="flex flex-wrap items-center gap-2 pt-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => setPreview({
                                                            label: `Draft Adendum ${add.roman_sequence} — ${add.addendum_number ?? ''}`,
                                                            url: add.generate_pdf_url,
                                                            downloadUrl: `${add.generate_pdf_url}?download=1`,
                                                            type: 'pdf',
                                                        })}
                                                        className="inline-flex items-center gap-1 rounded border border-[#D4D4D8] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#A1A1AA] hover:text-slate-900 hover:bg-zinc-50"
                                                    >
                                                        <IconFileText className="w-3 h-3" />
                                                        Preview Draft PDF
                                                    </button>
                                                    <a
                                                        href={add.generate_docx_url}
                                                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-50"
                                                    >
                                                        <IconDownload className="w-3 h-3" />
                                                        Draft Word (.docx)
                                                    </a>
                                                    {add.draft_file && (
                                                        <a
                                                            href={add.draft_file.download_url}
                                                            className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                                                        >
                                                            Unduh Upload Draft
                                                        </a>
                                                    )}
                                                    {add.signed_file && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setPreview({
                                                                label: `Scan TTD Adendum ${add.roman_sequence}`,
                                                                url: add.signed_file.url,
                                                                downloadUrl: add.signed_file.download_url,
                                                                type: 'pdf',
                                                            })}
                                                            className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100"
                                                        >
                                                            Preview Scan TTD
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </li>
                                    );
                                })}
                            </ol>
                        )}
                    </div>
                </>
            )}

            <PsmFormModal
                open={psmModalOpen}
                onClose={() => setPsmModalOpen(false)}
                psm={psm}
                prefill={prefill}
                meta={meta}
            />

            {psm && (
                <PsmAddendumModal
                    open={addendumModal.open}
                    onClose={() => setAddendumModal({ open: false, item: null })}
                    psmId={psm.id}
                    psm={psm}
                    nextSequenceNo={nextSequenceNo}
                    addendum={addendumModal.item}
                    meta={meta}
                />
            )}

            <FilePreviewModal
                open={Boolean(preview)}
                onClose={() => setPreview(null)}
                label={preview?.label ?? ''}
                subtitle={preview?.subtitle ?? null}
                url={preview?.url ?? ''}
                downloadUrl={preview?.downloadUrl ?? null}
                type={preview?.type ?? 'pdf'}
            />

            <ConfirmModal
                open={Boolean(deleteTarget)}
                onClose={() => setDeleteTarget(null)}
                onConfirm={handleConfirmDelete}
                loading={deleting}
                title={deleteTarget?.kind === 'psm' ? 'Hapus PSM Draft?' : 'Hapus Adendum Draft?'}
                confirmLabel="Ya, Hapus"
                confirmVariant="danger"
                note="Data beserta file private yang terunggah akan dihapus permanen."
            >
                <ConfirmRow label="Dokumen" value={deleteTarget?.label} />
            </ConfirmModal>
        </section>
    );
}

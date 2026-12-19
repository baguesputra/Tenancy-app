import { Head, Link, router } from '@inertiajs/react';
import { useMemo, useRef, useState } from 'react';
import Button from '@/Components/Form/Button';
import Badge from '@/Components/Badge';
import ConfirmModal, { ConfirmRow } from '@/Components/ConfirmModal';
import RealtimePhotoCapture from '@/Components/Sidak/RealtimePhotoCapture';
import PhotoPreviewModal from '@/Components/Sidak/PhotoPreviewModal';
import CapaFindingsPanel from '@/Components/Sidak/CapaFindingsPanel';
import WarningLetterModal from '@/Components/Sidak/WarningLetterModal';
import PermitPdfPreviewModal from '@/Components/Permits/PermitPdfPreviewModal';
import { IconDocument, IconDownload, IconLock, IconPrinter } from '@/Components/Icons';
import useCan from '@/hooks/useCan';

import initials from '@/utils/initials';
import { formatDateID, formatDateTimeShortID } from '@/utils/format';

const csrfToken = () => document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ?? '';

const formatTanggalSidak = (value) => {
    if (!value) return null;
    const d = new Date(value.replace(' ', 'T'));
    if (Number.isNaN(d.getTime())) return value;
    return new Intl.DateTimeFormat('id-ID', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' }).format(d);
};

export default function Show({
    inspection,
    checklistSnapshot,
    findings = [],
    warningLetters = [],
    warningLetter = null,
    warningLetterDraft = null,
    warningLetterEscalationDraft = null,
    warningLetterPhotos = [],
    share,
    extraPhotos = [],
    formHeader = {},
}) {
    const { can } = useCan();
    const [warningModal, setWarningModal] = useState(null);
    const [warningPreview, setWarningPreview] = useState(null);
    const letters = warningLetters.length > 0 ? warningLetters : (warningLetter ? [warningLetter] : []);
    const level1Letter = letters.find((l) => Number(l.warning_level) === 1) ?? null;
    const level2Letter = letters.find((l) => Number(l.warning_level) === 2) ?? null;
    const openCapaCount = findings.filter((f) => f.status !== 'verified').length;
    const [snapshot, setSnapshot] = useState(checklistSnapshot);
    const [savingItemId, setSavingItemId] = useState(null);
    const [itemError, setItemError] = useState({});
    const [otherNotes, setOtherNotes] = useState(inspection.other_notes ?? '');
    const [feedbackNotes, setFeedbackNotes] = useState(inspection.notes ?? '');
    const [savingNotes, setSavingNotes] = useState(null);
    const [notesSaved, setNotesSaved] = useState(false);
    const [notesError, setNotesError] = useState(false);
    const [extraPhotosCount, setExtraPhotosCount] = useState((extraPhotos ?? []).length);
    const notesTimer = useRef({});
    const versionRef = useRef({});
    const isLocked = inspection.session_status !== 'in_progress';

    const saveNotes = async (field, value) => {
        setSavingNotes(field);
        setNotesSaved(false);
        setNotesError(false);
        try {
            const res = await fetch(`/inspections/${inspection.id}/notes`, {
                method: 'PATCH',
                body: JSON.stringify({ [field]: value }),
                credentials: 'same-origin',
                headers: {
                    'Accept': 'application/json',
                    'Content-Type': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': csrfToken(),
                },
            });
            if (res.ok) setNotesSaved(true);
            else setNotesError(true);
        } catch {
            setNotesError(true);
        } finally {
            setSavingNotes(null);
        }
    };

    const handleNotesBlur = (field, value, initial) => {
        if (value === initial) return;
        saveNotes(field, value);
    };

    const handleNotesChange = (field, value, setter) => {
        setter(value);
        setNotesSaved(false);
        clearTimeout(notesTimer.current[field]);
        notesTimer.current[field] = setTimeout(() => saveNotes(field, value), 1500);
    };

    const stats = useMemo(() => {
        let total = 0;
        let answered = 0;
        const perSection = {};
        snapshot.sections.forEach((s) => {
            let sAnswered = 0;
            s.items.forEach((item) => {
                total += 1;
                if (item.answer?.value) {
                    answered += 1;
                    sAnswered += 1;
                }
            });
            perSection[s.id] = { answered: sAnswered, total: s.items.length };
        });
        return { total, answered, pct: total === 0 ? 0 : Math.round((answered / total) * 100), perSection };
    }, [snapshot]);

    const totalPhotosCount = useMemo(() => {
        let count = extraPhotosCount;
        snapshot.sections.forEach((s) => {
            s.items.forEach((item) => {
                count += item.answer?.photos?.length ?? 0;
            });
        });
        findings.forEach((f) => {
            if (f.resolution_photo_url) count += 1;
        });
        return count;
    }, [snapshot, extraPhotosCount, findings]);

    const updateLocalAnswer = (sectionIdx, itemIdx, patch) => {
        setSnapshot((prev) => {
            const next = structuredClone(prev);
            next.sections[sectionIdx].items[itemIdx].answer = {
                ...next.sections[sectionIdx].items[itemIdx].answer,
                ...patch,
            };
            return next;
        });
    };

    const saveAnswer = async (sectionIdx, itemIdx, item, { value, note, photo }) => {
        const version = (versionRef.current[item.id] ?? 0) + 1;
        versionRef.current[item.id] = version;
        setSavingItemId(item.id);
        setItemError((prev) => ({ ...prev, [item.id]: '' }));
        const formData = new FormData();
        formData.append('checklist_item_id', item.id);
        if (value !== undefined) formData.append('value', value);
        if (note !== undefined) formData.append('note', note);
        if (photo) formData.append('photo', photo);

        try {
            const res = await fetch(`/inspections/${inspection.id}/answers`, {
                method: 'POST',
                body: formData,
                credentials: 'same-origin',
                headers: {
                    'Accept': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': csrfToken(),
                },
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) {
                const msg = data?.message ?? 'Gagal menyimpan. Coba lagi.';
                if (versionRef.current[item.id] === version) {
                    setItemError((prev) => ({ ...prev, [item.id]: msg }));
                }
                return;
            }
            if (versionRef.current[item.id] === version && data?.answer) {
                updateLocalAnswer(sectionIdx, itemIdx, data.answer);
            }
        } catch {
            if (versionRef.current[item.id] === version) {
                setItemError((prev) => ({ ...prev, [item.id]: 'Jaringan bermasalah. Jawaban lokal aman, coba lagi.' }));
            }
        } finally {
            if (versionRef.current[item.id] === version) {
                setSavingItemId(null);
            }
        }
    };

    const handleChoice = (sectionIdx, itemIdx, item, choice) => {
        updateLocalAnswer(sectionIdx, itemIdx, { value: choice });
        saveAnswer(sectionIdx, itemIdx, item, { value: choice });
    };

    const handlePhotoUpload = (sectionIdx, itemIdx, item, file) => {
        saveAnswer(sectionIdx, itemIdx, item, { photo: file });
    };

    const [pendingDeletePhoto, setPendingDeletePhoto] = useState(null);
    const [deletingPhoto, setDeletingPhoto] = useState(false);

    const handlePhotoDelete = (sectionIdx, itemIdx, item, photo) => {
        setPendingDeletePhoto({ sectionIdx, itemIdx, item, photo });
    };

    const confirmPhotoDelete = async () => {
        if (!pendingDeletePhoto || deletingPhoto) return;
        const { sectionIdx, itemIdx, item, photo } = pendingDeletePhoto;
        setDeletingPhoto(true);
        try {
            const res = await fetch(`/inspection-photos/${photo.id}`, {
                method: 'DELETE',
                credentials: 'same-origin',
                headers: {
                    'Accept': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': csrfToken(),
                },
            });
            if (!res.ok) return;
            updateLocalAnswer(sectionIdx, itemIdx, {
                photos: item.answer.photos.filter((p) => p.id !== photo.id),
            });
            setPendingDeletePhoto(null);
        } finally {
            setDeletingPhoto(false);
        }
    };

    const handleNoteBlur = (sectionIdx, itemIdx, item, note) => {
        if ((note ?? '') === (item.answer?.note ?? '')) return;
        saveAnswer(sectionIdx, itemIdx, item, { note });
    };

    const [confirmComplete, setConfirmComplete] = useState(false);
    const [photoPreview, setPhotoPreview] = useState(null); // { photos, index }
    const [completing, setCompleting] = useState(false);

    const completeInspection = () => {
        setCompleting(true);
        router.post(`/inspections/${inspection.id}/complete`, {}, {
            onFinish: () => {
                setCompleting(false);
                setConfirmComplete(false);
            },
        });
    };

    const needsPhotoButMissing = (item) => {
        return item.type === 'binary_choice'
            && item.photo_required_on_negative
            && item.answer?.value === item.option_negative
            && (!item.answer?.photos || item.answer.photos.length === 0);
    };

    return (
        <>
            <Head title={inspection.tenant?.name ? `Checklist Sidak — ${inspection.tenant.name}` : 'Checklist Sidak'} />
            <div className="px-4 sm:px-8 py-4 sm:py-6 flex-1 w-full max-w-6xl mx-auto pb-32 lg:pb-10">
                <div className="rounded-lg surface-card p-4 sm:p-5 mb-4">
                    <div className="flex items-center gap-3">
                        <Link
                            href={`/inspection-sessions/${inspection.session_id}`}
                            aria-label="Kembali ke sesi"
                            className="h-10 w-10 shrink-0 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 min-h-[44px] min-w-[44px]"
                        >
                            <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                                <path strokeLinecap="round" strokeLinejoin="round" d="M15 19l-7-7 7-7" />
                            </svg>
                        </Link>
                        {inspection.tenant?.logo_url ? (
                            <img src={inspection.tenant.logo_url} alt={`Logo ${inspection.tenant?.name}`} className="w-10 h-10 sm:w-11 sm:h-11 rounded-full object-contain bg-white border border-[#E4E4E7] p-0.5 shrink-0" loading="lazy" />
                        ) : (
                            <span className="w-10 h-10 sm:w-11 sm:h-11 rounded-full bg-[#1B365D] text-white text-xs font-semibold flex items-center justify-center shrink-0" aria-hidden="true">
                                {initials(inspection.tenant?.name)}
                            </span>
                        )}
                        <div className="flex-1 min-w-0">
                            <h1 className="text-base sm:text-xl font-semibold text-slate-900 truncate">{inspection.tenant?.name}</h1>
                            <p className="text-xs text-slate-500 truncate mt-0.5">
                                {inspection.tenant?.product_category?.name} — {snapshot.template_name}
                            </p>
                            {(formHeader.inspected_at || formHeader.location || inspection.status === 'completed') && (
                                <div className="mt-1.5 space-y-0.5">
                                    {formHeader.inspected_at && (
                                        <p className="text-xs text-slate-600">Hari / Tanggal: <span className="font-medium text-slate-800">{formatTanggalSidak(formHeader.inspected_at)}</span></p>
                                    )}
                                    {inspection.status === 'completed' && (
                                        <p className="text-xs text-slate-600">Selesai: <span className="font-medium text-slate-800">{inspection.completed_at ? formatDateTimeShortID(inspection.completed_at) : '—'}</span></p>
                                    )}
                                    {formHeader.location && (
                                        <p className="text-xs text-slate-600">Lokasi: <span className="font-medium text-slate-800">{formHeader.location}</span></p>
                                    )}
                                </div>
                            )}
                        </div>
                        <Badge color={inspection.status === 'completed' ? 'green' : 'blue'} size="md">
                            {inspection.status === 'completed' ? 'Selesai' : 'Draft'}
                        </Badge>
                        {totalPhotosCount > 0 && (
                            <a
                                href={`/inspections/${inspection.id}/photos/download`}
                                className="print:hidden shrink-0 inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[44px]"
                            >
                                <IconDownload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                <span className="hidden sm:inline">Unduh Foto ({totalPhotosCount})</span>
                                <span className="sm:hidden">{totalPhotosCount}</span>
                            </a>
                        )}
                        <button
                            type="button"
                            onClick={() => window.print()}
                            className="print:hidden shrink-0 inline-flex items-center px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50 min-h-[44px]"
                        >
                            Cetak
                        </button>
                    </div>
                    <div className="flex items-center gap-2.5 mt-4">
                        <div className="flex-1 h-2.5 rounded-full bg-slate-100 overflow-hidden" role="progressbar" aria-valuenow={stats.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progress checklist">
                            <div className="h-full bg-[#1FA24C] rounded-full transition-all" style={{ width: `${stats.pct}%` }} />
                        </div>
                        <span className="text-xs font-semibold text-slate-700 shrink-0 tabular-nums">{stats.answered}/{stats.total} · {stats.pct}%</span>
                    </div>
                </div>

                {isLocked && (
                    <div className="border border-[#E4E4E7] bg-white text-slate-600 text-sm p-3.5 rounded-lg mb-4">
                        Sesi ini sudah selesai, checklist tidak bisa diubah lagi.
                    </div>
                )}

                {share && (
                    <div className="rounded-lg surface-card p-4 sm:p-5 mb-4 print:hidden">
                        <div className="flex flex-wrap items-center gap-4">
                            <img src={share.qr} alt="QR hasil sidak untuk tenant" className="w-24 h-24 rounded-lg border border-slate-200 shrink-0" />
                            <div className="min-w-0 flex-1">
                                <p className="text-sm font-semibold text-slate-900">QR publik untuk tenant</p>
                                <p className="text-xs text-slate-500 mt-0.5">Dipindai tanpa login — aktif karena sidak sudah selesai.</p>
                                <p className="text-xs text-slate-700 font-mono break-all mt-1.5">{share.url}</p>
                                <div className="flex flex-wrap gap-2 mt-2.5">
                                    <button
                                        type="button"
                                        onClick={() => navigator.clipboard?.writeText(share.url)}
                                        className="inline-flex items-center px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                                    >
                                        Salin link
                                    </button>
                                    <a
                                        href={share.qr}
                                        download={`qr-sidak-${inspection.tenant?.name ?? inspection.id}.png`}
                                        className="inline-flex items-center px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
                                    >
                                        Unduh QR
                                    </a>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-5 lg:items-start">
                    <div className="min-w-0">
                        {snapshot.sections.map((section, sectionIdx) => (
                            <section key={section.id} id={`section-${section.id}`} className="rounded-lg surface-card p-4 sm:p-6 mb-3.5 scroll-mt-24">
                                <div className="flex items-center justify-between gap-2 mb-4 pb-2.5 border-b border-slate-100">
                                    <h2 className="text-sm sm:text-[15px] font-semibold text-slate-900">{section.name}</h2>
                                    <span className="text-[11px] font-medium text-slate-400 shrink-0 tabular-nums">
                                        {stats.perSection[section.id]?.answered ?? 0}/{stats.perSection[section.id]?.total ?? 0}
                                    </span>
                                </div>
                                <div className="space-y-5">
                                    {section.items.map((item, itemIdx) => (
                                        <div key={item.id} className="border-b border-slate-100 pb-4 last:border-0 last:pb-0">
                                            <div className="flex justify-between items-center gap-2 mb-2">
                                                <span className="text-sm font-medium text-slate-700">{item.label}</span>
                                                {savingItemId === item.id ? (
                                                    <span className="text-xs text-slate-400 shrink-0">Menyimpan…</span>
                                                ) : item.answer?.value ? (
                                                    <span className="text-xs text-emerald-600 shrink-0">Tersimpan ✓</span>
                                                ) : null}
                                            </div>
                                            {itemError[item.id] && (
                                                <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2 mb-2">{itemError[item.id]}</p>
                                            )}

                                            {item.type === 'binary_choice' ? (
                                                <>
                                                    <div className="flex gap-2 mb-2 sm:max-w-xl print:hidden">
                                                    <button
                                                        type="button"
                                                        disabled={isLocked}
                                                        onClick={() => handleChoice(sectionIdx, itemIdx, item, item.option_positive)}
                                                        aria-pressed={item.answer?.value === item.option_positive}
                                                        className={`flex-1 py-3 sm:py-2.5 min-h-[52px] sm:min-h-[46px] rounded-lg text-sm font-semibold transition-colors disabled:opacity-60 ${
                                                            item.answer?.value === item.option_positive
                                                                ? 'bg-[#1FA24C] text-white shadow-sm'
                                                                : 'border border-[#E4E4E7] bg-white text-slate-600 hover:bg-zinc-50 active:bg-slate-100'
                                                        }`}
                                                    >
                                                        {item.option_positive}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={isLocked}
                                                        onClick={() => handleChoice(sectionIdx, itemIdx, item, item.option_negative)}
                                                        aria-pressed={item.answer?.value === item.option_negative}
                                                        className={`flex-1 py-3 sm:py-2.5 min-h-[52px] sm:min-h-[46px] rounded-lg text-sm font-semibold transition-colors disabled:opacity-60 ${
                                                            item.answer?.value === item.option_negative
                                                                ? 'bg-red-600 text-white shadow-sm'
                                                                : 'border border-[#E4E4E7] bg-white text-slate-600 hover:bg-zinc-50 active:bg-slate-100'
                                                        }`}
                                                    >
                                                        {item.option_negative}
                                                    </button>
                                                    </div>
                                                    <p className="hidden print:block text-sm mb-2">
                                                        Jawaban: <span className="font-semibold">{item.answer?.value ?? '—'}</span>
                                                    </p>
                                                </>
                                            ) : (
                                                <textarea
                                                    disabled={isLocked}
                                                    defaultValue={item.answer?.value ?? ''}
                                                    onBlur={(e) => {
                                                        const nextValue = e.target.value;
                                                        if (nextValue === (item.answer?.value ?? '')) return;
                                                        updateLocalAnswer(sectionIdx, itemIdx, { value: nextValue });
                                                        saveAnswer(sectionIdx, itemIdx, item, { value: nextValue });
                                                    }}
                                                    className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm mb-2 focus:outline-none focus:ring-2 focus:ring-slate-100 min-h-[48px]"
                                                    placeholder="Catatan bebas…"
                                                    rows={2}
                                                />
                                            )}

                                            {needsPhotoButMissing(item) && (
                                                <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2 mb-2">
                                                    Foto wajib dilampirkan untuk jawaban ini
                                                </p>
                                            )}

                                            {item.type === 'binary_choice' && (
                                                <div className="sm:flex sm:items-start sm:gap-3">
                                                    <div className="print:hidden">
                                                        <RealtimePhotoCapture
                                                            tenantName={inspection.tenant?.name}
                                                            disabled={isLocked || (item.answer?.photos?.length ?? 0) >= 3}
                                                            buttonLabel={item.answer?.photos?.length > 0 ? `Tambah Foto (${item.answer.photos.length}/3)` : 'Ambil Foto'}
                                                            buttonHint="Kamera realtime"
                                                            onCapture={(file) => handlePhotoUpload(sectionIdx, itemIdx, item, file)}
                                                        />
                                                    </div>

                                                    {item.answer?.photos?.length > 0 && (
                                                        <div className="flex gap-2 flex-wrap mt-2 sm:mt-0">
                                                            {item.answer.photos.map((photo, photoIdx) => (
                                                                <div key={photo.id} className="relative">
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => setPhotoPreview({
                                                                            photos: item.answer.photos.map((p) => ({
                                                                                url: p.url,
                                                                                downloadUrl: p.download_url,
                                                                                caption: item.label,
                                                                            })),
                                                                            index: photoIdx,
                                                                        })}
                                                                        aria-label="Lihat foto bukti sidak"
                                                                        className="block rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D]"
                                                                    >
                                                                        <img src={photo.url} alt="Bukti sidak" loading="lazy" className="w-16 h-16 sm:w-14 sm:h-14 object-cover rounded-lg border border-slate-200" />
                                                                    </button>
                                                                    {!isLocked && <button type="button" onClick={() => handlePhotoDelete(sectionIdx, itemIdx, item, photo)} aria-label="Hapus foto bukti sidak" className="absolute -top-1 -right-1 z-10 w-6 h-6 rounded-full bg-black/70 text-white leading-none">×</button>}
                                                                </div>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            <textarea
                                                disabled={isLocked}
                                                defaultValue={item.answer?.note ?? ''}
                                                onBlur={(e) => handleNoteBlur(sectionIdx, itemIdx, item, e.target.value)}
                                                className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs text-slate-500 focus:outline-none focus:ring-2 focus:ring-slate-100 min-h-[40px] mt-2"
                                                placeholder="Keterangan tambahan (opsional)…"
                                                rows={1}
                                            />
                                        </div>
                                    ))}
                                </div>
                            </section>
                        ))}
                        <section className="rounded-lg surface-card p-4 sm:p-6 mb-3.5">
                            <div className="flex items-center justify-between gap-2 mb-4 pb-2.5 border-b border-slate-100">
                                <h2 className="text-sm sm:text-[15px] font-semibold text-slate-900">Lain-lain & Keluhan / Saran</h2>
                                {savingNotes ? (
                                    <span className="text-xs text-slate-400 shrink-0">Menyimpan…</span>
                                ) : notesError ? (
                                    <span className="text-xs text-red-600 shrink-0">Gagal menyimpan — ulangi</span>
                                ) : notesSaved ? (
                                    <span className="text-xs text-emerald-600 shrink-0">Tersimpan ✓</span>
                                ) : null}
                            </div>
                            <div className="space-y-4">
                                <div>
                                    <label htmlFor="other-notes" className="block text-sm font-medium text-slate-700 mb-2">Lain-lain</label>
                                    <textarea
                                        id="other-notes"
                                        disabled={isLocked}
                                        value={otherNotes}
                                        onChange={(e) => handleNotesChange('other_notes', e.target.value, setOtherNotes)}
                                        onBlur={(e) => handleNotesBlur('other_notes', e.target.value, inspection.other_notes ?? '')}
                                        className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-100 min-h-[88px] disabled:opacity-60"
                                        placeholder="Catatan lain di luar checklist…"
                                        rows={3}
                                    />
                                </div>
                                <div>
                                    <label htmlFor="feedback-notes" className="block text-sm font-medium text-slate-700 mb-2">Keluhan / Saran</label>
                                    <textarea
                                        id="feedback-notes"
                                        disabled={isLocked}
                                        value={feedbackNotes}
                                        onChange={(e) => handleNotesChange('notes', e.target.value, setFeedbackNotes)}
                                        onBlur={(e) => handleNotesBlur('notes', e.target.value, inspection.notes ?? '')}
                                        className="w-full border border-slate-200 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-slate-100 min-h-[88px] disabled:opacity-60"
                                        placeholder="Keluhan atau saran dari tenant…"
                                        rows={3}
                                    />
                                </div>
                            </div>
                        </section>
                        <section className="rounded-lg surface-card p-4 sm:p-6 mb-3.5">
                            <div className="mb-4 pb-2.5 border-b border-slate-100">
                                <h2 className="text-sm sm:text-[15px] font-semibold text-slate-900">Mengetahui & Petugas Sidak</h2>
                            </div>
                            <div className="grid sm:grid-cols-2 gap-5">
                                <div>
                                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-1.5">Mengetahui tenant</p>
                                    <p className="text-sm font-semibold text-slate-900">{formHeader.tenant_pic?.name ?? '—'}</p>
                                    <p className="text-xs text-slate-500 mt-0.5">
                                        {[formHeader.tenant_pic?.position, formHeader.tenant_pic?.phone].filter(Boolean).join(' · ') || '—'}
                                    </p>
                                    <div className="h-14 border-b border-slate-300 mt-2" aria-hidden="true" />
                                    <p className="text-[11px] text-slate-400 mt-1">Tanda tangan + nama jelas</p>
                                </div>
                                <div>
                                    <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold mb-1.5">Petugas sidak</p>
                                    <div className="flex flex-wrap items-center gap-2 text-sm text-slate-800">
                                        <span>Penyidak (Tenancy):</span>
                                        {formHeader.inspector_photo_url ? (
                                            <img src={formHeader.inspector_photo_url} alt={`Foto ${formHeader.inspector}`} loading="lazy" className="h-6 w-6 shrink-0 rounded-full object-cover" />
                                        ) : null}
                                        <span className="font-semibold text-slate-900">{formHeader.inspector ?? '—'}</span>
                                        {formHeader.added_via && (
                                            <span className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${formHeader.added_via === 'qr' ? 'bg-sky-50 text-sky-700 ring-1 ring-sky-200' : 'border border-[#E4E4E7] bg-white text-slate-600'}`}>
                                                {formHeader.added_via === 'qr' ? 'QR' : 'Manual'}
                                            </span>
                                        )}
                                    </div>
                                    {formHeader.completed_by && formHeader.completed_by !== formHeader.inspector && (
                                        <p className="mt-1 text-xs text-slate-600">
                                            Diselesaikan oleh <strong className="font-medium text-slate-800">{formHeader.completed_by}</strong>
                                        </p>
                                    )}
                                    {formHeader.session_creator && (
                                        <p className="mt-1 text-[11px] text-slate-500">
                                            Sesi dibuka oleh {formHeader.session_creator}
                                            {formHeader.session_completed_by ? ` · diselesaikan oleh ${formHeader.session_completed_by}` : ''}
                                        </p>
                                    )}
                                    {(formHeader.officers ?? []).length > 0 ? (
                                        <ul className="mt-1.5 space-y-1.5">
                                            {formHeader.officers.map((o, i) => (
                                                <li key={i} className="flex items-center gap-2 text-sm text-slate-800">
                                                    {o.photo_url ? (
                                                        <img src={o.photo_url} alt={`Foto ${o.name}`} loading="lazy" className="h-6 w-6 shrink-0 rounded-full object-cover" />
                                                    ) : (
                                                        <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1B365D] text-[9px] font-semibold text-white" aria-hidden="true">{initials(o.name)}</span>
                                                    )}
                                                    <span className="font-medium">{o.name}</span>
                                                    {o.department && <span className="text-xs text-slate-500">— {o.department}</span>}
                                                </li>
                                            ))}
                                        </ul>
                                    ) : (
                                        <p className="text-xs text-slate-400 mt-1">Belum ada tim peserta.</p>
                                    )}
                                    <div className="h-14 border-b border-slate-300 mt-2" aria-hidden="true" />
                                    <p className="text-[11px] text-slate-400 mt-1">Tanda tangan petugas</p>
                                </div>
                            </div>
                        </section>
                        <ExtraPhotosSection
                            inspectionId={inspection.id}
                            tenantName={inspection.tenant?.name}
                            locked={isLocked}
                            initialPhotos={extraPhotos}
                            onCountChange={setExtraPhotosCount}
                        />

                        {(findings.length > 0 || inspection.status === 'completed' || isLocked) && (
                            <section id="capa-findings" className="bg-white rounded-2xl border border-[#E4E4E7] mb-3.5 shadow-sm overflow-hidden print:hidden">
                                <div className="flex items-center justify-between gap-2 px-4 sm:px-6 py-4 border-b border-slate-100">
                                    <div>
                                        <h2 className="text-sm sm:text-[15px] font-semibold text-slate-900">
                                            Temuan &amp; Tindak Lanjut (CAPA)
                                        </h2>
                                        <p className="text-xs text-slate-500 mt-0.5">
                                            {findings.length > 0
                                                ? `${findings.filter((f) => f.status !== 'verified').length} terbuka dari ${findings.length} temuan`
                                                : 'Tidak ada jawaban negatif yang perlu tindak lanjut.'}
                                        </p>
                                    </div>
                                    <Link
                                        href="/inspection-sessions?tab=capa"
                                        className="text-xs font-semibold text-[#1B365D] hover:underline shrink-0"
                                    >
                                        Semua CAPA
                                    </Link>
                                </div>
                                <CapaFindingsPanel
                                    findings={findings}
                                    canManage={can('sidak.manage')}
                                    canAnswer={can('sidak.answer')}
                                    emptyTitle="Tidak Ada Temuan CAPA"
                                    emptyDescription="Seluruh item checklist tidak memiliki temuan negatif."
                                />
                            </section>
                        )}

                        {(inspection.status === 'completed' || isLocked) && (
                            <section id="warning-letter" className="bg-white rounded-2xl border border-[#E4E4E7] mb-3.5 shadow-sm overflow-hidden print:hidden">
                                <div className="flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-4 border-b border-slate-100">
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <h2 className="text-sm sm:text-[15px] font-semibold text-slate-900">
                                                Surat Teguran Sidak
                                            </h2>
                                            {level1Letter && level2Letter ? (
                                                <Badge color="red" size="sm">
                                                    Eskalasi Ke-I → Ke-II
                                                </Badge>
                                            ) : level1Letter ? (
                                                <Badge color="yellow" size="sm">
                                                    Teguran Ke-I
                                                </Badge>
                                            ) : null}
                                        </div>
                                        <p className="text-xs text-slate-500 mt-0.5">
                                            {level2Letter
                                                ? 'Riwayat Surat Teguran Ke-I (arsip) dan Surat Teguran Ke-II tersimpan berdampingan.'
                                                : level1Letter
                                                    ? 'Surat Teguran Ke-I telah terbit. Eskalasi ke Teguran Ke-II bila belum ada tindak lanjut.'
                                                    : 'Buat surat teguran resmi beserta lampiran foto kondisi temuan sidak (PDF & Word).'}
                                        </p>
                                    </div>
                                    {can('sidak.manage') && !level2Letter && (
                                        level1Letter ? (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="primary"
                                                iconLeft={<IconDocument className="h-3.5 w-3.5" />}
                                                onClick={() => setWarningModal({
                                                    level: 2,
                                                    existingLetter: null,
                                                    draft: warningLetterEscalationDraft,
                                                })}
                                            >
                                                Eskalasi ke Teguran II
                                            </Button>
                                        ) : (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="primary"
                                                iconLeft={<IconDocument className="h-3.5 w-3.5" />}
                                                onClick={() => setWarningModal({
                                                    level: 1,
                                                    existingLetter: null,
                                                    draft: warningLetterDraft,
                                                })}
                                            >
                                                Buat Surat Teguran I
                                            </Button>
                                        )
                                    )}
                                </div>

                                {level1Letter && !level2Letter && level1Letter.is_overdue && openCapaCount > 0 && (
                                    <div className="mx-4 sm:mx-6 mt-4 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
                                        Batas perbaikan <strong>Teguran Ke-I ({level1Letter.due_date_formatted})</strong> telah terlewati dan masih terdapat <strong>{openCapaCount} temuan CAPA terbuka</strong>. Disarankan segera melakukan eskalasi ke Surat Teguran Ke-II.
                                    </div>
                                )}

                                {letters.length > 0 ? (
                                    <div className="divide-y divide-slate-100">
                                        {letters.map((letter) => {
                                            const isLevelTwoCard = Number(letter.warning_level) === 2;
                                            return (
                                                <div key={letter.id} className="px-4 sm:px-6 py-4 space-y-3">
                                                    <div className="flex flex-wrap items-start justify-between gap-2">
                                                        <div className="space-y-1 min-w-0">
                                                            <div className="flex flex-wrap items-center gap-2">
                                                                <Badge color={isLevelTwoCard ? 'red' : 'yellow'} size="sm">
                                                                    Teguran Ke-{letter.warning_level_roman}
                                                                </Badge>
                                                                <span className="font-mono text-xs font-semibold text-slate-900">
                                                                    {letter.letter_number}
                                                                </span>
                                                                {letter.is_locked && (
                                                                    <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-600">
                                                                        <IconLock className="h-3 w-3" aria-hidden="true" />
                                                                        <span>Arsip · Terkunci</span>
                                                                    </span>
                                                                )}
                                                                {letter.is_overdue && !level2Letter && (
                                                                    <Badge color="red" size="sm">Melewati Batas</Badge>
                                                                )}
                                                            </div>
                                                            <p className="text-xs font-medium text-slate-700">
                                                                {letter.subject}
                                                            </p>
                                                            {isLevelTwoCard && letter.previous_letter_number && (
                                                                <p className="text-[11px] text-slate-500">
                                                                    Merujuk Teguran Ke-I No. <span className="font-mono">{letter.previous_letter_number}</span>
                                                                    {letter.previous_letter_date_formatted ? ` (${letter.previous_letter_date_formatted})` : ''}
                                                                </p>
                                                            )}
                                                        </div>
                                                        {can('sidak.manage') && !letter.is_locked && (
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="secondary"
                                                                onClick={() => setWarningModal({
                                                                    level: Number(letter.warning_level),
                                                                    existingLetter: letter,
                                                                    draft: isLevelTwoCard ? warningLetterEscalationDraft : warningLetterDraft,
                                                                })}
                                                            >
                                                                Edit Surat
                                                            </Button>
                                                        )}
                                                    </div>

                                                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                                                        <div>
                                                            <span className="block text-[11px] text-slate-400">Tanggal Surat</span>
                                                            <span className="font-medium text-slate-800">{letter.issued_date_formatted}</span>
                                                        </div>
                                                        <div>
                                                            <span className="block text-[11px] text-slate-400">Batas Perbaikan</span>
                                                            <span className="font-semibold text-slate-900">{letter.due_date_formatted}</span>
                                                        </div>
                                                        <div>
                                                            <span className="block text-[11px] text-slate-400">Lampiran</span>
                                                            <span className="font-mono font-medium text-slate-800">
                                                                {isLevelTwoCard
                                                                    ? `${letter.photos_count} foto`
                                                                    : `${letter.items_count} poin · ${letter.photos_count} foto`}
                                                            </span>
                                                        </div>
                                                        <div>
                                                            <span className="block text-[11px] text-slate-400">Format Kop</span>
                                                            <span className="font-medium text-slate-800">
                                                                {letter.letterhead_mode === 'digital' ? 'Kop Surat Digital' : 'Kertas Kop Fisik'}
                                                            </span>
                                                        </div>
                                                    </div>

                                                    <div className="flex flex-wrap items-center gap-2 pt-1">
                                                        <Button
                                                            type="button"
                                                            size="sm"
                                                            iconLeft={<IconPrinter className="h-3.5 w-3.5" />}
                                                            onClick={() =>
                                                                setWarningPreview({
                                                                    url: letter.pdf_url,
                                                                    title: `Surat Teguran Sidak Ke-${letter.warning_level_roman} — ${letter.tenant_name_snapshot}`,
                                                                    subtitle: `No: ${letter.letter_number} · Batas: ${letter.due_date_formatted}`,
                                                                    openedAt: Date.now(),
                                                                })
                                                            }
                                                        >
                                                            Pratinjau / Cetak PDF
                                                        </Button>
                                                        <a
                                                            href={letter.docx_url}
                                                            className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D8] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#A1A1AA] hover:text-[#1B365D] transition-colors"
                                                        >
                                                            <IconDownload className="h-3.5 w-3.5" aria-hidden="true" />
                                                            <span>Unduh Word (.docx)</span>
                                                        </a>
                                                    </div>
                                                </div>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <div className="px-4 sm:px-6 py-4 text-xs text-slate-500">
                                        {can('sidak.manage')
                                            ? 'Klik "Buat Surat Teguran I" untuk menyusun poin teguran dari hasil sidak ini dan memilih foto lampirannya.'
                                            : 'Belum ada surat teguran sidak yang diterbitkan untuk pemeriksaan ini.'}
                                    </div>
                                )}
                            </section>
                        )}
                    </div>

                    <aside className="hidden lg:block sticky top-24 space-y-4 print:hidden">
                        <div className="bg-[#1B365D] text-white rounded-2xl p-5 shadow-sm">
                            <p className="text-[11px] uppercase tracking-wider text-white/60 font-semibold mb-1">Progress Sidak</p>
                            <p className="text-2xl font-bold tabular-nums">{stats.pct}%</p>
                            <p className="text-xs text-white/60 mt-0.5 mb-3">{stats.answered} dari {stats.total} item terjawab</p>
                            <div className="h-2 rounded-full bg-white/15 overflow-hidden">
                                <div className="h-full bg-emerald-400 rounded-full transition-all" style={{ width: `${stats.pct}%` }} />
                            </div>
                            {!isLocked && (
                                <Button variant="success" onClick={() => setConfirmComplete(true)} className="w-full justify-center mt-4 !py-2.5 !bg-emerald-400 !text-[#1B365D] hover:!bg-emerald-300 font-semibold">
                                    Selesai — Simpan
                                </Button>
                            )}
                            {totalPhotosCount > 0 && (
                                <a
                                    href={`/inspections/${inspection.id}/photos/download`}
                                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-white/12 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
                                >
                                    <IconDownload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                                    <span>Unduh Semua Foto ({totalPhotosCount})</span>
                                </a>
                            )}
                            {(inspection.status === 'completed' || isLocked) && (letters.length > 0 || can('sidak.manage')) && (
                                <a
                                    href="#warning-letter"
                                    className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg bg-white/12 px-3 py-2 text-xs font-semibold text-white hover:bg-white/20 transition-colors"
                                >
                                    <IconDocument className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>
                                        {level2Letter
                                            ? 'Surat Teguran Ke-II'
                                            : level1Letter
                                                ? 'Eskalasi ke Teguran II'
                                                : 'Buat Surat Teguran I'}
                                    </span>
                                </a>
                            )}
                        </div>
                        <nav className="rounded-lg surface-card p-3" aria-label="Navigasi bagian">
                            <p className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold px-2 pt-1 pb-2">Bagian ({snapshot.sections.length})</p>
                            <div className="space-y-0.5">
                                {snapshot.sections.map((section) => {
                                    const s = stats.perSection[section.id] ?? { answered: 0, total: 0 };
                                    const done = s.total > 0 && s.answered === s.total;
                                    return (
                                        <a
                                            key={section.id}
                                            href={`#section-${section.id}`}
                                            className="flex items-center gap-2.5 px-2.5 py-2 rounded-lg text-[13px] text-slate-700 hover:bg-slate-50 transition-colors"
                                        >
                                            <span className={`shrink-0 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold ${done ? 'bg-emerald-100 text-emerald-700' : 'border border-[#E4E4E7] bg-white text-slate-500'}`} aria-hidden="true">
                                                {done ? '✓' : s.answered}
                                            </span>
                                            <span className="flex-1 truncate">{section.name}</span>
                                        </a>
                                    );
                                })}
                            </div>
                        </nav>
                    </aside>
                </div>

                {!isLocked && (
                    <div className="lg:hidden fixed bottom-0 left-0 right-0 bg-white border-t border-[#E4E4E7] p-4 z-10 print:hidden" style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
                        <Button variant="primary" onClick={() => setConfirmComplete(true)} className="w-full max-w-3xl mx-auto justify-center block !py-3.5 min-h-[52px] text-[15px]">
                            Selesai — Simpan Checklist Ini
                        </Button>
                    </div>
                )}

                <ConfirmModal
                    open={confirmComplete}
                    onClose={() => setConfirmComplete(false)}
                    onConfirm={completeInspection}
                    loading={completing}
                    title="Selesaikan Checklist?"
                    confirmLabel="Ya, Selesaikan"
                    note="Checklist tenant ini ditandai selesai. Foto yang wajib belum dilampirkan akan menandai inspeksi perlu perhatian."
                >
                    <ConfirmRow label="Tenant" value={inspection.tenant?.name} />
                    <ConfirmRow label="Terjawab" value={`${stats.answered} dari ${stats.total} item`} />
                </ConfirmModal>

                <ConfirmModal
                    open={Boolean(pendingDeletePhoto)}
                    onClose={() => !deletingPhoto && setPendingDeletePhoto(null)}
                    onConfirm={confirmPhotoDelete}
                    loading={deletingPhoto}
                    title="Hapus Foto Bukti Sidak?"
                    confirmLabel="Hapus Foto"
                    confirmVariant="danger"
                    note="Foto yang dihapus tidak dapat dikembalikan."
                >
                    <ConfirmRow label="Item" value={pendingDeletePhoto?.item?.label ?? '-'} />
                </ConfirmModal>

                {photoPreview && (
                    <PhotoPreviewModal
                        photos={photoPreview.photos}
                        index={photoPreview.index}
                        onClose={() => setPhotoPreview(null)}
                    />
                )}

                <WarningLetterModal
                    open={Boolean(warningModal)}
                    onClose={() => setWarningModal(null)}
                    inspectionId={inspection.id}
                    targetLevel={warningModal?.level ?? 1}
                    existingLetter={warningModal?.existingLetter ?? null}
                    draft={warningModal?.draft ?? null}
                    level1Letter={level1Letter}
                    openCapaCount={openCapaCount}
                    availablePhotos={warningLetterPhotos}
                    onSaved={(savedLetter, openPreviewAfterSave) => {
                        setWarningModal(null);
                        router.reload({
                            only: ['warningLetters', 'warningLetter', 'warningLetterDraft', 'warningLetterEscalationDraft', 'findings'],
                            preserveScroll: true,
                            onFinish: () => {
                                if (openPreviewAfterSave && savedLetter?.pdf_url) {
                                    setWarningPreview({
                                        url: savedLetter.pdf_url,
                                        title: `Surat Teguran Sidak Ke-${savedLetter.warning_level_roman} — ${savedLetter.tenant_name_snapshot}`,
                                        subtitle: `No: ${savedLetter.letter_number} · Batas: ${savedLetter.due_date_formatted}`,
                                        openedAt: Date.now(),
                                    });
                                }
                            },
                        });
                    }}
                />

                <PermitPdfPreviewModal
                    open={Boolean(warningPreview)}
                    onClose={() => setWarningPreview(null)}
                    title={warningPreview?.title}
                    subtitle={warningPreview?.subtitle}
                    url={warningPreview?.url ?? ''}
                    cacheKey={warningPreview?.openedAt}
                />
            </div>
        </>
    );
}

function ExtraPhotosSection({ inspectionId, tenantName, locked, initialPhotos, onCountChange }) {
    const [photos, setPhotos] = useState(initialPhotos ?? []);
    const [pending, setPending] = useState(null); // { file, url }
    const [description, setDescription] = useState('');
    const [saving, setSaving] = useState(false);
    const [deletingId, setDeletingId] = useState(null);
    const [pendingDeleteId, setPendingDeleteId] = useState(null);
    const [error, setError] = useState('');
    const [previewIndex, setPreviewIndex] = useState(null);

    const savePending = async () => {
        if (!pending || saving) return;
        setSaving(true);
        setError('');
        try {
            const formData = new FormData();
            formData.append('photo', pending.file);
            if (description.trim()) formData.append('description', description.trim());
            const res = await fetch(`/inspections/${inspectionId}/extra-photos`, {
                method: 'POST',
                body: formData,
                credentials: 'same-origin',
                headers: {
                    'Accept': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': csrfToken(),
                },
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok || !data?.photo) {
                setError(data?.message ?? 'Gagal menyimpan foto. Coba lagi.');
                return;
            }
            setPhotos((prev) => {
                const next = [...prev, data.photo];
                onCountChange?.(next.length);
                return next;
            });
            URL.revokeObjectURL(pending.url);
            setPending(null);
            setDescription('');
        } catch {
            setError('Jaringan bermasalah. Coba lagi.');
        } finally {
            setSaving(false);
        }
    };

    const removePhoto = (id) => {
        setPendingDeleteId(id);
    };

    const confirmRemovePhoto = async () => {
        if (!pendingDeleteId || deletingId) return;
        const id = pendingDeleteId;
        setDeletingId(id);
        try {
            const res = await fetch(`/inspection-extra-photos/${id}`, {
                method: 'DELETE',
                credentials: 'same-origin',
                headers: {
                    'Accept': 'application/json',
                    'X-Requested-With': 'XMLHttpRequest',
                    'X-CSRF-TOKEN': csrfToken(),
                },
            });
            if (!res.ok) return;
            setPhotos((prev) => {
                const next = prev.filter((p) => p.id !== id);
                onCountChange?.(next.length);
                return next;
            });
            setPendingDeleteId(null);
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <section className="rounded-lg surface-card p-4 sm:p-6 mb-3.5">
            <div className="flex items-center justify-between gap-2 mb-1 pb-2.5 border-b border-slate-100">
                <h2 className="text-sm sm:text-[15px] font-semibold text-slate-900">Foto Lain-lain ({photos.length})</h2>
            </div>
            <p className="text-xs text-slate-500 mb-3">Temuan di luar checklist — foto realtime tanpa batas, tiap foto wajib ada keterangan.</p>
            {error && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-100 rounded-lg px-3 py-2 mb-3">{error}</p>
            )}

            {photos.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 mb-3">
                    {photos.map((photo, photoIdx) => (
                        <figure key={photo.id} className="relative rounded-lg overflow-hidden border border-[#E4E4E7] bg-white">
                            <button
                                type="button"
                                onClick={() => setPreviewIndex(photoIdx)}
                                aria-label="Lihat foto"
                                className="block w-full focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D]"
                            >
                                <img src={photo.url} alt={photo.description || 'Foto lain-lain'} loading="lazy" className="w-full aspect-[4/3] object-cover" />
                            </button>
                            {photo.description && (
                                <figcaption className="text-[11px] text-slate-700 px-2 py-1.5 leading-snug">{photo.description}</figcaption>
                            )}
                            <a
                                href={photo.download_url || photo.url}
                                download={photo.download_url ? undefined : ''}
                                aria-label="Unduh foto"
                                title="Unduh foto"
                                className="print:hidden absolute top-1.5 left-1.5 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 transition-colors"
                            >
                                <IconDownload className="h-3.5 w-3.5" aria-hidden="true" />
                            </a>
                            {!locked && (
                                <button
                                    type="button"
                                    disabled={deletingId === photo.id}
                                    onClick={() => removePhoto(photo.id)}
                                    aria-label="Hapus foto"
                                    className="print:hidden absolute top-1.5 right-1.5 z-10 w-8 h-8 rounded-full bg-black/60 text-white text-base leading-none hover:bg-black/80 transition-colors disabled:opacity-50"
                                >
                                    ×
                                </button>
                            )}
                        </figure>
                    ))}
                </div>
            )}

            {previewIndex !== null && (
                <PhotoPreviewModal
                    photos={photos.map((p) => ({ url: p.url, downloadUrl: p.download_url, caption: p.description }))}
                    index={previewIndex}
                    onClose={() => setPreviewIndex(null)}
                />
            )}

            {!locked && !pending && (
                <div className="print:hidden">
                    <RealtimePhotoCapture
                        tenantName={tenantName}
                        buttonLabel={photos.length > 0 ? `Tambah Foto (${photos.length})` : 'Ambil Foto'}
                        buttonHint="Kamera realtime"
                        onCapture={(file) => setPending({ file, url: URL.createObjectURL(file) })}
                    />
                </div>
            )}

            {!locked && pending && (
                <div className="space-y-2 print:hidden">
                    <img src={pending.url} alt="Pratinjau foto lain-lain" className="w-full aspect-[4/3] object-cover rounded-lg border border-slate-200" />
                    <input
                        value={description}
                        onChange={(e) => setDescription(e.target.value)}
                        placeholder="Keterangan foto (cth. Keramik pecah dekat pintu)…"
                        maxLength={255}
                        className="w-full border border-slate-200 rounded-lg px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-slate-100"
                    />
                    <div className="grid grid-cols-2 gap-2">
                        <button
                            type="button"
                            onClick={() => { URL.revokeObjectURL(pending.url); setPending(null); setDescription(''); }}
                            disabled={saving}
                            className="px-3 py-2 text-xs font-medium text-slate-700 border border-[#D4D4D8] bg-white hover:bg-zinc-50 rounded-lg transition-colors disabled:opacity-50"
                        >
                            Buang
                        </button>
                        <button
                            type="button"
                            onClick={savePending}
                            disabled={saving}
                            className="px-3 py-2 text-xs font-medium text-white bg-[#1B365D] hover:bg-[#142A4A] rounded-lg transition-colors disabled:opacity-50"
                        >
                            {saving ? 'Menyimpan…' : 'Simpan Foto'}
                        </button>
                    </div>
                </div>
            )}

            <ConfirmModal
                open={Boolean(pendingDeleteId)}
                onClose={() => !deletingId && setPendingDeleteId(null)}
                onConfirm={confirmRemovePhoto}
                loading={Boolean(deletingId)}
                title="Hapus Foto Lain-lain?"
                confirmLabel="Hapus Foto"
                confirmVariant="danger"
                note="Foto temuan ini akan dihapus permanen."
            />
        </section>
    );
}

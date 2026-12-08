import { Head, Link, router } from '@inertiajs/react';
import { useState } from 'react';
import Badge from '@/Components/Badge';
import Button from '@/Components/Form/Button';
import { IconAlert, IconCheck, IconChevronDown, IconDownload, IconFileText, IconLock, IconShieldCheck } from '@/Components/Icons';
import FilePreviewModal from '@/Components/Loo/FilePreviewModal';
import LooSectionForm from '@/Components/Loo/LooSectionForm';
import PreHandoverForm from '@/Components/Loo/PreHandoverForm';
import { formatDateTimeShortID } from '@/utils/format';
import { LOO_STATUS_COLORS } from '@/Constants/looMeta';

// Tiga langkah operasional yang tampil di halaman ini. Urutan array = urutan
// gating di `config/loo.php`, jadi langkah sebelumnya adalah prasyaratnya.
// `sectionKey` dipakai sekaligus sebagai `idPrefix` ChecklistTable dan key
// endpoint submit section.
const STEPS = [
    {
        key: 'pre_handover',
        phase: 'pengukuran_ulang',
        sectionKey: 'pre_handover',
        railLabel: 'Pengukuran Ulang',
        title: 'Form Pengukuran Ulang',
        description: 'Isi data pengukuran ulang ruang, kondisi ruang, dan foto dokumentasi. Setelah disubmit, data dikunci final dan 2 Berita Acara PDF resmi siap dipreview & diunduh.',
        emptyMessage: 'Section ini baru dapat diisi saat LOO mencapai stage Pengukuran Ulang.',
        readOnlyNotice: 'Mode lihat saja — section ini hanya bisa diisi oleh tim Tenant Management.',
    },
    {
        key: 'pre',
        phase: 'sebelum_fitout',
        sectionKey: 'fitout_checklist_pre',
        railLabel: 'Sebelum Fitout',
        title: 'Checklist Sebelum Selesai Fit Out',
        description: 'Verifikasi kesiapan dokumen, tagihan, dan area sebelum pengerjaan fit out.',
        emptyMessage: 'Checklist ini belum dapat diisi untuk stage saat ini.',
        readOnlyNotice: 'Mode lihat saja — setiap bagian hanya bisa diisi oleh role yang bersangkutan.',
    },
    {
        key: 'post',
        phase: 'setelah_fitout',
        sectionKey: 'fitout_checklist_post',
        railLabel: 'Setelah Fitout',
        title: 'Checklist Setelah Selesai Fit Out',
        description: 'Stage Fitout — verifikasi hasil pengerjaan 5 departemen (Legal, Finance, Tenancy, Engineering, Kontraktor).',
        emptyMessage: 'Checklist ini belum dapat diisi (LOO belum mencapai stage Fitout).',
        readOnlyNotice: 'Mode lihat saja — setiap bagian hanya bisa diisi oleh role yang bersangkutan.',
    },
];

const STATUS_LABELS = {
    draft: 'Draft',
    pengisian_divisi: 'Pengisian Divisi',
    pengukuran_ulang: 'Pengukuran Ulang',
    penyesuaian_harga: 'Penyesuaian Harga',
    sebelum_fitout: 'Sebelum Fitout',
    setelah_fitout: 'Setelah Fitout',
    completed: 'Selesai',
    cancelled: 'Dibatalkan',
};

const FITOUT_SECTION_KEYS = ['pre_handover', 'fitout_checklist_pre', 'fitout_checklist_post'];

// Baris ringkas progress per dept: "Legal 1/1 ✓ · Finance 0/11". Dept milik
// user ditandai titik biru/emerald agar terpantau tanpa scroll.
function DeptProgressRow({ rows = [], editableDepartments = [] }) {
    if (rows.length === 0) return null;
    return (
        <div className="mb-4 flex flex-wrap gap-1.5" aria-label="Progress per departemen">
            {rows.map((r) => {
                const mine = (editableDepartments ?? []).includes(r.key);
                const done = r.signed || (r.total > 0 && r.filled >= r.total);
                return (
                    <span
                        key={r.key}
                        className={`inline-flex items-center gap-1.5 px-2.5 min-h-7 rounded-full text-xs border tabular-nums ${
                            r.signed
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : done
                                    ? 'bg-blue-50 text-[#1B365D] border-blue-200'
                                    : 'bg-white text-slate-600 border-[#E4E4E7]'
                        }`}
                    >
                        {mine && !r.signed && <span className="w-1.5 h-1.5 rounded-full bg-[#1B365D] shrink-0" aria-hidden="true" />}
                        {r.signed && <IconShieldCheck className="w-3.5 h-3.5 text-emerald-700 shrink-0" aria-hidden="true" />}
                        <span className="font-medium">{r.label}</span>
                        <span>{r.filled}/{r.total}</span>
                    </span>
                );
            })}
        </div>
    );
}

// Status satu langkah: Disubmit / Draft / Belum diisi.
function StateBadge({ state }) {
    const color = state === 'submitted' ? 'green' : state === 'draft' ? 'amber' : 'gray';
    const label = state === 'submitted' ? 'Disubmit' : state === 'draft' ? 'Draft' : 'Belum diisi';
    return <Badge color={color} size="sm">{label}</Badge>;
}

// Architectural KPI Strip satu baris untuk halaman checklist fitout.
function KpiStrip({ items = [] }) {
    return (
        <dl className="mt-4 grid grid-cols-2 lg:grid-cols-4 gap-px surface-strip rounded-lg overflow-hidden">
            {items.map((k) => (
                <div key={k.label} className="bg-white px-4 py-3">
                    <dt className="text-xs font-medium text-slate-500">{k.label}</dt>
                    <dd className="mt-1 flex items-baseline gap-1.5">
                        <span className={`${k.small ? 'text-sm font-semibold' : 'font-mono text-xl font-semibold tabular-nums'} ${k.tone ?? 'text-slate-900'}`}>
                            {k.value}
                        </span>
                        {k.hint && <span className="font-mono text-xs text-slate-500 tabular-nums">{k.hint}</span>}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

// Rail 3 langkah bernomor: node 32px + label + status, dengan penanda aktif.
function StepRail({ steps, activeKey, onSelect, stateOf, lockedOf, prerequisiteFor, priceAdjustmentRequired = false }) {
    return (
        <ol
            className="mt-4 flex flex-col sm:flex-row surface-card rounded-lg overflow-hidden divide-y sm:divide-y-0 sm:divide-x divide-[#ECECEF]"
            aria-label="Tahapan checklist"
        >
            {steps.map((step, i) => {
                const state = stateOf(step.key);
                const done = state === 'submitted';
                const locked = lockedOf(step.key);
                const active = activeKey === step.key;
                const partialOpen = priceAdjustmentRequired && step.key !== 'pre_handover' && !locked && !done;
                const node = done
                    ? 'bg-[#1B365D] text-white border-[#1B365D]'
                    : locked
                        ? 'bg-white text-slate-400 border-[#E4E4E7]'
                        : active
                            ? 'bg-white text-[#1B365D] border-[#1B365D]'
                            : 'bg-white text-slate-600 border-slate-300';
                const sub = done
                    ? 'Selesai'
                    : partialOpen
                        ? (active ? 'Sedang dikerjakan (parsial)' : 'Dapat diisi parsial')
                        : active
                            ? 'Sedang dikerjakan'
                            : locked
                                ? `Menunggu ${prerequisiteFor(step.key)}`
                                : 'Belum dimulai';
                return (
                    <li key={step.key} className="flex-1 min-w-0">
                        <button
                            type="button"
                            onClick={() => onSelect(step.key)}
                            aria-current={active ? 'step' : undefined}
                            className={`relative flex w-full items-center gap-3 px-4 min-h-16 text-left transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#1B365D] ${
                                active ? 'bg-white' : 'bg-white hover:bg-slate-50'
                            }`}
                        >
                            {active && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1B365D]" aria-hidden="true" />}
                            <span className={`flex items-center justify-center w-8 h-8 rounded-full border shrink-0 text-xs font-semibold tabular-nums ${node}`} aria-hidden="true">
                                {done ? <IconCheck className="w-4 h-4" /> : locked ? <IconLock className="w-4 h-4" /> : i + 1}
                            </span>
                            <span className="min-w-0 flex-1">
                                <span className={`block text-sm truncate ${active ? 'font-semibold text-[#1B365D]' : 'font-medium text-slate-900'}`}>
                                    {step.railLabel}
                                </span>
                                <span className="block text-[11px] text-slate-500 mt-0.5 truncate">{sub}</span>
                            </span>
                        </button>
                    </li>
                );
            })}
        </ol>
    );
}

// Pesan untuk fase yang masih terkunci oleh pipeline + prasyaratnya.
function LockedNotice({ label, prerequisite }) {
    return (
        <div className="py-8 text-center">
            <span className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-[#E4E4E7] bg-white text-slate-500" aria-hidden="true">
                <IconLock className="w-5 h-5" />
            </span>
            <p className="mt-3 text-sm font-medium text-slate-700">{label} masih terkunci</p>
            <p className="mt-1 text-xs text-slate-500">
                Selesaikan dan submit tahap <span className="font-medium text-slate-700">{prerequisite}</span> lebih dulu.
            </p>
        </div>
    );
}

// Satu panel konten dipakai untuk ketiga langkah (dulu blok ini diduplikasi 3×).
function ChecklistPanel({
    step,
    state,
    locked,
    prerequisite,
    config,
    section,
    readOnly = false,
    readOnlyNotice,
    editable = [],
    deptRows = [],
    editableDepartments = [],
    loo,
    submitting,
    onSubmit,
    onSignoff = null,
    defaultTenantName = '',
    canGmAcknowledge = false,
    gmBlockedByPriceAdjustment = false,
    onGmAcknowledge = null,
    priceAdjustment = null,
    preHandoverDefaults = {},
    preHandoverContext = null,
    headerBadges = null,
    topSlot = null,
    footer = null,
    jumpToDept,
    deptLabel,
}) {
    return (
        <div className="mt-4 bg-white rounded-lg border border-[#E4E4E7] p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-4 mb-4 border-b border-[#ECECEF]">
                <div className="min-w-0">
                    <h2 className="text-base font-semibold text-slate-900">{step.title}</h2>
                    <p className="text-xs text-slate-500 mt-0.5">{step.description}</p>
                    {section?.submitted_at ? (
                        <p className="text-xs text-slate-600 mt-1">Disubmit {formatDateTimeShortID(section.submitted_at)}{section.filler?.name ? ` · ${section.filler.name}` : ''}</p>
                    ) : section?.filled_at ? (
                        <p className="text-xs text-slate-600 mt-1">Terakhir diubah {formatDateTimeShortID(section.filled_at)}{section.filler?.name ? ` · ${section.filler.name}` : ''}</p>
                    ) : null}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                    {headerBadges}
                    <StateBadge state={state} />
                </div>
            </div>

            {locked ? (
                <LockedNotice label={step.title} prerequisite={prerequisite} />
            ) : !config ? (
                <p className="py-8 text-center text-sm text-slate-500">{step.emptyMessage}</p>
            ) : (
                <>
                    {readOnlyNotice && (
                        <div className="mb-4 flex items-center gap-2.5 rounded-lg border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-xs text-slate-600">
                            <IconLock className="w-3.5 h-3.5 text-slate-400 shrink-0" aria-hidden="true" />
                            <span>{readOnlyNotice}</span>
                        </div>
                    )}
                    {editable.length > 0 && (
                        <div className="mb-4 rounded-lg border border-[#E4E4E7] bg-white px-4 py-3">
                            <p className="text-xs text-slate-600 mb-2">
                                Anda dapat mengisi bagian di bawah ini. Bagian lain hanya tampil untuk dilihat.
                            </p>
                            <div className="flex flex-wrap gap-1.5">
                                {editable.map((dept) => (
                                    <a
                                        key={dept}
                                        href={`#${step.sectionKey}-${dept}`}
                                        onClick={(e) => jumpToDept(e, step.sectionKey, dept)}
                                        className="px-3 min-h-8 inline-flex items-center rounded-full bg-[#1B365D] text-white text-xs font-medium hover:bg-[#1a2f52] transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1B365D]"
                                    >
                                        Isi: {deptLabel(dept)}
                                    </a>
                                ))}
                            </div>
                        </div>
                    )}
                    <DeptProgressRow rows={deptRows} editableDepartments={editableDepartments} />
                    {topSlot}
                    {step.key === 'pre_handover' ? (
                        <PreHandoverForm
                            looId={loo.id}
                            section={section}
                            defaults={preHandoverDefaults}
                            context={preHandoverContext}
                            priceAdjustment={priceAdjustment}
                            submitting={submitting}
                            readOnly={readOnly || Boolean(readOnlyNotice)}
                            canOpenAccounting={Boolean(priceAdjustment?.can_confirm)}
                            onSubmit={onSubmit}
                        />
                    ) : (
                        <LooSectionForm
                            key={step.key}
                            looId={loo.id}
                            sectionKey={step.sectionKey}
                            config={config}
                            section={section}
                            options={{}}
                            submitting={submitting}
                            readOnly={readOnly}
                            editableDepartments={editableDepartments}
                            onSubmit={onSubmit}
                            onSignoff={onSignoff}
                            defaultTenantName={defaultTenantName}
                            canGmAcknowledge={canGmAcknowledge}
                            gmBlockedByPriceAdjustment={gmBlockedByPriceAdjustment}
                            onGmAcknowledge={onGmAcknowledge}
                        />
                    )}
                    {footer}
                </>
            )}
        </div>
    );
}

export default function FitoutChecklist({
    loo,
    preSection = null,
    postSection = null,
    preHandoverSection = null,
    preConfig = null,
    postConfig = null,
    preHandoverConfig = null,
    progress = null,
    priceAdjustment = null,
    preHandoverDefaults = {},
    preHandoverContext = null,
    preUnlocked = null,
    postUnlocked = null,
    preHandoverUnlocked = null,
    canEditPre = false,
    canEditPost = false,
    canEditPreHandover = false,
    editableDepartments = [],
    canGmAcknowledge = false,
    gmBlockedByPriceAdjustment = false,
    postDocReadiness = null,
    unitCodes = [],
    psmSummary = null,
    canManagePsm = false,
}) {
    const [submitting, setSubmitting] = useState(false);
    const [postPdfPreview, setPostPdfPreview] = useState(false);

    const phaseState = (key) => progress?.phases?.find((p) => p.key === key)?.state ?? null;
    const phaseLabel = (key) => progress?.phases?.find((p) => p.key === key)?.label ?? key;

    const sectionOf = {
        pre_handover: preHandoverSection,
        pre: preSection,
        post: postSection,
    };
    const stateOf = (key) => {
        const s = sectionOf[key];
        return s ? (s.is_submitted ? 'submitted' : 'draft') : 'none';
    };
    const unlockedMap = {
        pre_handover: preHandoverUnlocked,
        pre: preUnlocked,
        post: postUnlocked,
    };
    const lockedOf = (key) => {
        if (typeof unlockedMap[key] === 'boolean') return !unlockedMap[key];
        return phaseState(STEPS.find((s) => s.key === key).phase) === 'locked';
    };

    // Prasyarat satu langkah = langkah sebelumnya; untuk langkah pertama,
    // fase pipeline sebelum Pengukuran Ulang (Pengisian Divisi).
    const prerequisiteFor = (key) => {
        const i = STEPS.findIndex((s) => s.key === key);
        return i <= 0 ? phaseLabel('pengisian_divisi') : STEPS[i - 1].railLabel;
    };

    // Langkah awal = query ?step= bila valid, lalu fase yang sedang aktif,
    // atau langkah pertama yang belum terkunci.
    const urlStep = typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('step')
        : null;
    const initialTab = (urlStep && STEPS.some((s) => s.key === urlStep) ? urlStep : null)
        ?? STEPS.find((s) => phaseState(s.phase) === 'active')?.key
        ?? STEPS.find((s) => !lockedOf(s.key))?.key
        ?? 'pre_handover';
    const [activeTab, setActiveTab] = useState(initialTab);

    const terminal = ['completed', 'cancelled'].includes(loo.status);

    const submitSection = ({ data, files }, submit, key) => {
        setSubmitting(true);
        const fd = new FormData();
        Object.entries(data).forEach(([k, v]) => {
            if (v === null || v === undefined) return;
            // File sudah ditangani loop `files` di bawah. Kalau ikut di-JSON-kan ke
            // key yang sama, Laravel memprioritaskan $_POST atas $_FILES → "must be a file".
            if (v instanceof File || (Array.isArray(v) && v.some((x) => x instanceof File))) return;
            if (typeof v === 'object') fd.append(k, JSON.stringify(v));
            else fd.append(k, v);
        });
        Object.entries(files).forEach(([k, v]) => {
            if (Array.isArray(v)) v.forEach((f) => fd.append(`${k}[]`, f));
            else fd.append(k, v);
        });
        fd.append('submit', submit ? '1' : '0');
        router.post(`/loos/${loo.id}/sections/${key}`, fd, {
            forceFormData: true,
            preserveScroll: true,
            onFinish: () => setSubmitting(false),
        });
    };

    const signoffSection = (sectionKey, payload) => {
        setSubmitting(true);
        router.post(`/loos/${loo.id}/fitout/${sectionKey}/signoff`, payload, {
            preserveScroll: true,
            onFinish: () => setSubmitting(false),
        });
    };

    const acknowledgeGm = () => {
        setSubmitting(true);
        router.post(`/loos/${loo.id}/fitout/approve`, {}, {
            preserveScroll: true,
            onFinish: () => setSubmitting(false),
        });
    };

    const gmApprovedPost = ! emptyValue(postSection?.data?.checklist?.footer?.gm_approved);

    function emptyValue(val) {
        return val === null || val === undefined || val === false || val === '';
    }

    // Lompat ke blok dept + fokuskan kontrol pertama di dalamnya. `scroll-margin-top`
    // diberi inline agar target tidak tertutup header sticky (h-16).
    const jumpToDept = (e, sectionKey, dept) => {
        e.preventDefault();
        const el = document.getElementById(`${sectionKey}-${dept}`);
        if (!el) return;
        el.style.scrollMarginTop = '5rem';
        const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        el.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
        el.querySelector('input, textarea, select')?.focus({ preventScroll: true });
    };

    // Label departemen untuk chip lompat (diambil dari config).
    const deptLabel = (key) => [preConfig, postConfig]
        .flatMap((c) => c?.fields?.find((f) => f.type === 'checklist_table')?.departments ?? [])
        .find((d) => d.key === key)?.label ?? key;

    // Departemen yang bisa diisi user, dibatasi ke yang ada di config tab-nya.
    const deptKeys = (cfg) => (cfg?.fields?.find((f) => f.type === 'checklist_table')?.departments ?? []).map((d) => d.key);
    const editablePre = (editableDepartments ?? []).filter((d) => deptKeys(preConfig).includes(d));
    const editablePost = (editableDepartments ?? []).filter((d) => deptKeys(postConfig).includes(d));

    // Ringkasan progress per dept (terisi/total item) dari data tersimpan.
    const deptProgress = (config, sectionData) => (config?.fields
        ?.find((f) => f.type === 'checklist_table')
        ?.departments ?? []).map((d) => {
        const items = d.items ?? {};
        const total = Object.keys(items).length;
        const saved = sectionData?.checklist?.[d.key]?.items ?? {};
        const filled = Object.keys(items).filter(
            (k) => saved[k]?.status === 'Ok' || saved[k]?.status === 'Tidak'
        ).length;
        const signed = Boolean(sectionData?.checklist?.[d.key]?.signoff?.signed);
        return { key: d.key, label: d.label, filled, total, signed };
    });

    // Metrik ringkas dari `progress` (hanya 3 section fitout yang relevan).
    const fitoutSections = (progress?.phases ?? [])
        .flatMap((p) => p.sections ?? [])
        .filter((s) => FITOUT_SECTION_KEYS.includes(s.key));
    const filledItems = fitoutSections.reduce((n, s) => n + s.filled, 0);
    const totalItems = fitoutSections.reduce((n, s) => n + s.total, 0);
    const remainingItems = Math.max(totalItems - filledItems, 0);
    const lastFilledAt = fitoutSections
        .map((s) => s.filled_at)
        .filter(Boolean)
        .sort()
        .at(-1) ?? null;
    const activePhaseLabel = progress?.phases?.find((p) => p.state === 'active')?.label
        ?? (STATUS_LABELS[loo.status] ?? loo.status);

    const kpis = [
        {
            label: 'Item terisi',
            value: `${filledItems}/${totalItems}`,
            hint: totalItems > 0 ? `${Math.round((filledItems / totalItems) * 100)}%` : null,
        },
        {
            label: 'Sisa item',
            value: remainingItems,
            tone: remainingItems === 0 && totalItems > 0 ? 'text-emerald-600' : 'text-slate-900',
        },
        { label: 'Tahap aktif', value: activePhaseLabel, small: true },
        {
            label: 'Update terakhir',
            value: lastFilledAt ? formatDateTimeShortID(lastFilledAt) : '—',
            small: true,
        },
    ];

    const stepBinding = {
        pre_handover: { config: preHandoverConfig, section: preHandoverSection, canEdit: canEditPreHandover, editable: [] },
        pre: { config: preConfig, section: preSection, canEdit: canEditPre, editable: editablePre },
        post: { config: postConfig, section: postSection, canEdit: canEditPost, editable: editablePost },
    };

    const activeStep = STEPS.find((s) => s.key === activeTab);
    const activeBinding = stepBinding[activeTab];
    const defaultTenantName = loo.tenant?.name ?? loo.prospective_tenant_name ?? '';
    const isGmPostReviewer = activeTab === 'post' && canGmAcknowledge && !terminal && !activeBinding.canEdit;
    const postPdfUrl = `/loos/${loo.id}/fitout/export/setelah-fitout`;
    const postDocReady = Boolean(postDocReadiness?.ready);

    const psmSoftBanner = activeTab === 'post' ? (
        psmSummary?.status === 'signed' ? (
            <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50/70 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="text-xs text-emerald-900">
                    <span className="font-semibold">Status PSM: Ditandatangani</span>
                    {psmSummary.psm_number ? ` · ${psmSummary.psm_number}` : ''}
                    {Number(psmSummary.addendum_count ?? 0) > 0 ? ` · ${psmSummary.addendum_count} Adendum` : ''}
                </div>
                {canManagePsm && (
                    <Link href={`/loos/${loo.id}?tab=legalitas`} className="text-xs font-semibold text-emerald-800 hover:underline shrink-0">
                        Buka Tab Legal →
                    </Link>
                )}
            </div>
        ) : (
            <div className="mb-3 rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-start gap-2 text-xs text-amber-900">
                    <IconAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                        <span className="font-semibold">Peringatan PSM: </span>
                        {psmSummary
                            ? `PSM ${psmSummary.psm_number ?? ''} saat ini masih berstatus "${psmSummary.status_label}". Checklist tetap dapat dilanjutkan, namun pastikan Legal memverifikasi sebelum/saat kelengkapan final.`
                            : 'PSM belum dicatat oleh tim Legal pada Tab Legal LOO. Checklist Fitout tetap dapat dilanjutkan.'}
                    </div>
                </div>
                {canManagePsm && (
                    <Link href={`/loos/${loo.id}?tab=legalitas`} className="text-xs font-semibold text-amber-900 hover:underline shrink-0">
                        Kelola PSM →
                    </Link>
                )}
            </div>
        )
    ) : null;

    const postDocCard = activeTab === 'post' && postDocReadiness ? (
        <div className={`mb-4 rounded-lg border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            postDocReady
                ? 'border-emerald-200 bg-emerald-50/50'
                : 'border-[#E4E4E7] bg-white'
        }`}>
            <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-semibold text-slate-900">
                        Dokumen Checklist Setelah Fit Out (PDF)
                    </span>
                    <Badge color={postDocReady ? 'green' : 'gray'} size="sm">
                        {postDocReady ? 'Siap Diunduh' : 'Belum Lengkap'}
                    </Badge>
                </div>
                <p className="text-[11px] text-slate-600 tabular-nums">
                    Divisi terisi:{' '}
                    <span className="font-mono font-semibold text-slate-800">
                        {postDocReadiness.completed_departments}/{postDocReadiness.total_departments}
                    </span>
                    {' · '}
                    Foto tersimpan:{' '}
                    <span className="font-mono font-semibold text-slate-800">
                        {postDocReadiness.photo_count}/{postDocReadiness.max_photos}
                    </span>
                    {postDocReady && postDocReadiness.signed_departments < postDocReadiness.total_departments && (
                        <span className="text-slate-500">
                            {' · '}Disahkan digital: {postDocReadiness.signed_departments}/{postDocReadiness.total_departments}
                        </span>
                    )}
                </p>
                {!postDocReady && (
                    <p className="text-[11px] text-amber-800">
                        {!postDocReadiness.all_departments_filled
                            ? `Lengkapi divisi: ${(postDocReadiness.incomplete_departments ?? []).join(', ')}. `
                            : ''}
                        {!postDocReadiness.has_photos
                            ? 'Unggah & simpan minimal 1 foto dokumentasi di bawah.'
                            : ''}
                    </p>
                )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                    type="button"
                    disabled={!postDocReady}
                    onClick={() => setPostPdfPreview(true)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#142A4A] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                >
                    <IconFileText className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Preview PDF</span>
                </button>
                {postDocReady ? (
                    <a
                        href={`${postPdfUrl}?download=1`}
                        download
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#A1A1AA] hover:text-[#1B365D] transition-colors"
                    >
                        <IconDownload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Download</span>
                    </a>
                ) : (
                    <button
                        type="button"
                        disabled
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-1.5 text-xs font-semibold text-slate-400 cursor-not-allowed opacity-60"
                    >
                        <IconDownload className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Download</span>
                    </button>
                )}
            </div>
        </div>
    ) : null;

    return (
        <>
            <Head title={(loo.tenant?.name ?? loo.prospective_tenant_name) ? `Checklist Operasional — ${loo.tenant?.name ?? loo.prospective_tenant_name}` : 'Checklist Operasional'} />
            <div className="px-4 sm:px-8 py-4 sm:py-6 flex-1 max-w-5xl w-full mx-auto">
                {/* Header */}
                <div className="flex flex-col sm:flex-row justify-between sm:items-start gap-3">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 truncate">
                                Checklist Operasional
                            </h1>
                            <Badge color={LOO_STATUS_COLORS[loo.status] ?? 'gray'} size="sm">
                                {STATUS_LABELS[loo.status] ?? loo.status}
                            </Badge>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-500 mt-1 truncate">
                            {loo.tenant?.name ?? loo.prospective_tenant_name ?? '—'} · {loo.branch?.name ?? '—'} · Unit: {(unitCodes.length > 0 ? unitCodes.join(', ') : loo.unit?.unit_code) ?? '—'}
                        </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <Link href={`/loos/${loo.id}`}>
                            <Button variant="secondary" size="sm">
                                Detail LOO
                            </Button>
                        </Link>
                    </div>
                </div>

                {/* Banner status terminal */}
                {terminal && (
                    <p
                        role="status"
                        className={`mt-4 rounded-lg border px-4 py-3 text-xs ${
                            loo.status === 'completed'
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-red-200 bg-red-50 text-red-800'
                        }`}
                    >
                        {loo.status === 'completed'
                            ? 'LOO sudah selesai — checklist terkunci dan menjadi arsip.'
                            : 'LOO dibatalkan — checklist tidak dapat diisi.'}
                    </p>
                )}

                <KpiStrip items={kpis} />

                {priceAdjustment?.required && (
                    <div
                        role="status"
                        className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                        <div className="text-xs text-amber-900">
                            <p className="font-semibold">Penyesuaian Harga oleh Accounting Sedang Berjalan</p>
                            <p className="mt-0.5">
                                {priceAdjustment.initial_area !== null ? (
                                    <>
                                        Luas berubah dari <span className="font-mono font-semibold tabular-nums">{priceAdjustment.initial_area} m²</span> menjadi{' '}
                                        <span className="font-mono font-semibold tabular-nums">{priceAdjustment.measured_area} m²</span>.
                                    </>
                                ) : (
                                    <>
                                        Luas hasil pengukuran ulang tercatat <span className="font-mono font-semibold tabular-nums">{priceAdjustment.measured_area} m²</span> (luas awal Accounting belum diisi).
                                    </>
                                )}{' '}
                                Checklist Fitout tetap terbuka dan dapat diisi secara parsial sambil menunggu Accounting mengonfirmasi harga baru; pengesahan akhir Deputy GM baru dapat dilakukan setelah konfirmasi Accounting.
                            </p>
                        </div>
                        {priceAdjustment.can_confirm && (
                            <Link href={`/loos/${loo.id}?tab=biaya_termin`} className="shrink-0">
                                <Button variant="warning" size="sm">Buka Tab Accounting</Button>
                            </Link>
                        )}
                    </div>
                )}

                {priceAdjustment?.confirmed && !priceAdjustment?.required && (
                    <div className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs text-emerald-900">
                        <span className="font-semibold">Penyesuaian harga dikonfirmasi:</span>{' '}
                        luas final <span className="font-semibold tabular-nums">{priceAdjustment.confirmed_area} m²</span>
                        {priceAdjustment.confirmed_by ? ` oleh ${priceAdjustment.confirmed_by}` : ''}
                        {priceAdjustment.confirmed_at ? ` pada ${formatDateTimeShortID(priceAdjustment.confirmed_at)}` : ''}.
                    </div>
                )}

                <StepRail
                    steps={STEPS}
                    activeKey={activeTab}
                    onSelect={setActiveTab}
                    stateOf={stateOf}
                    lockedOf={lockedOf}
                    prerequisiteFor={prerequisiteFor}
                    priceAdjustmentRequired={Boolean(priceAdjustment?.required)}
                />

                <ChecklistPanel
                    step={activeStep}
                    state={stateOf(activeTab)}
                    locked={lockedOf(activeTab)}
                    prerequisite={prerequisiteFor(activeTab)}
                    config={activeBinding.config}
                    section={activeBinding.section}
                    readOnly={terminal || !activeBinding.canEdit}
                    readOnlyNotice={
                        activeTab === 'pre_handover' && preHandoverSection?.is_submitted
                            ? null
                            : isGmPostReviewer
                                ? 'Mode persetujuan Deputy GM — tinjau hasil & pengesahan tiap departemen, lalu klik Approve Checklist Fitout pada blok Mengetahui.'
                                : (terminal || !activeBinding.canEdit ? activeStep.readOnlyNotice : null)
                    }
                    editable={activeBinding.editable}
                    deptRows={deptProgress(activeBinding.config, activeBinding.section?.data)}
                    editableDepartments={editableDepartments}
                    loo={loo}
                    submitting={submitting}
                    onSubmit={(args, submit) => submitSection(args, submit, activeStep.sectionKey)}
                    onSignoff={(payload) => signoffSection(activeStep.sectionKey, payload)}
                    defaultTenantName={defaultTenantName}
                    canGmAcknowledge={activeTab === 'post' && canGmAcknowledge && !terminal}
                    gmBlockedByPriceAdjustment={gmBlockedByPriceAdjustment}
                    onGmAcknowledge={acknowledgeGm}
                    priceAdjustment={priceAdjustment}
                    preHandoverDefaults={preHandoverDefaults}
                    preHandoverContext={preHandoverContext}
                    headerBadges={activeTab === 'post' && gmApprovedPost ? <Badge color="green" size="sm">Disetujui Deputy GM</Badge> : null}
                    topSlot={activeTab === 'post' ? <>{psmSoftBanner}{postDocCard}</> : null}
                    footer={null}
                    jumpToDept={jumpToDept}
                    deptLabel={deptLabel}
                />

                <SectionHistory history={loo.history ?? []} sectionKey={activeStep.sectionKey} />
            </div>

            <FilePreviewModal
                open={postPdfPreview}
                onClose={() => setPostPdfPreview(false)}
                label="Checklist Toko Setelah Selesai Fit Out (PDF)"
                subtitle={`${loo.loo_number || 'LOO'} · ${postDocReadiness?.photo_count ?? 0} foto dokumentasi`}
                url={postPdfUrl}
                downloadUrl={`${postPdfUrl}?download=1`}
                type="pdf"
            />
        </>
    );
}

// Riwayat simpanan satu langkah: tiap draft maupun submit tercatat di
// loo_histories (action section_filled, metadata.section_key + is_submit).
// Yang tercatat adalah kejadiannya, bukan isi perubahan per field.
const HISTORY_ACTIONS = ['section_filled', 'fitout_signed_off', 'fitout_signoff_revoked'];

function SectionHistory({ history = [], sectionKey }) {
    const [open, setOpen] = useState(false);
    const rows = history
        .filter((h) => HISTORY_ACTIONS.includes(h.action) && h.metadata?.section_key === sectionKey)
        .sort((a, b) => (a.created_at < b.created_at ? 1 : -1));
    const visible = open ? rows : rows.slice(0, 5);

    return (
        <div className="mt-4 bg-white rounded-lg border border-slate-200 p-5">
            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-3">
                Riwayat ({rows.length})
            </p>
            {rows.length === 0 ? (
                <p className="text-xs text-slate-500">Belum ada riwayat.</p>
            ) : (
                <>
                    <ul className="space-y-2.5">
                        {visible.map((h) => <SectionHistoryRow key={h.id} item={h} />)}
                    </ul>
                    {rows.length > 5 && (
                        <button
                            type="button"
                            onClick={() => setOpen((v) => !v)}
                            aria-expanded={open}
                            className="mt-3 flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                        >
                            <IconChevronDown className={`w-3.5 h-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
                            {open ? 'Tutup' : `Lihat semua (${rows.length})`}
                        </button>
                    )}
                </>
            )}
        </div>
    );
}

function SectionHistoryRow({ item: h }) {
    const isSignedOff = h.action === 'fitout_signed_off';
    const isRevoked = h.action === 'fitout_signoff_revoked';
    const submitted = h.action === 'section_filled' && h.metadata?.is_submit === true;
    const deptName = h.metadata?.department_label || h.metadata?.department || '';
    const code = h.metadata?.verification_code || null;

    const title = isSignedOff
        ? `Disahkan digital · ${deptName}`
        : isRevoked
            ? `Pengesahan dibatalkan · ${deptName}`
            : (submitted ? 'Disubmit' : 'Draft disimpan');

    const dotColor = isSignedOff || submitted
        ? 'bg-emerald-600'
        : isRevoked
            ? 'bg-amber-500'
            : 'bg-slate-400';

    return (
        <li className="flex items-start gap-2.5 text-xs">
            <div className={`w-2 h-2 rounded-full mt-1 shrink-0 ${dotColor}`} aria-hidden="true" />
            <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-slate-900 font-medium">{title}</p>
                    {code && (
                        <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-emerald-800 tabular-nums">
                            {code}
                        </span>
                    )}
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                    {formatDateTimeShortID(h.created_at)}{h.user?.name ? ` · ${h.user.name}` : ''}
                </p>
            </div>
        </li>
    );
}
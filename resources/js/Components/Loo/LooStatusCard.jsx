import { Link } from '@inertiajs/react';
import Badge from '@/Components/Badge';
import { IconLock } from '@/Components/Icons';
import { formatDateTimeShortID } from '@/utils/format';
import { LOO_STATUS_COLORS } from '@/Constants/looMeta';

const at = (value) => (value ? formatDateTimeShortID(value) : null);

/** Tahap selesai = section terakhir yang disubmit. null bila ada yang belum. */
const phaseCompletedAt = (phase) => {
    if (phase.completed_at) return phase.completed_at;
    const sections = phase.sections ?? [];
    if (sections.length === 0) return null;
    const stamps = sections.map((s) => s.submitted_at).filter(Boolean);
    if (stamps.length !== sections.length) return null;
    return stamps.reduce((latest, s) => (s > latest ? s : latest), stamps[0]);
};

const STATUS_LABELS = {
    draft: 'Draft',
    pengisian_divisi: 'Pengisian Divisi',
    pengukuran_ulang: 'Pengukuran Ulang',
    penyesuaian_harga: 'Penyesuaian Harga',
    sebelum_fitout: 'Sebelum Fitout',
    setelah_fitout: 'Setelah Fitout',
    completed: 'Completed',
    cancelled: 'Cancelled',
};

const PHASE_STATE = {
    done: { color: 'green', label: 'Selesai' },
    active: { color: 'blue', label: 'Sedang diisi' },
    locked: { color: 'gray', label: 'Terkunci' },
};

const DEFAULT_SECTION_BADGE = {
    none: { color: 'gray', label: 'Belum diisi' },
    draft: { color: 'yellow', label: 'Draft' },
    submitted: { color: 'green', label: 'Disubmit' },
};

/** Node stepper: check hijau (selesai), dot biru (aktif), circle kosong (terkunci). */
function StepNode({ state }) {
    if (state === 'done') {
        return (
            <span className="flex items-center justify-center w-5 h-5 rounded-full bg-emerald-100 text-emerald-600">
                <svg className="w-3 h-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={3} aria-hidden="true">
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                </svg>
            </span>
        );
    }

    if (state === 'active') {
        return (
            <span className="flex items-center justify-center w-5 h-5 rounded-full bg-blue-100">
                <span className="w-2 h-2 rounded-full bg-blue-600" />
            </span>
        );
    }

    return (
        <span className="flex h-5 w-5 items-center justify-center rounded-full border border-slate-300 bg-slate-100 text-slate-400" aria-label="Tahap terkunci">
            <IconLock className="h-3 w-3" aria-hidden="true" />
        </span>
    );
}

function SectionRow({ section, badge }) {
    const pct = section.total > 0 ? Math.round((section.filled / section.total) * 100) : 0;

    return (
        <li className="text-xs">
            <div className="flex items-center justify-between gap-2">
                <span className="font-medium text-gray-800 truncate">{section.label}</span>
                <Badge color={badge.color} size="sm">{badge.label}</Badge>
            </div>
            <div className="mt-1 flex items-center gap-2">
                <div className="flex-1 h-1.5 rounded-full bg-gray-100 overflow-hidden" aria-hidden="true">
                    <div
                        className={`h-full rounded-full ${section.state === 'submitted' ? 'bg-emerald-500' : 'bg-blue-500'}`}
                        style={{ width: `${pct}%` }}
                    />
                </div>
                <span className="text-[10px] text-gray-500 shrink-0">{section.filled}/{section.total} field</span>
            </div>
            {section.state !== 'none' && section.filled_at && (
                <p className="text-[10px] text-slate-500 mt-0.5">
                    Diubah {at(section.filled_at)}
                    {section.submitted_at && section.submitted_at.slice(0, 10) !== section.filled_at.slice(0, 10) && (
                        <> · disubmit {at(section.submitted_at)}</>
                    )}
                </p>
            )}
        </li>
    );
}

export default function LooStatusCard({ progress, loo = null, sectionBadge = DEFAULT_SECTION_BADGE, onJumpTab = null, showAccountingAction = true }) {
    if (!progress) return null;

    const total = progress.phases.length;
    const activeIndex = progress.phases.findIndex((p) => p.state === 'active');
    const stepNumber = activeIndex >= 0 ? activeIndex + 1 : total;
    const statusLabel = STATUS_LABELS[progress.status] ?? progress.status;
    const statusColor = LOO_STATUS_COLORS[progress.status] ?? 'gray';
    const nextAction = (progress.summary ?? '').replace(/^Menunggu:\s*/, '');

    return (
        <div className="bg-white rounded-lg border border-slate-200 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Status LOO</p>
                <span className="text-xs text-slate-500">
                    {progress.created_at ? `Diunggah ${at(progress.created_at)}` : `diunggah ${progress.days_since_upload} hari lalu`}
                </span>
            </div>

            {progress.status === 'completed' ? (
                <div className="mt-3 flex items-start gap-3 rounded-xl bg-emerald-50 border border-emerald-200 p-3">
                    <svg className="w-5 h-5 text-emerald-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-emerald-900">LOO selesai</p>
                        {progress.completed_at && (
                            <p className="text-xs text-emerald-800 mt-0.5">Selesai {at(progress.completed_at)}</p>
                        )}
                        <p className="text-xs text-emerald-800 mt-0.5">{progress.summary}</p>
                        <ul className="mt-2 space-y-0.5">
                            {progress.phases.map((phase) => (
                                <li key={phase.key} className="text-[11px] text-emerald-800">
                                    {phase.label}{phaseCompletedAt(phase) ? ` · ${at(phaseCompletedAt(phase))}` : ''}
                                </li>
                            ))}
                        </ul>
                    </div>
                </div>
            ) : progress.status === 'cancelled' ? (
                <div className="mt-3 flex items-start gap-3 rounded-xl bg-red-50 border border-red-200 p-3">
                    <svg className="w-5 h-5 text-red-600 shrink-0" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="M10 14l2-2m0 0l2-2m-2 2l-2-2m2 2l2 2m7-2a9 9 0 11-18 0 9 9 0 0118 0z" />
                    </svg>
                    <div className="min-w-0">
                        <p className="text-sm font-semibold text-red-900">LOO dibatalkan</p>
                        {progress.cancelled_at && (
                            <p className="text-xs text-red-800 mt-0.5">Dibatalkan {at(progress.cancelled_at)}</p>
                        )}
                        <p className="text-xs text-red-800 mt-0.5">{progress.summary}</p>
                        {loo?.cancel_reason && (
                            <p className="text-xs text-red-700 mt-1">Alasan: {loo.cancel_reason}</p>
                        )}
                    </div>
                </div>
            ) : (
                <>
                    <div className="mt-3 rounded-lg border border-[#D9E1EC] bg-slate-50 p-3">
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Posisi saat ini</p>
                            <Badge color={statusColor} size="sm">{statusLabel}</Badge>
                        </div>
                        <p className="mt-1 text-sm font-semibold text-[#0F1E36]">
                            Tahap {stepNumber} dari {total}
                            {progress.phases[activeIndex]?.label ? ` · ${progress.phases[activeIndex].label}` : ''}
                        </p>
                        <p className="mt-2 border-t border-slate-200 pt-2 text-xs leading-relaxed text-slate-700">
                            <span className="font-semibold text-slate-900">Langkah berikutnya: </span>{nextAction}
                        </p>
                        {progress.status === 'pengukuran_ulang' && loo?.id && (
                            <Link
                                href={`/loos/${loo.id}/fitout?step=pre_handover`}
                                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-[#0F1E36] hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F1E36] rounded"
                            >
                                Buka Pengukuran Ulang →
                            </Link>
                        )}
                        {onJumpTab && progress.status === 'penyesuaian_harga' && showAccountingAction && (
                            <button
                                type="button"
                                onClick={() => onJumpTab('biaya_termin')}
                                className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-amber-800 hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded"
                            >
                                Buka Tab Accounting →
                            </button>
                        )}
                    </div>

                    <ol className="mt-4" aria-label="Urutan tahap LOO">
                        {progress.phases.map((phase, i) => {
                            const meta = PHASE_STATE[phase.state] ?? PHASE_STATE.locked;
                            const isActive = phase.state === 'active';
                            const isLast = i === total - 1;

                            return (
                                <li
                                    key={phase.key}
                                    className={`relative flex gap-3 ${phase.state === 'locked' ? 'opacity-60' : ''}`}
                                    aria-current={isActive ? 'step' : undefined}
                                >
                                    {!isLast && (
                                        <span
                                            className={`absolute left-2.5 top-6 bottom-0 w-px ${phase.state === 'done' ? 'bg-emerald-200' : 'bg-gray-200'}`}
                                            aria-hidden="true"
                                        />
                                    )}
                                    <span className="relative z-10 shrink-0 mt-0.5">
                                        <StepNode state={phase.state} />
                                    </span>
                                    <div className="min-w-0 flex-1 pb-4">
                                        <div className="flex items-center gap-2">
                                            <span className={`text-sm ${isActive ? 'font-semibold text-slate-900' : phase.state === 'done' ? 'font-medium text-slate-700' : 'text-slate-500'}`}>
                                                {phase.label}
                                            </span>
                                            {phase.state === 'locked' ? (
                                                <span className="inline-flex items-center" aria-label="Tahap terkunci">
                                                    <IconLock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                                                </span>
                                            ) : !isActive && phase.state !== 'done' ? <Badge color={meta.color} size="sm">{meta.label}</Badge> : null}
                                        </div>

                                        {phase.state === 'done' && phaseCompletedAt(phase) && (
                                            <p className="mt-0.5 text-[11px] text-slate-500">Selesai {at(phaseCompletedAt(phase))}</p>
                                        )}

                                        {isActive && (
                                            <ul className="mt-2 space-y-2">
                                                {phase.sections.map((s) => (
                                                    <SectionRow
                                                        key={s.key}
                                                        section={s}
                                                        badge={sectionBadge[s.state] ?? sectionBadge.none}
                                                    />
                                                ))}
                                            </ul>
                                        )}

                                    </div>
                                </li>
                            );
                        })}
                    </ol>

                </>
            )}
        </div>
    );
}

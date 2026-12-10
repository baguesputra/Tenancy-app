import { Head, Link } from '@inertiajs/react';
import Badge from '@/Components/Badge';
import Button from '@/Components/Form/Button';
import { IconArrowRight, IconChevronLeft } from '@/Components/Icons';
import LooPsmPanel from '@/Components/Loo/LooPsmPanel';
import { PSM_STATUS_COLORS, PSM_STATUS_LABELS } from '@/Constants/psmMeta';
import { formatDateID, formatDateTimeShortID } from '@/utils/format';

const HISTORY_LABELS = {
    psm_created: 'PSM dibuat',
    psm_updated: 'PSM diperbarui',
    psm_signed: 'PSM ditandatangani',
    psm_deleted: 'PSM dihapus',
    psm_addendum_created: 'Adendum ditambahkan',
    psm_addendum_updated: 'Adendum diperbarui',
    psm_addendum_signed: 'Adendum ditandatangani',
    psm_addendum_extended: 'Masa sewa diperbarui dari Adendum',
    psm_addendum_profile_applied: 'Profil tenant diperbarui dari Adendum',
    psm_addendum_terminated: 'PSM diakhiri melalui Adendum',
    psm_addendum_deleted: 'Adendum dihapus',
};

export default function Show({
    contract,
    history = [],
    meta = null,
    permissions = {},
}) {
    const tenantName = contract?.tenant?.name
        ?? contract?.loo?.tenant_name
        ?? contract?.second_party_entity
        ?? '—';

    return (
        <>
            <Head title={contract?.psm_number ? `PSM ${contract.psm_number}` : 'Detail PSM'} />
            <div className="px-4 sm:px-8 py-4 sm:py-6 flex-1 max-w-6xl w-full mx-auto space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0">
                        <Link href="/psm-contracts" className="inline-flex items-center gap-1 text-xs font-medium text-slate-500 hover:text-[#1B365D] mb-1">
                            <IconChevronLeft className="w-3.5 h-3.5" />
                            Kembali ke Daftar PSM
                        </Link>
                        <div className="flex items-center gap-2 flex-wrap">
                            <h1 className="text-lg sm:text-xl font-semibold tracking-tight text-slate-900 tabular-nums">
                                {contract?.psm_number || contract?.title || 'Detail PSM'}
                            </h1>
                            <Badge color={PSM_STATUS_COLORS[contract?.status] ?? 'gray'} size="sm" dot>
                                {contract?.status_label ?? PSM_STATUS_LABELS[contract?.status] ?? contract?.status}
                            </Badge>
                        </div>
                        <p className="text-xs sm:text-sm text-slate-500 mt-1">
                            {tenantName} · {contract?.branch?.name ?? '—'}
                            {contract?.loo?.loo_number ? ` · LOO ${contract.loo.loo_number}` : ''}
                        </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 flex-wrap">
                        {contract?.tenant_id && (
                            <Link href={`/tenant-profiles/${contract.tenant_id}/detail`}>
                                <Button variant="secondary" size="sm">
                                    Buka Profil Tenant
                                    <IconArrowRight className="w-3.5 h-3.5 ml-1" />
                                </Button>
                            </Link>
                        )}
                        {contract?.loo_id && (
                            <Link href={`/loos/${contract.loo_id}?tab=legalitas`}>
                                <Button variant="secondary" size="sm">
                                    Buka Tab Legal LOO
                                    <IconArrowRight className="w-3.5 h-3.5 ml-1" />
                                </Button>
                            </Link>
                        )}
                    </div>
                </div>

                {/* KPI Strip */}
                <dl className="grid grid-cols-2 lg:grid-cols-4 gap-px surface-strip rounded-lg overflow-hidden">
                    <div className="bg-white px-4 py-3">
                        <dt className="text-xs font-medium text-slate-500">Nomor PSM</dt>
                        <dd className="mt-1 text-sm font-mono font-semibold text-slate-900 truncate">{contract?.psm_number || '—'}</dd>
                    </div>
                    <div className="bg-white px-4 py-3">
                        <dt className="text-xs font-medium text-slate-500">Tgl TTD Final</dt>
                        <dd className="mt-1 text-sm font-semibold text-slate-900">
                            {contract?.signed_date ? formatDateID(contract.signed_date) : 'Belum TTD'}
                        </dd>
                    </div>
                    <div className="bg-white px-4 py-3">
                        <dt className="text-xs font-medium text-slate-500">Adendum Tercatat</dt>
                        <dd className="mt-1 text-xl font-mono font-semibold text-slate-900 tabular-nums">
                            {contract?.addendum_count ?? 0}
                            <span className="ml-1.5 text-xs font-sans font-normal text-slate-500">
                                ({contract?.signed_addendum_count ?? 0} TTD)
                            </span>
                        </dd>
                    </div>
                    <div className="bg-white px-4 py-3">
                        <dt className="text-xs font-medium text-slate-500">Lokasi Arsip Fisik</dt>
                        <dd className="mt-1 text-sm font-semibold text-slate-900 truncate">{contract?.archive_location || '—'}</dd>
                    </div>
                </dl>

                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_19rem] items-start">
                    <div className="rounded-lg surface-card p-5">
                        <LooPsmPanel
                            psm={contract}
                            permissions={permissions}
                            meta={meta}
                            locked={contract?.loo?.status === 'cancelled'}
                            showDetailLink={false}
                            withTopDivider={false}
                        />
                    </div>

                    <aside className="space-y-4">
                        <div className="rounded-lg surface-card p-5 space-y-3">
                            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">Referensi Kontrak</p>
                            <dl className="space-y-2.5 text-xs">
                                <div>
                                    <dt className="text-slate-500">Tenant / Brand</dt>
                                    <dd className="font-medium text-slate-900 mt-0.5">
                                        {contract?.tenant_id ? (
                                            <Link href={`/tenant-profiles/${contract.tenant_id}/detail`} className="font-semibold text-[#1B365D] hover:underline">
                                                {tenantName}
                                            </Link>
                                        ) : tenantName}
                                    </dd>
                                </div>
                                <div>
                                    <dt className="text-slate-500">Cabang</dt>
                                    <dd className="font-medium text-slate-900 mt-0.5">{contract?.branch?.name ?? '—'}</dd>
                                </div>
                                {contract?.loo && (
                                    <div>
                                        <dt className="text-slate-500">Sumber LOO</dt>
                                        <dd className="mt-0.5">
                                            <Link href={`/loos/${contract.loo.id}?tab=legalitas`} className="font-semibold text-[#1B365D] hover:underline">
                                                {contract.loo.loo_number}
                                            </Link>
                                        </dd>
                                    </div>
                                )}
                                <div>
                                    <dt className="text-slate-500">Dibuat oleh</dt>
                                    <dd className="font-medium text-slate-900 mt-0.5">{contract?.created_by_name ?? '—'}</dd>
                                </div>
                                {contract?.signed_recorded_by_name && (
                                    <div>
                                        <dt className="text-slate-500">TTD Dicatat oleh</dt>
                                        <dd className="font-medium text-slate-900 mt-0.5">{contract.signed_recorded_by_name}</dd>
                                    </div>
                                )}
                            </dl>
                        </div>

                        <div className="rounded-lg surface-card p-5">
                            <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide mb-3">
                                Riwayat PSM ({history.length})
                            </p>
                            {history.length === 0 ? (
                                <p className="text-xs text-slate-500">Belum ada riwayat aktivitas PSM.</p>
                            ) : (
                                <ol className="space-y-3">
                                    {history.map((h) => (
                                        <li key={h.id} className="flex items-start gap-2.5 text-xs">
                                            <div className="w-2 h-2 rounded-full bg-[#1B365D] mt-1 shrink-0" aria-hidden="true" />
                                            <div className="min-w-0 flex-1">
                                                <p className="text-slate-900 font-medium">
                                                    {HISTORY_LABELS[h.action] ?? h.action}
                                                    {h.metadata?.sequence_roman ? (
                                                        <span className="ml-1.5 text-[11px] font-semibold text-[#1B365D]">
                                                            (Adendum {h.metadata.sequence_roman})
                                                        </span>
                                                    ) : null}
                                                </p>
                                                {h.to_status && <p className="text-[11px] text-slate-500">{h.from_status ? `${h.from_status} → ` : ''}{h.to_status}</p>}
                                                <p className="text-[11px] text-slate-500 mt-0.5">
                                                    {h.created_at ? formatDateTimeShortID(h.created_at) : '—'}
                                                    {h.user_name ? ` · ${h.user_name}` : ''}
                                                </p>
                                            </div>
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </div>
                    </aside>
                </div>
            </div>
        </>
    );
}

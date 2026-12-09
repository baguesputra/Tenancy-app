import { Link } from '@inertiajs/react';
import Badge from '@/Components/Badge';
import { formatDateID } from '@/utils/format';
import { HorizontalBarList, KpiStrip, SectionCard, formatNumber, formatPct } from './ReportPrimitives';

export default function LegalComplianceReportTab({ data = {} }) {
    const kpi = data.kpi ?? {};
    const statusBreakdown = data.status_breakdown ?? [];
    const addendumByType = data.addendum_by_type ?? [];
    const missingPsm = data.tenants_without_signed_psm ?? [];
    const psmGaps = data.psm_gaps ?? [];
    const legalCompleteness = data.legal_doc_completeness ?? [];
    const incompleteTenants = data.incomplete_tenants ?? [];
    const canViewFullLegal = Boolean(data.can_view_full_legal_docs);

    const kpis = [
        {
            label: 'Total PSM Induk',
            value: formatNumber(kpi.total_psm),
            hint: `${kpi.signed_psm ?? 0} ditandatangani · ${kpi.in_progress_psm ?? 0} proses`,
            tone: 'primary',
        },
        {
            label: 'Tenant Aktif Belum PSM Signed',
            value: formatNumber(kpi.active_tenants_without_signed_psm),
            hint: `Dari ${kpi.active_tenants_total ?? 0} tenant berunit aktif`,
            tone: (kpi.active_tenants_without_signed_psm ?? 0) > 0 ? 'danger' : 'success',
        },
        {
            label: 'Gap Arsip & Scan Final',
            value: formatNumber(kpi.signed_without_file),
            hint: `${kpi.signed_without_file ?? 0} tanpa scan TTD · ${kpi.signed_without_archive ?? 0} tanpa lokasi arsip`,
            tone: (kpi.signed_without_file ?? 0) > 0 ? 'warning' : 'default',
        },
        {
            label: 'Total Adendum PSM',
            value: formatNumber(kpi.total_addendums),
            hint: canViewFullLegal && kpi.legal_docs_avg_completeness_pct !== null
                ? `${kpi.signed_addendums ?? 0} signed · Legalitas ${formatPct(kpi.legal_docs_avg_completeness_pct)}`
                : `${kpi.signed_addendums ?? 0} sudah ditandatangani`,
        },
    ];

    return (
        <div className="space-y-5">
            <KpiStrip items={kpis} />

            {/* Status PSM & Adendum per Kategori */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <SectionCard title="Portofolio Status PSM Induk" description="Distribusi siklus hidup seluruh dokumen PSM.">
                    <HorizontalBarList
                        rows={statusBreakdown.filter((s) => s.count > 0 || ['draft', 'review', 'ready_to_sign', 'signed'].includes(s.status)).map((s) => ({
                            key: s.status,
                            label: s.label,
                            barValue: s.count,
                            barTone: s.status === 'signed' ? 'bg-emerald-600' : s.status === 'terminated' || s.status === 'cancelled' ? 'bg-[#D64545]' : 'bg-[#1B365D]',
                            displayValue: `${s.count} PSM`,
                        }))}
                    />
                </SectionCard>

                <SectionCard title="Rekap Adendum per Jenis Perubahan" description="Kategori perubahan yang paling sering memicu adendum pasca-TTD.">
                    <HorizontalBarList
                        barTone="bg-teal-600"
                        rows={addendumByType.map((a) => ({
                            key: a.change_type,
                            label: a.label,
                            barValue: a.total,
                            displayValue: `${a.total} adendum`,
                            subLabel: `${a.signed} ditandatangani · ${a.in_progress} dalam proses`,
                        }))}
                    />
                </SectionCard>
            </div>

            {/* Tenant Aktif Tanpa PSM Signed (Risiko Hukum Tertinggi) */}
            <SectionCard
                title="Tenant Aktif Tanpa PSM Ditandatangani (Risiko Hukum)"
                description="Tenant dengan unit aktif berjalan namun belum memiliki kontrak PSM berstatus Ditandatangani."
                badge={<Badge color={missingPsm.length > 0 ? 'red' : 'green'} size="sm">{missingPsm.length} tenant</Badge>}
                bodyClassName="p-0"
            >
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="border-b-[1.5px] border-[#D4D4D8] bg-white text-[11px] font-semibold uppercase tracking-[0.03em] text-slate-500">
                            <tr>
                                <th className="px-4 py-2.5">Tenant</th>
                                <th className="px-4 py-2.5">Unit</th>
                                <th className="px-4 py-2.5">Asal</th>
                                <th className="px-4 py-2.5">Status PSM Terakhir</th>
                                <th className="px-4 py-2.5 text-right">Masa Sewa Berakhir</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ECECEF]">
                            {missingPsm.map((t) => (
                                <tr key={t.tenant_id} className="hover:bg-zinc-50/70">
                                    <td className="px-4 py-2.5">
                                        <Link href={`/tenant-profiles/${t.tenant_id}/detail`} className="font-semibold text-slate-900 hover:text-[#1B365D] hover:underline">
                                            {t.tenant_name}
                                        </Link>
                                        <span className="ml-2 text-[11px] text-slate-500">{t.branch_name}</span>
                                    </td>
                                    <td className="px-4 py-2.5 font-mono font-semibold text-slate-800">{t.unit_code}</td>
                                    <td className="px-4 py-2.5">
                                        <Badge color={t.source === 'LOO' ? 'blue' : 'gray'} size="sm">{t.source}</Badge>
                                    </td>
                                    <td className="px-4 py-2.5">
                                        <Badge color="yellow" size="sm">{t.latest_psm_status}</Badge>
                                        {t.latest_psm_number && <span className="ml-1.5 font-mono text-[11px] text-slate-500">{t.latest_psm_number}</span>}
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-mono text-slate-600">{t.end_date ? formatDateID(t.end_date) : '—'}</td>
                                </tr>
                            ))}
                            {missingPsm.length === 0 && (
                                <tr>
                                    <td colSpan={5} className="px-4 py-6 text-center text-slate-500">Seluruh tenant aktif sudah memiliki PSM bertanda tangan.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </SectionCard>

            {/* Gap Scan & Kelengkapan 7 Berkas Legalitas */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <SectionCard
                    title="PSM Signed Belum Lengkap Scan / Lokasi Arsip"
                    badge={<Badge color={psmGaps.length > 0 ? 'yellow' : 'green'} size="sm">{psmGaps.length} kontrak</Badge>}
                    bodyClassName="p-0"
                >
                    <div className="max-h-72 overflow-y-auto divide-y divide-[#ECECEF]">
                        {psmGaps.map((g) => (
                            <div key={g.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                                <div className="min-w-0">
                                    <Link href={`/psm-contracts/${g.id}`} className="font-mono font-semibold text-[#1B365D] hover:underline">
                                        {g.psm_number}
                                    </Link>
                                    <p className="truncate text-slate-600">{g.tenant_name} · {g.branch_name}</p>
                                </div>
                                <div className="flex shrink-0 gap-1.5">
                                    {g.missing_signed_file && <Badge color="red" size="sm">Scan Kosong</Badge>}
                                    {g.missing_archive_location && <Badge color="yellow" size="sm">Arsip Kosong</Badge>}
                                </div>
                            </div>
                        ))}
                        {psmGaps.length === 0 && (
                            <p className="px-4 py-6 text-center text-xs text-slate-500">Semua PSM signed sudah lengkap scan &amp; lokasi arsip fisiknya.</p>
                        )}
                    </div>
                </SectionCard>

                {canViewFullLegal && (
                    <SectionCard title="Kelengkapan 7 Berkas Legalitas Tenant Aktif" description="Persentase kelengkapan NPWP, NIB, Akta, Kuasa, dan KTP.">
                        <div className="space-y-4">
                            <HorizontalBarList
                                barTone="bg-emerald-600"
                                rows={legalCompleteness.map((d) => ({
                                    key: d.key,
                                    label: d.label,
                                    pct: d.completeness_pct,
                                    isPct: true,
                                    displayValue: `${d.filled_count}/${d.total_tenants} (${formatPct(d.completeness_pct)})`,
                                }))}
                            />
                            {incompleteTenants.length > 0 && (
                                <div className="border-t border-[#ECECEF] pt-3">
                                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-slate-500">
                                        Tenant dengan Berkas Belum Lengkap ({incompleteTenants.length})
                                    </p>
                                    <div className="max-h-40 space-y-1.5 overflow-y-auto">
                                        {incompleteTenants.slice(0, 15).map((t) => (
                                            <div key={t.tenant_id} className="flex items-start justify-between gap-2 text-xs">
                                                <Link href={`/tenant-profiles/${t.tenant_id}/detail`} className="font-medium text-slate-900 hover:text-[#1B365D] hover:underline truncate">
                                                    {t.tenant_name}
                                                </Link>
                                                <span className="shrink-0 font-mono text-[11px] text-amber-700">
                                                    {t.filled_count}/{t.total_count} berkas
                                                </span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    </SectionCard>
                )}
            </div>
        </div>
    );
}

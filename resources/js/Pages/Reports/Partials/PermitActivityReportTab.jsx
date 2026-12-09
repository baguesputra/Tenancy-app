import { Link } from '@inertiajs/react';
import Badge from '@/Components/Badge';
import { formatDateID } from '@/utils/format';
import { HorizontalBarList, KpiStrip, SectionCard, formatNumber, formatPct } from './ReportPrimitives';

export default function PermitActivityReportTab({ data = {} }) {
    const kpi = data.kpi ?? {};
    const byCategory = data.by_category ?? [];
    const byStatus = data.by_status ?? [];
    const approvalSla = data.approval_sla ?? [];
    const topContractors = data.top_contractors ?? [];
    const secAudit = data.security_audit ?? {};
    const auditRows = data.audit_rows ?? [];

    const kpis = [
        {
            label: 'Total Surat Izin (SIK)',
            value: formatNumber(kpi.total_permits),
            hint: `${kpi.completed_count ?? 0} selesai · ${kpi.pending_count ?? 0} antre · ${formatPct(kpi.public_qr_pct)} QR Publik`,
            tone: 'primary',
        },
        {
            label: 'Rata-rata SLA Approval',
            value: `${formatNumber(kpi.avg_approval_hours, 1)} jam`,
            hint: 'Rata-rata jeda persetujuan per tahap divisi',
        },
        {
            label: 'Kedaluwarsa & Perpanjangan',
            value: formatNumber((kpi.expired_count ?? 0) + (kpi.extended_count ?? 0)),
            hint: `${kpi.expired_count ?? 0} expired · ${kpi.extended_count ?? 0} perpanjangan · ${kpi.rejected_count ?? 0} ditolak`,
            tone: (kpi.expired_count ?? 0) > 0 ? 'warning' : 'default',
        },
        {
            label: 'Bermasalah & Mismatch',
            value: formatNumber((kpi.flagged_count ?? 0) + (kpi.mismatch_count ?? 0)),
            hint: `${kpi.flagged_count ?? 0} izin flagged · ${kpi.mismatch_count ?? 0} catatan mismatch`,
            tone: (kpi.flagged_count ?? 0) + (kpi.mismatch_count ?? 0) > 0 ? 'danger' : 'success',
        },
    ];

    return (
        <div className="space-y-5">
            <KpiStrip items={kpis} />

            {/* Volume Aktivitas & SLA Approval per Tahap */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <SectionCard title="Volume Izin per Kategori Aktivitas" description="Distribusi jenis pekerjaan & aktivitas gedung pada periode ini.">
                    <HorizontalBarList
                        rows={byCategory.map((c) => ({
                            key: c.key,
                            label: c.label,
                            pct: c.share_pct,
                            isPct: true,
                            displayValue: `${c.count} (${formatPct(c.share_pct)})`,
                        }))}
                    />
                    {byStatus.length > 0 && (
                        <div className="mt-4 flex flex-wrap gap-1.5 border-t border-[#ECECEF] pt-3">
                            {byStatus.map((s) => (
                                <span key={s.key} className="inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] text-slate-600">
                                    <span>{s.label}:</span>
                                    <strong className="font-mono text-slate-900">{s.count}</strong>
                                </span>
                            ))}
                        </div>
                    )}
                </SectionCard>

                <SectionCard title="SLA Kecepatan Persetujuan per Tahap / Divisi" description="Rata-rata dan maksimum jam persetujuan; diurutkan dari yang paling lambat.">
                    <HorizontalBarList
                        barTone="bg-amber-500"
                        rows={approvalSla.map((s) => ({
                            key: s.step_key,
                            label: s.label,
                            barValue: s.avg_hours,
                            displayValue: `${formatNumber(s.avg_hours, 1)} jam (max ${formatNumber(s.max_hours, 1)}j)`,
                            subLabel: `${s.approved_count} disetujui · ${s.pending_count} masih antre`,
                        }))}
                    />
                </SectionCard>
            </div>

            {/* Audit Security & Top Kontraktor Eksternal */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-5">
                    <SectionCard title="Verifikasi Lapangan Security & Kontraktor Eksternal" bodyClassName="p-0">
                        <div className="grid grid-cols-2 gap-px border-b border-[#ECECEF] bg-[#ECECEF]">
                            <div className="bg-white p-3.5">
                                <p className="text-[10.5px] font-medium uppercase text-slate-500">Pekerja Hadir / Terdaftar</p>
                                <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                                    {secAudit.present_workers ?? 0} / {secAudit.total_workers ?? 0}
                                </p>
                                <p className="text-[11px] text-rose-600">{secAudit.worker_mismatches ?? 0} mismatch pekerja</p>
                            </div>
                            <div className="bg-white p-3.5">
                                <p className="text-[10.5px] font-medium uppercase text-slate-500">Barang Terverifikasi</p>
                                <p className="mt-1 font-mono text-base font-bold text-slate-900 tabular-nums">
                                    {secAudit.verified_goods ?? 0} / {secAudit.total_goods ?? 0}
                                </p>
                                <p className="text-[11px] text-rose-600">{secAudit.goods_mismatches ?? 0} mismatch barang</p>
                            </div>
                        </div>

                        <div className="p-4">
                            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-slate-500">
                                Top Kontraktor Eksternal Aktif
                            </p>
                            {topContractors.length === 0 ? (
                                <p className="py-3 text-center text-xs text-slate-500">Tidak ada izin kontraktor eksternal pada periode ini.</p>
                            ) : (
                                <div className="divide-y divide-[#ECECEF]">
                                    {topContractors.map((c) => (
                                        <div key={c.company} className="flex items-center justify-between gap-2 py-2 text-xs">
                                            <span className="min-w-0 truncate font-medium text-slate-800">{c.company}</span>
                                            <div className="flex shrink-0 items-center gap-2 font-mono tabular-nums">
                                                <span className="font-semibold text-slate-900">{c.total_permits}x</span>
                                                {(c.flagged_count > 0 || c.mismatch_count > 0) && (
                                                    <Badge color="red" size="sm">{c.flagged_count + c.mismatch_count} temuan</Badge>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </SectionCard>
                </div>

                <div className="lg:col-span-7">
                    <SectionCard
                        title="Daftar Izin Perlu Perhatian (Flagged / Expired / Perpanjangan / Mismatch)"
                        badge={<Badge color="gray" size="sm">{auditRows.length} izin</Badge>}
                        bodyClassName="p-0"
                    >
                        <div className="max-h-80 overflow-y-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="sticky top-0 border-b border-[#D4D4D8] bg-white text-[11px] font-semibold text-slate-500">
                                    <tr>
                                        <th className="px-4 py-2">No. Izin &amp; Tenant</th>
                                        <th className="px-4 py-2">Aktivitas</th>
                                        <th className="px-4 py-2">Status</th>
                                        <th className="px-4 py-2 text-right">Catatan Audit</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#ECECEF]">
                                    {auditRows.map((r) => (
                                        <tr key={r.id} className="hover:bg-zinc-50/70">
                                            <td className="px-4 py-2">
                                                <Link href={`/permit-requests/${r.id}`} className="font-mono font-semibold text-[#1B365D] hover:underline">
                                                    {r.permit_number}
                                                </Link>
                                                <p className="truncate text-[11px] text-slate-600">{r.store_name} · {formatDateID(r.request_date)}</p>
                                            </td>
                                            <td className="px-4 py-2 text-slate-700">{r.category_label}</td>
                                            <td className="px-4 py-2">
                                                <Badge color={r.status === 'expired' || r.is_flagged ? 'red' : 'yellow'} size="sm">{r.status_label}</Badge>
                                            </td>
                                            <td className="px-4 py-2 text-right">
                                                <div className="flex flex-wrap justify-end gap-1">
                                                    {r.is_flagged && <Badge color="red" size="sm">Flagged</Badge>}
                                                    {r.extension_number > 0 && <Badge color="blue" size="sm">Ext #{r.extension_number}</Badge>}
                                                    {r.mismatch_count > 0 && <Badge color="yellow" size="sm">{r.mismatch_count} Mismatch</Badge>}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                    {auditRows.length === 0 && (
                                        <tr>
                                            <td colSpan={4} className="px-4 py-6 text-center text-slate-500">Tidak ada izin bermasalah atau mismatch di periode ini.</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </SectionCard>
                </div>
            </div>
        </div>
    );
}

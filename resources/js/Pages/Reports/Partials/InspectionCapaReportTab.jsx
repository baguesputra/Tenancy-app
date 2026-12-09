import { Link } from '@inertiajs/react';
import Badge from '@/Components/Badge';
import { formatDateID } from '@/utils/format';
import {
    HorizontalBarList,
    KpiStrip,
    SectionCard,
    VerticalTrendChart,
    formatNumber,
    formatPct,
} from './ReportPrimitives';

const SEV_COLOR = { critical: 'red', major: 'yellow', minor: 'gray' };

export default function InspectionCapaReportTab({ data = {} }) {
    const kpi = data.kpi ?? {};
    const trend = data.monthly_trend ?? [];
    const bySection = data.by_section ?? [];
    const byProduct = data.by_product_category ?? [];
    const topViolations = data.top_violations ?? [];
    const repeatOffenders = data.repeat_offenders ?? [];
    const capaSummary = data.capa_summary ?? { by_status: {}, by_severity: {}, overdue_rows: [] };
    const teamActivity = data.team_activity ?? [];

    const kpis = [
        {
            label: 'Skor Kepatuhan Rata-rata',
            value: formatPct(kpi.avg_compliance_pct),
            hint: `${kpi.inspections_completed ?? 0} inspeksi di ${kpi.sessions_count ?? 0} sesi`,
            tone: (kpi.avg_compliance_pct ?? 0) >= 85 ? 'success' : (kpi.avg_compliance_pct ?? 0) >= 70 ? 'warning' : 'danger',
        },
        {
            label: 'Cakupan Sidak Tenant',
            value: formatPct(kpi.tenant_coverage_pct),
            hint: `${kpi.inspected_tenants_count ?? 0} dari ${kpi.active_tenants_count ?? 0} tenant aktif`,
            tone: 'primary',
        },
        {
            label: 'CAPA Terbuka & Overdue',
            value: formatNumber(kpi.open_capa),
            hint: `${kpi.overdue_capa ?? 0} melewati tenggat · ${kpi.critical_open_capa ?? 0} critical`,
            tone: (kpi.overdue_capa ?? 0) > 0 ? 'danger' : 'default',
        },
        {
            label: 'Disiplin QR & SLA CAPA',
            value: formatPct(kpi.qr_scan_pct),
            hint: `Via Scan QR · Avg tutup CAPA ${formatNumber(kpi.avg_capa_close_days, 1)} hari`,
        },
    ];

    return (
        <div className="space-y-5">
            <KpiStrip items={kpis} />

            {/* Tren 6 Bulan & Kepatuhan per Section */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <SectionCard title="Tren Kepatuhan 6 Bulan Terakhir" description="Persentase item positif & volume inspeksi bulanan.">
                    <VerticalTrendChart items={trend} valueKey="compliance_pct" labelKey="label" />
                </SectionCard>

                <SectionCard title="Skor Kepatuhan per Area Checklist & Produk" description="Area pemeriksaan dengan skor paling rendah berada di urutan atas.">
                    <HorizontalBarList
                        rows={bySection.slice(0, 6).map((s) => ({
                            label: s.label,
                            pct: s.compliance_pct,
                            isPct: true,
                            barTone: s.compliance_pct >= 85 ? 'bg-emerald-600' : s.compliance_pct >= 70 ? 'bg-amber-500' : 'bg-[#D64545]',
                            displayValue: formatPct(s.compliance_pct),
                            subLabel: `${s.positive} sesuai · ${s.negative} temuan`,
                        }))}
                    />
                    {byProduct.length > 0 && (
                        <div className="mt-4 border-t border-[#ECECEF] pt-3">
                            <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-slate-500">Per Kategori Produk</p>
                            <div className="flex flex-wrap gap-2">
                                {byProduct.map((p) => (
                                    <span key={p.label} className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E4E7] bg-white px-2.5 py-1 text-xs">
                                        <span className="font-medium text-slate-700">{p.label}:</span>
                                        <strong className="font-mono text-[#1B365D]">{formatPct(p.compliance_pct)}</strong>
                                    </span>
                                ))}
                            </div>
                        </div>
                    )}
                </SectionCard>
            </div>

            {/* Top 10 Pelanggaran & CAPA Summary */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <SectionCard title="Top 10 Item Pelanggaran Terbanyak" description="Temuan berulang lintas tenant pada periode ini." bodyClassName="p-0">
                    <div className="divide-y divide-[#ECECEF]">
                        {topViolations.map((v, idx) => (
                            <div key={`${v.section_name}-${v.item_label}-${idx}`} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                                <div className="min-w-0">
                                    <p className="font-semibold text-slate-900 truncate">{idx + 1}. {v.item_label}</p>
                                    <p className="text-[11px] text-slate-500">{v.section_name} · {v.affected_tenants} tenant terdampak</p>
                                </div>
                                <span className="shrink-0 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 font-mono text-[11px] font-bold text-[#D64545] tabular-nums">
                                    {v.fail_count}x
                                </span>
                            </div>
                        ))}
                        {topViolations.length === 0 && (
                            <p className="px-4 py-6 text-center text-xs text-slate-500">Tidak ada pelanggaran tercatat pada periode ini.</p>
                        )}
                    </div>
                </SectionCard>

                <SectionCard title="Aging CAPA & Daftar Melewati Tenggat (Overdue)" bodyClassName="p-0">
                    <div className="grid grid-cols-4 gap-px border-b border-[#ECECEF] bg-[#ECECEF]">
                        {[
                            ['Open', capaSummary.by_status?.open ?? 0],
                            ['Submitted', capaSummary.by_status?.submitted ?? 0],
                            ['Rejected', capaSummary.by_status?.rejected ?? 0],
                            ['Verified', capaSummary.by_status?.verified ?? 0],
                        ].map(([lbl, val]) => (
                            <div key={lbl} className="bg-white px-3 py-2 text-center">
                                <p className="text-[10px] font-medium uppercase text-slate-500">{lbl}</p>
                                <p className="font-mono text-sm font-bold text-slate-900 tabular-nums">{val}</p>
                            </div>
                        ))}
                    </div>
                    <div className="max-h-64 overflow-y-auto divide-y divide-[#ECECEF]">
                        {(capaSummary.overdue_rows ?? []).map((c) => (
                            <div key={c.id} className="flex items-start justify-between gap-2 px-4 py-2.5 text-xs">
                                <div className="min-w-0">
                                    <Link href={`/tenant-profiles/${c.tenant_id}/detail?tab=capa`} className="font-semibold text-slate-900 hover:text-[#1B365D] hover:underline">
                                        {c.tenant_name}
                                    </Link>
                                    <span className="ml-1.5 font-mono text-[11px] text-slate-500">{c.unit_code}</span>
                                    <p className="truncate text-[11px] text-slate-600">{c.section_name}: {c.item_label}</p>
                                </div>
                                <div className="shrink-0 text-right">
                                    <Badge color={SEV_COLOR[c.severity] ?? 'gray'} size="sm">{c.severity}</Badge>
                                    <p className="mt-0.5 font-mono text-[11px] font-semibold text-[#D64545]">+{c.overdue_days} hari</p>
                                </div>
                            </div>
                        ))}
                        {(capaSummary.overdue_rows ?? []).length === 0 && (
                            <p className="px-4 py-6 text-center text-xs text-slate-500">Tidak ada CAPA yang melewati tenggat.</p>
                        )}
                    </div>
                </SectionCard>
            </div>

            {/* Tenant Berisiko & Aktivitas Petugas */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-7">
                    <SectionCard title="Daftar Tenant Perlu Pembinaan (Repeat Offenders)" bodyClassName="p-0">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b border-[#D4D4D8] bg-white text-[11px] font-semibold text-slate-500">
                                    <tr>
                                        <th className="px-4 py-2">Tenant &amp; Unit</th>
                                        <th className="px-4 py-2 text-right">Sidak</th>
                                        <th className="px-4 py-2 text-right">Skor</th>
                                        <th className="px-4 py-2 text-right">CAPA Terbuka</th>
                                        <th className="px-4 py-2 text-right">Overdue</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#ECECEF]">
                                    {repeatOffenders.slice(0, 15).map((t) => (
                                        <tr key={t.tenant_id} className="hover:bg-zinc-50/70">
                                            <td className="px-4 py-2">
                                                <Link href={`/tenant-profiles/${t.tenant_id}/detail?tab=capa`} className="font-semibold text-slate-900 hover:text-[#1B365D] hover:underline">
                                                    {t.tenant_name}
                                                </Link>
                                                <span className="ml-1.5 font-mono text-[11px] text-slate-500">{t.unit_code}</span>
                                            </td>
                                            <td className="px-4 py-2 text-right font-mono tabular-nums">{t.inspections_count}</td>
                                            <td className="px-4 py-2 text-right font-mono font-semibold tabular-nums">{t.avg_score_pct !== null ? formatPct(t.avg_score_pct) : '—'}</td>
                                            <td className="px-4 py-2 text-right font-mono font-semibold text-amber-700 tabular-nums">{t.open_findings}</td>
                                            <td className={`px-4 py-2 text-right font-mono font-semibold tabular-nums ${t.overdue_findings > 0 ? 'text-[#D64545]' : 'text-slate-500'}`}>
                                                {t.overdue_findings}
                                            </td>
                                        </tr>
                                    ))}
                                    {repeatOffenders.length === 0 && (
                                        <tr><td colSpan={5} className="px-4 py-5 text-center text-slate-500">Belum ada data inspeksi/temuan tenant.</td></tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </SectionCard>
                </div>

                <div className="lg:col-span-5">
                    <SectionCard title="Produktivitas & Disiplin Scan QR Petugas" bodyClassName="p-0">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs">
                                <thead className="border-b border-[#D4D4D8] bg-white text-[11px] font-semibold text-slate-500">
                                    <tr>
                                        <th className="px-4 py-2">Petugas</th>
                                        <th className="px-4 py-2 text-right">Total</th>
                                        <th className="px-4 py-2 text-right">QR</th>
                                        <th className="px-4 py-2 text-right">% QR</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#ECECEF]">
                                    {teamActivity.map((a) => (
                                        <tr key={a.name} className="hover:bg-zinc-50/70">
                                            <td className="px-4 py-2 font-semibold text-slate-900">{a.name}</td>
                                            <td className="px-4 py-2 text-right font-mono tabular-nums">{a.inspections_count}</td>
                                            <td className="px-4 py-2 text-right font-mono tabular-nums">{a.qr_count}</td>
                                            <td className="px-4 py-2 text-right font-mono font-semibold text-[#1B365D] tabular-nums">{formatPct(a.qr_pct)}</td>
                                        </tr>
                                    ))}
                                    {teamActivity.length === 0 && (
                                        <tr><td colSpan={4} className="px-4 py-5 text-center text-slate-500">Belum ada aktivitas petugas di periode ini.</td></tr>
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

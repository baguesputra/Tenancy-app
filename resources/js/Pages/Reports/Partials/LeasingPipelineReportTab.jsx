import { Link } from '@inertiajs/react';
import Badge from '@/Components/Badge';
import { formatDateID } from '@/utils/format';
import {
    HorizontalBarList,
    KpiStrip,
    SectionCard,
    formatNumber,
    formatPct,
    formatRupiah,
} from './ReportPrimitives';

export default function LeasingPipelineReportTab({ data = {} }) {
    const kpi = data.kpi ?? {};
    const hideFinancial = Boolean(data.hide_financial);
    const funnel = data.funnel ?? [];
    const bottleneck = data.stage_bottleneck ?? [];
    const sectionTurnaround = data.section_turnaround ?? [];
    const agingActive = data.aging_active ?? [];
    const priceAdjustments = data.price_adjustments ?? [];
    const byMarketing = data.by_marketing ?? [];
    const cancelReasons = data.cancel_reasons ?? [];

    const kpis = [
        {
            label: 'LOO Masuk (Periode)',
            value: formatNumber(kpi.total_period),
            hint: `${kpi.completed_period ?? 0} selesai · ${kpi.cancelled_period ?? 0} batal`,
            tone: 'primary',
        },
        {
            label: 'Pipeline Sedang Berjalan',
            value: formatNumber(kpi.active_pipeline),
            hint: !hideFinancial && kpi.pipeline_monthly_rent ? `Potensi ${formatRupiah(kpi.pipeline_monthly_rent)}/bln` : `${kpi.stuck_over_14d ?? 0} tertahan > 14 hari`,
            tone: (kpi.stuck_over_14d ?? 0) > 0 ? 'warning' : 'default',
        },
        {
            label: 'Conversion Rate',
            value: formatPct(kpi.conversion_rate_pct),
            hint: `Batal ${formatPct(kpi.cancellation_rate_pct)}`,
            tone: (kpi.conversion_rate_pct ?? 0) >= 60 ? 'success' : 'default',
        },
        {
            label: 'Rata-rata Lead Time',
            value: `${formatNumber(kpi.avg_lead_days, 1)} hr`,
            hint: `${kpi.price_adjustment_count ?? 0} kasus penyesuaian luas ukur`,
        },
    ];

    return (
        <div className="space-y-5">
            <KpiStrip items={kpis} />

            {/* Funnel & Bottleneck */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <SectionCard title="Funnel Pipeline LOO (Periode Terpilih)" description="Sebaran posisi status LOO yang masuk/selesai pada periode.">
                    <HorizontalBarList
                        rows={funnel.map((f) => ({
                            key: f.status,
                            label: f.label,
                            barValue: f.count,
                            barTone: f.status === 'completed' ? 'bg-emerald-600' : f.status === 'cancelled' ? 'bg-[#D64545]' : 'bg-[#1B365D]',
                            displayValue: `${f.count} (${formatPct(f.share_pct)})`,
                        }))}
                    />
                </SectionCard>

                <SectionCard title="Bottleneck Lama Proses per Tahap & Divisi" description="Rata-rata durasi hari pada masing-masing tahap dari histori transisi.">
                    <div className="space-y-4">
                        <HorizontalBarList
                            barTone="bg-amber-500"
                            rows={bottleneck.map((b) => ({
                                key: b.stage,
                                label: b.label,
                                barValue: b.avg_days,
                                displayValue: `${formatNumber(b.avg_days, 1)} hari`,
                                subLabel: `${b.sample_count} sampel transisi`,
                            }))}
                        />
                        {sectionTurnaround.length > 0 && (
                            <div className="border-t border-[#ECECEF] pt-3">
                                <p className="mb-2 text-[11px] font-semibold uppercase tracking-[0.04em] text-slate-500">
                                    Kecepatan Submit Divisi (dari Tgl Buat LOO)
                                </p>
                                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                                    {sectionTurnaround.map((s) => (
                                        <div key={s.section_key} className="flex items-center justify-between rounded-md border border-[#E4E4E7] bg-white px-3 py-2 text-xs">
                                            <span className="truncate text-slate-700">{s.label}</span>
                                            <span className="ml-2 shrink-0 font-mono font-semibold tabular-nums text-[#1B365D]">
                                                {formatNumber(s.avg_days, 1)} hr
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                </SectionCard>
            </div>

            {/* Aging LOO Aktif */}
            <SectionCard
                title="Aging LOO Sedang Berjalan (Terlama Tertahan)"
                description="Diurutkan dari LOO yang paling lama belum berpindah tahap."
                badge={<Badge color="gray" size="sm">{agingActive.length} LOO</Badge>}
                bodyClassName="p-0"
            >
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="border-b-[1.5px] border-[#D4D4D8] bg-white text-[11px] font-semibold uppercase tracking-[0.03em] text-slate-500">
                            <tr>
                                <th className="px-4 py-2.5">No. LOO &amp; Calon Tenant</th>
                                <th className="px-4 py-2.5">Tahap Aktif</th>
                                <th className="px-4 py-2.5">Marketing</th>
                                <th className="px-4 py-2.5 text-right">Di Tahap Ini</th>
                                <th className="px-4 py-2.5 text-right">Umur Total</th>
                                {!hideFinancial && <th className="px-4 py-2.5 text-right">Potensi Sewa / Bln</th>}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ECECEF]">
                            {agingActive.map((r) => (
                                <tr key={r.id} className="hover:bg-zinc-50/70">
                                    <td className="px-4 py-2.5">
                                        <Link href={`/loos/${r.id}`} className="font-semibold text-slate-900 hover:text-[#1B365D] hover:underline">
                                            {r.tenant_name}
                                        </Link>
                                        <p className="font-mono text-[11px] text-slate-500">{r.loo_number} · {r.branch_name}</p>
                                    </td>
                                    <td className="px-4 py-2.5">
                                        <Badge color="blue" size="sm">{r.status_label}</Badge>
                                    </td>
                                    <td className="px-4 py-2.5 text-slate-700">{r.marketing_name}</td>
                                    <td className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${r.stage_days > 14 ? 'text-[#D64545]' : 'text-slate-800'}`}>
                                        {r.stage_days} hari
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{r.age_days} hari</td>
                                    {!hideFinancial && (
                                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-900">
                                            {r.monthly_rent ? formatRupiah(r.monthly_rent) : '—'}
                                        </td>
                                    )}
                                </tr>
                            ))}
                            {agingActive.length === 0 && (
                                <tr>
                                    <td colSpan={hideFinancial ? 5 : 6} className="px-4 py-6 text-center text-slate-500">Tidak ada LOO aktif yang sedang berjalan.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </SectionCard>

            {/* Performa Marketing, Penyesuaian Luas, & Pembatalan */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <SectionCard title="Produktivitas Penginput / Marketing (Periode Ini)" bodyClassName="p-0">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="border-b border-[#D4D4D8] bg-white text-[11px] font-semibold text-slate-500">
                                <tr>
                                    <th className="px-4 py-2">Nama</th>
                                    <th className="px-4 py-2 text-right">Masuk</th>
                                    <th className="px-4 py-2 text-right">Selesai</th>
                                    <th className="px-4 py-2 text-right">Batal</th>
                                    <th className="px-4 py-2 text-right">Konversi</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ECECEF]">
                                {byMarketing.map((m) => (
                                    <tr key={m.name} className="hover:bg-zinc-50/70">
                                        <td className="px-4 py-2 font-semibold text-slate-900">{m.name}</td>
                                        <td className="px-4 py-2 text-right font-mono tabular-nums">{m.total}</td>
                                        <td className="px-4 py-2 text-right font-mono text-emerald-700 tabular-nums">{m.completed}</td>
                                        <td className="px-4 py-2 text-right font-mono text-rose-600 tabular-nums">{m.cancelled}</td>
                                        <td className="px-4 py-2 text-right font-mono font-semibold tabular-nums text-[#1B365D]">{formatPct(m.conversion_pct)}</td>
                                    </tr>
                                ))}
                                {byMarketing.length === 0 && (
                                    <tr><td colSpan={5} className="px-4 py-5 text-center text-slate-500">Belum ada LOO di periode ini.</td></tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </SectionCard>

                <SectionCard title="Deviasi Luas Pengukuran Ulang & Pembatalan" bodyClassName="p-0">
                    <div className="divide-y divide-[#ECECEF]">
                        {priceAdjustments.slice(0, 10).map((p) => (
                            <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs">
                                <div className="min-w-0">
                                    <Link href={`/loos/${p.id}`} className="font-semibold text-slate-900 hover:text-[#1B365D] hover:underline">
                                        {p.tenant_name}
                                    </Link>
                                    <p className="font-mono text-[11px] text-slate-500">{p.loo_number} · {formatDateID(p.confirmed_at)}</p>
                                </div>
                                <div className="text-right font-mono tabular-nums">
                                    <span className="block text-slate-800">{p.initial_area} → <strong>{p.confirmed_area} m²</strong></span>
                                    <span className={`text-[11px] font-semibold ${p.delta_sqm >= 0 ? 'text-emerald-700' : 'text-[#D64545]'}`}>
                                        {p.delta_sqm > 0 ? `+${p.delta_sqm}` : p.delta_sqm} m² ({p.delta_pct}%)
                                    </span>
                                </div>
                            </div>
                        ))}
                        {cancelReasons.slice(0, 5).map((c) => (
                            <div key={`cancel-${c.id}`} className="bg-rose-50/35 px-4 py-2.5 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                    <span className="font-semibold text-rose-900">{c.tenant_name} · <span className="font-mono">{c.loo_number}</span></span>
                                    <Badge color="red" size="sm">Batal</Badge>
                                </div>
                                <p className="mt-0.5 text-[11px] text-slate-600">{c.cancel_reason}</p>
                            </div>
                        ))}
                        {priceAdjustments.length === 0 && cancelReasons.length === 0 && (
                            <p className="px-4 py-6 text-center text-xs text-slate-500">Belum ada penyesuaian luas atau pembatalan LOO.</p>
                        )}
                    </div>
                </SectionCard>
            </div>
        </div>
    );
}

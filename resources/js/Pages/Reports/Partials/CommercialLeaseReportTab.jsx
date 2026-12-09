import { Link } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import Badge from '@/Components/Badge';
import TextInput from '@/Components/Form/TextInput';
import { IconSearch } from '@/Components/Icons';
import { formatDateID } from '@/utils/format';
import {
    HorizontalBarList,
    KpiStrip,
    SectionCard,
    formatNumber,
    formatPct,
    formatRupiah,
} from './ReportPrimitives';

const BUCKET_TONE = {
    danger: 'bg-[#D64545]',
    warning: 'bg-amber-500',
    info: 'bg-sky-600',
    neutral: 'bg-[#1B365D]',
};

export default function CommercialLeaseReportTab({ data = {} }) {
    const kpi = data.kpi ?? {};
    const buckets = data.expiry_buckets ?? [];
    const byCategory = data.by_category ?? [];
    const byFloor = data.by_floor ?? [];
    const rows = data.rows ?? [];

    const [search, setSearch] = useState('');

    const filteredRows = useMemo(() => {
        const q = search.trim().toLowerCase();
        if (!q) return rows;
        return rows.filter((r) =>
            [r.tenant_name, r.unit_code, r.contract_number, r.category_name]
                .filter(Boolean)
                .some((v) => String(v).toLowerCase().includes(q))
        );
    }, [rows, search]);

    const kpis = [
        {
            label: 'Sewa Terkontrak / Bln',
            value: formatRupiah(kpi.total_monthly_rent),
            hint: `${kpi.active_contracts ?? 0} kontrak aktif · ${formatNumber(kpi.total_leased_sqm, 0)} m²`,
            tone: 'primary',
        },
        {
            label: 'Rata-rata Tarif / m²',
            value: formatRupiah(kpi.avg_rent_per_sqm),
            hint: `Service charge ${formatRupiah(kpi.total_service_charge)}/bln`,
        },
        {
            label: 'Total Security Deposit',
            value: formatRupiah(kpi.total_deposit),
            hint: `${kpi.revenue_sharing_count ?? 0} kontrak revenue sharing`,
        },
        {
            label: 'Rent At-Risk ≤ 90 Hari',
            value: formatRupiah(kpi.expiring_90d_rent),
            hint: `${kpi.expiring_90d_count ?? 0} kontrak berakhir ≤ 90 hari · ${kpi.without_signed_psm_count ?? 0} belum PSM`,
            tone: (kpi.expiring_90d_count ?? 0) > 0 ? 'warning' : 'success',
        },
    ];

    return (
        <div className="space-y-5">
            <KpiStrip items={kpis} />

            {/* Profil Jatuh Tempo (Lease Expiry Cliff) */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
                <div className="lg:col-span-7">
                    <SectionCard
                        title="Profil Jatuh Tempo Kontrak (Lease Expiry Cliff)"
                        description="Distribusi nilai komitmen sewa bulanan & luas m² yang memasuki masa berakhir."
                    >
                        <HorizontalBarList
                            rows={buckets.map((b) => ({
                                key: b.key,
                                label: b.label,
                                barValue: b.monthly_rent,
                                barTone: BUCKET_TONE[b.tone] ?? 'bg-[#1B365D]',
                                displayValue: `${formatRupiah(b.monthly_rent)}/bln (${formatPct(b.rent_share_pct)})`,
                                subLabel: `${b.count} kontrak · ${formatNumber(b.area_sqm, 1)} m²`,
                            }))}
                        />
                    </SectionCard>
                </div>

                <div className="lg:col-span-5">
                    <SectionCard
                        title="Kontribusi Sewa per Kategori Tenant"
                        description="Nilai sewa bulanan dan rata-rata tarif per m²."
                    >
                        <HorizontalBarList
                            barTone="bg-teal-600"
                            rows={byCategory.map((c) => ({
                                label: c.label,
                                pct: c.share_pct,
                                isPct: true,
                                displayValue: `${formatRupiah(c.monthly_rent)} (${formatPct(c.share_pct)})`,
                                subLabel: `${c.count} kontrak · ${formatNumber(c.area_sqm, 0)} m² · Avg ${formatRupiah(c.avg_per_sqm)}/m²`,
                            }))}
                        />
                    </SectionCard>
                </div>
            </div>

            {/* Breakdown per Lantai */}
            <SectionCard title="Tarif & Kontribusi Sewa per Lantai" bodyClassName="p-0">
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="border-b-[1.5px] border-[#D4D4D8] bg-white text-[11px] font-semibold uppercase tracking-[0.03em] text-slate-500">
                            <tr>
                                <th className="px-4 py-2.5">Lantai</th>
                                <th className="px-4 py-2.5 text-right">Kontrak</th>
                                <th className="px-4 py-2.5 text-right">Luas (m²)</th>
                                <th className="px-4 py-2.5 text-right">Sewa / Bln</th>
                                <th className="px-4 py-2.5 text-right">Avg Tarif / m²</th>
                                <th className="px-4 py-2.5 text-right">Pangsa</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ECECEF]">
                            {byFloor.map((f) => (
                                <tr key={f.label} className="hover:bg-zinc-50/70">
                                    <td className="px-4 py-2.5 font-semibold text-slate-900">{f.label}</td>
                                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{f.count}</td>
                                    <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(f.area_sqm, 1)}</td>
                                    <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">{formatRupiah(f.monthly_rent)}</td>
                                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">{formatRupiah(f.avg_per_sqm)}</td>
                                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#1B365D]">{formatPct(f.share_pct)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </SectionCard>

            {/* Detail Rent Roll */}
            <SectionCard
                title="Detail Rent Roll Terkontrak Aktif"
                description="Diurutkan dari kontrak yang paling cepat jatuh tempo. Klik nama tenant untuk membuka detail profil."
                badge={<Badge color="gray" size="sm">{filteredRows.length} kontrak</Badge>}
                action={(
                    <div className="w-60">
                        <TextInput
                            leadingIcon={<IconSearch className="h-3.5 w-3.5" />}
                            placeholder="Cari tenant, unit, no kontrak…"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="!min-h-[34px] text-xs"
                            clearable
                            onClear={() => setSearch('')}
                        />
                    </div>
                )}
                bodyClassName="p-0"
            >
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="border-b-[1.5px] border-[#D4D4D8] bg-white text-[11px] font-semibold uppercase tracking-[0.03em] text-slate-500">
                            <tr>
                                <th className="px-4 py-2.5">Tenant &amp; Kontrak</th>
                                <th className="px-4 py-2.5">Unit</th>
                                <th className="px-4 py-2.5 text-right">Luas</th>
                                <th className="px-4 py-2.5">Berakhir</th>
                                <th className="px-4 py-2.5 text-right">Sewa / Bln</th>
                                <th className="px-4 py-2.5 text-right">Tarif / m²</th>
                                <th className="px-4 py-2.5 text-right">Payung PSM</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ECECEF]">
                            {filteredRows.slice(0, 100).map((r) => {
                                const days = r.days_remaining;
                                const dueClass = days !== null && days <= 30 ? 'text-[#D64545] font-semibold' : days !== null && days <= 90 ? 'text-amber-700 font-semibold' : 'text-slate-600';
                                return (
                                    <tr key={r.id} className="hover:bg-zinc-50/70">
                                        <td className="px-4 py-2.5">
                                            <Link href={`/tenant-profiles/${r.tenant_id}/detail`} className="font-semibold text-slate-900 hover:text-[#1B365D] hover:underline">
                                                {r.tenant_name}
                                            </Link>
                                            <p className="font-mono text-[11px] text-slate-500">{r.contract_number}</p>
                                        </td>
                                        <td className="px-4 py-2.5 font-mono font-semibold text-slate-800">{r.unit_code}</td>
                                        <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatNumber(r.area_sqm, 1)} m²</td>
                                        <td className="px-4 py-2.5 whitespace-nowrap">
                                            <span className="block text-slate-800">{r.end_date ? formatDateID(r.end_date) : 'Tanpa batas'}</span>
                                            {days !== null && (
                                                <span className={`font-mono text-[11px] tabular-nums ${dueClass}`}>
                                                    {days < 0 ? `Lewat ${Math.abs(days)}h` : `${days} hari`}
                                                </span>
                                            )}
                                        </td>
                                        <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-slate-900">{formatRupiah(r.monthly_rent)}</td>
                                        <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-600">{formatRupiah(r.rent_per_sqm)}</td>
                                        <td className="px-4 py-2.5 text-right">
                                            <Badge color={r.has_signed_psm ? 'green' : 'yellow'} size="sm">
                                                {r.has_signed_psm ? 'Signed' : 'Belum'}
                                            </Badge>
                                        </td>
                                    </tr>
                                );
                            })}
                            {filteredRows.length === 0 && (
                                <tr>
                                    <td colSpan={7} className="px-4 py-6 text-center text-slate-500">Tidak ada kontrak yang cocok.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </SectionCard>
        </div>
    );
}

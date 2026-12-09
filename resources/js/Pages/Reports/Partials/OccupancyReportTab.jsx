import { Link } from '@inertiajs/react';
import Badge from '@/Components/Badge';
import {
    HorizontalBarList,
    KpiStrip,
    SectionCard,
    StackedRatioBar,
    formatNumber,
    formatPct,
} from './ReportPrimitives';

export default function OccupancyReportTab({ data = {} }) {
    const kpi = data.kpi ?? {};
    const byFloor = data.by_floor ?? [];
    const prodMix = data.tenant_mix_product ?? [];
    const catMix = data.tenant_mix_category ?? [];
    const sourceMix = data.source_mix ?? { loo: 0, legacy: 0, total: 0 };
    const vacancies = data.vacancies ?? [];
    const internalAssignments = data.internal_assignments ?? [];

    const kpis = [
        {
            label: 'Okupansi Unit',
            value: formatPct(kpi.unit_occupancy_pct),
            hint: `${kpi.occupied_units ?? 0} terisi · ${kpi.vacant_units ?? 0} kosong`,
            tone: 'primary',
        },
        {
            label: 'Okupansi NLA (m²)',
            value: formatPct(kpi.nla_occupancy_pct),
            hint: `${formatNumber(kpi.occupied_nla_sqm, 0)} / ${formatNumber(kpi.leasable_nla_sqm, 0)} m²`,
            tone: (kpi.nla_occupancy_pct ?? 0) >= 80 ? 'success' : 'warning',
        },
        {
            label: 'Ruang Kosong (NLA)',
            value: `${formatNumber(kpi.vacant_nla_sqm, 1)} m²`,
            hint: `${kpi.vacant_units ?? 0} unit siap ditawarkan`,
            tone: (kpi.vacant_units ?? 0) > 0 ? 'warning' : 'default',
        },
        {
            label: 'Internal & Fasilitas',
            value: formatNumber((kpi.internal_units ?? 0) + (kpi.common_units ?? 0)),
            hint: `${kpi.internal_units ?? 0} internal · ${kpi.common_units ?? 0} fasilitas · ${kpi.unmapped_units ?? 0} belum dipetakan`,
        },
    ];

    return (
        <div className="space-y-5">
            <KpiStrip items={kpis} />

            {/* Komposisi Alokasi Ruang Total */}
            <SectionCard
                title="Komposisi Alokasi Ruang Gedung"
                description="Perbandingan total unit komersial (terisi vs kosong) dan unit non-sewa (internal divisi, fasilitas, nonaktif)."
            >
                <StackedRatioBar
                    segments={[
                        { label: 'Unit Sewa Terisi', value: kpi.occupied_units ?? 0, color: 'bg-[#1B365D]' },
                        { label: 'Unit Sewa Kosong', value: kpi.vacant_units ?? 0, color: 'bg-amber-400' },
                        { label: 'Internal Divisi', value: kpi.internal_units ?? 0, color: 'bg-sky-500' },
                        { label: 'Fasilitas Umum', value: kpi.common_units ?? 0, color: 'bg-teal-500' },
                        { label: 'Nonaktif', value: kpi.inactive_units ?? 0, color: 'bg-zinc-300' },
                    ]}
                />
            </SectionCard>

            {/* Okupansi per Lantai (Dual Basis: Unit vs NLA) */}
            <SectionCard
                title="Okupansi per Lantai (Jumlah Unit vs Luas NLA m²)"
                description="Membedakan persentase jumlah unit dan persentase luas bersih disewakan agar area Anchor terbaca akurat."
                bodyClassName="p-0"
            >
                <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                        <thead className="border-b-[1.5px] border-[#D4D4D8] bg-white text-[11px] font-semibold uppercase tracking-[0.03em] text-slate-500">
                            <tr>
                                <th className="px-4 py-2.5">Cabang / Lantai</th>
                                <th className="px-4 py-2.5 text-right">Terisi / Total Unit</th>
                                <th className="px-4 py-2.5 text-right">Okup. Unit</th>
                                <th className="px-4 py-2.5 text-right">NLA Terisi / Total (m²)</th>
                                <th className="px-4 py-2.5 text-right">NLA Kosong</th>
                                <th className="px-4 py-2.5 text-right">Okup. NLA</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#ECECEF]">
                            {byFloor.map((row, idx) => (
                                <tr key={`${row.branch_name}-${row.floor}-${idx}`} className="hover:bg-zinc-50/70">
                                    <td className="px-4 py-2.5 font-semibold text-slate-900">
                                        Lt. {row.floor}
                                        <span className="ml-2 text-[11px] font-normal text-slate-500">{row.branch_name}</span>
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                                        {row.occupied_units} / {row.leasable_units}
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                                        {formatPct(row.unit_occupancy_pct)}
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-slate-700">
                                        {formatNumber(row.occupied_nla_sqm, 1)} / {formatNumber(row.leasable_nla_sqm, 1)}
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-amber-700">
                                        {formatNumber(row.vacant_nla_sqm, 1)} m²
                                    </td>
                                    <td className="px-4 py-2.5 text-right font-mono font-bold tabular-nums text-[#1B365D]">
                                        {formatPct(row.nla_occupancy_pct)}
                                    </td>
                                </tr>
                            ))}
                            {byFloor.length === 0 && (
                                <tr>
                                    <td colSpan={6} className="px-4 py-6 text-center text-xs text-slate-500">Belum ada data lantai.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </SectionCard>

            {/* Tenant Mix: Produk & Kategori + Sumber LOO vs Legacy */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <SectionCard title="Tenant Mix — Kategori Produk (Basis NLA m²)" description="Distribusi tenant aktif berdasarkan bidang usaha/produk.">
                    <HorizontalBarList
                        rows={prodMix.map((r) => ({
                            label: r.label,
                            pct: r.share_pct,
                            isPct: true,
                            displayValue: `${formatNumber(r.nla_sqm, 0)} m² (${formatPct(r.share_pct)})`,
                            subLabel: `${r.tenants_count} tenant · ${r.units_count} unit`,
                        }))}
                    />
                </SectionCard>

                <div className="space-y-4">
                    <SectionCard title="Tenant Mix — Kategori Tenant" description="Proporsi Anchor, Regular, Island, Kiosk, atau kategori lainnya.">
                        <HorizontalBarList
                            barTone="bg-teal-600"
                            rows={catMix.map((r) => ({
                                label: r.label,
                                pct: r.share_pct,
                                isPct: true,
                                displayValue: `${formatNumber(r.nla_sqm, 0)} m² (${formatPct(r.share_pct)})`,
                                subLabel: `${r.tenants_count} tenant · ${r.units_count} unit`,
                            }))}
                        />
                    </SectionCard>

                    <SectionCard title="Asal Data Tenant Aktif (LOO vs Legacy)">
                        <StackedRatioBar
                            segments={[
                                { label: 'Dari Pipeline LOO', value: sourceMix.loo, color: 'bg-[#1B365D]' },
                                { label: 'Legacy / Migrasi', value: sourceMix.legacy, color: 'bg-zinc-400' },
                            ]}
                        />
                    </SectionCard>
                </div>
            </div>

            {/* Vacancy Register & Internal Assignments */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                <SectionCard
                    title="Daftar Unit Kosong Siap Sewa (Terluas)"
                    badge={<Badge color="yellow" size="sm">{vacancies.length} unit</Badge>}
                    bodyClassName="p-0"
                >
                    <div className="max-h-80 overflow-y-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="sticky top-0 border-b border-[#D4D4D8] bg-white text-[11px] font-semibold text-slate-500">
                                <tr>
                                    <th className="px-4 py-2">Kode Unit</th>
                                    <th className="px-4 py-2">Lantai / Blok</th>
                                    <th className="px-4 py-2 text-right">Luas (m²)</th>
                                    <th className="px-4 py-2 text-right">Denah</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ECECEF]">
                                {vacancies.slice(0, 40).map((u) => (
                                    <tr key={u.id} className="hover:bg-zinc-50/70">
                                        <td className="px-4 py-2 font-mono font-semibold text-slate-900">
                                            <Link href={`/floor-plans?unit=${u.id}`} className="hover:text-[#1B365D] hover:underline">
                                                {u.unit_code}
                                            </Link>
                                        </td>
                                        <td className="px-4 py-2 text-slate-600">Lt. {u.floor} · Blok {u.block}</td>
                                        <td className="px-4 py-2 text-right font-mono font-semibold tabular-nums">{formatNumber(u.size, 1)}</td>
                                        <td className="px-4 py-2 text-right">
                                            <Badge color={u.has_polygon ? 'green' : 'gray'} size="sm">
                                                {u.has_polygon ? 'Terpetakan' : 'Belum'}
                                            </Badge>
                                        </td>
                                    </tr>
                                ))}
                                {vacancies.length === 0 && (
                                    <tr>
                                        <td colSpan={4} className="px-4 py-5 text-center text-slate-500">Semua unit komersial telah terisi.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </SectionCard>

                <SectionCard
                    title="Pemakaian Ruang Internal Divisi"
                    badge={<Badge color="blue" size="sm">{internalAssignments.length} unit</Badge>}
                    bodyClassName="p-0"
                >
                    <div className="max-h-80 overflow-y-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="sticky top-0 border-b border-[#D4D4D8] bg-white text-[11px] font-semibold text-slate-500">
                                <tr>
                                    <th className="px-4 py-2">Unit</th>
                                    <th className="px-4 py-2">Departemen</th>
                                    <th className="px-4 py-2">PIC</th>
                                    <th className="px-4 py-2 text-right">Luas (m²)</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ECECEF]">
                                {internalAssignments.map((a) => (
                                    <tr key={a.id} className="hover:bg-zinc-50/70">
                                        <td className="px-4 py-2 font-mono font-semibold text-slate-900">{a.unit_code}</td>
                                        <td className="px-4 py-2 text-slate-700">{a.department_name}</td>
                                        <td className="px-4 py-2 text-slate-600">{a.pic_name}</td>
                                        <td className="px-4 py-2 text-right font-mono tabular-nums">{formatNumber(a.size, 1)}</td>
                                    </tr>
                                ))}
                                {internalAssignments.length === 0 && (
                                    <tr>
                                        <td colSpan={4} className="px-4 py-5 text-center text-slate-500">Tidak ada unit internal aktif.</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </SectionCard>
            </div>
        </div>
    );
}

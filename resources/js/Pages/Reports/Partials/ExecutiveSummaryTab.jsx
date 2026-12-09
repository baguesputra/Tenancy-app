import Badge from '@/Components/Badge';
import EmptyState from '@/Components/EmptyState';
import { IconAlert, IconArrowRight } from '@/Components/Icons';
import { KpiStrip, SectionCard, formatNumber, formatPct, formatRupiah } from './ReportPrimitives';

export default function ExecutiveSummaryTab({ data = {}, onSelectTab }) {
    const sections = data.sections ?? {};
    const redFlags = data.red_flags ?? [];
    const branches = data.branch_comparison ?? [];

    const topKpis = [];
    if (sections.occupancy) {
        topKpis.push({
            label: 'Okupansi NLA (m²)',
            value: formatPct(sections.occupancy.nla_occupancy_pct),
            hint: `${formatNumber(sections.occupancy.occupied_nla_sqm, 0)} / ${formatNumber(sections.occupancy.leasable_nla_sqm, 0)} m² · Unit ${formatPct(sections.occupancy.unit_occupancy_pct)}`,
            tone: sections.occupancy.nla_occupancy_pct >= 80 ? 'success' : 'primary',
        });
    }
    if (sections.commercial) {
        topKpis.push({
            label: 'Sewa Terkontrak / Bln',
            value: formatRupiah(sections.commercial.total_monthly_rent),
            hint: `${sections.commercial.active_contracts} kontrak · Avg ${formatRupiah(sections.commercial.avg_rent_per_sqm)}/m²`,
            tone: 'primary',
        });
    }
    if (sections.leasing) {
        topKpis.push({
            label: 'Pipeline LOO Aktif',
            value: formatNumber(sections.leasing.active_pipeline),
            hint: `${sections.leasing.total_period} masuk periode ini · ${sections.leasing.stuck_over_14d} tertahan >14h`,
            tone: sections.leasing.stuck_over_14d > 0 ? 'warning' : 'default',
        });
    }
    if (sections.sidak) {
        topKpis.push({
            label: 'Skor Kepatuhan Sidak',
            value: formatPct(sections.sidak.avg_compliance_pct),
            hint: `${sections.sidak.inspections_completed} sidak · ${sections.sidak.overdue_capa} CAPA overdue`,
            tone: sections.sidak.overdue_capa > 0 ? 'danger' : 'success',
        });
    }
    if (sections.permits && topKpis.length < 5) {
        topKpis.push({
            label: 'Surat Izin (SIK)',
            value: formatNumber(sections.permits.total_permits),
            hint: `${sections.permits.pending_count} antre · Avg SLA ${formatNumber(sections.permits.avg_approval_hours, 1)} jam`,
            tone: 'default',
        });
    }

    const domainCards = [
        sections.occupancy && {
            key: 'occupancy',
            title: 'Okupansi Ruang & Tenant Mix',
            badge: <Badge color="blue" size="sm">{formatPct(sections.occupancy.unit_occupancy_pct)} Unit</Badge>,
            rows: [
                ['Unit Sewa Terisi / Kosong', `${sections.occupancy.occupied_units} / ${sections.occupancy.vacant_units} dari ${sections.occupancy.leasable_units} unit`],
                ['Luas NLA Terisi / Kosong', `${formatNumber(sections.occupancy.occupied_nla_sqm, 1)} / ${formatNumber(sections.occupancy.vacant_nla_sqm, 1)} m²`],
                ['Pemakaian Internal & Fasilitas', `${sections.occupancy.internal_units} internal · ${sections.occupancy.common_units} fasilitas`],
            ],
        },
        sections.commercial && {
            key: 'commercial',
            title: 'Komersial & Risiko Jatuh Tempo',
            badge: sections.commercial.expiring_90d_count > 0
                ? <Badge color="yellow" size="sm">{sections.commercial.expiring_90d_count} habis ≤90h</Badge>
                : <Badge color="green" size="sm">Aman</Badge>,
            rows: [
                ['Total Sewa Terkontrak / Bln', formatRupiah(sections.commercial.total_monthly_rent)],
                ['Service Charge & Deposit', `${formatRupiah(sections.commercial.total_service_charge)} SC · ${formatRupiah(sections.commercial.total_deposit)} Dep`],
                ['Sewa Berakhir ≤ 90 Hari', `${sections.commercial.expiring_90d_count} kontrak (${formatRupiah(sections.commercial.expiring_90d_rent)}/bln)`],
            ],
        },
        sections.leasing && {
            key: 'leasing',
            title: 'Pipeline Akuisisi LOO',
            badge: <Badge color="blue" size="sm">{formatPct(sections.leasing.conversion_rate_pct)} Konversi</Badge>,
            rows: [
                ['Masuk / Selesai / Batal (Periode)', `${sections.leasing.total_period} masuk · ${sections.leasing.completed_period} selesai · ${sections.leasing.cancelled_period} batal`],
                ['Rata-rata Lead Time Selesai', `${formatNumber(sections.leasing.avg_lead_days, 1)} hari`],
                ['LOO Tertahan > 14 Hari', `${sections.leasing.stuck_over_14d} LOO`],
            ],
        },
        sections.legal && {
            key: 'legal',
            title: 'Kepatuhan Hukum (PSM)',
            badge: sections.legal.active_tenants_without_signed_psm > 0
                ? <Badge color="red" size="sm">{sections.legal.active_tenants_without_signed_psm} belum PSM</Badge>
                : <Badge color="green" size="sm">Terpayungi</Badge>,
            rows: [
                ['PSM Signed / Total', `${sections.legal.signed_psm} signed dari ${sections.legal.total_psm} PSM (${sections.legal.total_addendums} adendum)`],
                ['Tenant Aktif Belum PSM Signed', `${sections.legal.active_tenants_without_signed_psm} dari ${sections.legal.active_tenants_total} tenant`],
                ['PSM Signed Tanpa Scan / Arsip', `${sections.legal.signed_without_file} tanpa scan · ${sections.legal.signed_without_archive} tanpa arsip`],
            ],
        },
        sections.sidak && {
            key: 'sidak',
            title: 'Sidak Lapangan & CAPA',
            badge: sections.sidak.overdue_capa > 0
                ? <Badge color="red" size="sm">{sections.sidak.overdue_capa} Overdue</Badge>
                : <Badge color="green" size="sm">{formatPct(sections.sidak.avg_compliance_pct)}</Badge>,
            rows: [
                ['Cakupan Sidak Periode Ini', `${sections.sidak.inspected_tenants_count} / ${sections.sidak.active_tenants_count} tenant (${formatPct(sections.sidak.tenant_coverage_pct)})`],
                ['Disiplin Scan QR vs Manual', `${formatPct(sections.sidak.qr_scan_pct)} via Scan QR`],
                ['CAPA Terbuka / SLA Tutup', `${sections.sidak.open_capa} terbuka · Avg ${formatNumber(sections.sidak.avg_capa_close_days, 1)} hari`],
            ],
        },
        sections.permits && {
            key: 'permits',
            title: 'Surat Izin & Keamanan',
            badge: <Badge color="gray" size="sm">{sections.permits.total_permits} Izin</Badge>,
            rows: [
                ['Selesai / Antre / Kedaluwarsa', `${sections.permits.completed_count} selesai · ${sections.permits.pending_count} antre · ${sections.permits.expired_count} expired`],
                ['Rata-rata SLA Persetujuan', `${formatNumber(sections.permits.avg_approval_hours, 1)} jam / tahap`],
                ['Temuan Keamanan & Mismatch', `${sections.permits.flagged_count} flagged · ${sections.permits.mismatch_count} mismatch`],
            ],
        },
    ].filter(Boolean);

    return (
        <div className="space-y-5">
            <KpiStrip items={topKpis} />

            {/* Sorotan Risiko */}
            <SectionCard
                title="Sorotan Risiko & Perhatian Manajemen"
                description="Deteksi otomatis indikator kritis lintas modul pada cabang dan periode terpilih."
                badge={
                    redFlags.length > 0 ? (
                        <Badge color="red" size="sm">{redFlags.length} temuan</Badge>
                    ) : (
                        <Badge color="green" size="sm">Tidak ada alert kritis</Badge>
                    )
                }
            >
                {redFlags.length === 0 ? (
                    <EmptyState
                        variant="notification"
                        size="sm"
                        title="Operasional & Kepatuhan Berjalan Baik"
                        description="Tidak ada indikator berisiko tinggi yang terdeteksi untuk periode dan cabang ini."
                    />
                ) : (
                    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
                        {redFlags.map((flag, idx) => (
                            <button
                                key={`${flag.tab}-${idx}`}
                                type="button"
                                onClick={() => onSelectTab?.(flag.tab)}
                                className={`flex items-start justify-between gap-3 rounded-lg border p-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                    flag.severity === 'critical'
                                        ? 'border-rose-200 bg-rose-50/60 hover:bg-rose-50'
                                        : 'border-amber-200 bg-amber-50/60 hover:bg-amber-50'
                                }`}
                            >
                                <div className="flex min-w-0 items-start gap-2.5">
                                    <IconAlert
                                        className={`mt-0.5 h-4 w-4 shrink-0 ${flag.severity === 'critical' ? 'text-[#D64545]' : 'text-amber-600'}`}
                                        aria-hidden="true"
                                    />
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-900">{flag.title}</p>
                                        <p className="mt-0.5 text-[11.5px] text-slate-600">{flag.detail}</p>
                                    </div>
                                </div>
                                <IconArrowRight className="mt-0.5 h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                            </button>
                        ))}
                    </div>
                )}
            </SectionCard>

            {/* Ringkasan per Domain */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                {domainCards.map((card) => (
                    <SectionCard
                        key={card.key}
                        title={card.title}
                        badge={card.badge}
                        action={(
                            <button
                                type="button"
                                onClick={() => onSelectTab?.(card.key)}
                                className="inline-flex items-center gap-1 text-xs font-semibold text-[#1B365D] hover:underline focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                            >
                                <span>Detail</span>
                                <IconArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                        )}
                        bodyClassName="px-5 py-3"
                    >
                        <dl className="divide-y divide-[#ECECEF]">
                            {card.rows.map(([label, val]) => (
                                <div key={label} className="flex items-center justify-between gap-3 py-2 text-xs">
                                    <dt className="text-slate-600">{label}</dt>
                                    <dd className="text-right font-mono font-semibold tabular-nums text-slate-900">{val}</dd>
                                </div>
                            ))}
                        </dl>
                    </SectionCard>
                ))}
            </div>

            {/* Perbandingan Antar Cabang */}
            {branches.length > 0 && (
                <SectionCard
                    title="Perbandingan Kinerja Antar Cabang"
                    description="Matriks komparatif seluruh cabang untuk evaluasi pimpinan pusat."
                    bodyClassName="p-0"
                >
                    <div className="overflow-x-auto">
                        <table className="w-full text-left text-xs">
                            <thead className="border-b-[1.5px] border-[#D4D4D8] bg-white text-[11px] font-semibold uppercase tracking-[0.03em] text-slate-500">
                                <tr>
                                    <th className="px-4 py-2.5">Cabang</th>
                                    {branches[0]?.unit_occupancy_pct !== undefined && <th className="px-4 py-2.5 text-right">Okup. Unit</th>}
                                    {branches[0]?.nla_occupancy_pct !== undefined && <th className="px-4 py-2.5 text-right">Okup. NLA</th>}
                                    {branches[0]?.monthly_rent !== undefined && <th className="px-4 py-2.5 text-right">Sewa / Bln</th>}
                                    {branches[0]?.expiring_90d_count !== undefined && <th className="px-4 py-2.5 text-right">Habis ≤90h</th>}
                                    {branches[0]?.active_loos !== undefined && <th className="px-4 py-2.5 text-right">LOO Aktif</th>}
                                    {branches[0]?.missing_psm_count !== undefined && <th className="px-4 py-2.5 text-right">Belum PSM</th>}
                                    {branches[0]?.sidak_compliance_pct !== undefined && <th className="px-4 py-2.5 text-right">Sidak</th>}
                                    {branches[0]?.overdue_capa !== undefined && <th className="px-4 py-2.5 text-right">Overdue CAPA</th>}
                                    {branches[0]?.total_permits !== undefined && <th className="px-4 py-2.5 text-right">Surat Izin</th>}
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#ECECEF]">
                                {branches.map((b) => (
                                    <tr key={b.branch_id} className="hover:bg-zinc-50/70">
                                        <td className="px-4 py-2.5 font-semibold text-slate-900">
                                            {b.branch_name}
                                            <span className="ml-1.5 font-mono text-[10px] font-normal text-slate-400">{b.branch_code}</span>
                                        </td>
                                        {b.unit_occupancy_pct !== undefined && <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatPct(b.unit_occupancy_pct)}</td>}
                                        {b.nla_occupancy_pct !== undefined && <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums text-[#1B365D]">{formatPct(b.nla_occupancy_pct)}</td>}
                                        {b.monthly_rent !== undefined && <td className="px-4 py-2.5 text-right font-mono font-semibold tabular-nums">{formatRupiah(b.monthly_rent)}</td>}
                                        {b.expiring_90d_count !== undefined && <td className="px-4 py-2.5 text-right font-mono tabular-nums">{b.expiring_90d_count}</td>}
                                        {b.active_loos !== undefined && <td className="px-4 py-2.5 text-right font-mono tabular-nums">{b.active_loos}</td>}
                                        {b.missing_psm_count !== undefined && (
                                            <td className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${b.missing_psm_count > 0 ? 'text-[#D64545]' : 'text-emerald-700'}`}>
                                                {b.missing_psm_count}
                                            </td>
                                        )}
                                        {b.sidak_compliance_pct !== undefined && <td className="px-4 py-2.5 text-right font-mono tabular-nums">{formatPct(b.sidak_compliance_pct)}</td>}
                                        {b.overdue_capa !== undefined && (
                                            <td className={`px-4 py-2.5 text-right font-mono font-semibold tabular-nums ${b.overdue_capa > 0 ? 'text-[#D64545]' : 'text-slate-600'}`}>
                                                {b.overdue_capa}
                                            </td>
                                        )}
                                        {b.total_permits !== undefined && <td className="px-4 py-2.5 text-right font-mono tabular-nums">{b.total_permits}</td>}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </SectionCard>
            )}
        </div>
    );
}

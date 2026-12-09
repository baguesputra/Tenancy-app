<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="UTF-8">
    <title>Laporan Eksekutif Manajemen — {{ $filter['branch_label'] }}</title>
    <style>
        * { box-sizing: border-box; }
        body {
            font-family: DejaVu Sans, Arial, sans-serif;
            font-size: 10px;
            color: #18181b;
            line-height: 1.45;
            margin: 0;
            padding: 18px 22px;
        }
        .header {
            border-bottom: 2px solid #1B365D;
            padding-bottom: 10px;
            margin-bottom: 14px;
        }
        .header-table { width: 100%; border-collapse: collapse; }
        .eyebrow { font-size: 8.5px; text-transform: uppercase; letter-spacing: 0.08em; color: #1B365D; font-weight: bold; }
        .title { font-size: 16px; font-weight: bold; color: #09090b; margin: 2px 0; }
        .meta { font-size: 9px; color: #52525b; }
        .section { margin-bottom: 14px; page-break-inside: avoid; }
        .section-title {
            font-size: 11px;
            font-weight: bold;
            color: #1B365D;
            border-bottom: 1px solid #d4d4d8;
            padding-bottom: 4px;
            margin: 0 0 8px 0;
        }
        table.data {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 6px;
        }
        table.data th {
            background-color: #f4f4f5;
            color: #27272a;
            font-size: 8.5px;
            text-align: left;
            padding: 6px 8px;
            border: 1px solid #e4e4e7;
        }
        table.data td {
            padding: 6px 8px;
            border: 1px solid #e4e4e7;
            vertical-align: top;
        }
        .num { text-align: right; font-family: DejaVu Sans Mono, monospace; }
        .kpi-grid { width: 100%; border-collapse: separate; border-spacing: 6px 0; margin: 0 -6px 10px -6px; }
        .kpi-box {
            border: 1px solid #e4e4e7;
            background: #ffffff;
            padding: 8px 10px;
            width: 25%;
            vertical-align: top;
        }
        .kpi-label { font-size: 8.5px; color: #52525b; text-transform: uppercase; }
        .kpi-value { font-size: 13px; font-weight: bold; color: #09090b; margin-top: 3px; }
        .kpi-sub { font-size: 8px; color: #71717a; margin-top: 2px; }
        .badge-critical { color: #b91c1c; font-weight: bold; }
        .badge-warning { color: #b45309; font-weight: bold; }
        .footer {
            margin-top: 16px;
            border-top: 1px solid #e4e4e7;
            padding-top: 6px;
            font-size: 8px;
            color: #71717a;
            text-align: right;
        }
    </style>
</head>
<body>
@php
    $sec = $report['sections'] ?? [];
    $flags = $report['red_flags'] ?? [];
    $branches = $report['branch_comparison'] ?? [];
    $rp = fn ($val) => 'Rp ' . number_format((float) ($val ?? 0), 0, ',', '.');
@endphp

<div class="header">
    <table class="header-table">
        <tr>
            <td>
                <div class="eyebrow">Tenant Management System · Laporan Manajemen</div>
                <div class="title">Ringkasan Eksekutif Operasional &amp; Leasing</div>
                <div class="meta">
                    Cabang: <strong>{{ $filter['branch_label'] }}</strong> &nbsp;|&nbsp;
                    Periode: <strong>{{ $filter['period_label'] }}</strong> &nbsp;|&nbsp;
                    Dicetak: {{ $printedAt }} ({{ $printedBy }})
                </div>
            </td>
        </tr>
    </table>
</div>

@if (! empty($flags))
    <div class="section">
        <h2 class="section-title">Sorotan Risiko &amp; Tindak Lanjut Prioritas</h2>
        <table class="data">
            <thead>
                <tr>
                    <th style="width: 14%;">Prioritas</th>
                    <th style="width: 42%;">Temuan / Risiko</th>
                    <th style="width: 44%;">Rincian</th>
                </tr>
            </thead>
            <tbody>
                @foreach ($flags as $flag)
                    <tr>
                        <td>
                            <span class="{{ $flag['severity'] === 'critical' ? 'badge-critical' : 'badge-warning' }}">
                                {{ $flag['severity'] === 'critical' ? 'KRITIS' : 'PERHATIAN' }}
                            </span>
                        </td>
                        <td><strong>{{ $flag['title'] }}</strong></td>
                        <td>{{ $flag['detail'] }}</td>
                    </tr>
                @endforeach
            </tbody>
        </table>
    </div>
@endif

<div class="section">
    <h2 class="section-title">Ringkasan Indikator Utama Lintas Divisi</h2>
    <table class="data">
        <thead>
            <tr>
                <th style="width: 24%;">Domain</th>
                <th style="width: 42%;">Indikator</th>
                <th style="width: 34%;" class="num">Capaian / Status</th>
            </tr>
        </thead>
        <tbody>
            @if (isset($sec['occupancy']))
                <tr>
                    <td>Okupansi Unit</td>
                    <td>Unit Terisi / Total Disewakan</td>
                    <td class="num">{{ $sec['occupancy']['occupied_units'] }} / {{ $sec['occupancy']['leasable_units'] }} ({{ $sec['occupancy']['unit_occupancy_pct'] }}%)</td>
                </tr>
                <tr>
                    <td>Okupansi NLA (m²)</td>
                    <td>Luas Terisi / Total NLA</td>
                    <td class="num">{{ number_format($sec['occupancy']['occupied_nla_sqm'], 1, ',', '.') }} / {{ number_format($sec['occupancy']['leasable_nla_sqm'], 1, ',', '.') }} m² ({{ $sec['occupancy']['nla_occupancy_pct'] }}%)</td>
                </tr>
            @endif
            @if (isset($sec['commercial']))
                <tr>
                    <td>Komersial (Rent Roll)</td>
                    <td>Total Sewa Terkontrak / Bulan ({{ $sec['commercial']['active_contracts'] }} kontrak aktif)</td>
                    <td class="num">{{ $rp($sec['commercial']['total_monthly_rent']) }}</td>
                </tr>
                <tr>
                    <td>Risiko Jatuh Tempo</td>
                    <td>Kontrak Berakhir dalam &le; 90 Hari</td>
                    <td class="num">{{ $sec['commercial']['expiring_90d_count'] }} kontrak ({{ $rp($sec['commercial']['expiring_90d_rent']) }}/bln)</td>
                </tr>
            @endif
            @if (isset($sec['leasing']))
                <tr>
                    <td>Pipeline Akuisisi LOO</td>
                    <td>Masuk Periode Ini / Sedang Berjalan / Rata-rata Lead Time</td>
                    <td class="num">{{ $sec['leasing']['total_period'] }} masuk · {{ $sec['leasing']['active_pipeline'] }} aktif · {{ $sec['leasing']['avg_lead_days'] }} hari</td>
                </tr>
            @endif
            @if (isset($sec['legal']))
                <tr>
                    <td>Kepatuhan Hukum (PSM)</td>
                    <td>PSM Signed / Tenant Aktif Tanpa PSM Signed</td>
                    <td class="num">{{ $sec['legal']['signed_psm'] }} / {{ $sec['legal']['total_psm'] }} · {{ $sec['legal']['active_tenants_without_signed_psm'] }} belum signed</td>
                </tr>
            @endif
            @if (isset($sec['sidak']))
                <tr>
                    <td>Sidak &amp; CAPA</td>
                    <td>Skor Kepatuhan / Cakupan / CAPA Overdue</td>
                    <td class="num">{{ $sec['sidak']['avg_compliance_pct'] }}% · {{ $sec['sidak']['tenant_coverage_pct'] }}% cakupan · {{ $sec['sidak']['overdue_capa'] }} overdue</td>
                </tr>
            @endif
            @if (isset($sec['permits']))
                <tr>
                    <td>Surat Izin Kerja (SIK)</td>
                    <td>Total Pengajuan / Rata-rata SLA Persetujuan</td>
                    <td class="num">{{ $sec['permits']['total_permits'] }} izin · {{ $sec['permits']['avg_approval_hours'] }} jam/tahap</td>
                </tr>
            @endif
        </tbody>
    </table>
</div>

@if (! empty($branches))
    <div class="section">
        <h2 class="section-title">Perbandingan Kinerja Antar Cabang</h2>
        <table class="data">
            <thead>
                <tr>
                    <th>Cabang</th>
                    @if (array_key_exists('unit_occupancy_pct', $branches[0]))
                        <th class="num">Okup. Unit</th>
                        <th class="num">Okup. NLA</th>
                    @endif
                    @if (array_key_exists('monthly_rent', $branches[0]))
                        <th class="num">Sewa / Bln</th>
                        <th class="num">Habis &le;90h</th>
                    @endif
                    @if (array_key_exists('missing_psm_count', $branches[0]))
                        <th class="num">Tanpa PSM</th>
                    @endif
                    @if (array_key_exists('sidak_compliance_pct', $branches[0]))
                        <th class="num">Sidak</th>
                        <th class="num">Overdue CAPA</th>
                    @endif
                    @if (array_key_exists('total_permits', $branches[0]))
                        <th class="num">Surat Izin</th>
                    @endif
                </tr>
            </thead>
            <tbody>
                @foreach ($branches as $b)
                    <tr>
                        <td><strong>{{ $b['branch_name'] }}</strong></td>
                        @if (array_key_exists('unit_occupancy_pct', $b))
                            <td class="num">{{ $b['unit_occupancy_pct'] }}%</td>
                            <td class="num">{{ $b['nla_occupancy_pct'] }}%</td>
                        @endif
                        @if (array_key_exists('monthly_rent', $b))
                            <td class="num">{{ $rp($b['monthly_rent']) }}</td>
                            <td class="num">{{ $b['expiring_90d_count'] }}</td>
                        @endif
                        @if (array_key_exists('missing_psm_count', $b))
                            <td class="num">{{ $b['missing_psm_count'] }}</td>
                        @endif
                        @if (array_key_exists('sidak_compliance_pct', $b))
                            <td class="num">{{ $b['sidak_compliance_pct'] }}%</td>
                            <td class="num">{{ $b['overdue_capa'] }}</td>
                        @endif
                        @if (array_key_exists('total_permits', $b))
                            <td class="num">{{ $b['total_permits'] }}</td>
                        @endif
                    </tr>
                @endforeach
            </tbody>
        </table>
    </div>
@endif

<div class="footer">
    Dokumen dihasilkan otomatis dari Tenant Management System · Data bersifat rahasia internal manajemen.
</div>
</body>
</html>

<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title>Checklist Toko Setelah Selesai Fit Out — {{ $loo->loo_number }}</title>
    <style>
        @page { size: A4 portrait; margin: 12mm 14mm 12mm 14mm; }
        * { box-sizing: border-box; }
        body {
            font-family: "DejaVu Sans", sans-serif;
            color: #111827;
            font-size: 8pt;
            line-height: 1.28;
            margin: 0;
        }
        table.kop {
            width: 100%;
            border-collapse: collapse;
            border-bottom: 1.5pt solid #1B365D;
            margin-bottom: 8pt;
            padding-bottom: 6pt;
        }
        table.kop td {
            vertical-align: middle;
            padding-bottom: 5pt;
        }
        .kop-logo {
            width: 24%;
        }
        .kop-logo img {
            max-height: 30pt;
            max-width: 110pt;
        }
        .kop-title {
            width: 52%;
            text-align: center;
        }
        .kop-title h1 {
            margin: 0;
            font-size: 11.5pt;
            font-weight: bold;
            color: #1B365D;
            letter-spacing: 0.4pt;
            line-height: 1.2;
        }
        .kop-title .sub {
            margin-top: 2pt;
            font-size: 8pt;
            color: #475569;
        }
        .kop-meta {
            width: 24%;
            text-align: right;
            font-size: 7.5pt;
            color: #475569;
        }
        .kop-meta .loo-no {
            font-weight: bold;
            color: #111827;
            font-size: 8.5pt;
        }

        table.info-grid {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 8pt;
            background: #F7F9FC;
            border: 0.75pt solid #CBD7E6;
        }
        table.info-grid td {
            padding: 3pt 6pt;
            vertical-align: top;
            font-size: 8pt;
        }
        table.info-grid td.lbl {
            width: 16%;
            color: #475569;
            font-weight: bold;
            white-space: nowrap;
        }
        table.info-grid td.sep {
            width: 2%;
            text-align: center;
            color: #64748b;
        }
        table.info-grid td.val {
            width: 32%;
            color: #0f172a;
            font-weight: bold;
        }

        table.chk {
            width: 100%;
            border-collapse: collapse;
            margin-bottom: 7pt;
        }
        table.chk th,
        table.chk td {
            border: 0.6pt solid #94a3b8;
            padding: 2.5pt 4.5pt;
            vertical-align: top;
        }
        table.chk thead th {
            background: #1B365D;
            color: #ffffff;
            font-size: 7.5pt;
            font-weight: bold;
            text-align: center;
            padding: 3.5pt 4pt;
        }
        table.chk td.col-no {
            width: 4%;
            text-align: center;
            font-weight: bold;
            background: #F8FAFC;
        }
        table.chk td.col-dept {
            width: 17%;
            font-weight: bold;
            color: #1B365D;
            background: #F8FAFC;
        }
        table.chk td.col-item {
            width: 35%;
        }
        table.chk td.col-mark {
            width: 6%;
            text-align: center;
            font-weight: bold;
            font-size: 8.5pt;
        }
        table.chk td.col-ket {
            width: 32%;
            font-size: 7.5pt;
            color: #334155;
        }
        .mark-ok {
            color: #047857;
        }
        .mark-no {
            color: #b91c1c;
        }

        tr.signoff-row td {
            background: #FAFBFD;
            padding: 3.5pt 5pt;
            border-bottom: 1pt solid #64748b;
        }
        table.signoff-inner {
            width: 100%;
            border-collapse: collapse;
        }
        table.signoff-inner td {
            border: none;
            padding: 0.5pt 2pt;
            vertical-align: middle;
        }
        .stamp-badge {
            display: inline-block;
            background: #ECFDF5;
            border: 0.6pt solid #6EE7B7;
            color: #065F46;
            font-size: 6.8pt;
            font-weight: bold;
            padding: 1pt 4pt;
            border-radius: 2pt;
        }
        .stamp-pending {
            display: inline-block;
            background: #F1F5F9;
            border: 0.6pt solid #CBD5E1;
            color: #64748B;
            font-size: 6.8pt;
            padding: 1pt 4pt;
            border-radius: 2pt;
        }
        .stamp-code {
            font-family: "DejaVu Sans Mono", monospace;
            font-size: 6.8pt;
            font-weight: bold;
            color: #065F46;
        }

        .notes-box {
            border: 0.6pt solid #CBD7E6;
            background: #F8FAFC;
            padding: 4pt 6pt;
            margin-bottom: 8pt;
            font-size: 7.5pt;
        }

        .mengetahui-wrap {
            page-break-inside: avoid;
            margin-top: 6pt;
        }
        .city-date {
            font-size: 8pt;
            margin-bottom: 4pt;
            font-weight: bold;
            color: #1e293b;
        }
        table.sign-footer {
            width: 100%;
            border-collapse: collapse;
        }
        table.sign-footer td {
            width: 50%;
            vertical-align: top;
            border: 0.6pt solid #CBD7E6;
            padding: 6pt 8pt;
            background: #ffffff;
        }
        .sf-title {
            font-size: 7.5pt;
            font-weight: bold;
            text-transform: uppercase;
            color: #475569;
            margin-bottom: 4pt;
        }
        .sf-stamp {
            border: 0.6pt solid #A7F3D0;
            background: #ECFDF5;
            padding: 4pt 6pt;
            margin: 3pt 0 5pt;
        }
        .sf-stamp-title {
            font-size: 7pt;
            font-weight: bold;
            color: #047857;
            text-transform: uppercase;
        }
        .sf-stamp-meta {
            font-size: 6.8pt;
            color: #334155;
            margin-top: 1.5pt;
        }
        .sf-space {
            height: 28pt;
        }
        .sf-name {
            font-size: 8.5pt;
            font-weight: bold;
            color: #0f172a;
            text-decoration: underline;
        }
        .sf-role {
            font-size: 7.5pt;
            color: #475569;
            margin-top: 1pt;
        }
        .foot-print {
            margin-top: 6pt;
            font-size: 6.8pt;
            color: #64748b;
            text-align: right;
        }

        .page-break {
            page-break-before: always;
        }
        .doc-header {
            text-align: center;
            border-bottom: 1pt solid #1B365D;
            padding-bottom: 5pt;
            margin-bottom: 8pt;
        }
        .doc-header h2 {
            margin: 0;
            font-size: 11pt;
            font-weight: bold;
            color: #1B365D;
            letter-spacing: 0.3pt;
        }
        .doc-header .doc-sub {
            margin-top: 2pt;
            font-size: 8.5pt;
            font-weight: bold;
            color: #334155;
        }
        table.photo-grid {
            width: 100%;
            border-collapse: separate;
            border-spacing: 6pt;
        }
        table.photo-grid td {
            width: 50%;
            border: 0.6pt solid #CBD7E6;
            background: #ffffff;
            padding: 4pt;
            text-align: center;
            vertical-align: middle;
        }
        table.photo-grid td.empty-cell {
            border: none;
            background: transparent;
        }
        table.photo-grid img {
            max-width: 100%;
            max-height: 68mm;
        }
        .photo-cap {
            margin-top: 3pt;
            font-size: 7pt;
            color: #475569;
            font-weight: bold;
        }
    </style>
</head>
<body>
    {{-- Header Resmi --}}
    <table class="kop">
        <tr>
            <td class="kop-logo">
                @if (! empty($logoData))
                    <img src="{{ $logoData }}" alt="{{ $branchName }}">
                @else
                    <strong style="font-size: 10.5pt; color: #1B365D;">{{ $branchName }}</strong>
                @endif
            </td>
            <td class="kop-title">
                <h1>CHECK LIST TOKO</h1>
                <h1>SETELAH SELESAI FIT OUT</h1>
                <div class="sub">{{ $branchName }}</div>
            </td>
            <td class="kop-meta">
                <div>No. LOO</div>
                <div class="loo-no">{{ $loo->loo_number ?: '-' }}</div>
                <div style="margin-top: 2pt;">Foto: {{ $totalPhotos }} lampiran</div>
            </td>
        </tr>
    </table>

    {{-- Informasi Toko / Unit --}}
    <table class="info-grid">
        <tr>
            <td class="lbl">Nama Toko</td>
            <td class="sep">:</td>
            <td class="val">{{ $storeName }}</td>
            <td class="lbl">Luas</td>
            <td class="sep">:</td>
            <td class="val">{{ $areaText }} m<sup>2</sup></td>
        </tr>
        <tr>
            <td class="lbl">Ruangan / Unit</td>
            <td class="sep">:</td>
            <td class="val">{{ $unitLocation }}</td>
            <td class="lbl">Cabang</td>
            <td class="sep">:</td>
            <td class="val">{{ $loo->branch?->name ?? '-' }}</td>
        </tr>
    </table>

    {{-- Tabel Checklist 5 Departemen --}}
    <table class="chk">
        <thead>
            <tr>
                <th rowspan="2" style="width: 4%;">No</th>
                <th rowspan="2" style="width: 17%;">Department</th>
                <th rowspan="2" style="width: 35%;">Uraian</th>
                <th colspan="2" style="width: 12%;">Status</th>
                <th rowspan="2" style="width: 32%;">Keterangan</th>
            </tr>
            <tr>
                <th style="width: 6%;">Ok</th>
                <th style="width: 6%;">Tidak</th>
            </tr>
        </thead>
        <tbody>
            @foreach ($departments as $dept)
                @php
                    $rowCount = count($dept['rows']);
                    $so = $dept['signoff'];
                @endphp
                @foreach ($dept['rows'] as $rowIdx => $row)
                    <tr>
                        @if ($rowIdx === 0)
                            <td class="col-no" rowspan="{{ $rowCount + 1 }}">{{ $dept['number'] }}</td>
                            <td class="col-dept" rowspan="{{ $rowCount + 1 }}">{{ $dept['label'] }}</td>
                        @endif
                        <td class="col-item">{{ $row['label'] }}</td>
                        <td class="col-mark mark-ok">{!! $row['status'] === 'Ok' ? '&#10003;' : '' !!}</td>
                        <td class="col-mark mark-no">{!! $row['status'] === 'Tidak' ? '&#10003;' : '' !!}</td>
                        <td class="col-ket">{{ $row['keterangan'] !== '' ? $row['keterangan'] : '-' }}</td>
                    </tr>
                @endforeach
                <tr class="signoff-row">
                    <td colspan="4">
                        <table class="signoff-inner">
                            <tr>
                                <td style="width: 46%;">
                                    <strong>Diterima / Diperiksa oleh:</strong>
                                    @if ($so['signed'])
                                        {{ $so['name'] }} ({{ $so['position'] }})
                                        <br>
                                        <span style="color: #475569; font-size: 7pt;">
                                            {{ $so['day'] ? $so['day'].', ' : '' }}{{ $so['signed_at_wita'] ?: $so['date_formatted'] }}
                                        </span>
                                    @else
                                        <span style="color: #64748b;">Hari: ............ &nbsp; Tgl: ............ &nbsp; Nama: ....................</span>
                                    @endif
                                </td>
                                <td style="width: 54%; text-align: right;">
                                    @if ($so['signed'])
                                        <span class="stamp-badge">DISAHKAN SECARA DIGITAL</span>
                                        @if ($so['verification_code'] !== '')
                                            <div class="stamp-code" style="margin-top: 1.5pt;">{{ $so['verification_code'] }}</div>
                                        @endif
                                    @else
                                        <span class="stamp-pending">Belum disahkan secara digital</span>
                                    @endif
                                </td>
                            </tr>
                        </table>
                    </td>
                </tr>
            @endforeach
        </tbody>
    </table>

    @if ($notes !== '')
        <div class="notes-box">
            <strong>Catatan:</strong> {{ $notes }}
        </div>
    @endif

    {{-- Blok Mengetahui --}}
    <div class="mengetahui-wrap">
        <div class="city-date">{{ $footer['city_date'] }} — Mengetahui:</div>
        <table class="sign-footer">
            <tr>
                <td>
                    <div class="sf-title">Pihak Penyewa</div>
                    @if ($footer['tenant_signed'])
                        <div class="sf-stamp">
                            <div class="sf-stamp-title">Dikonfirmasi Secara Digital</div>
                            <div class="sf-stamp-meta">
                                {{ $footer['tenant_signed_at_wita'] ?: '' }}
                                @if ($footer['tenant_recorded_by_name'] !== '')
                                    · Dicatat oleh {{ $footer['tenant_recorded_by_name'] }}
                                @endif
                            </div>
                            @if ($footer['tenant_verification_code'] !== '')
                                <div class="stamp-code" style="margin-top: 1.5pt;">{{ $footer['tenant_verification_code'] }}</div>
                            @endif
                        </div>
                    @else
                        <div class="sf-space"></div>
                    @endif
                    <div class="sf-name">{{ $footer['tenant_name'] }}</div>
                    <div class="sf-role">Pihak Penyewa / Tenant</div>
                </td>
                <td>
                    <div class="sf-title">Deputy General Manager</div>
                    @if ($footer['gm_approved'])
                        <div class="sf-stamp">
                            <div class="sf-stamp-title">Disetujui Secara Digital</div>
                            <div class="sf-stamp-meta">{{ $footer['gm_approved_at_wita'] ?: '' }}</div>
                            @if ($footer['gm_verification_code'] !== '')
                                <div class="stamp-code" style="margin-top: 1.5pt;">{{ $footer['gm_verification_code'] }}</div>
                            @endif
                        </div>
                    @else
                        <div class="sf-space"></div>
                    @endif
                    <div class="sf-name">{{ $footer['gm_name'] !== '' ? $footer['gm_name'] : '........................................' }}</div>
                    <div class="sf-role">{{ $footer['gm_position'] }}</div>
                </td>
            </tr>
        </table>
        <div class="foot-print">Dicetak dari Sistem Manajemen Tenant · {{ $printedAt }}</div>
    </div>

    {{-- Lampiran Halaman Foto Dokumentasi Setelah Checklist (6 foto/halaman A4, maks. 20 foto) --}}
    @foreach ($photoPages as $pageIdx => $pagePhotos)
        <div class="page-break">
            <div class="doc-header">
                <h2>DOKUMENTASI SETELAH CHECKLIST</h2>
                <div class="doc-sub">
                    {{ $storeName }} · {{ $unitLocationUpper }}
                    @if (count($photoPages) > 1)
                        (Halaman {{ $pageIdx + 1 }}/{{ count($photoPages) }})
                    @endif
                </div>
            </div>

            <table class="photo-grid">
                @foreach (array_chunk($pagePhotos, 2) as $pair)
                    <tr>
                        @foreach ($pair as $photo)
                            <td>
                                <img src="{{ $photo['uri'] }}" alt="Dokumentasi {{ $photo['index'] }}">
                                <div class="photo-cap">Foto {{ $photo['index'] }} dari {{ $totalPhotos }}</div>
                            </td>
                        @endforeach
                        @if (count($pair) === 1)
                            <td class="empty-cell"></td>
                        @endif
                    </tr>
                @endforeach
            </table>
        </div>
    @endforeach
</body>
</html>

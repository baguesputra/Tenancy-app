<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title>Perjanjian Sewa Menyewa — {{ $ctx['psm_number'] }}</title>
    <style>
        @page { size: A4 portrait; margin: 22mm 20mm 20mm 22mm; }
        * { box-sizing: border-box; }
        body {
            font-family: "DejaVu Sans", sans-serif;
            color: #111827;
            font-size: 9.8pt;
            line-height: 1.48;
            margin: 0;
        }
        .watermark {
            position: fixed;
            top: 42%;
            left: 12%;
            width: 76%;
            text-align: center;
            font-size: 54pt;
            font-weight: bold;
            color: rgba(148, 163, 184, 0.18);
            transform: rotate(-32deg);
            z-index: -1;
        }
        .header {
            text-align: center;
            margin-bottom: 14pt;
            border-bottom: 1.5pt solid #1B365D;
            padding-bottom: 10pt;
        }
        .header h1 {
            margin: 0;
            font-size: 13.5pt;
            font-weight: bold;
            color: #1B365D;
            letter-spacing: 0.4pt;
        }
        .header .sub {
            margin-top: 2pt;
            font-size: 10.5pt;
            font-weight: bold;
        }
        .header .doc-no {
            margin-top: 4pt;
            font-size: 10pt;
            font-weight: bold;
        }
        p.body-text {
            margin: 0 0 8pt;
            text-align: justify;
        }
        table.party {
            width: 100%;
            border-collapse: collapse;
            margin: 0 0 6pt 10pt;
        }
        table.party td {
            padding: 1.5pt 3pt;
            vertical-align: top;
        }
        table.party td.lbl { width: 130pt; color: #334155; }
        table.party td.sep { width: 10pt; text-align: center; }
        .pasal-title {
            margin: 11pt 0 4pt;
            font-size: 10pt;
            font-weight: bold;
            color: #0F1E36;
        }
        table.fees {
            width: 100%;
            border-collapse: collapse;
            margin: 6pt 0 8pt;
        }
        table.fees th, table.fees td {
            border: 0.75pt solid #CBD5E1;
            padding: 5pt 8pt;
            text-align: left;
            font-size: 9.2pt;
        }
        table.fees th {
            width: 38%;
            background: #F8FAFC;
            color: #1E293B;
        }
        table.signatures {
            width: 100%;
            border-collapse: collapse;
            margin-top: 14pt;
        }
        table.signatures td {
            width: 50%;
            vertical-align: top;
            padding-right: 10pt;
        }
        .sig-space { height: 52pt; color: #94A3B8; font-size: 8.5pt; padding-top: 20pt; }
        .sig-name { font-weight: bold; text-decoration: underline; }
    </style>
</head>
<body>
    @if($ctx['is_draft_watermark'])
        <div class="watermark">DRAFT</div>
    @endif

    <div class="header">
        <h1>PERJANJIAN SEWA MENYEWA RUANG USAHA</h1>
        <div class="sub">{{ $ctx['branch_name'] }}</div>
        <div class="doc-no">No. {{ $ctx['psm_number'] }}</div>
    </div>

    <p class="body-text">
        Pada hari <strong>{{ $ctx['doc_date_full'] }}</strong>, bertempat di {{ $ctx['signing_city'] }}, yang bertanda tangan di bawah ini:
    </p>

    <table class="party">
        <tr><td class="lbl">Perusahaan</td><td class="sep">:</td><td>{{ $ctx['first_party_company'] }}</td></tr>
        <tr><td class="lbl">Nama</td><td class="sep">:</td><td>{{ $ctx['first_party_name'] }}</td></tr>
        <tr><td class="lbl">Jabatan</td><td class="sep">:</td><td>{{ $ctx['first_party_position'] }}</td></tr>
        <tr><td class="lbl">Alamat</td><td class="sep">:</td><td>{{ $ctx['first_party_address'] }}</td></tr>
    </table>
    <p class="body-text">
        Bertindak untuk dan atas nama pengelola <strong>{{ $ctx['branch_name'] }}</strong>, selanjutnya disebut sebagai <strong>PIHAK PERTAMA</strong>.
    </p>

    <table class="party">
        <tr><td class="lbl">Badan Hukum / Usaha</td><td class="sep">:</td><td>{{ $ctx['second_party_entity'] }}</td></tr>
        <tr><td class="lbl">Nama Toko / Brand</td><td class="sep">:</td><td>{{ $ctx['brand_name'] }}</td></tr>
        <tr><td class="lbl">Diwakili Oleh</td><td class="sep">:</td><td>{{ $ctx['second_party_name'] }}</td></tr>
        <tr><td class="lbl">Jabatan</td><td class="sep">:</td><td>{{ $ctx['second_party_position'] }}</td></tr>
        <tr><td class="lbl">Alamat</td><td class="sep">:</td><td>{{ $ctx['second_party_address'] }}</td></tr>
        <tr><td class="lbl">Telepon</td><td class="sep">:</td><td>{{ $ctx['second_party_phone'] }}</td></tr>
    </table>
    <p class="body-text">
        Bertindak sah untuk dan atas nama penyewa ruang usaha, selanjutnya disebut sebagai <strong>PIHAK KEDUA</strong>.
    </p>

    <p class="body-text">
        Berdasarkan Letter of Offer (LOO) No. <strong>{{ $ctx['loo_number'] }}</strong> (diterima tanggal {{ $ctx['loo_received_date'] }}), PARA PIHAK sepakat untuk mengikatkan diri dalam Perjanjian Sewa Menyewa Ruang Usaha ini dengan ketentuan sebagai berikut:
    </p>

    <div class="pasal-title">PASAL 1 — OBJEK DAN LUAS SEWA</div>
    <p class="body-text">
        PIHAK PERTAMA menyewakan kepada PIHAK KEDUA ruang usaha di {{ $ctx['branch_name'] }} pada unit <strong>{{ $ctx['unit_location'] }}</strong> (Kode Unit: {{ $ctx['unit_codes'] }}) dengan luas ruang <strong>{{ $ctx['final_area_formatted'] }}</strong> ({{ $ctx['area_source_note'] }}) untuk kegiatan usaha/brand <strong>{{ $ctx['brand_name'] }}</strong>.
    </p>

    <div class="pasal-title">PASAL 2 — JANGKA WAKTU SEWA</div>
    <p class="body-text">
        Jangka waktu sewa menyewa disepakati selama <strong>{{ $ctx['lease_duration_text'] }}</strong>, terhitung mulai tanggal <strong>{{ $ctx['start_date_formatted'] }}</strong> sampai dengan tanggal <strong>{{ $ctx['end_date_formatted'] }}</strong>.
    </p>

    <div class="pasal-title">PASAL 3 — BIAYA SEWA, SERVICE CHARGE, DAN JAMINAN</div>
    <table class="fees">
        <tr><th>Sewa Bulanan Indoor</th><td>{{ $ctx['monthly_rent_rp'] }}</td></tr>
        <tr><th>Harga per m² Indoor</th><td>{{ $ctx['rent_per_sqm_rp'] }}</td></tr>
        <tr><th>Service Charge Indoor</th><td>{{ $ctx['service_charge_rp'] }}</td></tr>
        <tr><th>Biaya Promosi Indoor</th><td>{{ $ctx['promotion_fund_rp'] }}</td></tr>
        @if(!empty($ctx['has_outdoor']))
            <tr><th>Luas Outdoor</th><td>{{ $ctx['outdoor_area_formatted'] }}</td></tr>
            <tr><th>Harga per m² Outdoor</th><td>{{ $ctx['outdoor_rent_per_sqm_rp'] }}</td></tr>
            <tr><th>Sewa Bulanan Outdoor</th><td>{{ $ctx['outdoor_monthly_rent_rp'] }}</td></tr>
            <tr><th>Service Charge Outdoor</th><td>{{ $ctx['outdoor_service_charge_rp'] }}</td></tr>
            <tr><th>Biaya Promosi Outdoor</th><td>{{ $ctx['outdoor_promotion_fund_rp'] }}</td></tr>
        @endif
        <tr><th>Deposit Sewa (Gabungan)</th><td>{{ $ctx['deposit_amount_rp'] }} ({{ $ctx['deposit_months'] }} bulan)</td></tr>
        @if(!empty($ctx['internet_deposit_rp']))
            <tr><th>Deposit Internet</th><td>{{ $ctx['internet_deposit_rp'] }}</td></tr>
            @if(!empty($ctx['internet_installation_fee_rp']))
                <tr><th>Biaya Pemasangan Internet</th><td>{{ $ctx['internet_installation_fee_rp'] }}</td></tr>
            @endif
        @endif
        @if(!empty($ctx['phone_deposit_rp']))
            <tr><th>Deposit Telepon</th><td>{{ $ctx['phone_deposit_rp'] }}</td></tr>
            @if(!empty($ctx['phone_installation_fee_rp']))
                <tr><th>Biaya Pemasangan Telepon</th><td>{{ $ctx['phone_installation_fee_rp'] }}</td></tr>
            @endif
        @endif
        <tr><th>DP Fit Out (Gabungan)</th><td>{{ $ctx['fitout_dp_amount_rp'] }} ({{ $ctx['fitout_dp_pct'] }})</td></tr>
        @if(!empty($ctx['revenue_sharing_pct']))
            <tr><th>Revenue Sharing</th><td>{{ $ctx['revenue_sharing_pct'] }}</td></tr>
        @endif
    </table>

    <div class="pasal-title">PASAL 4 — SERAH TERIMA RUANG &amp; PEKERJAAN FIT OUT</div>
    <p class="body-text">
        Penyerahan ruang usaha didokumentasikan dalam Berita Acara Pengukuran Ruang (No. {{ $ctx['ba_measurement_number'] }}) dan Berita Acara Serah Terima Ruang (No. {{ $ctx['ba_handover_number'] }}). PIHAK KEDUA wajib mematuhi Fit Out Guide, perizinan operasional gedung, serta melunasi kewajiban DP sebelum pelaksanaan fit out.
    </p>

    <div class="pasal-title">PASAL 5 — KETENTUAN UMUM &amp; PENYELESAIAN PERSELISIHAN</div>
    <p class="body-text">
        PIHAK KEDUA dilarang mengalihkan sebagian atau seluruh hak sewa tanpa persetujuan tertulis PIHAK PERTAMA. Perselisihan yang timbul diselesaikan secara musyawarah untuk mufakat sebelum menempuh jalur hukum pada yurisdiksi pengadilan negeri setempat.
    </p>

    @if($ctx['special_clauses'] !== '')
        <div class="pasal-title">PASAL 6 — KETENTUAN KHUSUS</div>
        <p class="body-text">{!! nl2br(e($ctx['special_clauses'])) !!}</p>
    @endif

    <p class="body-text" style="margin-top: 10pt;">
        Demikian Perjanjian Sewa Menyewa ini dibuat dalam rangkap 2 (dua) bermeterai cukup dan mempunyai kekuatan hukum yang sama bagi PARA PIHAK.
    </p>
    <p class="body-text" style="margin-top: 6pt;">
        {{ $ctx['signing_city'] }}, {{ $ctx['doc_date_short'] }}
    </p>

    <table class="signatures">
        <tr>
            <td>
                <strong>PIHAK PERTAMA</strong><br>
                <span>{{ $ctx['first_party_company'] }}</span>
                <div class="sig-space">[Materai]</div>
                <div class="sig-name">{{ $ctx['first_party_name'] }}</div>
                <div>{{ $ctx['first_party_position'] }}</div>
            </td>
            <td>
                <strong>PIHAK KEDUA</strong><br>
                <span>{{ $ctx['second_party_entity'] }}</span>
                <div class="sig-space"></div>
                <div class="sig-name">{{ $ctx['second_party_name'] }}</div>
                <div>{{ $ctx['second_party_position'] }}</div>
            </td>
        </tr>
    </table>
</body>
</html>

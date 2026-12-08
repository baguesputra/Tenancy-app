<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title>Adendum Ke-{{ $addendum->roman_sequence }} — {{ $addendum->addendum_number ?: $ctx['psm_number'] }}</title>
    <style>
        @page { size: A4 portrait; margin: 22mm 20mm 20mm 22mm; }
        * { box-sizing: border-box; }
        body {
            font-family: "DejaVu Sans", sans-serif;
            color: #111827;
            font-size: 9.8pt;
            line-height: 1.5;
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
            margin-bottom: 16pt;
            border-bottom: 1.5pt solid #1B365D;
            padding-bottom: 10pt;
        }
        .header h1 {
            margin: 0;
            font-size: 13.5pt;
            font-weight: bold;
            color: #1B365D;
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
            margin: 0 0 9pt;
            text-align: justify;
        }
        .meta-box {
            border: 0.75pt solid #CBD5E1;
            background: #F8FAFC;
            padding: 8pt 10pt;
            margin: 8pt 0 12pt;
            font-size: 9.2pt;
        }
        .pasal-title {
            margin: 12pt 0 4pt;
            font-size: 10pt;
            font-weight: bold;
            color: #0F1E36;
        }
        table.signatures {
            width: 100%;
            border-collapse: collapse;
            margin-top: 16pt;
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
    @if($addendum->status !== 'signed')
        <div class="watermark">DRAFT</div>
    @endif

    <div class="header">
        <h1>ADENDUM KE-{{ $addendum->roman_sequence }}</h1>
        <div class="sub">PERJANJIAN SEWA MENYEWA RUANG USAHA</div>
        <div class="doc-no">No. {{ $addendum->addendum_number ?: 'DRAFT-ADD-'.$addendum->roman_sequence }}</div>
    </div>

    <div class="meta-box">
        <strong>Merujuk PSM Induk:</strong> {{ $ctx['psm_number'] }} ·
        <strong>Brand / Tenant:</strong> {{ $ctx['brand_name'] }} ({{ $ctx['second_party_entity'] }}) ·
        <strong>Unit:</strong> {{ $ctx['unit_codes'] }}<br>
        <strong>Kategori Perubahan:</strong> {{ $addendum->changeTypeLabel() }} ·
        <strong>Perihal:</strong> {{ $addendum->title }}
    </div>

    <p class="body-text">
        Pada tempat {{ $ctx['signing_city'] }}, PARA PIHAK yaitu <strong>{{ $ctx['first_party_company'] }}</strong> (selaku <strong>PIHAK PERTAMA</strong>) dan <strong>{{ $ctx['second_party_entity'] }}</strong> / {{ $ctx['brand_name'] }} (selaku <strong>PIHAK KEDUA</strong>), berdasarkan Perjanjian Sewa Menyewa Ruang Usaha No. <strong>{{ $ctx['psm_number'] }}</strong>, sepakat mengadakan perubahan/penambahan ketentuan ("Adendum ke-{{ $addendum->roman_sequence }}") dengan rincian sebagai berikut:
    </p>

    <div class="pasal-title">PASAL 1 — RINGKASAN PERUBAHAN</div>
    <p class="body-text">{!! nl2br(e($addendum->summary)) !!}</p>

    @php $nextPasal = 2; @endphp
    @if(trim((string) ($addendum->clause_details ?? '')) !== '')
        <div class="pasal-title">PASAL 2 — REDAKSI PERUBAHAN KLAUSUL</div>
        <p class="body-text">{!! nl2br(e($addendum->clause_details)) !!}</p>
        @php $nextPasal = 3; @endphp
    @endif

    <div class="pasal-title">PASAL {{ $nextPasal }} — KEBERLAKUAN KLAUSUL LAINNYA</div>
    <p class="body-text">
        Adendum ke-{{ $addendum->roman_sequence }} ini berlaku efektif sejak
        <strong>{{ $addendum->effective_date ? $addendum->effective_date->translatedFormat('d F Y') : 'tanggal penandatanganan Adendum ini' }}</strong>
        dan menjadi bagian yang tidak terpisahkan dari Perjanjian Sewa Menyewa No. {{ $ctx['psm_number'] }}. Seluruh ketentuan lain dalam Perjanjian Induk yang tidak diubah oleh Adendum ini dinyatakan tetap berlaku penuh dan mengikat PARA PIHAK.
    </p>

    <p class="body-text" style="margin-top: 12pt;">
        {{ $ctx['signing_city'] }}, {{ ($addendum->signed_date ?: $addendum->effective_date ?: now()->timezone('Asia/Makassar'))->translatedFormat('d F Y') }}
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

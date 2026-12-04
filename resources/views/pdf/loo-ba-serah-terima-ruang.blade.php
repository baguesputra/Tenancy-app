<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title>Berita Acara Serah Terima Ruang — {{ $baNumber }}</title>
    <style>
        @page { size: A4 portrait; margin: 16mm 20mm 14mm 22mm; }
        * { box-sizing: border-box; }
        body {
            font-family: "DejaVu Sans", sans-serif;
            color: #111827;
            font-size: 9pt;
            line-height: 1.32;
            margin: 0;
        }
        .header {
            text-align: center;
            margin-bottom: 10pt;
        }
        .header h1 {
            margin: 0;
            font-size: 15.5pt;
            font-weight: bold;
            letter-spacing: 0.5pt;
            line-height: 1.18;
        }
        .header .ba-no {
            margin-top: 3pt;
            font-size: 9.5pt;
            font-weight: bold;
        }
        p.body-text {
            margin: 0 0 5pt;
            text-align: justify;
        }
        table.party {
            width: 100%;
            border-collapse: collapse;
            margin: 0 0 4pt 10pt;
        }
        table.party td {
            padding: 1.2pt 3pt;
            vertical-align: top;
        }
        table.party td.lbl {
            width: 118pt;
            white-space: nowrap;
        }
        table.party td.sep {
            width: 11pt;
            text-align: center;
        }
        table.checklist {
            width: 100%;
            border-collapse: collapse;
            margin: 6pt 0 8pt;
        }
        table.checklist td {
            padding: 1.2pt 3pt;
            vertical-align: top;
        }
        table.checklist td.num {
            width: 22pt;
        }
        table.checklist td.lbl {
            width: 138pt;
        }
        table.checklist td.sep {
            width: 11pt;
            text-align: center;
        }
        .city-date {
            margin: 6pt 0 6pt;
        }
        table.signatures {
            width: 100%;
            border-collapse: collapse;
            margin-top: 4pt;
        }
        table.signatures td {
            width: 50%;
            vertical-align: top;
            padding: 0 6pt 0 0;
        }
        .sig-space {
            height: 44pt;
        }
        .sig-name {
            font-weight: bold;
            text-decoration: underline;
        }
        .sig-role {
            margin-top: 1pt;
        }
        .page-break {
            page-break-before: always;
        }
        .doc-heading {
            text-align: center;
            font-size: 12pt;
            font-weight: bold;
            text-decoration: underline;
            margin: 0 0 14pt;
        }
        .empty-photos {
            text-align: center;
            color: #6b7280;
            font-style: italic;
            margin-top: 28pt;
        }
        .single-photo-wrap {
            text-align: center;
            margin-top: 10pt;
        }
        .single-photo-wrap img {
            max-width: 100%;
            max-height: 185mm;
            border: 0.75pt solid #cbd5e1;
            padding: 3pt;
        }
        table.photo-grid {
            width: 100%;
            border-collapse: separate;
            border-spacing: 8pt;
        }
        table.photo-grid td {
            width: 50%;
            text-align: center;
            vertical-align: middle;
            border: 0.75pt solid #cbd5e1;
            padding: 5pt;
            background: #ffffff;
        }
        table.photo-grid td.empty-cell {
            border: none;
            background: transparent;
        }
        table.photo-grid img {
            max-width: 100%;
            max-height: 76mm;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>BERITA ACARA</h1>
        <h1>SERAH TERIMA RUANG</h1>
        <div class="ba-no">No. {{ $baNumber }}</div>
    </div>

    <p class="body-text">
        Pada hari <strong>{{ $fullDate }}</strong> Yang bertanda tangan di bawah ini:
    </p>

    <table class="party">
        <tr>
            <td class="lbl">Nama</td>
            <td class="sep">:</td>
            <td>{{ $firstParty['name'] }}</td>
        </tr>
        <tr>
            <td class="lbl">Jabatan/Pekerjaan</td>
            <td class="sep">:</td>
            <td>{{ $firstParty['position'] }}</td>
        </tr>
        <tr>
            <td class="lbl">Alamat</td>
            <td class="sep">:</td>
            <td>{{ $firstParty['address'] }}</td>
        </tr>
        <tr>
            <td class="lbl">Telp &amp; Fax</td>
            <td class="sep">:</td>
            <td>{{ $firstParty['phone'] }}</td>
        </tr>
    </table>

    <p class="body-text">
        Selanjutnya disebut <strong>&ldquo;PIHAK PERTAMA&rdquo;</strong> (yang menyerahkan).
    </p>

    <p class="body-text">
        <strong>Telah melaksanakan penyerahan/serah terima ruang kepada:</strong>
    </p>

    <table class="party">
        <tr>
            <td class="lbl">Nama</td>
            <td class="sep">:</td>
            <td>{{ $secondParty['name'] }}</td>
        </tr>
        <tr>
            <td class="lbl">Nama Tenant</td>
            <td class="sep">:</td>
            <td>{{ $secondParty['store_name'] }}</td>
        </tr>
        <tr>
            <td class="lbl">Jabatan/Pekerjaan</td>
            <td class="sep">:</td>
            <td>{{ $secondParty['position'] }}</td>
        </tr>
        <tr>
            <td class="lbl">Lokasi Toko</td>
            <td class="sep">:</td>
            <td>{{ $secondParty['unit_location'] }}</td>
        </tr>
        <tr>
            <td class="lbl">Luas</td>
            <td class="sep">:</td>
            <td><strong>{{ $secondParty['measured_area'] }} m<sup>2</sup></strong></td>
        </tr>
        <tr>
            <td class="lbl">Telp &amp; Fax</td>
            <td class="sep">:</td>
            <td>{{ $secondParty['phone'] }}</td>
        </tr>
    </table>

    <p class="body-text">
        Selanjutnya disebut &ldquo;<strong>PIHAK KEDUA</strong>&rdquo; (yang menerima).
    </p>

    <p class="body-text">
        <strong>&ldquo;PIHAK PERTAMA&rdquo;</strong> telah melakukan serah terima ruang seperti yang tersebut di atas kepada &ldquo;<strong>PIHAK KEDUA</strong>&rdquo;.
    </p>

    <p class="body-text">
        <strong>&ldquo;PIHAK KEDUA&rdquo;</strong> wajib mengosongkan daerah tersebut, membersihkannya, dan melakukan pengembalian setelah selesai masa sewa.
    </p>

    <table class="checklist">
        @foreach ($checklistRows as [$num, $label, $colon, $value])
            <tr>
                <td class="num">{{ $num }}</td>
                <td class="lbl">{{ $label }}</td>
                <td class="sep">{{ $colon }}</td>
                <td>{{ $value }}</td>
            </tr>
        @endforeach
    </table>

    <p class="body-text">
        Demikian berita acara serah terima ini dibuat oleh yang bersangkutan dan yang berkepentingan agar dapat dipergunakan sebagaimana mestinya. Segala hal yang terjadi setelah berita acara ini dibuat adalah di luar tanggung jawab &ldquo;PIHAK PERTAMA&rdquo;.
    </p>

    <div class="city-date">{{ $cityDate }}</div>

    <table class="signatures">
        <tr>
            <td>PIHAK PERTAMA</td>
            <td>PIHAK KEDUA</td>
        </tr>
        <tr>
            <td class="sig-space"></td>
            <td class="sig-space"></td>
        </tr>
        <tr>
            <td>
                <div class="sig-name">{{ $firstParty['name'] }}</div>
                <div class="sig-role">{{ $firstParty['position'] }}</div>
            </td>
            <td>
                <div class="sig-name">{{ $secondParty['name'] }}</div>
                <div class="sig-role">{{ $secondParty['position'] }}</div>
            </td>
        </tr>
    </table>

    {{-- Halaman 2: Lampiran Dokumentasi Foto Ruang --}}
    <div class="page-break">
        <div class="doc-heading">{{ $docHeading }}</div>

        @if (count($photoDataUris) === 0)
            <p class="empty-photos">Belum ada foto dokumentasi ruang yang diunggah.</p>
        @elseif (count($photoDataUris) === 1)
            <div class="single-photo-wrap">
                <img src="{{ $photoDataUris[0] }}" alt="Dokumentasi Ruang">
            </div>
        @else
            <table class="photo-grid">
                @foreach (array_chunk($photoDataUris, 2) as $pair)
                    <tr>
                        @foreach ($pair as $uri)
                            <td>
                                <img src="{{ $uri }}" alt="Dokumentasi Ruang">
                            </td>
                        @endforeach
                        @if (count($pair) === 1)
                            <td class="empty-cell"></td>
                        @endif
                    </tr>
                @endforeach
            </table>
        @endif
    </div>
</body>
</html>

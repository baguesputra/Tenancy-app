<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <title>Berita Acara Pengukuran Ruang — {{ $baNumber }}</title>
    <style>
        @page { size: A4 portrait; margin: 28mm 22mm 20mm 25mm; }
        * { box-sizing: border-box; }
        body {
            font-family: "DejaVu Sans", sans-serif;
            color: #111827;
            font-size: 10.5pt;
            line-height: 1.45;
            margin: 0;
        }
        .header {
            text-align: center;
            margin-bottom: 18pt;
        }
        .header h1 {
            margin: 0;
            font-size: 18pt;
            font-weight: bold;
            letter-spacing: 0.6pt;
            line-height: 1.2;
        }
        .header .ba-no {
            margin-top: 5pt;
            font-size: 10.5pt;
            font-weight: bold;
        }
        p.body-text {
            margin: 0 0 10pt;
            text-align: justify;
        }
        table.party {
            width: 100%;
            border-collapse: collapse;
            margin: 0 0 8pt 12pt;
        }
        table.party td {
            padding: 2pt 3pt;
            vertical-align: top;
        }
        table.party td.lbl {
            width: 112pt;
            white-space: nowrap;
        }
        table.party td.sep {
            width: 12pt;
            text-align: center;
        }
        .party-note {
            margin: 2pt 0 12pt;
            text-align: justify;
        }
        .closing {
            margin: 4pt 0 28pt;
            text-align: justify;
        }
        table.signatures {
            width: 100%;
            border-collapse: collapse;
            margin-top: 6pt;
        }
        table.signatures td {
            width: 50%;
            vertical-align: top;
            padding: 0 6pt 0 0;
        }
        .sig-space {
            height: 58pt;
        }
        .sig-name {
            font-weight: bold;
            text-decoration: underline;
        }
        .sig-role {
            margin-top: 1pt;
        }
    </style>
</head>
<body>
    <div class="header">
        <h1>BERITA ACARA</h1>
        <h1>PENGUKURAN RUANG</h1>
        <div class="ba-no">No. {{ $baNumber }}</div>
    </div>

    <p class="body-text">
        Pada hari <strong>{{ $fullDate }}</strong> kami yang bertanda tangan di bawah ini:
    </p>

    <table class="party">
        <tr>
            <td class="lbl">Nama</td>
            <td class="sep">:</td>
            <td>{{ $firstParty['name'] }}</td>
        </tr>
        <tr>
            <td class="lbl">Jabatan</td>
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

    <p class="party-note">
        Selanjutnya disebut <strong>PIHAK PERTAMA</strong>.
    </p>

    <table class="party">
        <tr>
            <td class="lbl">Nama</td>
            <td class="sep">:</td>
            <td>{{ $secondParty['name'] }}</td>
        </tr>
        <tr>
            <td class="lbl">Nama Toko</td>
            <td class="sep">:</td>
            <td>{{ $secondParty['store_name'] }}</td>
        </tr>
        <tr>
            <td class="lbl">Jabatan</td>
            <td class="sep">:</td>
            <td>{{ $secondParty['position'] }}</td>
        </tr>
        <tr>
            <td class="lbl">Telp &amp; Fax</td>
            <td class="sep">:</td>
            <td>{{ $secondParty['phone'] }}</td>
        </tr>
        <tr>
            <td class="lbl">Lokasi Unit</td>
            <td class="sep">:</td>
            <td>{{ $secondParty['unit_location'] }}</td>
        </tr>
        <tr>
            <td class="lbl">Luas Area</td>
            <td class="sep">:</td>
            <td><strong>{{ $secondParty['measured_area'] }} m<sup>2</sup></strong></td>
        </tr>
    </table>

    <p class="party-note">
        Selanjutnya disebut <strong>PIHAK KEDUA</strong>.
    </p>

    <p class="body-text">
        <strong>PIHAK PERTAMA</strong> telah melakukan pengukuran ulang ruang bersama seperti yang tersebut di atas kepada <strong>PIHAK KEDUA</strong>. Dan <strong>PIHAK KEDUA</strong> menyetujui hasil pengukuran ulang tersebut diatas.
    </p>

    <p class="closing">
        Demikian berita acara pengukuran ruang ini dibuat oleh <strong>PIHAK PERTAMA</strong> dan <strong>PIHAK KEDUA</strong> untuk dapat dipergunakan sebagaimana mestinya.
    </p>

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
</body>
</html>

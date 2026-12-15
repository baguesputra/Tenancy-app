<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        @page { size: A4 portrait; margin: 11mm 12mm; }
        * { box-sizing: border-box; }
        body { font-family: sans-serif; color: #0F172A; margin: 0; padding: 0; }
        .sheet {
            border: 1.5px solid #1B365D;
            border-radius: 10px;
            padding: 16px 18px 14px;
            text-align: center;
            background: #FFFFFF;
        }
        .kop { margin-bottom: 8px; }
        .kop img { height: 46px; width: auto; }
        .branch {
            display: inline-block;
            padding: 4px 13px;
            border: 1px solid #CBD7E6;
            border-radius: 999px;
            font-size: 9.5px;
            font-weight: bold;
            letter-spacing: 1.1px;
            color: #1B365D;
            background: #F7F9FC;
            margin-bottom: 8px;
        }
        h1 {
            font-size: 17px;
            margin: 2px 0 4px;
            letter-spacing: 0.4px;
            color: #1B365D;
        }
        .sub {
            font-size: 10.5px;
            color: #475569;
            margin: 0 0 14px;
            line-height: 1.4;
        }
        .qr-grid {
            width: 100%;
            table-layout: fixed;
            border-collapse: separate;
            border-spacing: 12px 0;
            margin-bottom: 14px;
        }
        .qr-card {
            border: 1.5px solid #D8E1EC;
            border-radius: 10px;
            background: #F8FAFC;
            padding: 0;
            vertical-align: top;
            text-align: center;
        }
        .card-bar-navy { height: 5px; background: #1B365D; border-radius: 8px 8px 0 0; }
        .card-bar-teal { height: 5px; background: #0F766E; border-radius: 8px 8px 0 0; }
        .card-inner { padding: 12px 12px 14px; }
        .card-eyebrow {
            display: inline-block;
            font-size: 8.5px;
            font-weight: bold;
            letter-spacing: 1px;
            text-transform: uppercase;
            padding: 3px 9px;
            border-radius: 999px;
            margin-bottom: 6px;
        }
        .eyebrow-navy { background: #E6EDF6; color: #1B365D; }
        .eyebrow-teal { background: #CCFBF1; color: #0F766E; }
        .card-title {
            font-size: 13.5px;
            font-weight: bold;
            margin: 0 0 4px;
        }
        .title-navy { color: #1B365D; }
        .title-teal { color: #0F766E; }
        .card-desc {
            font-size: 9.5px;
            color: #475569;
            line-height: 1.38;
            min-height: 27px;
            margin: 0 0 10px;
        }
        .qr-frame {
            display: inline-block;
            padding: 9px;
            border-radius: 10px;
            background: #FFFFFF;
            margin-bottom: 10px;
        }
        .frame-navy { border: 2px solid #1B365D; }
        .frame-teal { border: 2px solid #0F766E; }
        .qr-frame img { width: 178px; height: 178px; display: block; }
        .card-cta {
            display: inline-block;
            font-size: 9px;
            font-weight: bold;
            letter-spacing: 0.7px;
            padding: 5px 12px;
            border-radius: 6px;
            color: #FFFFFF;
        }
        .cta-navy { background: #1B365D; }
        .cta-teal { background: #0F766E; }
        .steps-head {
            text-align: left;
            font-size: 10px;
            font-weight: bold;
            letter-spacing: 0.8px;
            text-transform: uppercase;
            color: #1B365D;
            margin: 0 12px 6px;
        }
        .steps {
            width: 100%;
            border-collapse: collapse;
            text-align: left;
            margin-bottom: 12px;
        }
        .steps td {
            padding: 7px 10px;
            border: 1px solid #D8E1EC;
            font-size: 10.5px;
            line-height: 1.4;
            color: #1E293B;
        }
        .steps td.num {
            width: 34px;
            text-align: center;
            font-weight: bold;
            font-size: 12px;
            color: #1B365D;
            background: #F1F5F9;
        }
        .note {
            margin: 0 0 12px;
            padding: 8px 12px;
            border-radius: 8px;
            background: #F8FAFC;
            border: 1px solid #E2E8F0;
            font-size: 9.5px;
            color: #475569;
            line-height: 1.45;
        }
        .foot {
            padding-top: 8px;
            border-top: 1px solid #D8E1EC;
            font-size: 9px;
            color: #64748B;
        }
    </style>
</head>
<body>
    <div class="sheet">
        <div class="kop">
            @if ($logoData)
                <img src="{{ $logoData }}" alt="Duta Mall">
            @else
                <div style="font-size: 18px; font-weight: bold; color: #1B365D;">DUTA MALL TENANCY</div>
            @endif
        </div>

        <div class="branch">{{ $branchName }}</div>
        <h1>FORMULIR LAYANAN MANDIRI TENANT</h1>
        <p class="sub">Pilih dan pindai QR Code sesuai keperluan layanan yang akan diajukan melalui konter Tenancy.</p>

        <table class="qr-grid">
            <tr>
                <td class="qr-card">
                    <div class="card-bar-navy"></div>
                    <div class="card-inner">
                        <div class="card-eyebrow eyebrow-navy">Layanan 01</div>
                        <div class="card-title title-navy">LANGGANAN PARKIR</div>
                        <p class="card-desc">Pendaftaran &amp; pengajuan kartu langganan parkir kendaraan tenant.</p>
                        <div class="qr-frame frame-navy">
                            <img src="{{ $parkirQr }}" alt="QR Formulir Langganan Parkir">
                        </div>
                        <div><span class="card-cta cta-navy">SCAN UNTUK FORM PARKIR</span></div>
                    </div>
                </td>
                <td class="qr-card">
                    <div class="card-bar-teal"></div>
                    <div class="card-inner">
                        <div class="card-eyebrow eyebrow-teal">Layanan 02</div>
                        <div class="card-title title-teal">DATA CUSTOMER</div>
                        <p class="card-desc">Pengisian data administrasi, kontak resmi &amp; penagihan customer.</p>
                        <div class="qr-frame frame-teal">
                            <img src="{{ $customerQr }}" alt="QR Formulir Data Customer">
                        </div>
                        <div><span class="card-cta cta-teal">SCAN UNTUK FORM CUSTOMER</span></div>
                    </div>
                </td>
            </tr>
        </table>

        <div class="steps-head">Cara Pengisian Formulir</div>
        <table class="steps">
            <tr>
                <td class="num">1</td>
                <td>Pindai <strong>QR Code</strong> layanan di atas (Parkir atau Data Customer) menggunakan kamera ponsel Anda.</td>
            </tr>
            <tr>
                <td class="num">2</td>
                <td>Masukkan <strong>Kode Konter Harian</strong> yang tertera pada layar meja konter petugas Tenancy.</td>
            </tr>
            <tr>
                <td class="num">3</td>
                <td>Lengkapi seluruh data formulir beserta verifikasi angka, lalu kirim untuk diverifikasi oleh tim Tenancy.</td>
            </tr>
        </table>

        <p class="note">
            Untuk menjaga keamanan data, formulir ini hanya dapat diisi menggunakan kode konter aktif dari petugas Tenancy dan tidak menampilkan daftar tenant lain.
        </p>

        <div class="foot">
            Tenancy Department &bull; {{ $branchName }} &bull; Dicetak pada {{ $printedAt }}
        </div>
    </div>
</body>
</html>

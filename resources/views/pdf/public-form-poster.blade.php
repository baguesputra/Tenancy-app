<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        @page { size: A4; margin: 16mm 15mm; }
        * { box-sizing: border-box; }
        body { font-family: sans-serif; color: #0F172A; margin: 0; }
        .sheet { border: 2px solid #1B365D; padding: 26px 28px; text-align: center; height: 260mm; }
        .kop { margin-bottom: 18px; }
        .kop img { width: 170px; }
        .branch { display: inline-block; padding: 5px 14px; border: 1px solid #CBD7E6; border-radius: 999px; font-size: 11px; font-weight: bold; letter-spacing: 1px; color: #1B365D; background: #F7F9FC; margin-bottom: 14px; }
        h1 { font-size: 24px; margin: 4px 0 6px; letter-spacing: 0.5px; color: #1B365D; }
        .sub { font-size: 13px; color: #475569; margin: 0 0 22px; }
        .qr-frame { display: inline-block; padding: 18px; border: 2px solid #1B365D; border-radius: 12px; background: #FFFFFF; margin-bottom: 22px; }
        .qr-frame img { width: 250px; height: 250px; display: block; }
        .steps { width: 88%; margin: 0 auto; border-collapse: collapse; text-align: left; }
        .steps td { padding: 10px 12px; border: 1px solid #D8E1EC; font-size: 12.5px; line-height: 1.45; }
        .steps td.num { width: 42px; text-align: center; font-weight: bold; font-size: 14px; color: #1B365D; background: #F7F9FC; }
        .note { margin-top: 20px; font-size: 11px; color: #475569; line-height: 1.5; }
        .foot { margin-top: 26px; padding-top: 8px; border-top: 1px solid #D8E1EC; font-size: 10px; color: #64748B; }
    </style>
</head>
<body>
    <div class="sheet">
        <div class="kop">
            @if ($logoData)
                <img src="{{ $logoData }}" alt="Duta Mall">
            @else
                <div style="font-size: 20px; font-weight: bold; color: #1B365D;">DUTA MALL TENANCY</div>
            @endif
        </div>

        <div class="branch">{{ $branchName }}</div>
        <h1>{{ $title }}</h1>
        <p class="sub">{{ $subtitle }}</p>

        <div class="qr-frame">
            <img src="{{ $qrDataUri }}" alt="QR Formulir Konter">
        </div>

        <table class="steps">
            <tr>
                <td class="num">1</td>
                <td>Pindai <strong>QR Code</strong> di atas menggunakan kamera ponsel Anda untuk membuka formulir pengisian mandiri.</td>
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
            Tenancy Department • {{ $branchName }} • Dicetak pada {{ $printedAt }}
        </div>
    </div>
</body>
</html>

<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        @page {
            size: A4 portrait;
            margin: {{ $letter->letterhead_mode === 'preprinted' ? '42mm 20mm 14mm 20mm' : '15mm 20mm 15mm 20mm' }};
        }
        @page lampiran {
            size: A4 portrait;
            margin: 16mm 18mm 14mm 18mm;
        }
        * {
            box-sizing: border-box;
        }
        body {
            font-family: DejaVu Sans, sans-serif;
            font-size: 9.75pt;
            line-height: 1.45;
            color: #0F172A;
            margin: 0;
            padding: 0;
        }
        .kop-digital {
            width: 100%;
            border-collapse: collapse;
            border-bottom: 2px solid #1B365D;
            margin-bottom: 14px;
            padding-bottom: 8px;
        }
        .kop-digital td {
            vertical-align: middle;
            padding-bottom: 8px;
        }
        .kop-logo {
            height: 38px;
            width: auto;
        }
        .kop-title {
            text-align: right;
            font-size: 11.5pt;
            font-weight: bold;
            color: #1B365D;
            letter-spacing: 0.4px;
        }
        .kop-sub {
            text-align: right;
            font-size: 8pt;
            color: #475569;
            margin-top: 2px;
        }
        .meta-block {
            margin-bottom: 12px;
        }
        .meta-line {
            margin: 0 0 3px 0;
        }
        .recipient {
            margin: 10px 0 14px 0;
        }
        .recipient p {
            margin: 0 0 2px 0;
        }
        .para {
            margin: 0 0 9px 0;
            text-align: justify;
        }
        .findings-list {
            margin: 4px 0 11px 0;
            padding-left: 20px;
        }
        .findings-list li {
            margin-bottom: 3.5px;
            text-align: justify;
            padding-left: 4px;
        }
        .sign-table {
            width: 100%;
            table-layout: fixed;
            border-collapse: collapse;
            margin-top: 18px;
            page-break-inside: avoid;
        }
        .sign-table td {
            width: 50%;
            vertical-align: top;
            padding-right: 12px;
        }
        .sign-label {
            margin-bottom: 48px;
        }
        .sign-name {
            font-weight: bold;
            text-decoration: underline;
        }
        .sign-pos {
            margin-top: 2px;
        }
        .cc-block {
            margin-top: 16px;
            font-size: 8.75pt;
            line-height: 1.4;
            color: #1E293B;
            page-break-inside: avoid;
        }
        .cc-table {
            border-collapse: collapse;
        }
        .cc-table td {
            vertical-align: top;
            padding: 0 4px 1px 0;
        }
        .lampiran-page {
            page: lampiran;
            page-break-before: always;
            text-align: center;
        }
        .lampiran-title {
            font-size: 12pt;
            font-weight: bold;
            letter-spacing: 1px;
            margin: 0 0 2px 0;
            color: #0F172A;
        }
        .lampiran-sub {
            font-size: 10.5pt;
            font-weight: bold;
            margin: 0 0 16px 0;
            color: #334155;
        }
        .att-block {
            margin-bottom: 16px;
            page-break-inside: avoid;
        }
        .att-caption {
            font-size: 9.5pt;
            font-weight: bold;
            color: #0F172A;
            margin: 0 0 7px 0;
        }
        .att-grid {
            width: 100%;
            table-layout: fixed;
            border-collapse: separate;
            border-spacing: 8px 4px;
            margin: 0 auto;
        }
        .att-grid td {
            text-align: center;
            vertical-align: top;
        }
        .att-img-single {
            max-width: 290px;
            max-height: 240px;
            border: 1px solid #CBD5E1;
            border-radius: 4px;
        }
        .att-img-two {
            max-width: 100%;
            max-height: 195px;
            border: 1px solid #CBD5E1;
            border-radius: 4px;
        }
        .att-img-multi {
            max-width: 100%;
            max-height: 165px;
            border: 1px solid #CBD5E1;
            border-radius: 4px;
        }
    </style>
</head>
<body>
    @if ($letter->letterhead_mode === 'digital')
        <table class="kop-digital">
            <tr>
                <td style="width: 35%;">
                    @if ($logoData)
                        <img src="{{ $logoData }}" alt="Duta Mall" class="kop-logo">
                    @endif
                </td>
                <td style="width: 65%;">
                    <div class="kop-title">{{ strtoupper($letter->mall_name) }}</div>
                    <div class="kop-sub">Tenancy &amp; FO Department &bull; Badan Pengelola</div>
                </td>
            </tr>
        </table>
    @endif

    <div class="meta-block">
        <p class="meta-line" style="margin-bottom: 10px;">
            {{ $letter->city !== '' ? $letter->city . ', ' : '' }}{{ $issuedDateLabel }}
        </p>
        <p class="meta-line">No: {{ $letter->letter_number }}</p>
        <p class="meta-line">
            @if ($isLevelTwo)
                <strong>Perihal: {{ $subjectLabel }}</strong>
            @else
                Perihal: <strong>{{ $subjectLabel }}</strong>
            @endif
        </p>
    </div>

    <div class="recipient">
        <p>Kepada Yth.</p>
        <p><strong>{{ $letter->tenant_name_snapshot }}</strong></p>
        @if ($letter->unit_location_snapshot)
            <p>{{ $letter->unit_location_snapshot }}</p>
        @endif
        <p>{{ $letter->mall_name }}</p>
    </div>

    <p class="para">Dengan hormat,</p>

    @if ($isLevelTwo)
        <p class="para">
            Salam hangat dan terima kasih atas kerjasama yang telah terjalin dengan baik selama ini dengan pihak
            <strong>{{ $letter->tenant_name_snapshot }}</strong> sebagai tenant dalam menjalankan usaha bisnis di {{ $letter->mall_name }}.
        </p>

        <p class="para">
            Sehubungan dengan surat yang telah kami kirimkan sebelumnya pada tanggal {{ $previousDateLabel }} dengan
            <strong>No. {{ $letter->previous_letter_number }}</strong> perihal
            <strong>&ldquo;{{ $letter->previous_letter_subject }}&rdquo;</strong>
            dan hingga surat ini dikirimkan belum ada tindak lanjut mengenai hal tersebut, bersama ini kami meminta kerja sama kepada Tenant
            <strong>{{ $letter->tenant_name_snapshot }} untuk melakukan tindak lanjut</strong>
            terhadap hasil review sidak tersebut guna tetap menjaga keamanan, kenyamanan dan brand image unit Tenant
            <strong>{{ $letter->tenant_name_snapshot }}</strong> dan mall.
        </p>

        <p class="para">
            Terkait proses perbaikan ini kami mohon kerjasamanya untuk diselesaikan paling lambat pada tanggal
            <strong>{{ $dueDateLabel }}.</strong> Apabila sampai dengan batas tempo yang telah ditentukan tersebut belum dilaksanakan perbaikan, maka
            <strong>Badan Pengelola {{ $letter->mall_name }} akan mengambil tindakan yang dianggap perlu sesuai dengan aturan yang berlaku di {{ $letter->mall_name }}.</strong>
        </p>

        <p class="para">
            Demikian surat pemberitahuan ini kami sampaikan, apabila terdapat hal-hal yang dirasa kurang jelas dan perlu koordinasi lebih lanjut silahkan untuk menghubungi
            <strong>Tenancy &amp; FO Department</strong>
            @if ($letter->office_phone)
                di nomor telepon kantor <strong>{{ $letter->office_phone }}</strong>.
            @else
                di kantor manajemen.
            @endif
            Atas perhatian dan kerjasamanya kami mengucapkan terima kasih.
        </p>
    @else
        <p class="para">
            Salam hangat dan terima kasih atas kerjasama yang telah terjalin dengan baik selama ini dengan Tenant
            <strong>{{ $letter->tenant_name_snapshot }}</strong> sebagai tenant dalam menjalankan usaha bisnis di {{ $letter->mall_name }}.
        </p>

        <p class="para">
            Sebagaimana hasil dari pelaksanaan sidak Tenant{{ $letter->tenant_category_label ? ' ' . $letter->tenant_category_label : '' }}
            oleh Badan Pengelola {{ $letter->mall_name }} terpantau beberapa temuan yang perlu diperhatikan dan dievaluasi pada unit Tenant
            <strong>{{ $letter->tenant_name_snapshot }}</strong>{{ $letter->unit_location_snapshot ? ' ' . $letter->unit_location_snapshot : '' }}
            dengan rincian sebagai berikut:
        </p>

        <ol class="findings-list">
            @foreach ($letter->items ?? [] as $item)
                @if (trim((string) ($item['text'] ?? '')) !== '')
                    <li>{{ trim((string) $item['text']) }}</li>
                @endif
            @endforeach
        </ol>

        <p class="para">
            Sehubungan hal tersebut demi menjaga keamanan, kenyamanan dan Brand Image unit Tenant
            <strong>{{ $letter->tenant_name_snapshot }}</strong>, dengan ini kami meminta kepada
            <strong>{{ $letter->tenant_name_snapshot }}</strong> untuk segera melakukan perbaikan dan melengkapi komponen standar yang masih kurang.
        </p>

        <p class="para">
            Terkait proses perbaikan ini kami mohon kerjasamanya untuk dapat diselesaikan paling lambat pada tanggal
            <strong>{{ $dueDateLabel }}</strong>. Apabila sampai dengan batas tempo yang telah ditentukan tersebut belum dilaksanakan perbaikan,
            dengan sangat menyesal kami akan mengambil tindakan yang dianggap perlu sesuai aturan yang berlaku di {{ $letter->mall_name }}.
        </p>

        <p class="para">
            Demikian yang dapat kami sampaikan, apabila masih ada hal yang dirasa kurang jelas silahkan untuk dapat menghubungi Tenancy &amp; FO Department
            @if ($letter->office_phone)
                di nomor telepon kantor {{ $letter->office_phone }}.
            @else
                di kantor manajemen.
            @endif
            Atas perhatian dan kerjasamanya kami ucapkan terima kasih.
        </p>
    @endif

    <table class="sign-table">
        <tr>
            <td>
                <div class="sign-label">Hormat kami,</div>
                <div class="sign-name">{{ $letter->signer_left_name }}</div>
                <div class="sign-pos">{{ $letter->signer_left_position }}</div>
            </td>
            <td>
                <div class="sign-label">Mengetahui,</div>
                <div class="sign-name">{{ $letter->signer_right_name }}</div>
                <div class="sign-pos">{{ $letter->signer_right_position }}</div>
            </td>
        </tr>
    </table>

    @php $ccList = is_array($letter->cc_list) ? array_values(array_filter($letter->cc_list)) : []; @endphp
    @if ($ccList !== [])
        <div class="cc-block">
            <table class="cc-table">
                @foreach ($ccList as $idx => $cc)
                    <tr>
                        <td style="width: 34px;">{{ $idx === 0 ? 'CC :' : '' }}</td>
                        <td>- {{ $cc }}</td>
                    </tr>
                @endforeach
            </table>
        </div>
    @endif

    @if ($attachments !== [])
        <div class="lampiran-page">
            <div class="lampiran-title">LAMPIRAN</div>
            <div class="lampiran-sub">
                {{ $isLevelTwo ? 'Foto Kondisi Review Sidak di ' . strtoupper($letter->tenant_name_snapshot) : 'Foto Kondisi Sidak di ' . $letter->tenant_name_snapshot }}
            </div>

            @foreach ($attachments as $att)
                @php
                    $photos = $att['photos'];
                    $count = count($photos);
                    $cols = $count === 1 ? 1 : ($count === 2 ? 2 : 3);
                    $imgClass = $cols === 1 ? 'att-img-single' : ($cols === 2 ? 'att-img-two' : 'att-img-multi');
                @endphp
                <div class="att-block">
                    <div class="att-caption">{{ $att['title'] }}</div>
                    <table class="att-grid">
                        @foreach (array_chunk($photos, $cols) as $chunk)
                            <tr>
                                @foreach ($chunk as $dataUri)
                                    <td><img src="{{ $dataUri }}" alt="{{ $att['title'] }}" class="{{ $imgClass }}"></td>
                                @endforeach
                                @for ($pad = count($chunk); $pad < $cols; $pad++)
                                    <td></td>
                                @endfor
                            </tr>
                        @endforeach
                    </table>
                </div>
            @endforeach
        </div>
    @endif
</body>
</html>

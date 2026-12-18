<?php

namespace App\Services;

use App\Models\PsmAddendum;
use App\Models\PsmContract;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use PhpOffice\PhpWord\IOFactory;
use PhpOffice\PhpWord\PhpWord;
use PhpOffice\PhpWord\Settings;
use PhpOffice\PhpWord\SimpleType\Jc;

class PsmDocumentService
{
    private const DAYS_ID = [
        0 => 'Minggu',
        1 => 'Senin',
        2 => 'Selasa',
        3 => 'Rabu',
        4 => 'Kamis',
        5 => 'Jumat',
        6 => 'Sabtu',
    ];

    private const MONTHS_ID = [
        1 => 'Januari',
        2 => 'Februari',
        3 => 'Maret',
        4 => 'April',
        5 => 'Mei',
        6 => 'Juni',
        7 => 'Juli',
        8 => 'Agustus',
        9 => 'September',
        10 => 'Oktober',
        11 => 'November',
        12 => 'Desember',
    ];

    private const NO_BORDER_TABLE = [
        'borderTopSize' => 0,
        'borderTopColor' => 'FFFFFF',
        'borderBottomSize' => 0,
        'borderBottomColor' => 'FFFFFF',
        'borderLeftSize' => 0,
        'borderLeftColor' => 'FFFFFF',
        'borderRightSize' => 0,
        'borderRightColor' => 'FFFFFF',
        'borderInsideHSize' => 0,
        'borderInsideHColor' => 'FFFFFF',
        'borderInsideVSize' => 0,
        'borderInsideVColor' => 'FFFFFF',
    ];

    private const GRID_BORDER_TABLE = [
        'borderSize' => 4,
        'borderColor' => 'CBD5E1',
        'cellMarginTop' => 60,
        'cellMarginBottom' => 60,
        'cellMarginLeft' => 100,
        'cellMarginRight' => 100,
    ];

    public function __construct(
        private LooPreHandoverService $preHandover,
        private LooProgressService $progress,
    ) {}

    public function buildDocumentContext(PsmContract $psm): array
    {
        $psm->loadMissing([
            'branch',
            'tenant.contacts',
            'loo.branch',
            'loo.unit',
            'loo.tenant',
            'loo.sections',
            'addendums' => fn ($q) => $q->orderBy('sequence_no'),
        ]);

        $loo = $psm->loo;
        $branchCode = strtoupper((string) ($psm->branch?->code ?? ''));
        $psmDefaults = config("psm.branch_defaults.{$branchCode}", []);
        $baDefaults = config("loo.ba_defaults.{$branchCode}", []);

        $looCtx = $loo ? $this->preHandover->buildContext($loo) : null;
        $legal = $loo?->sections->firstWhere('section_key', 'legalitas')?->data ?? [];
        $acct = $loo?->sections->firstWhere('section_key', 'biaya_termin')?->data ?? [];
        $mgmt = $loo?->sections->firstWhere('section_key', 'manajemen_tenant')?->data ?? [];
        $pre = $loo?->sections->firstWhere('section_key', 'pre_handover')?->data ?? [];

        $measuredArea = $loo ? $this->progress->measuredAreaSqm($loo) : null;
        $initialArea = $loo ? $this->progress->initialAreaSqm($loo) : null;
        $confirmedArea = $loo?->price_adjustment_confirmed_area !== null
            ? round((float) $loo->price_adjustment_confirmed_area, 2)
            : null;
        $finalArea = $confirmedArea ?? $measuredArea ?? $initialArea;

        $brandName = $psm->tenant?->name
            ?: ($looCtx['tenant_division']['brand_name'] ?? '')
            ?: ($loo?->prospective_tenant_name ?? '—');

        $secondPartyEntity = trim((string) ($psm->second_party_entity ?? ''))
            ?: ((string) ($legal['entity_name'] ?? $psm->tenant?->legal_entity_name ?? $mgmt['trade_name'] ?? $brandName));

        $unitLocation = $looCtx['tenant_division']['formatted_location'] ?? '';
        if ($unitLocation === '' && $psm->tenant?->location_map) {
            $unitLocation = (string) $psm->tenant->location_map;
        }
        $unitCodes = $looCtx
            ? collect($looCtx['tenant_division']['units'] ?? [])->pluck('unit_code')->filter()->implode(', ')
            : ($psm->tenant?->location_map ?? '—');

        $startDateRaw = $psm->effective_start_date?->toDateString()
            ?: (! empty($acct['contract_start_date']) ? substr((string) $acct['contract_start_date'], 0, 10) : null);
        $endDateRaw = $psm->effective_end_date?->toDateString()
            ?: (! empty($acct['contract_end_date']) ? substr((string) $acct['contract_end_date'], 0, 10) : null);

        $monthlyRent = $this->toNumber($acct['monthly_rent'] ?? $psm->tenant?->activeTenancy?->rent_value);
        $serviceCharge = $this->toNumber($acct['service_charge'] ?? $psm->tenant?->activeTenancy?->service_charge);
        $promotionFund = $this->toNumber($acct['promotion_fund'] ?? null);
        $rentPerSqm = $this->toNumber($acct['rent_per_sqm'] ?? null);
        $outdoorArea = $this->toNumber($acct['outdoor_area_sqm_loo'] ?? null);
        $outdoorRentPerSqm = $this->toNumber($acct['outdoor_rent_per_sqm'] ?? null);
        $outdoorMonthlyRent = $this->toNumber($acct['outdoor_monthly_rent'] ?? null);
        $outdoorServiceCharge = $this->toNumber($acct['outdoor_service_charge'] ?? null);
        $outdoorPromotionFund = $this->toNumber($acct['outdoor_promotion_fund'] ?? null);
        $hasOutdoor = ($outdoorArea !== null && $outdoorArea > 0)
            || ($outdoorMonthlyRent !== null && $outdoorMonthlyRent > 0)
            || ($outdoorServiceCharge !== null && $outdoorServiceCharge > 0)
            || ($outdoorPromotionFund !== null && $outdoorPromotionFund > 0);
        $combinedRentForDeposit = ($monthlyRent ?? 0) + ($hasOutdoor ? ($outdoorMonthlyRent ?? 0) : 0);
        $depositMonths = $this->toNumber($acct['security_deposit'] ?? null);
        $depositAmount = ($combinedRentForDeposit > 0 && $depositMonths !== null)
            ? round($combinedRentForDeposit * $depositMonths, 2)
            : null;
        $internetDeposit = $this->toNumber($acct['internet_deposit'] ?? null);
        $internetInstallFee = $this->toNumber($acct['internet_installation_fee'] ?? null);
        $phoneDeposit = $this->toNumber($acct['phone_deposit'] ?? null);
        $phoneInstallFee = $this->toNumber($acct['phone_installation_fee'] ?? null);
        $fitoutDpPct = $this->toNumber($acct['fitout_dp_pct'] ?? null);
        $fitoutDpAmount = $this->toNumber($acct['fitout_dp_amount'] ?? null);
        $revenueSharingPct = $this->toNumber($acct['revenue_sharing_pct'] ?? null);

        $city = trim((string) ($psm->signing_city ?? ''))
            ?: ($psmDefaults['signing_city'] ?? ($baDefaults['handover_city'] ?? ($psm->branch?->name ?? 'Banjarmasin')));

        $refDate = $psm->signed_date ?: ($psm->drafted_at ?: now()->timezone('Asia/Makassar'));

        return [
            'psm_number' => $psm->psm_number ?: 'DRAFT / PSM',
            'status' => $psm->status,
            'is_draft_watermark' => $psm->status !== 'signed',
            'branch_name' => $psm->branch?->name ?? '—',
            'signing_city' => $city,
            'doc_date_full' => $this->formatFullDateId($refDate),
            'doc_date_short' => $this->formatDateId($refDate),
            'loo_number' => $loo?->loo_number ?? '—',
            'loo_received_date' => $this->formatDateId($loo?->loo_received_date),
            'ba_measurement_number' => $pre['ba_measurement_number'] ?? '—',
            'ba_handover_number' => $pre['ba_handover_number'] ?? '—',
            'first_party_company' => trim((string) ($psm->first_party_company ?? ''))
                ?: ($psmDefaults['company_name'] ?? "PT Pengelola {$psm->branch?->name}"),
            'first_party_name' => trim((string) ($psm->first_party_name ?? ''))
                ?: ($psmDefaults['first_party_name'] ?? ($baDefaults['first_party_name'] ?? '—')),
            'first_party_position' => trim((string) ($psm->first_party_position ?? ''))
                ?: ($psmDefaults['first_party_position'] ?? ($baDefaults['first_party_position'] ?? 'Deputy General Manager')),
            'first_party_address' => trim((string) ($psm->first_party_address ?? ''))
                ?: ($psmDefaults['first_party_address'] ?? ($baDefaults['first_party_address'] ?? '—')),
            'second_party_entity' => $secondPartyEntity !== '' ? $secondPartyEntity : '—',
            'second_party_entity_type' => (string) ($legal['entity_type'] ?? $psm->tenant?->entity_type ?? ''),
            'second_party_name' => trim((string) ($psm->second_party_name ?? ''))
                ?: ($looCtx['legal_division']['resolved_pic_name'] ?? ($psm->tenant?->pic_name ?? '—')),
            'second_party_position' => trim((string) ($psm->second_party_position ?? '')) ?: 'Penanggung Jawab',
            'second_party_address' => trim((string) ($psm->second_party_address ?? ''))
                ?: ($psm->tenant?->company_address ?: '—'),
            'second_party_phone' => $looCtx['legal_division']['resolved_pic_phone'] ?? ($psm->tenant?->pic_phone ?? '—'),
            'brand_name' => $brandName,
            'unit_location' => $unitLocation !== '' ? $unitLocation : ($unitCodes !== '' ? $unitCodes : '—'),
            'unit_codes' => $unitCodes !== '' ? $unitCodes : '—',
            'final_area_formatted' => $this->formatArea($finalArea),
            'initial_area_formatted' => $this->formatArea($initialArea),
            'area_source_note' => $confirmedArea !== null
                ? 'Sesuai hasil Pengukuran Ulang & Konfirmasi Penyesuaian Luas'
                : ($measuredArea !== null ? 'Sesuai hasil Pengukuran Ulang' : 'Sesuai luas pada LOO'),
            'start_date_formatted' => $this->formatDateId($startDateRaw),
            'end_date_formatted' => $this->formatDateId($endDateRaw),
            'lease_duration_text' => $this->formatDuration($startDateRaw, $endDateRaw),
            'monthly_rent_rp' => $this->formatRupiah($monthlyRent),
            'service_charge_rp' => $this->formatRupiah($serviceCharge),
            'promotion_fund_rp' => $this->formatRupiah($promotionFund),
            'rent_per_sqm_rp' => $this->formatRupiah($rentPerSqm),
            'has_outdoor' => $hasOutdoor,
            'outdoor_area_formatted' => $this->formatArea($outdoorArea),
            'outdoor_rent_per_sqm_rp' => $this->formatRupiah($outdoorRentPerSqm),
            'outdoor_monthly_rent_rp' => $this->formatRupiah($outdoorMonthlyRent),
            'outdoor_service_charge_rp' => $this->formatRupiah($outdoorServiceCharge),
            'outdoor_promotion_fund_rp' => $this->formatRupiah($outdoorPromotionFund),
            'revenue_sharing_pct' => $revenueSharingPct !== null && $revenueSharingPct > 0
                ? rtrim(rtrim(number_format($revenueSharingPct, 2, ',', '.'), '0'), ',').'%'
                : null,
            'deposit_months' => $depositMonths !== null ? rtrim(rtrim(number_format($depositMonths, 2, ',', '.'), '0'), ',') : '—',
            'deposit_amount_rp' => $this->formatRupiah($depositAmount),
            'internet_deposit_rp' => ($internetDeposit !== null && $internetDeposit > 0) ? $this->formatRupiah($internetDeposit) : null,
            'internet_installation_fee_rp' => ($internetDeposit !== null && $internetDeposit > 0 && $internetInstallFee !== null && $internetInstallFee > 0)
                ? $this->formatRupiah($internetInstallFee)
                : null,
            'phone_deposit_rp' => ($phoneDeposit !== null && $phoneDeposit > 0) ? $this->formatRupiah($phoneDeposit) : null,
            'phone_installation_fee_rp' => ($phoneDeposit !== null && $phoneDeposit > 0 && $phoneInstallFee !== null && $phoneInstallFee > 0)
                ? $this->formatRupiah($phoneInstallFee)
                : null,
            'fitout_dp_pct' => $fitoutDpPct !== null ? rtrim(rtrim(number_format($fitoutDpPct, 2, ',', '.'), '0'), ',').'%' : '—',
            'fitout_dp_amount_rp' => $this->formatRupiah($fitoutDpAmount),
            'special_clauses' => trim((string) ($psm->special_clauses ?? '')),
            'prior_addendums' => $psm->addendums->where('status', 'signed')->values(),
        ];
    }

    public function generatePsmPdf(PsmContract $psm)
    {
        $ctx = $this->buildDocumentContext($psm);

        return Pdf::loadView('pdf.psm-draft', [
            'psm' => $psm,
            'ctx' => $ctx,
        ])->setPaper('a4', 'portrait');
    }

    public function generatePsmDocx(PsmContract $psm): string
    {
        Settings::setOutputEscapingEnabled(true);
        $ctx = $this->buildDocumentContext($psm);

        $phpWord = new PhpWord;
        $phpWord->setDefaultFontName('Tahoma');
        $phpWord->setDefaultFontSize(10.5);

        $section = $phpWord->addSection([
            'paperSize' => 'A4',
            'marginTop' => 1440,
            'marginBottom' => 1260,
            'marginLeft' => 1440,
            'marginRight' => 1440,
        ]);

        $center = ['alignment' => Jc::CENTER, 'spaceBefore' => 0, 'spaceAfter' => 40];
        $body = ['alignment' => Jc::BOTH, 'spaceBefore' => 0, 'spaceAfter' => 100, 'lineHeight' => 1.2];
        $heading = ['bold' => true, 'size' => 10.5];
        $headingPara = ['alignment' => Jc::LEFT, 'spaceBefore' => 140, 'spaceAfter' => 60];

        if ($ctx['is_draft_watermark']) {
            $section->addText('DRAFT — BELUM DITANDATANGANI FINAL', ['bold' => true, 'size' => 9, 'color' => 'B45309'], ['alignment' => Jc::RIGHT, 'spaceAfter' => 60]);
        }

        $section->addText('PERJANJIAN SEWA MENYEWA RUANG USAHA', ['bold' => true, 'size' => 14], $center);
        $section->addText($ctx['branch_name'], ['bold' => true, 'size' => 11.5], $center);
        $section->addText("No. {$ctx['psm_number']}", ['bold' => true, 'size' => 10.5], ['alignment' => Jc::CENTER, 'spaceBefore' => 20, 'spaceAfter' => 200]);

        $intro = $section->addTextRun($body);
        $intro->addText('Pada hari ');
        $intro->addText($ctx['doc_date_full'], ['bold' => true]);
        $intro->addText(", bertempat di {$ctx['signing_city']}, yang bertanda tangan di bawah ini:");

        $this->addPartyBlock($section, [
            ['Perusahaan', $ctx['first_party_company']],
            ['Nama', $ctx['first_party_name']],
            ['Jabatan', $ctx['first_party_position']],
            ['Alamat', $ctx['first_party_address']],
        ]);

        $p1 = $section->addTextRun($body);
        $p1->addText('Dalam hal ini bertindak untuk dan atas nama pengelola gedung/pusat perbelanjaan ');
        $p1->addText($ctx['branch_name'], ['bold' => true]);
        $p1->addText(', selanjutnya disebut sebagai ');
        $p1->addText('PIHAK PERTAMA', ['bold' => true]);
        $p1->addText('.');

        $this->addPartyBlock($section, [
            ['Badan Hukum / Usaha', $ctx['second_party_entity']],
            ['Nama Toko / Brand', $ctx['brand_name']],
            ['Diwakili oleh', $ctx['second_party_name']],
            ['Jabatan', $ctx['second_party_position']],
            ['Alamat', $ctx['second_party_address']],
            ['Telepon', $ctx['second_party_phone']],
        ]);

        $p2 = $section->addTextRun($body);
        $p2->addText('Dalam hal ini bertindak sah untuk dan atas nama penyewa ruang usaha, selanjutnya disebut sebagai ');
        $p2->addText('PIHAK KEDUA', ['bold' => true]);
        $p2->addText('.');

        $section->addText(
            'PIHAK PERTAMA dan PIHAK KEDUA secara bersama-sama selanjutnya disebut "PARA PIHAK". Dengan berdasar pada Letter of Offer (LOO) No. '
            .$ctx['loo_number']
            .' (diterima tanggal '.$ctx['loo_received_date'].'), PARA PIHAK sepakat untuk mengikatkan diri dalam Perjanjian Sewa Menyewa Ruang Usaha ini dengan ketentuan sebagai berikut:',
            ['size' => 10.5],
            $body
        );

        // Pasal 1
        $section->addText('PASAL 1 — OBJEK DAN LUAS SEWA', $heading, $headingPara);
        $section->addText(
            "PIHAK PERTAMA menyewakan kepada PIHAK KEDUA ruang usaha di {$ctx['branch_name']} pada unit {$ctx['unit_location']} (Kode Unit: {$ctx['unit_codes']}) dengan luas ruang {$ctx['final_area_formatted']} ({$ctx['area_source_note']}) untuk kegiatan usaha/brand {$ctx['brand_name']}.",
            ['size' => 10.5],
            $body
        );

        // Pasal 2
        $section->addText('PASAL 2 — JANGKA WAKTU SEWA', $heading, $headingPara);
        $section->addText(
            "Jangka waktu sewa menyewa disepakati selama {$ctx['lease_duration_text']}, terhitung mulai tanggal {$ctx['start_date_formatted']} sampai dengan tanggal {$ctx['end_date_formatted']}.",
            ['size' => 10.5],
            $body
        );

        // Pasal 3
        $section->addText('PASAL 3 — BIAYA SEWA, SERVICE CHARGE, DAN JAMINAN', $heading, $headingPara);
        $section->addText('Rincian kewajiban finansial yang disepakati PARA PIHAK sesuai LOO dan penyesuaian final adalah sebagai berikut:', ['size' => 10.5], ['spaceAfter' => 60]);

        $feeTable = $section->addTable(self::GRID_BORDER_TABLE);
        $feeRows = [
            ['Sewa Bulanan Indoor', $ctx['monthly_rent_rp']],
            ['Harga per m² Indoor', $ctx['rent_per_sqm_rp']],
            ['Service Charge Indoor', $ctx['service_charge_rp']],
            ['Biaya Promosi Indoor', $ctx['promotion_fund_rp']],
        ];
        if (! empty($ctx['has_outdoor'])) {
            $feeRows[] = ['Luas Outdoor', $ctx['outdoor_area_formatted']];
            $feeRows[] = ['Harga per m² Outdoor', $ctx['outdoor_rent_per_sqm_rp']];
            $feeRows[] = ['Sewa Bulanan Outdoor', $ctx['outdoor_monthly_rent_rp']];
            $feeRows[] = ['Service Charge Outdoor', $ctx['outdoor_service_charge_rp']];
            $feeRows[] = ['Biaya Promosi Outdoor', $ctx['outdoor_promotion_fund_rp']];
        }
        $feeRows[] = ['Deposit Sewa (Gabungan)', "{$ctx['deposit_amount_rp']} ({$ctx['deposit_months']} bulan)"];
        if (! empty($ctx['internet_deposit_rp'])) {
            $feeRows[] = ['Deposit Internet', $ctx['internet_deposit_rp']];
            if (! empty($ctx['internet_installation_fee_rp'])) {
                $feeRows[] = ['Biaya Pemasangan Internet', $ctx['internet_installation_fee_rp']];
            }
        }
        if (! empty($ctx['phone_deposit_rp'])) {
            $feeRows[] = ['Deposit Telepon', $ctx['phone_deposit_rp']];
            if (! empty($ctx['phone_installation_fee_rp'])) {
                $feeRows[] = ['Biaya Pemasangan Telepon', $ctx['phone_installation_fee_rp']];
            }
        }
        $feeRows[] = ['DP Fit Out (Gabungan)', "{$ctx['fitout_dp_amount_rp']} ({$ctx['fitout_dp_pct']})"];
        if (! empty($ctx['revenue_sharing_pct'])) {
            $feeRows[] = ['Revenue Sharing', $ctx['revenue_sharing_pct']];
        }

        foreach ($feeRows as [$k, $v]) {
            $row = $feeTable->addRow();
            $row->addCell(3400)->addText($k, ['bold' => true, 'size' => 10]);
            $row->addCell(5600)->addText($v, ['size' => 10]);
        }

        // Pasal 4
        $section->addText('PASAL 4 — SERAH TERIMA RUANG & PEKERJAAN FIT OUT', $heading, ['alignment' => Jc::LEFT, 'spaceBefore' => 160, 'spaceAfter' => 60]);
        $section->addText(
            "Penyerahan ruang usaha didokumentasikan dalam Berita Acara Pengukuran Ruang (No. {$ctx['ba_measurement_number']}) dan Berita Acara Serah Terima Ruang (No. {$ctx['ba_handover_number']}). PIHAK KEDUA wajib mematuhi Fit Out Guide, perizinan kerja operasional gedung, serta menyelesaikan kewajiban DP sebelum pelaksanaan fit out.",
            ['size' => 10.5],
            $body
        );

        // Pasal 5
        $section->addText('PASAL 5 — KETENTUAN UMUM, PENGAKHIRAN, & PENYELESAIAN PERSELISIHAN', $heading, $headingPara);
        $section->addText(
            'PIHAK KEDUA dilarang mengalihkan sebagian atau seluruh hak sewa kepada pihak ketiga tanpa persetujuan tertulis PIHAK PERTAMA. Apabila terjadi perselisihan dalam pelaksanaan perjanjian ini, PARA PIHAK sepakat menyelesaikannya secara musyawarah untuk mufakat sebelum menempuh jalur hukum pada yurisdiksi pengadilan negeri setempat.',
            ['size' => 10.5],
            $body
        );

        $pasalNo = 6;
        if ($ctx['special_clauses'] !== '') {
            $section->addText("PASAL {$pasalNo} — KETENTUAN KHUSUS", $heading, $headingPara);
            $section->addText($ctx['special_clauses'], ['size' => 10.5], $body);
        }

        $section->addText(
            "Demikian Perjanjian Sewa Menyewa ini dibuat dalam rangkap 2 (dua) bermeterai cukup dan mempunyai kekuatan hukum yang sama bagi PARA PIHAK.\n\n{$ctx['signing_city']}, {$ctx['doc_date_short']}",
            ['size' => 10.5],
            ['alignment' => Jc::BOTH, 'spaceBefore' => 120, 'spaceAfter' => 180]
        );

        $this->addSignatures($section, $ctx);

        return $this->writeTempDocx($phpWord, "psm-draft-{$psm->id}");
    }

    public function generateAddendumPdf(PsmAddendum $addendum)
    {
        $psm = $addendum->contract;
        $ctx = $this->buildDocumentContext($psm);
        $extras = $this->buildAddendumDocExtras($psm, $addendum, $ctx);

        return Pdf::loadView('pdf.psm-addendum-draft', [
            'psm' => $psm,
            'addendum' => $addendum,
            'ctx' => $ctx,
            'addendumExtras' => $extras,
        ])->setPaper('a4', 'portrait');
    }

    public function generateAddendumDocx(PsmAddendum $addendum): string
    {
        Settings::setOutputEscapingEnabled(true);
        $psm = $addendum->contract;
        $ctx = $this->buildDocumentContext($psm);
        $extras = $this->buildAddendumDocExtras($psm, $addendum, $ctx);

        $phpWord = new PhpWord;
        $phpWord->setDefaultFontName('Tahoma');
        $phpWord->setDefaultFontSize(10.5);

        $section = $phpWord->addSection([
            'paperSize' => 'A4',
            'marginTop' => 1440,
            'marginBottom' => 1260,
            'marginLeft' => 1440,
            'marginRight' => 1440,
        ]);

        $center = ['alignment' => Jc::CENTER, 'spaceBefore' => 0, 'spaceAfter' => 40];
        $body = ['alignment' => Jc::BOTH, 'spaceBefore' => 0, 'spaceAfter' => 100, 'lineHeight' => 1.2];
        $heading = ['bold' => true, 'size' => 10.5];
        $headingPara = ['alignment' => Jc::LEFT, 'spaceBefore' => 140, 'spaceAfter' => 60];

        if ($addendum->status !== 'signed') {
            $section->addText('DRAFT ADENDUM — BELUM DITANDATANGANI FINAL', ['bold' => true, 'size' => 9, 'color' => 'B45309'], ['alignment' => Jc::RIGHT, 'spaceAfter' => 60]);
        }

        $subtitle = $extras['is_termination']
            ? 'PENGAKHIRAN PERJANJIAN SEWA MENYEWA RUANG USAHA'
            : 'PERJANJIAN SEWA MENYEWA RUANG USAHA';

        $section->addText("ADENDUM KE-{$addendum->roman_sequence}", ['bold' => true, 'size' => 14], $center);
        $section->addText($subtitle, ['bold' => true, 'size' => 12], $center);
        $section->addText(
            'No. '.($addendum->addendum_number ?: "DRAFT-ADD-{$addendum->roman_sequence}"),
            ['bold' => true, 'size' => 10.5],
            ['alignment' => Jc::CENTER, 'spaceBefore' => 20, 'spaceAfter' => 180]
        );

        $addRefDate = $addendum->signed_date ?: ($addendum->effective_date ?: now()->timezone('Asia/Makassar'));
        $section->addText(
            "Pada hari {$this->formatFullDateId($addRefDate)}, bertempat di {$ctx['signing_city']}, PARA PIHAK yaitu {$ctx['first_party_company']} (selaku PIHAK PERTAMA) dan {$extras['opening_second_party_entity']} / {$ctx['brand_name']} (diwakili oleh {$extras['opening_second_party_name']}, selaku PIHAK KEDUA), berdasarkan Perjanjian Sewa Menyewa Ruang Usaha No. {$ctx['psm_number']}{$extras['prior_chain_text']}, sepakat mengadakan perubahan/pengaturan ketentuan (\"Adendum ke-{$addendum->roman_sequence}\") atas kategori {$addendum->changeTypeLabel()} — {$addendum->title}:",
            ['size' => 10.5],
            $body
        );

        $section->addText('PASAL 1 — RINGKASAN PERUBAHAN', $heading, $headingPara);
        $section->addText($addendum->summary, ['size' => 10.5], $body);
        $nextPasal = 2;

        if ($extras['detail_rows'] !== [] || $extras['extra_notes'] !== []) {
            $section->addText("PASAL {$nextPasal} — RINCIAN PERUBAHAN", $heading, $headingPara);
            if ($extras['detail_rows'] !== []) {
                $diffTable = $section->addTable([
                    'borderSize' => 4,
                    'borderColor' => 'CBD5E1',
                    'cellMargin' => 70,
                ]);
                $headerRow = $diffTable->addRow();
                $headerRow->addCell(2600, ['bgColor' => 'F1F5F9'])->addText('Ketentuan', ['bold' => true, 'size' => 9.5]);
                $headerRow->addCell(3200, ['bgColor' => 'F1F5F9'])->addText('Semula', ['bold' => true, 'size' => 9.5]);
                $headerRow->addCell(3200, ['bgColor' => 'F1F5F9'])->addText('Menjadi', ['bold' => true, 'size' => 9.5]);

                foreach ($extras['detail_rows'] as $row) {
                    $tr = $diffTable->addRow();
                    $tr->addCell(2600)->addText($row['label'], ['bold' => true, 'size' => 9.5]);
                    $tr->addCell(3200)->addText($row['before'], ['size' => 9.5]);
                    $tr->addCell(3200)->addText($row['after'], ['bold' => true, 'size' => 9.5]);
                }
            }

            foreach ($extras['extra_notes'] as $noteItem) {
                $section->addText(
                    "• {$noteItem['label']}: {$noteItem['value']}",
                    ['size' => 10],
                    ['alignment' => Jc::LEFT, 'spaceBefore' => 60, 'spaceAfter' => 40]
                );
            }
            $nextPasal++;
        }

        if (trim((string) ($addendum->clause_details ?? '')) !== '') {
            $section->addText("PASAL {$nextPasal} — REDAKSI PERUBAHAN KLAUSUL", $heading, $headingPara);
            $section->addText(trim((string) $addendum->clause_details), ['size' => 10.5], $body);
            $nextPasal++;
        }

        $effectiveText = $addendum->effective_date
            ? $this->formatDateId($addendum->effective_date)
            : 'tanggal penandatanganan Adendum ini';

        if ($extras['is_termination']) {
            $section->addText("PASAL {$nextPasal} — PENGAKHIRAN PERJANJIAN", $heading, $headingPara);
            $section->addText(
                "Perjanjian Sewa Menyewa No. {$ctx['psm_number']}{$extras['prior_chain_text']} dinyatakan berakhir efektif sejak {$effectiveText}, kecuali hak dan kewajiban yang masih harus diselesaikan oleh PARA PIHAK hingga tuntas (termasuk penyelesaian tunggakan, jaminan sewa/deposit, serta serah terima dan pengosongan unit).",
                ['size' => 10.5],
                $body
            );
        } else {
            $section->addText("PASAL {$nextPasal} — KEBERLAKUAN KLAUSUL LAINNYA", $heading, $headingPara);
            $section->addText(
                "Adendum ini berlaku efektif sejak {$effectiveText} dan merupakan satu kesatuan yang tidak terpisahkan dari Perjanjian Sewa Menyewa No. {$ctx['psm_number']}{$extras['prior_chain_text']}. Ketentuan-ketentuan lain dalam Perjanjian Induk yang tidak diubah oleh Adendum ini dinyatakan tetap berlaku penuh dan mengikat PARA PIHAK.",
                ['size' => 10.5],
                $body
            );
        }

        $section->addText(
            "{$ctx['signing_city']}, {$this->formatDateId($addRefDate)}",
            ['size' => 10.5],
            ['spaceBefore' => 140, 'spaceAfter' => 160]
        );

        $this->addSignatures($section, $ctx);

        return $this->writeTempDocx($phpWord, "psm-addendum-{$addendum->id}");
    }

    /**
     * @param  array<string, mixed>  $ctx
     * @return array<string, mixed>
     */
    private function buildAddendumDocExtras(PsmContract $psm, PsmAddendum $addendum, array $ctx): array
    {
        $priorSigned = $psm->addendums
            ->where('status', 'signed')
            ->filter(fn (PsmAddendum $a) => (int) $a->sequence_no < (int) $addendum->sequence_no)
            ->sortBy('sequence_no')
            ->values();

        $priorChainText = '';
        if ($priorSigned->isNotEmpty()) {
            $refs = $priorSigned->map(function (PsmAddendum $a) {
                $no = $a->addendum_number ? " No. {$a->addendum_number}" : '';

                return "Adendum ke-{$a->roman_sequence}{$no}";
            })->all();

            $priorChainText = ', sebagaimana telah diubah sebelumnya melalui '.implode(', ', $refs);
        }

        $tenant = $psm->tenant ?? $psm->loo?->tenant;
        $rawDiffs = $addendum->resolveDiffs($psm, $tenant);
        $detailRows = array_map(function (array $row) {
            $before = $row['is_date'] && $row['before'] ? $this->formatDateId($row['before']) : ($row['before'] ?: '—');
            $after = $row['is_date'] && $row['after'] ? $this->formatDateId($row['after']) : ($row['after'] ?: '—');

            return [
                'label' => $row['label'],
                'before' => $before,
                'after' => $after,
            ];
        }, $rawDiffs);

        $payload = is_array($addendum->change_payload) ? $addendum->change_payload : [];
        $extraNotes = [];
        if (! empty($payload['duration_label'])) {
            $extraNotes[] = ['label' => 'Durasi Perpanjangan', 'value' => (string) $payload['duration_label']];
        }
        if (! empty($payload['rent_notes'])) {
            $extraNotes[] = ['label' => 'Catatan Ketentuan Sewa', 'value' => (string) $payload['rent_notes']];
        }
        if ($transferLabel = $addendum->transferTypeLabel()) {
            $extraNotes[] = ['label' => 'Jenis Pengalihan', 'value' => $transferLabel];
        }
        if ($reasonLabel = $addendum->terminationReasonLabel()) {
            $extraNotes[] = ['label' => 'Alasan Pemberhentian', 'value' => $reasonLabel];
        }
        if (! empty($payload['handover_notes'])) {
            $extraNotes[] = ['label' => 'Catatan Penyelesaian / Handover', 'value' => (string) $payload['handover_notes']];
        }

        $legalDocLabels = [];
        foreach (($addendum->profile_changes['legal_docs'] ?? []) as $docKey => $meta) {
            $def = PsmAddendum::LEGAL_DOC_DEFINITIONS[$docKey] ?? null;
            if ($def && is_array($meta) && ! empty($meta['path'])) {
                $legalDocLabels[] = $def['label'];
            }
        }
        if ($legalDocLabels !== []) {
            $extraNotes[] = ['label' => 'Berkas Legalitas Pengganti', 'value' => implode(', ', $legalDocLabels)];
        }

        $snap = is_array($addendum->before_snapshot) ? $addendum->before_snapshot : [];
        $openingEntity = $ctx['second_party_entity'];
        $openingName = $ctx['second_party_name'];
        if ($addendum->change_type === 'perubahan_badan_hukum' && $addendum->isApplied()) {
            $openingEntity = ($snap['second_party_entity'] ?? $snap['legal_entity_name'] ?? null) ?: $openingEntity;
            $openingName = ($snap['second_party_name'] ?? null) ?: $openingName;
        }

        return [
            'prior_chain_text' => $priorChainText,
            'detail_rows' => $detailRows,
            'extra_notes' => $extraNotes,
            'is_termination' => $addendum->change_type === 'pemberhentian_tenant',
            'opening_second_party_entity' => $openingEntity,
            'opening_second_party_name' => $openingName,
        ];
    }

    private function addPartyBlock($section, array $rows): void
    {
        $table = $section->addTable(array_merge(self::NO_BORDER_TABLE, [
            'cellMarginTop' => 20,
            'cellMarginBottom' => 20,
            'cellMarginLeft' => 40,
            'cellMarginRight' => 40,
        ]));
        $style = ['spaceBefore' => 0, 'spaceAfter' => 0, 'lineHeight' => 1.15];

        foreach ($rows as [$label, $value]) {
            $row = $table->addRow();
            $row->addCell(2400)->addText($label, ['size' => 10], $style);
            $row->addCell(240)->addText(':', ['size' => 10], $style);
            $row->addCell(6360)->addText((string) ($value !== '' ? $value : '—'), ['size' => 10], $style);
        }
    }

    private function addSignatures($section, array $ctx): void
    {
        $table = $section->addTable(array_merge(self::NO_BORDER_TABLE, [
            'cellMarginTop' => 20,
            'cellMarginBottom' => 20,
            'cellMarginLeft' => 40,
            'cellMarginRight' => 40,
        ]));
        $p = ['alignment' => Jc::LEFT, 'spaceBefore' => 0, 'spaceAfter' => 0];

        $head = $table->addRow();
        $head->addCell(4500)->addText('PIHAK PERTAMA', ['bold' => true, 'size' => 10], $p);
        $head->addCell(4500)->addText('PIHAK KEDUA', ['bold' => true, 'size' => 10], $p);

        $sub = $table->addRow();
        $sub->addCell(4500)->addText($ctx['first_party_company'], ['size' => 9.5], $p);
        $sub->addCell(4500)->addText($ctx['second_party_entity'], ['size' => 9.5], $p);

        for ($i = 0; $i < 4; $i++) {
            $spacer = $table->addRow();
            $spacer->addCell(4500)->addText($i === 2 ? '[Materai]' : ' ', ['size' => 8.5, 'color' => '64748B'], $p);
            $spacer->addCell(4500)->addText(' ', ['size' => 8.5], $p);
        }

        $names = $table->addRow();
        $c1 = $names->addCell(4500);
        $c1->addText($ctx['first_party_name'], ['bold' => true, 'underline' => 'single', 'size' => 10], $p);
        $c1->addText($ctx['first_party_position'], ['size' => 9.5], $p);

        $c2 = $names->addCell(4500);
        $c2->addText($ctx['second_party_name'], ['bold' => true, 'underline' => 'single', 'size' => 10], $p);
        $c2->addText($ctx['second_party_position'], ['size' => 9.5], $p);
    }

    private function writeTempDocx(PhpWord $phpWord, string $prefix): string
    {
        $tempBase = tempnam(sys_get_temp_dir(), $prefix.'_');
        $docxPath = $tempBase.'.docx';
        @unlink($tempBase);

        IOFactory::createWriter($phpWord, 'Word2007')->save($docxPath);

        return $docxPath;
    }

    private function toNumber(mixed $raw): ?float
    {
        return is_numeric($raw) ? (float) $raw : null;
    }

    private function formatRupiah(?float $amount): string
    {
        if ($amount === null) {
            return '—';
        }

        return 'Rp '.number_format((float) $amount, 0, ',', '.');
    }

    private function formatArea(?float $area): string
    {
        if ($area === null) {
            return '—';
        }

        $num = round($area, 2);
        if (abs($num - round($num)) < 0.005) {
            return (int) round($num).' m²';
        }

        return str_replace('.', ',', rtrim(rtrim(number_format($num, 2, '.', ''), '0'), '.')).' m²';
    }

    private function formatDuration(?string $start, ?string $end): string
    {
        if (! $start || ! $end) {
            return 'sesuai kesepakatan';
        }

        try {
            $s = Carbon::parse($start);
            $e = Carbon::parse($end);
            if ($e->lt($s)) {
                return 'sesuai kesepakatan';
            }
            $months = ($e->year - $s->year) * 12 + ($e->month - $s->month);
            if ($months >= 12 && $months % 12 === 0) {
                return ($months / 12).' ('.($months / 12).') tahun';
            }
            if ($months > 0) {
                return "{$months} bulan";
            }

            return max(1, $s->diffInDays($e)).' hari';
        } catch (\Throwable) {
            return 'sesuai kesepakatan';
        }
    }

    private function formatFullDateId(mixed $raw): string
    {
        if (! $raw) {
            return '—';
        }

        try {
            $date = $raw instanceof Carbon ? $raw : Carbon::parse($raw);
        } catch (\Throwable) {
            return (string) $raw;
        }

        $day = self::DAYS_ID[(int) $date->dayOfWeek] ?? '';
        $month = self::MONTHS_ID[(int) $date->month] ?? '';

        return trim("{$day}, {$date->format('d')} {$month} {$date->year}");
    }

    private function formatDateId(mixed $raw): string
    {
        if (! $raw) {
            return '—';
        }

        try {
            $date = $raw instanceof Carbon ? $raw : Carbon::parse($raw);
        } catch (\Throwable) {
            return (string) $raw;
        }

        $month = self::MONTHS_ID[(int) $date->month] ?? '';

        return trim("{$date->format('d')} {$month} {$date->year}");
    }
}

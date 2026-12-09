<?php

namespace App\Exports\Reports;

use App\Services\Reports\ReportContext;

class ReportExcelFactory
{
    public static function make(string $reportKey, array $data, ReportContext $ctx): MultiSheetReportExport
    {
        $sheets = match ($reportKey) {
            'executive' => self::executiveSheets($data, $ctx),
            'occupancy' => self::occupancySheets($data),
            'commercial' => self::commercialSheets($data),
            'leasing' => self::leasingSheets($data),
            'legal' => self::legalSheets($data),
            'sidak' => self::sidakSheets($data),
            'permits' => self::permitSheets($data),
            default => [],
        };

        return new MultiSheetReportExport($sheets);
    }

    private static function executiveSheets(array $data, ReportContext $ctx): array
    {
        $s = $data['sections'] ?? [];
        $rows = [
            ['Metadata', 'Cabang', $ctx->branchLabel],
            ['Metadata', 'Periode Laporan', $ctx->periodLabel],
        ];

        if (isset($s['occupancy'])) {
            $o = $s['occupancy'];
            $rows[] = ['Okupansi Ruang', 'Unit Terisi / Total Disewakan', "{$o['occupied_units']} / {$o['leasable_units']} ({$o['unit_occupancy_pct']}%)"];
            $rows[] = ['Okupansi Ruang', 'Luas NLA Terisi / Total (m²)', "{$o['occupied_nla_sqm']} / {$o['leasable_nla_sqm']} m² ({$o['nla_occupancy_pct']}%)"];
            $rows[] = ['Okupansi Ruang', 'Unit Kosong / Internal Divisi', "{$o['vacant_units']} kosong · {$o['internal_units']} internal"];
        }
        if (isset($s['commercial'])) {
            $c = $s['commercial'];
            $rows[] = ['Komersial', 'Kontrak Aktif & Total Luas', "{$c['active_contracts']} kontrak · {$c['total_leased_sqm']} m²"];
            $rows[] = ['Komersial', 'Total Sewa Terkontrak / Bulan (Rp)', $c['total_monthly_rent']];
            $rows[] = ['Komersial', 'Rata-rata Tarif / m² (Rp)', $c['avg_rent_per_sqm']];
            $rows[] = ['Komersial', 'Kontrak Berakhir ≤ 90 Hari (Rp/bln)', "{$c['expiring_90d_count']} kontrak (Rp ".number_format((float) $c['expiring_90d_rent'], 0, ',', '.').')'];
        }
        if (isset($s['leasing'])) {
            $l = $s['leasing'];
            $rows[] = ['Pipeline LOO', 'LOO Masuk (Periode) / Sedang Berjalan', "{$l['total_period']} periode · {$l['active_pipeline']} aktif"];
            $rows[] = ['Pipeline LOO', 'Conversion Rate & Rata-rata Lead Time', "{$l['conversion_rate_pct']}% · {$l['avg_lead_days']} hari"];
            $rows[] = ['Pipeline LOO', 'LOO Tertahan > 14 Hari', $l['stuck_over_14d']];
        }
        if (isset($s['legal'])) {
            $g = $s['legal'];
            $rows[] = ['Legal & PSM', 'PSM Ditandatangani / Total PSM', "{$g['signed_psm']} / {$g['total_psm']}"];
            $rows[] = ['Legal & PSM', 'Tenant Aktif Belum Punya PSM Signed', $g['active_tenants_without_signed_psm']];
            $rows[] = ['Legal & PSM', 'PSM Signed Tanpa Scan / Tanpa Lokasi Arsip', "{$g['signed_without_file']} tanpa file · {$g['signed_without_archive']} tanpa arsip"];
        }
        if (isset($s['sidak'])) {
            $sd = $s['sidak'];
            $rows[] = ['Sidak & CAPA', 'Sesi / Inspeksi Selesai (Periode)', "{$sd['sessions_count']} sesi · {$sd['inspections_completed']} inspeksi"];
            $rows[] = ['Sidak & CAPA', 'Skor Kepatuhan & Cakupan Tenant', "{$sd['avg_compliance_pct']}% kepatuhan · {$sd['tenant_coverage_pct']}% cakupan"];
            $rows[] = ['Sidak & CAPA', 'CAPA Terbuka / Overdue / Critical', "{$sd['open_capa']} terbuka · {$sd['overdue_capa']} overdue · {$sd['critical_open_capa']} critical"];
        }
        if (isset($s['permits'])) {
            $p = $s['permits'];
            $rows[] = ['Surat Izin', 'Total Pengajuan / Antre / Selesai', "{$p['total_permits']} total · {$p['pending_count']} antre · {$p['completed_count']} selesai"];
            $rows[] = ['Surat Izin', 'Rata-rata SLA Persetujuan (Jam)', $p['avg_approval_hours']];
            $rows[] = ['Surat Izin', 'Bermasalah (Flagged) / Mismatch Lapangan', "{$p['flagged_count']} flagged · {$p['mismatch_count']} mismatch"];
        }

        $sheets = [
            new ArraySheet('Ringkasan Eksekutif', ['Domain', 'Indikator', 'Nilai'], $rows),
            new ArraySheet('Sorotan Risiko', ['Tingkat', 'Judul Risiko', 'Keterangan', 'Modul'], array_map(fn ($r) => [
                $r['severity'] === 'critical' ? 'Kritis' : 'Peringatan',
                $r['title'],
                $r['detail'],
                $r['tab'],
            ], $data['red_flags'] ?? [])),
        ];

        $branchRows = $data['branch_comparison'] ?? [];
        if ($branchRows !== []) {
            $headings = ['Cabang', 'Kode'];
            $first = $branchRows[0];
            if (array_key_exists('unit_occupancy_pct', $first)) {
                array_push($headings, 'Okupansi Unit (%)', 'Okupansi NLA (%)');
            }
            if (array_key_exists('monthly_rent', $first)) {
                array_push($headings, 'Sewa Terkontrak / Bln (Rp)', 'Kontrak <= 90h');
            }
            if (array_key_exists('active_loos', $first)) {
                $headings[] = 'LOO Aktif';
            }
            if (array_key_exists('missing_psm_count', $first)) {
                $headings[] = 'Tenant Tanpa PSM Signed';
            }
            if (array_key_exists('sidak_compliance_pct', $first)) {
                array_push($headings, 'Kepatuhan Sidak (%)', 'CAPA Overdue');
            }
            if (array_key_exists('total_permits', $first)) {
                $headings[] = 'Total Surat Izin';
            }

            $mapped = array_map(function (array $b) use ($first) {
                $r = [$b['branch_name'], $b['branch_code']];
                if (array_key_exists('unit_occupancy_pct', $first)) {
                    $r[] = $b['unit_occupancy_pct'];
                    $r[] = $b['nla_occupancy_pct'];
                }
                if (array_key_exists('monthly_rent', $first)) {
                    $r[] = $b['monthly_rent'];
                    $r[] = $b['expiring_90d_count'];
                }
                if (array_key_exists('active_loos', $first)) {
                    $r[] = $b['active_loos'];
                }
                if (array_key_exists('missing_psm_count', $first)) {
                    $r[] = $b['missing_psm_count'];
                }
                if (array_key_exists('sidak_compliance_pct', $first)) {
                    $r[] = $b['sidak_compliance_pct'];
                    $r[] = $b['overdue_capa'];
                }
                if (array_key_exists('total_permits', $first)) {
                    $r[] = $b['total_permits'];
                }

                return $r;
            }, $branchRows);

            $sheets[] = new ArraySheet('Perbandingan Cabang', $headings, $mapped);
        }

        return $sheets;
    }

    private static function occupancySheets(array $data): array
    {
        return [
            new ArraySheet(
                'Okupansi per Lantai',
                ['Cabang', 'Lantai', 'Unit Sewa', 'Unit Terisi', 'Unit Kosong', 'Okupansi Unit (%)', 'NLA Sewa (m²)', 'NLA Terisi (m²)', 'NLA Kosong (m²)', 'Okupansi NLA (%)', 'Unit Internal'],
                array_map(fn ($r) => [
                    $r['branch_name'], $r['floor'], $r['leasable_units'], $r['occupied_units'], $r['vacant_units'],
                    $r['unit_occupancy_pct'], $r['leasable_nla_sqm'], $r['occupied_nla_sqm'], $r['vacant_nla_sqm'],
                    $r['nla_occupancy_pct'], $r['internal_units'],
                ], $data['by_floor'] ?? [])
            ),
            new ArraySheet(
                'Tenant Mix Produk',
                ['Kategori Produk', 'Jumlah Tenant', 'Jumlah Unit', 'Luas NLA Terisi (m²)', 'Pangsa NLA (%)'],
                array_map(fn ($r) => [
                    $r['label'], $r['tenants_count'], $r['units_count'], $r['nla_sqm'], $r['share_pct'],
                ], $data['tenant_mix_product'] ?? [])
            ),
            new ArraySheet(
                'Unit Kosong Siap Sewa',
                ['Kode Unit', 'Cabang', 'Lantai', 'Blok', 'Luas (m²)', 'Sudah Dipetakan Denah'],
                array_map(fn ($r) => [
                    $r['unit_code'], $r['branch_name'], $r['floor'], $r['block'], $r['size'], $r['has_polygon'] ? 'Ya' : 'Belum',
                ], $data['vacancies_all'] ?? ($data['vacancies'] ?? []))
            ),
        ];
    }

    private static function commercialSheets(array $data): array
    {
        return [
            new ArraySheet(
                'Profil Jatuh Tempo',
                ['Kelompok Jatuh Tempo', 'Jumlah Kontrak', 'Luas Terdampak (m²)', 'Sewa / Bulan (Rp)', 'Pangsa Sewa (%)'],
                array_map(fn ($b) => [
                    $b['label'], $b['count'], $b['area_sqm'], $b['monthly_rent'], $b['rent_share_pct'],
                ], $data['expiry_buckets'] ?? [])
            ),
            new ArraySheet(
                'Detail Rent Roll',
                ['Tenant', 'Kategori', 'Cabang', 'Unit', 'No. Kontrak', 'Payung PSM Signed', 'Luas (m²)', 'Mulai', 'Berakhir', 'Sisa Hari', 'Sewa / Bln (Rp)', 'Tarif / m² (Rp)', 'Service Charge (Rp)', 'Deposit (Rp)', 'Revenue Sharing'],
                array_map(fn ($r) => [
                    $r['tenant_name'], $r['category_name'], $r['branch_name'], $r['unit_code'], $r['contract_number'],
                    $r['has_signed_psm'] ? ($r['psm_number'] ?: 'Ya') : 'Belum',
                    $r['area_sqm'], $r['start_date'], $r['end_date'], $r['days_remaining'],
                    $r['monthly_rent'], $r['rent_per_sqm'], $r['service_charge'], $r['deposit_value'],
                    $r['revenue_sharing'] ? ($r['percentage_rent_rate'] ? "{$r['percentage_rent_rate']}%" : 'Ya') : 'Tidak',
                ], $data['rows'] ?? [])
            ),
        ];
    }

    private static function leasingSheets(array $data): array
    {
        $hideFin = (bool) ($data['hide_financial'] ?? true);

        $agingHeadings = ['No. LOO', 'Tenant / Calon', 'Cabang', 'Status', 'Marketing', 'Umur LOO (Hari)', 'Lama di Tahap Ini (Hari)'];
        if (! $hideFin) {
            $agingHeadings[] = 'Potensi Sewa / Bln (Rp)';
        }

        $agingRows = array_map(function ($r) use ($hideFin) {
            $row = [$r['loo_number'], $r['tenant_name'], $r['branch_name'], $r['status_label'], $r['marketing_name'], $r['age_days'], $r['stage_days']];
            if (! $hideFin) {
                $row[] = $r['monthly_rent'];
            }
            return $row;
        }, $data['aging_active'] ?? []);

        return [
            new ArraySheet(
                'Bottleneck & Funnel',
                ['Tahap LOO', 'Jumlah (Periode)', 'Pangsa (%)'],
                array_map(fn ($f) => [$f['label'], $f['count'], $f['share_pct']], $data['funnel'] ?? [])
            ),
            new ArraySheet(
                'Aging LOO Aktif',
                $agingHeadings,
                $agingRows
            ),
            new ArraySheet(
                'Penyesuaian Luas Ukur',
                ['No. LOO', 'Tenant / Calon', 'Cabang', 'Luas Awal (m²)', 'Luas Ukur (m²)', 'Selisih (m²)', 'Selisih (%)', 'Tgl Konfirmasi'],
                array_map(fn ($p) => [
                    $p['loo_number'], $p['tenant_name'], $p['branch_name'], $p['initial_area'], $p['confirmed_area'], $p['delta_sqm'], $p['delta_pct'], $p['confirmed_at'],
                ], $data['price_adjustments'] ?? [])
            ),
        ];
    }

    private static function legalSheets(array $data): array
    {
        $sheets = [
            new ArraySheet(
                'Tenant Tanpa PSM Signed',
                ['Nama Tenant', 'Cabang', 'Unit', 'Sumber', 'PSM Terakhir', 'Status PSM', 'Kontrak Berakhir'],
                array_map(fn ($t) => [
                    $t['tenant_name'], $t['branch_name'], $t['unit_code'], $t['source'], $t['latest_psm_number'], $t['latest_psm_status'], $t['end_date'],
                ], $data['tenants_without_signed_psm'] ?? [])
            ),
            new ArraySheet(
                'Adendum per Kategori',
                ['Jenis Perubahan', 'Total Adendum', 'Ditandatangani', 'Dalam Proses'],
                array_map(fn ($a) => [
                    $a['label'], $a['total'], $a['signed'], $a['in_progress'],
                ], $data['addendum_by_type'] ?? [])
            ),
        ];

        if ($data['can_view_full_legal_docs'] ?? false) {
            $sheets[] = new ArraySheet(
                'Kelengkapan Berkas Legal',
                ['Jenis Berkas', 'Tenant Lengkap', 'Total Tenant Aktif', 'Kelengkapan (%)'],
                array_map(fn ($d) => [
                    $d['label'], $d['filled_count'], $d['total_tenants'], $d['completeness_pct'],
                ], $data['legal_doc_completeness'] ?? [])
            );
        }

        return $sheets;
    }

    private static function sidakSheets(array $data): array
    {
        return [
            new ArraySheet(
                'Top Pelanggaran Sidak',
                ['Section', 'Item Pemeriksaan', 'Jumlah Pelanggaran', 'Tenant Terdampak'],
                array_map(fn ($v) => [
                    $v['section_name'], $v['item_label'], $v['fail_count'], $v['affected_tenants'],
                ], $data['top_violations'] ?? [])
            ),
            new ArraySheet(
                'Kepatuhan per Tenant',
                ['Tenant', 'Unit', 'Jumlah Sidak', 'Skor Kepatuhan (%)', 'CAPA Terbuka', 'CAPA Overdue', 'Total Temuan'],
                array_map(fn ($t) => [
                    $t['tenant_name'], $t['unit_code'], $t['inspections_count'], $t['avg_score_pct'],
                    $t['open_findings'], $t['overdue_findings'], $t['total_findings'],
                ], $data['repeat_offenders'] ?? [])
            ),
            new ArraySheet(
                'CAPA Overdue',
                ['Tenant', 'Unit', 'Section', 'Item Temuan', 'Severity', 'Status', 'Tenggat', 'Terlambat (Hari)'],
                array_map(fn ($c) => [
                    $c['tenant_name'], $c['unit_code'], $c['section_name'], $c['item_label'],
                    $c['severity'], $c['status'], $c['due_date'], $c['overdue_days'],
                ], $data['capa_summary']['overdue_rows'] ?? [])
            ),
        ];
    }

    private static function permitSheets(array $data): array
    {
        return [
            new ArraySheet(
                'SLA Persetujuan Divisi',
                ['Tahap / Divisi', 'Jumlah Disetujui', 'Antre Saat Ini', 'Rata-rata SLA (Jam)', 'Maksimum (Jam)'],
                array_map(fn ($s) => [
                    $s['label'], $s['approved_count'], $s['pending_count'], $s['avg_hours'], $s['max_hours'],
                ], $data['approval_sla'] ?? [])
            ),
            new ArraySheet(
                'Audit & Temuan Izin',
                ['No. Izin', 'Tenant / Toko', 'Cabang', 'Kategori', 'Tanggal', 'Status', 'Flagged', 'Perpanjangan', 'Mismatch Lapangan'],
                array_map(fn ($r) => [
                    $r['permit_number'], $r['store_name'], $r['branch_name'], $r['category_label'],
                    $r['request_date'], $r['status_label'], $r['is_flagged'] ? 'Ya' : 'Tidak',
                    $r['extension_number'], $r['mismatch_count'],
                ], $data['audit_rows'] ?? [])
            ),
            new ArraySheet(
                'Kontraktor Eksternal',
                ['Nama Kontraktor', 'Total Izin', 'Bermasalah (Flagged)', 'Mismatch Lapangan'],
                array_map(fn ($c) => [
                    $c['company'], $c['total_permits'], $c['flagged_count'], $c['mismatch_count'],
                ], $data['top_contractors'] ?? [])
            ),
        ];
    }
}

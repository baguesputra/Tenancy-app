<?php

// Item dikunci dari form resmi "Ceklist Toko Setelah Selesai Fit Out".
$fitoutChecklistDepartments = [
    ['key' => 'legal', 'label' => 'Legal', 'items' => [
        'psm' => 'PSM',
    ]],
    ['key' => 'finance', 'label' => 'Finance & Accounting', 'items' => [
        'dp_1' => 'DP 1',
        'dp_2' => 'DP 2',
        'dp_3' => 'DP 3',
        'deposit_sewa' => 'Deposit Sewa',
        'deposit_service_charge' => 'Deposit Service Charge',
        'promotion_levy' => 'Promotion Levy / Opening Promo',
        'deposit_fitout' => 'Deposit Fit Out',
        'penambahan_daya' => 'Penambahan Daya',
        'relokasi_sprinkler' => 'Relokasi/Instalasi Sprinkler',
        'biaya_hoarding' => 'Biaya Hoarding, Listrik, Air, Megger',
        'lainnya' => 'Lainnya',
    ]],
    ['key' => 'tenancy', 'label' => 'Tenancy', 'items' => [
        'lantai' => 'Pengerjaan Lantai',
        'plafond' => 'Pengerjaan Plafond',
        'dinding' => 'Pengerjaan Dinding',
        'furniture_display' => 'Pengerjaan Furniture & Display',
        'interior' => 'Pengerjaan Interior',
        'shopfront' => 'Pengerjaan Shopfront',
    ]],
    ['key' => 'engineering', 'label' => 'Engineering', 'items' => [
        'megger' => 'Test Megger',
        'diffuser' => 'Pengecekkan Diffuser',
        'sprinkler' => 'Pengecekkan Sprinkler',
        'listrik' => 'Pengecekkan Listrik',
        'telepon' => 'Pengecekkan Telepon & Internet',
        'lampu_standby' => 'Pengadaan Lampu Stand By',
        'lampu_emergency' => 'Pengadaan Lampu Emergency',
        'apar' => 'Pengadaan Apar',
    ]],
    ['key' => 'kontraktor', 'label' => 'Kontraktor/Penanggung Jawab', 'items' => [
        'checklist_pekerjaan' => 'Checklist Pekerjaan',
        'serah_terima' => 'Serah Terima Penyelesaian Fit Out',
    ]],
];

// Checklist sebelum fitout hanya 3 departemen, tanpa TTD penyewa/Deputy GM
// dan tanpa blok "Mengetahui". Legal cukup cek LOO; Tenancy mengecek
// kelengkapan dokumen & gambar kerja — berbeda dari checklist setelah fitout,
// jadi item di-override di sini (array bersama di atas tidak diubah).
$preTenancyItems = [
    'base_drawing' => 'Mengirimkan Base Drawing',
    'fitout_guide' => 'Menyerahkan Fit Out Guide',
    'gambar_kerja' => 'Menerima Gambar Kerja',
    'layout_plan' => 'Layout Plan',
    'layout_floor' => 'Layout Floor',
    'ceiling_plan' => 'Ceiling Plan',
    'lighting_plan' => 'Lighting Plan',
    'gambar_potongan' => 'Gambar Potongan',
    'gambar_tampak_shopfront' => 'Gambaran Tampak/Shopfront',
    'gambar_diffuser_sprinkler' => 'Gambar Diffuser & Sprinkler',
    'gambar_3d' => 'Gambar 3D',
    'wiring_diagram' => 'Wiring Diagram',
];

$fitoutChecklistPreDepartments = array_map(
    fn (array $d) => match ($d['key']) {
        'legal' => [...$d, 'items' => ['loo' => 'LOO']],
        'tenancy' => [...$d, 'items' => $preTenancyItems],
        default => $d,
    },
    array_values(array_filter(
        $fitoutChecklistDepartments,
        fn (array $d) => in_array($d['key'], ['legal', 'finance', 'tenancy'], true)
    ))
);

// Pengesahan per departemen (dan Pihak Penyewa / Deputy GM pada Setelah Fitout)
// dilakukan lewat 1-Click Digital Sign-Off berbasis akun & timestamp server,
// menggantikan upload gambar tanda tangan.
$fitoutChecklistFields = [
    ['name' => 'checklist', 'type' => 'checklist_table', 'label' => 'Checklist Toko', 'departments' => $fitoutChecklistDepartments],
    ['name' => 'fitout_photos', 'type' => 'file_multiple', 'label' => 'Foto Dokumentasi Setelah Fit Out', 'accept' => '.jpg,.jpeg,.png,.webp', 'max_kb' => 5120, 'max_files' => 20],
    ['name' => 'notes', 'type' => 'textarea', 'label' => 'Catatan'],
];

$fitoutChecklistPreFields = [
    ['name' => 'checklist', 'type' => 'checklist_table', 'label' => 'Checklist Toko', 'departments' => $fitoutChecklistPreDepartments, 'show_footer' => false],
    ['name' => 'notes', 'type' => 'textarea', 'label' => 'Catatan'],
];

return [
    'legalitas' => [
        'label' => 'Legalitas',
        'stage' => 'legal',
        'permission' => 'loos.legal_edit',
        'fields' => [
            ['name' => 'entity_name', 'type' => 'text', 'label' => 'Nama Badan Hukum', 'required' => true],
            ['name' => 'entity_type', 'type' => 'select', 'label' => 'Jenis Badan Hukum', 'options' => ['PT', 'CV', 'Perorangan']],
            ['name' => 'npwp', 'type' => 'file', 'label' => 'NPWP', 'accept' => '.pdf,.jpg,.jpeg,.png', 'max_kb' => 5120],
            ['name' => 'nib', 'type' => 'file', 'label' => 'NIB', 'accept' => '.pdf,.jpg,.jpeg,.png', 'max_kb' => 5120],
            ['name' => 'akta_pendirian', 'type' => 'file', 'label' => 'Akta Pendirian', 'accept' => '.pdf,.jpg,.jpeg,.png', 'max_kb' => 5120],
            ['name' => 'tgl_akta_pendirian', 'type' => 'date', 'label' => 'Tgl Akta Pendirian'],
            ['name' => 'sk_pendirian', 'type' => 'file', 'label' => 'SK Pendirian', 'accept' => '.pdf,.jpg,.jpeg,.png', 'max_kb' => 5120],
            ['name' => 'tgl_sk_pendirian', 'type' => 'date', 'label' => 'Tgl SK Pendirian'],
            ['name' => 'akta_perubahan_terakhir', 'type' => 'file', 'label' => 'Akta Perubahan Terakhir', 'accept' => '.pdf,.jpg,.jpeg,.png', 'max_kb' => 5120],
            ['name' => 'tgl_akta_terakhir', 'type' => 'date', 'label' => 'Tgl Akta Perubahan'],
            ['name' => 'sk_akta_perubahan', 'type' => 'file', 'label' => 'SK Akta Perubahan', 'accept' => '.pdf,.jpg,.jpeg,.png', 'max_kb' => 5120],
            ['name' => 'tgl_sk_akta_perubahan', 'type' => 'date', 'label' => 'Tgl SK Akta Perubahan'],
            ['name' => 'ktp', 'type' => 'file', 'label' => 'KTP', 'accept' => '.pdf,.jpg,.jpeg,.png', 'max_kb' => 5120],
            ['name' => 'surat_kuasa', 'type' => 'file', 'label' => 'Surat Kuasa', 'accept' => '.pdf,.jpg,.jpeg,.png', 'max_kb' => 5120],
            ['name' => 'ktp_badan_hukum', 'type' => 'file', 'label' => 'KTP Penerima Kuasa', 'accept' => '.pdf,.jpg,.jpeg,.png', 'max_kb' => 5120],
            ['name' => 'pic_legal_name', 'type' => 'text', 'label' => 'PIC Legal Nama', 'required' => true],
            ['name' => 'pic_legal_phone', 'type' => 'text', 'label' => 'PIC Legal Telp', 'required' => true],
            ['name' => 'pic_legal_email', 'type' => 'email', 'label' => 'PIC Legal Email'],
            ['name' => 'legal_notes', 'type' => 'textarea', 'label' => 'Catatan Legal'],
        ],
    ],
    'biaya_termin' => [
        'label' => 'Biaya & Termin',
        'stage' => 'accounting',
        'permission' => 'loos.accounting_edit',
        'fields' => [
            ['name' => 'area_sqm_loo', 'type' => 'number', 'label' => 'Luas per LOO Indoor (m²)', 'step' => 0.01, 'required' => true, 'min_positive' => true],
            ['name' => 'rent_per_sqm', 'type' => 'number', 'label' => 'Harga per m² Indoor (Rp)', 'step' => 1],
            ['name' => 'monthly_rent', 'type' => 'number', 'label' => 'Sewa Bulanan Indoor (Rp)', 'step' => 1],
            ['name' => 'service_charge', 'type' => 'number', 'label' => 'Service Charge Indoor (Rp)', 'step' => 1],
            ['name' => 'promotion_fund', 'type' => 'number', 'label' => 'Biaya Promosi Indoor (Rp)', 'step' => 1],
            ['name' => 'outdoor_area_sqm_loo', 'type' => 'number', 'label' => 'Luas per LOO Outdoor (m²)', 'step' => 0.01, 'optional' => true],
            ['name' => 'outdoor_rent_per_sqm', 'type' => 'number', 'label' => 'Harga per m² Outdoor (Rp)', 'step' => 1, 'optional' => true],
            ['name' => 'outdoor_monthly_rent', 'type' => 'number', 'label' => 'Sewa Bulanan Outdoor (Rp)', 'step' => 1, 'optional' => true],
            ['name' => 'outdoor_service_charge', 'type' => 'number', 'label' => 'Service Charge Outdoor (Rp)', 'step' => 1, 'optional' => true],
            ['name' => 'outdoor_promotion_fund', 'type' => 'number', 'label' => 'Biaya Promosi Outdoor (Rp)', 'step' => 1, 'optional' => true],
            ['name' => 'security_deposit', 'type' => 'number', 'label' => 'Deposit Sewa (bulan)', 'step' => 0.01],
            ['name' => 'internet_deposit', 'type' => 'number', 'label' => 'Deposit Internet (Rp)', 'step' => 1, 'optional' => true],
            ['name' => 'internet_installation_fee', 'type' => 'number', 'label' => 'Biaya Pemasangan Internet (Rp)', 'step' => 1, 'optional' => true],
            ['name' => 'phone_deposit', 'type' => 'number', 'label' => 'Deposit Telepon (Rp)', 'step' => 1, 'optional' => true],
            ['name' => 'phone_installation_fee', 'type' => 'number', 'label' => 'Biaya Pemasangan Telepon (Rp)', 'step' => 1, 'optional' => true],
            ['name' => 'fitout_dp_pct', 'type' => 'number', 'label' => 'DP Fitout (%)', 'step' => 0.01],
            ['name' => 'fitout_dp_amount', 'type' => 'number', 'label' => 'Nominal DP Fitout (Rp)', 'step' => 1],
            ['name' => 'revenue_sharing_pct', 'type' => 'number', 'label' => 'Revenue Sharing (%)', 'step' => 0.01, 'optional' => true],
            ['name' => 'contract_start_date', 'type' => 'date', 'label' => 'Tgl Mulai Kontrak'],
            ['name' => 'contract_end_date', 'type' => 'date', 'label' => 'Tgl Akhir Kontrak'],
            ['name' => 'accounting_notes', 'type' => 'textarea', 'label' => 'Catatan Accounting'],
            // termin auto-generated
        ],
    ],
    'manajemen_tenant' => [
        'label' => 'Manajemen Tenant',
        'stage' => 'tenant_mgmt',
        'permission' => 'loos.tenant_mgmt_edit',
        'fields' => [
            ['name' => 'brand_name', 'type' => 'text', 'label' => 'Nama Brand / Toko'],
            ['name' => 'trade_name', 'type' => 'text', 'label' => 'Nama Dagang / Merk'],
            ['name' => 'tenant_category_id', 'type' => 'select', 'label' => 'Kategori Tenant', 'source' => 'tenantCategories'],
            ['name' => 'business_category', 'type' => 'text', 'label' => 'Kategori Bisnis'],
            ['name' => 'product_categories', 'type' => 'multiselect', 'label' => 'Kategori Produk', 'source' => 'productCategories'],
            ['name' => 'unit_group_id', 'type' => 'select', 'label' => 'Area Gabungan (opsional)', 'source' => 'unitGroups'],
            ['name' => 'unit_ids', 'type' => 'multiselect', 'label' => 'Unit', 'source' => 'units', 'searchable' => true, 'required' => true],
            ['name' => 'opening_target_date', 'type' => 'date', 'label' => 'Target Opening'],
            ['name' => 'contact_person_name', 'type' => 'text', 'label' => 'Contact Person Nama'],
            ['name' => 'contact_person_phone', 'type' => 'text', 'label' => 'Contact Person Telp'],
            ['name' => 'contact_person_email', 'type' => 'email', 'label' => 'Contact Person Email'],
            ['name' => 'emergency_contact_name', 'type' => 'text', 'label' => 'Emergency Contact Nama'],
            ['name' => 'emergency_contact_phone', 'type' => 'text', 'label' => 'Emergency Contact Telp'],
            ['name' => 'operating_hours_start', 'type' => 'time', 'label' => 'Jam Operasional Mulai'],
            ['name' => 'operating_hours_end', 'type' => 'time', 'label' => 'Jam Operasional Selesai'],
            ['name' => 'tenant_mgmt_notes', 'type' => 'textarea', 'label' => 'Catatan Tenant Mgmt'],
        ],
    ],
    'fitout_checklist_pre' => [
        'label' => 'Checklist Sebelum Fitout',
        'stage' => 'ba_handover',
        'permission' => 'loos.tenant_mgmt_edit',
        'fields' => $fitoutChecklistPreFields,
    ],
    'fitout_checklist_post' => [
        'label' => 'Checklist Setelah Fitout',
        'stage' => 'fitout',
        'permission' => 'loos.tenant_mgmt_edit',
        'fields' => $fitoutChecklistFields,
    ],
    'pre_handover' => [
        'label' => 'Pengukuran Ulang',
        'stage' => 'pre_handover',
        'permission' => 'loos.tenant_mgmt_edit',
        'fields' => [
            // Data Umum & Berita Acara Pengukuran Ruang
            ['name' => 'ba_measurement_number', 'type' => 'text', 'label' => 'No. BA Pengukuran Ruang'],
            ['name' => 'measurement_date', 'type' => 'date', 'label' => 'Tanggal Pengukuran Ulang', 'required' => true],
            ['name' => 'first_party_name', 'type' => 'text', 'label' => 'Nama Pihak Pertama', 'required' => true],
            ['name' => 'first_party_position', 'type' => 'text', 'label' => 'Jabatan Pihak Pertama', 'required' => true],
            ['name' => 'first_party_address', 'type' => 'text', 'label' => 'Alamat Pihak Pertama', 'required' => true],
            ['name' => 'first_party_phone', 'type' => 'text', 'label' => 'Telp & Fax Pihak Pertama', 'required' => true],
            ['name' => 'second_party_name', 'type' => 'text', 'label' => 'Nama Pihak Kedua', 'required' => true],
            ['name' => 'second_party_store_name', 'type' => 'text', 'label' => 'Nama Toko / Tenant', 'required' => true],
            ['name' => 'second_party_position', 'type' => 'text', 'label' => 'Jabatan Pihak Kedua', 'required' => true],
            ['name' => 'second_party_phone', 'type' => 'text', 'label' => 'Telp & Fax Pihak Kedua', 'required' => true],
            ['name' => 'unit_location', 'type' => 'text', 'label' => 'Lokasi Unit', 'required' => true],
            ['name' => 'measured_area_sqm', 'type' => 'number', 'label' => 'Luas Area Hasil Pengukuran (m²)', 'step' => 0.01, 'required' => true, 'min_positive' => true],
            // Berita Acara Serah Terima Ruang
            ['name' => 'ba_handover_number', 'type' => 'text', 'label' => 'No. BA Serah Terima Ruang'],
            ['name' => 'handover_city', 'type' => 'text', 'label' => 'Kota Penandatanganan', 'required' => true],
            ['name' => 'handover_signed_date', 'type' => 'date', 'label' => 'Tanggal BA Serah Terima', 'required' => true],
            ['name' => 'unit_floor', 'type' => 'text', 'label' => 'Lantai', 'required' => true],
            ['name' => 'unit_block', 'type' => 'text', 'label' => 'Blok'],
            ['name' => 'unit_number', 'type' => 'text', 'label' => 'Nomor Unit', 'required' => true],
            ['name' => 'condition_ceiling', 'type' => 'text', 'label' => 'Kondisi Plafond'],
            ['name' => 'condition_floor', 'type' => 'text', 'label' => 'Kondisi Lantai'],
            ['name' => 'condition_wall', 'type' => 'text', 'label' => 'Kondisi Dinding'],
            ['name' => 'condition_door', 'type' => 'text', 'label' => 'Kondisi Pintu'],
            ['name' => 'electric_meter', 'type' => 'text', 'label' => 'Meter Listrik'],
            ['name' => 'electric_kwh', 'type' => 'text', 'label' => 'Angka Kwh Meter'],
            ['name' => 'electric_switch', 'type' => 'text', 'label' => 'Sakelar'],
            ['name' => 'electric_mcb', 'type' => 'text', 'label' => 'MCB'],
            ['name' => 'mech_ducting', 'type' => 'text', 'label' => 'Ducting'],
            ['name' => 'mech_sprinkler', 'type' => 'text', 'label' => 'Sprinkler'],
            ['name' => 'mech_smoke_detector', 'type' => 'text', 'label' => 'Smoke Detector'],
            ['name' => 'condition_shopfront', 'type' => 'text', 'label' => 'Kondisi Shopfront'],
            ['name' => 'keys_condition', 'type' => 'text', 'label' => 'Kunci'],
            ['name' => 'documentation_note', 'type' => 'text', 'label' => 'Dokumentasi'],
            ['name' => 'room_photos', 'type' => 'file_multiple', 'label' => 'Foto Dokumentasi Ruang', 'accept' => '.jpg,.jpeg,.png,.webp', 'max_kb' => 5120],
        ],
    ],
];

// Section deprecated (tidak tampil di form LOO, digantikan hub checklist):
// pre_fitout, measurement, ba_handover.

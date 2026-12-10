<?php

return [
    'statuses' => [
        'draft' => [
            'label' => 'Draft',
            'color' => 'gray',
        ],
        'review' => [
            'label' => 'Review Tenant',
            'color' => 'yellow',
        ],
        'ready_to_sign' => [
            'label' => 'Siap TTD',
            'color' => 'blue',
        ],
        'signed' => [
            'label' => 'Ditandatangani',
            'color' => 'green',
        ],
        'expired' => [
            'label' => 'Berakhir',
            'color' => 'gray',
        ],
        'terminated' => [
            'label' => 'Diakhiri',
            'color' => 'red',
        ],
        'cancelled' => [
            'label' => 'Dibatalkan',
            'color' => 'red',
        ],
    ],

    'addendum_statuses' => [
        'draft' => [
            'label' => 'Draft',
            'color' => 'gray',
        ],
        'review' => [
            'label' => 'Review',
            'color' => 'yellow',
        ],
        'ready_to_sign' => [
            'label' => 'Siap TTD',
            'color' => 'blue',
        ],
        'signed' => [
            'label' => 'Ditandatangani',
            'color' => 'green',
        ],
        'cancelled' => [
            'label' => 'Dibatalkan',
            'color' => 'red',
        ],
    ],

    'change_types' => [
        'perpanjangan_sewa' => 'Perpanjangan Sewa',
        'perubahan_badan_hukum' => 'Perubahan PT / Pemilik',
        'pemberhentian_tenant' => 'Pemberhentian Tenant',
        'perubahan_pasal_lainnya' => 'Lainnya',
    ],

    'legacy_change_type_labels' => [
        'penyesuaian_luas' => 'Penyesuaian Luas',
        'perubahan_harga' => 'Perubahan Harga / Biaya',
        'perubahan_unit' => 'Perubahan / Tambah / Kurang Unit',
        'relaksasi_pembayaran' => 'Relaksasi / Perubahan Termin',
    ],

    'termination_reasons' => [
        'kesepakatan_bersama' => 'Kesepakatan Bersama',
        'permintaan_tenant' => 'Permintaan Tenant',
        'wanprestasi' => 'Wanprestasi / Pelanggaran Kontrak',
        'habis_masa_sewa' => 'Habis Masa Sewa / Tidak Diperpanjang',
        'lainnya' => 'Lainnya',
    ],

    'transfer_types' => [
        'perubahan_pt' => 'Perubahan Badan Hukum (PT/CV)',
        'perubahan_pemilik' => 'Perubahan Pemilik / Penandatangan',
        'perubahan_pt_dan_pemilik' => 'Perubahan PT & Pemilik',
        'rebranding' => 'Perubahan Brand / Nama Dagang',
    ],

    'branch_defaults' => [
        'BJM' => [
            'company_name' => 'PT Pengelola Duta Mall Banjarmasin',
            'first_party_name' => 'Dodi Triciptadi',
            'first_party_position' => 'Deputy General Manager',
            'first_party_address' => 'Jl. A. Yani Km. 2 No. 98 Banjarmasin',
            'signing_city' => 'Banjarmasin',
        ],
    ],
];

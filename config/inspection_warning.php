<?php

return [
    /*
     * Default metadata surat teguran sidak per kode cabang.
     * Seluruh nilai ini otomatis mengisi form dan tetap dapat diedit per surat.
     */
    'branch_defaults' => [
        'BJM' => [
            'city' => 'Banjarmasin',
            'mall_name' => 'Duta Mall Banjarmasin',
            'office_phone' => '(0511 327 8888 - ext. 109)',
            'signer_left_name' => 'M. Nazaruddin Alamsyah',
            'signer_left_position' => 'Spv. Tenancy & FO Department',
            'signer_right_name' => 'Dodi Triciptadi',
            'signer_right_position' => 'Deputy General Manager',
            'cc_list' => [
                'Direksi PT Govindo Utama',
                'Engineering Dept. BP Duta Mall',
                'Building Service Dept. BP Duta Mall',
            ],
        ],
        'SMD' => [
            'city' => 'Samarinda',
            'mall_name' => 'Big Mall Samarinda',
            'office_phone' => '',
            'signer_left_name' => '',
            'signer_left_position' => 'Spv. Tenancy & FO Department',
            'signer_right_name' => '',
            'signer_right_position' => 'Deputy General Manager',
            'cc_list' => [
                'Direksi',
                'Engineering Dept. BP Big Mall Samarinda',
                'Building Service Dept. BP Big Mall Samarinda',
            ],
        ],
        'PLK' => [
            'city' => 'Palangka Raya',
            'mall_name' => 'Duta Mall Palangkaraya',
            'office_phone' => '',
            'signer_left_name' => '',
            'signer_left_position' => 'Spv. Tenancy & FO Department',
            'signer_right_name' => '',
            'signer_right_position' => 'Deputy General Manager',
            'cc_list' => [
                'Direksi',
                'Engineering Dept. BP Duta Mall Palangkaraya',
                'Building Service Dept. BP Duta Mall Palangkaraya',
            ],
        ],
        'default' => [
            'city' => '',
            'mall_name' => 'Duta Mall',
            'office_phone' => '',
            'signer_left_name' => '',
            'signer_left_position' => 'Spv. Tenancy & FO Department',
            'signer_right_name' => '',
            'signer_right_position' => 'Deputy General Manager',
            'cc_list' => [
                'Direksi',
                'Engineering Dept.',
                'Building Service Dept.',
            ],
        ],
    ],
];

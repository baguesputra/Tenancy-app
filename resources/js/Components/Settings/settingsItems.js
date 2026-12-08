/**
 * Sumber tunggal daftar modul Pengaturan: dipakai seksi Pengaturan di sidebar
 * dan halaman redirect `Settings/Home` agar label, urutan, dan izin seragam.
 */
export const SETTINGS_ITEMS = [
    {
        group: 'Pengguna & Akses',
        label: 'Manajemen User',
        href: '/settings/users',
        permission: 'users.manage',
        icon: 'users',
        description: 'Akun, role, dan penempatan pegawai',
    },
    {
        group: 'Pengguna & Akses',
        label: 'Hak Akses',
        href: '/settings/access-control',
        permission: 'users.manage',
        icon: 'key',
        description: 'Permission tiap role per modul',
    },
    {
        group: 'Operasional & Dokumen',
        label: 'Sinkronisasi Gate',
        href: '/settings/gate',
        permission: 'settings.gate',
        icon: 'refresh',
        description: 'Tarik master & karyawan Gate jadi user',
    },
    {
        group: 'Operasional & Dokumen',
        label: 'Jam Akses QR',
        href: '/settings/permit-scan',
        permission: 'settings.permit_scan',
        icon: 'qr',
        description: 'Jendela waktu scan QR per hari',
    },
    {
        group: 'Operasional & Dokumen',
        label: 'Template Inspeksi',
        href: '/settings/inspection-templates',
        permission: 'settings.templates',
        icon: 'clipboard-list',
        description: 'Section dan item form sidak',
    },
    {
        group: 'Operasional & Dokumen',
        label: 'Dokumen Statis',
        href: '/settings/documents',
        permission: 'settings.documents',
        icon: 'folder-doc',
        description: 'PDF/DOCX yang dipakai tombol unduh',
    },
    {
        group: 'Operasional & Dokumen',
        label: 'Kategori',
        href: '/categories',
        permission: 'categories.view',
        icon: 'tag',
        description: 'Kategori tenant dan kategori produk',
    },
];
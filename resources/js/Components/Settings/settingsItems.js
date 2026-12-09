/**
 * Sumber tunggal daftar modul Pengaturan: dipakai mode Pengaturan di sidebar,
 * Command Palette (`Ctrl+K`), dan redirect `Settings/Home`.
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
        label: 'Kategori',
        href: '/categories',
        permission: 'categories.view',
        icon: 'tag',
        description: 'Kategori tenant dan kategori produk',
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
        group: 'Integrasi & Sistem',
        label: 'Sinkronisasi Gate',
        href: '/settings/gate',
        permission: 'settings.gate',
        icon: 'refresh',
        description: 'Tarik master & karyawan Gate jadi user',
    },
];

/** Deteksi apakah URL saat ini termasuk modul Pengaturan (termasuk `/categories`). */
export function isSettingsUrl(url) {
    const pathname = (url || '').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';
    if (pathname === '/settings' || pathname.startsWith('/settings/')) {
        return true;
    }

    return SETTINGS_ITEMS.some(
        (item) => pathname === item.href || pathname.startsWith(item.href + '/')
    );
}
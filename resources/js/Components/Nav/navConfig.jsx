import SettingsIcon from '@/Components/Settings/SettingsIcon';
import { SETTINGS_ITEMS } from '@/Components/Settings/settingsItems';
import {
    IconClipboardCheck,
    IconContract,
    IconDocument,
    IconDoor,
    IconExternalLink,
    IconFolderDoc,
    IconHandshake,
    IconHome,
    IconKey,
    IconListChecks,
    IconMap,
    IconPlus,
    IconQr,
    IconStorefront,
    IconTag,
    IconUserCircle,
} from '@/Components/Icons';

/**
 * Sumber konfigurasi navigasi utama sidebar & Command Palette (Ctrl+K).
 * Seksi disusun per domain bisnis organisasi mall, bukan per tipe teknis.
 */
export const NAV_SECTIONS = [
    {
        key: 'utama',
        label: 'Utama',
        items: [
            {
                label: 'Dashboard',
                href: '/dashboard',
                icon: <IconHome className="h-4 w-4" />,
                keywords: ['beranda', 'ringkasan', 'kalender', 'kpi', 'okupansi'],
            },
            {
                label: 'Profil Tenant',
                href: '/tenant-profiles',
                permission: 'tenants.view',
                icon: <IconUserCircle className="h-4 w-4" />,
                keywords: ['direktori', 'profile', 'toko', 'penyewa'],
            },
        ],
    },
    {
        key: 'leasing',
        label: 'Leasing',
        items: [
            {
                label: 'LOO',
                href: '/loos',
                permission: 'loos.view',
                icon: <IconHandshake className="h-4 w-4" />,
                excludePatterns: [/^\/loos\/[^/]+\/fitout(\/|$)/],
                badgeKey: 'loos',
                keywords: ['letter of offer', 'penawaran', 'akuisisi'],
            },
            {
                label: 'Checklist Operasional',
                href: '/fitout-checklists',
                permission: 'loos.view',
                icon: <IconListChecks className="h-4 w-4" />,
                matchPatterns: [/^\/loos\/[^/]+\/fitout(\/|$)/],
                badgeKey: 'fitout',
                keywords: ['fitout', 'fit out', 'handover', 'pengukuran'],
            },
            {
                label: 'PSM & Adendum',
                href: '/psm-contracts',
                permission: 'psm.view',
                icon: <IconFolderDoc className="h-4 w-4" />,
                badgeKey: 'psm',
                keywords: ['psm', 'perjanjian sewa menyewa', 'adendum', 'addendum', 'kontrak', 'legal'],
            },
            {
                label: 'Kontrak Sewa',
                href: '/tenancies',
                permission: 'tenancies.view',
                icon: <IconContract className="h-4 w-4" />,
                keywords: ['tenancy', 'kontrak', 'sewa', 'masa sewa', 'psm'],
            },
        ],
    },
    {
        key: 'ops',
        label: 'Operasional',
        items: [
            {
                label: 'Denah Lantai',
                href: '/floor-plans',
                permission: 'units.view',
                icon: <IconMap className="h-4 w-4" />,
                keywords: ['floor plan', 'peta', '3d', '2d', 'lantai'],
            },
            {
                label: 'Sesi Sidak',
                href: '/inspection-sessions',
                permission: 'sidak.view',
                icon: <IconClipboardCheck className="h-4 w-4" />,
                matchPaths: ['/inspection-sessions', '/inspections'],
                badgeKey: 'sidak',
                keywords: ['inspeksi', 'capa', 'temuan', 'audit'],
            },
            {
                label: 'Surat Izin',
                href: '/permit-requests',
                permission: 'permits.view',
                icon: <IconDocument className="h-4 w-4" />,
                badgeKey: 'permits',
                keywords: ['permit', 'sik', 'pameran', 'parkir', 'kerja', 'lembur'],
            },
        ],
    },
    {
        key: 'master',
        label: 'Master Data',
        items: [
            {
                label: 'Tenant',
                href: '/tenants',
                permission: 'tenants.view',
                icon: <IconStorefront className="h-4 w-4" />,
                keywords: ['master tenant', 'perusahaan'],
            },
            {
                label: 'Unit',
                href: '/units',
                permission: 'units.view',
                icon: <IconDoor className="h-4 w-4" />,
                matchPaths: ['/units', '/units-qr', '/unit-groups'],
                keywords: ['master unit', 'ruang', 'area gabungan', 'qr'],
            },
            {
                label: 'Kategori',
                href: '/categories',
                permission: 'categories.view',
                icon: <IconTag className="h-4 w-4" />,
                keywords: ['kategori tenant', 'produk'],
            },
        ],
    },
];

export const SETTINGS_SECTION = {
    key: 'pengaturan',
    label: 'Pengaturan',
    collapsible: true,
    items: SETTINGS_ITEMS.map((item) => ({
        label: item.label,
        href: item.href,
        permission: item.permission,
        icon: <SettingsIcon name={item.icon} />,
        keywords: [item.description, item.group, 'pengaturan', 'settings'],
    })),
};

export const QUICK_ACTIONS = [
    {
        id: 'create-loo',
        label: 'Buat LOO Baru',
        subtitle: 'Mulai proses penawaran tenant baru',
        href: '/loos/create',
        permission: 'loos.create',
        icon: <IconPlus className="h-4 w-4" />,
        keywords: ['tambah loo', 'penawaran', 'letter of offer'],
    },
    {
        id: 'create-permit',
        label: 'Ajukan Surat Izin',
        subtitle: 'Izin kerja, kegiatan, pameran, parkir, atau customer',
        href: '/permit-requests/create',
        permission: 'permits.create',
        icon: <IconPlus className="h-4 w-4" />,
        keywords: ['tambah izin', 'sik', 'permit'],
    },
    {
        id: 'create-sidak',
        label: 'Mulai Sesi Sidak',
        subtitle: 'Buat sesi inspeksi lapangan baru',
        href: '/inspection-sessions/create',
        permission: 'sidak.manage',
        icon: <IconClipboardCheck className="h-4 w-4" />,
        keywords: ['tambah sidak', 'inspeksi'],
    },
    {
        id: 'unit-groups',
        label: 'Area Gabungan Unit',
        subtitle: 'Kelola gabungan beberapa unit sewa',
        href: '/unit-groups',
        permission: 'units.view',
        icon: <IconDoor className="h-4 w-4" />,
        keywords: ['unit group', 'gabung unit'],
    },
    {
        id: 'scan-qr',
        label: 'Scan QR Unit / Surat Izin',
        subtitle: 'Buka pemindai kamera QR',
        action: 'scan',
        requiresScan: true,
        icon: <IconQr className="h-4 w-4" />,
        keywords: ['qr', 'barcode', 'kamera'],
    },
    {
        id: 'change-password',
        label: 'Ubah Kata Sandi',
        subtitle: 'Perbarui kata sandi akun Anda',
        href: '/password/change',
        icon: <IconKey className="h-4 w-4" />,
        keywords: ['password', 'keamanan'],
    },
    {
        id: 'api-docs',
        label: 'Dokumentasi API',
        subtitle: 'Referensi endpoint REST /api/v1',
        href: '/api-docs',
        permission: 'users.manage',
        icon: <IconExternalLink className="h-4 w-4" />,
        keywords: ['swagger', 'endpoint', 'mobile'],
    },
];

/**
 * Normalisasi URL Inertia (hapus query string & trailing slash) sebelum mencocokkan menu aktif.
 */
export function matchNavItem(item, currentUrl) {
    const pathname = (currentUrl || '').split('?')[0].split('#')[0].replace(/\/+$/, '') || '/';

    if (item.excludePatterns?.some((re) => re.test(pathname))) {
        return false;
    }
    if (item.matchPatterns?.some((re) => re.test(pathname))) {
        return true;
    }

    const prefixes = item.matchPaths ?? [item.href];
    return prefixes.some((prefix) => pathname === prefix || pathname.startsWith(prefix + '/'));
}

/**
 * Konversi payload `navBadges` backend menjadi metadata visual badge per item menu.
 */
export function getItemBadge(item, navBadges) {
    if (!item.badgeKey || !navBadges) return null;

    switch (item.badgeKey) {
        case 'permits':
            return navBadges.permits > 0
                ? {
                    count: navBadges.permits,
                    tone: 'urgent',
                    title: `${navBadges.permits} surat izin menunggu tindakan`,
                }
                : null;
        case 'loos':
            return navBadges.loos > 0
                ? {
                    count: navBadges.loos,
                    tone: 'neutral',
                    title: `${navBadges.loos} LOO sedang berjalan`,
                }
                : null;
        case 'fitout':
            return navBadges.fitout > 0
                ? {
                    count: navBadges.fitout,
                    tone: 'neutral',
                    title: `${navBadges.fitout} checklist fit out aktif`,
                }
                : null;
        case 'psm':
            return navBadges.psm > 0
                ? {
                    count: navBadges.psm,
                    tone: 'neutral',
                    title: `${navBadges.psm} PSM dalam proses penyusunan / TTD`,
                }
                : null;
        case 'sidak':
            if (navBadges.sidak_active > 0) {
                return {
                    count: navBadges.sidak_active,
                    liveDot: true,
                    tone: 'live',
                    title: `${navBadges.sidak_active} sesi sidak sedang berlangsung`,
                };
            }
            if (navBadges.sidak_capa > 0) {
                return {
                    count: navBadges.sidak_capa,
                    tone: 'urgent',
                    title: `${navBadges.sidak_capa} temuan CAPA terbuka`,
                };
            }
            return null;
        default:
            return null;
    }
}

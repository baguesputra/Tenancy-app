export const ROLE_META = {
    super_admin: {
        label: 'Super Admin (IT)',
        code: 'super-admin',
        color: 'red',
        description: 'Akses penuh ke seluruh modul, pengaturan sistem, dan semua cabang.',
    },
    admin: {
        label: 'Admin Sistem',
        code: 'system-admin',
        color: 'red',
        description: 'Kelola seluruh operasional, master data, user, pengaturan, dan semua cabang.',
    },
    manager: {
        label: 'Manager (Cabang / Divisi)',
        code: 'manager',
        color: 'blue',
        description: 'Approval tingkat Manager (Cabang, Tenancy, Marketing) dan pantau lintas cabang.',
    },
    gm_approval: {
        label: 'Deputy GM / General Manager',
        code: 'gm-approval',
        color: 'blue',
        description: 'Pengesahan akhir checklist fit out dan pemantauan progres LOO.',
    },
    tenancy_staff: {
        label: 'Tenancy (Operasional & Izin)',
        code: 'tenancy-staff',
        color: 'green',
        description: 'Operasional harian Tenancy: kelola Tenant, Unit, Kontrak, Sidak, Surat Izin, Dokumen, dan LOO.',
    },
    tenant_mgmt: {
        label: 'Tenancy (Khusus LOO & Fit Out)',
        code: 'tenant-mgmt',
        color: 'green',
        description: 'Khusus alur LOO: isi Manajemen Tenant, Berita Acara Ukur Ulang, Checklist Fit Out, dan Dokumen.',
    },
    marketing: {
        label: 'Marketing (LOO & Izin Pameran)',
        code: 'marketing',
        color: 'green',
        description: 'Buat & kelola LOO baru serta ajukan/approve Surat Izin Pameran (Open Counter).',
    },
    finance_staff: {
        label: 'Keuangan (Izin & LOO)',
        code: 'finance-staff',
        color: 'green',
        description: 'Verifikasi/approve Surat Izin (termasuk Pameran) serta isi Biaya & Termin LOO.',
    },
    accounting: {
        label: 'Accounting (Khusus LOO)',
        code: 'accounting',
        color: 'green',
        description: 'Khusus alur LOO: buat LOO, isi section Biaya & Termin, serta checklist pembayaran Fit Out.',
    },
    legal: {
        label: 'Legal (Khusus LOO)',
        code: 'legal',
        color: 'green',
        description: 'Khusus alur LOO: isi dokumen badan hukum, legalitas, dan checklist PSM.',
    },
    engineering_staff: {
        label: 'Engineering (Fit Out & Izin)',
        code: 'engineering-staff',
        color: 'green',
        description: 'Pemeriksaan teknis Checklist Fit Out LOO dan pantau Surat Izin.',
    },
    bs_staff: {
        label: 'Building Service/BS (Approval Izin)',
        code: 'bs-staff',
        color: 'green',
        description: 'Verifikasi dan persetujuan Surat Izin kerja, kegiatan, dan keluar-masuk barang.',
    },
    security_staff: {
        label: 'Security (Gate & Sidak)',
        code: 'security-staff',
        color: 'green',
        description: 'Approve & pemeriksaan pos Surat Izin di lapangan serta pengisian checklist Sidak.',
    },
    staff: {
        label: 'Staff Umum (Belum Ada Akses)',
        code: 'staff',
        color: 'gray',
        description: 'Role awal karyawan baru (SSO/Gate) sebelum ditetapkan ke role divisi.',
    },
};

export const getRoleLabel = (name) => {
    if (!name) return '—';
    return ROLE_META[name]?.label ?? humanizeRoleKey(name);
};

/**
 * Kunci role → label manusia: `bs_staff` → "BS Staff".
 * Dipakai hanya untuk kunci yang belum terdaftar di ROLE_META.
 */
const ROLE_ABBREVIATIONS = new Set(['BS', 'GM', 'IT', 'LOO', 'HR', 'SSO', 'QR', 'HCIS']);

const humanizeRoleKey = (name) =>
    name
        .split('_')
        .filter(Boolean)
        .map((word) => {
            const upper = word.toUpperCase();
            if (ROLE_ABBREVIATIONS.has(upper)) return upper;
            if (/^[\d]+$/.test(word)) return word;
            if (/\d/.test(word)) return upper;
            return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
        })
        .join(' ') || name;

export const getRoleCode = (name) => {
    if (!name) return '';
    return ROLE_META[name]?.code ?? name;
};

export const getRoleDescription = (name) => {
    if (!name) return '';
    return ROLE_META[name]?.description ?? '';
};

export const getRoleColor = (name) => {
    if (!name) return 'gray';
    return ROLE_META[name]?.color ?? (name.endsWith('_staff') ? 'green' : 'gray');
};

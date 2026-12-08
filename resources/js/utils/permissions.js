/**
 * Label manusia untuk kunci permission (`loos.tenant_mgmt_edit` → "Isi Manajemen Tenant").
 * Kunci `name` di DB tetap snake_case — pemetaan ini hanya untuk tampilan,
 * semua gate/`hasRole`/payload tetap memakai kunci mentah.
 */
export const PERMISSION_LABELS = {
    'tenants.view': 'Lihat Tenant',
    'tenants.edit': 'Ubah Tenant',
    'tenants.delete': 'Hapus Tenant',
    'units.view': 'Lihat Unit',
    'units.create': 'Tambah Unit',
    'units.edit': 'Ubah Unit',
    'units.delete': 'Hapus Unit',
    'tenancies.view': 'Lihat Kontrak',
    'tenancies.edit': 'Ubah Kontrak',
    'tenancies.delete': 'Hapus Kontrak',
    'categories.view': 'Lihat Kategori',
    'categories.manage': 'Kelola Kategori',
    'sidak.view': 'Lihat Sidak',
    'sidak.manage': 'Kelola Sidak',
    'sidak.answer': 'Isi Jawaban Sidak',
    'permits.view': 'Lihat Surat Izin',
    'permits.create': 'Buat Surat Izin',
    'permits.revise': 'Revisi Surat Izin',
    'permits.approve': 'Approve Surat Izin',
    'permits.inspect': 'Inspeksi Surat Izin',
    'users.manage': 'Kelola User',
    'settings.gate': 'Pengaturan Gate',
    'settings.permit_scan': 'Pengaturan Scan Surat Izin',
    'settings.templates': 'Kelola Template Sidak',
    'settings.documents': 'Kelola Dokumen',
    'gate.sync': 'Sinkronisasi Gate',
    'loos.view': 'Lihat LOO',
    'loos.create': 'Buat LOO',
    'loos.edit': 'Ubah LOO',
    'loos.delete': 'Hapus LOO',
    'loos.legal_edit': 'Isi Legal',
    'loos.accounting_edit': 'Isi Accounting',
    'loos.tenant_mgmt_edit': 'Isi Manajemen Tenant',
    'loos.engineering_edit': 'Isi Engineering',
    'loos.fitout_approve': 'Approve Fit Out (Deputy GM)',
    'loos.transition': 'Ubah Status LOO',
    'psm.view': 'Lihat Daftar PSM & Adendum',
    'psm.view_documents': 'Preview & Unduh Dokumen PSM',
    'psm.manage': 'Kelola PSM & Adendum',
};

const WORD_ABBREVIATIONS = new Set(['BS', 'GM', 'IT', 'LOO', 'HR', 'SSO', 'QR', 'HCIS', 'BA', 'PSM']);

/**
 * Kunci permission tak dikenal → label manusia per segmen:
 * `sidak.role_9f3a` → "Sidak · Role 9f3a". Tidak ada lagi dash panjang.
 */
const humanizePermissionKey = (key) =>
    key
        .split('.')
        .map((segment) =>
            segment
                .split('_')
                .filter(Boolean)
                .map((word) => {
                    const upper = word.toUpperCase();
                    if (WORD_ABBREVIATIONS.has(upper)) return upper;
                    if (/^[\d]+$/.test(word)) return word;
                    if (/\d/.test(word)) return upper;
                    return word.charAt(0).toUpperCase() + word.slice(1).toLowerCase();
                })
                .join(' '),
        )
        .join(' · ') || key;

export const getPermissionLabel = (key) => {
    if (!key) return '—';
    return PERMISSION_LABELS[key] ?? humanizePermissionKey(key);
};

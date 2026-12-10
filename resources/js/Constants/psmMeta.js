export const PSM_STATUS_LABELS = {
    draft: 'Draft',
    review: 'Review Tenant',
    ready_to_sign: 'Siap TTD',
    signed: 'Ditandatangani',
    expired: 'Berakhir',
    terminated: 'Diakhiri',
    cancelled: 'Dibatalkan',
};

export const PSM_STATUS_COLORS = {
    draft: 'gray',
    review: 'yellow',
    ready_to_sign: 'blue',
    signed: 'green',
    expired: 'gray',
    terminated: 'red',
    cancelled: 'red',
};

export const ADDENDUM_STATUS_LABELS = {
    draft: 'Draft',
    review: 'Review',
    ready_to_sign: 'Siap TTD',
    signed: 'Ditandatangani',
    cancelled: 'Dibatalkan',
};

export const ADDENDUM_STATUS_COLORS = {
    draft: 'gray',
    review: 'yellow',
    ready_to_sign: 'blue',
    signed: 'green',
    cancelled: 'red',
};

export const CHANGE_TYPE_LABELS = {
    perpanjangan_sewa: 'Perpanjangan Sewa',
    perubahan_badan_hukum: 'Perubahan PT / Pemilik',
    pemberhentian_tenant: 'Pemberhentian Tenant',
    perubahan_pasal_lainnya: 'Lainnya',
};

export const LEGACY_CHANGE_TYPE_LABELS = {
    penyesuaian_luas: 'Penyesuaian Luas',
    perubahan_harga: 'Perubahan Harga / Biaya',
    perubahan_unit: 'Perubahan / Tambah / Kurang Unit',
    relaksasi_pembayaran: 'Relaksasi / Perubahan Termin',
};

export const CHANGE_TYPE_BADGE_CLASSES = {
    perpanjangan_sewa: 'border-[#1B365D]/20 bg-[#1B365D]/5 text-[#1B365D]',
    perubahan_badan_hukum: 'border-amber-200 bg-amber-50 text-amber-800',
    pemberhentian_tenant: 'border-rose-200 bg-rose-50 text-rose-800',
    perubahan_pasal_lainnya: 'border-[#E4E4E7] bg-white text-slate-700',
};

export const TERMINATION_REASON_LABELS = {
    kesepakatan_bersama: 'Kesepakatan Bersama',
    permintaan_tenant: 'Permintaan Tenant',
    wanprestasi: 'Wanprestasi / Pelanggaran Kontrak',
    habis_masa_sewa: 'Habis Masa Sewa / Tidak Diperpanjang',
    lainnya: 'Lainnya',
};

export const TRANSFER_TYPE_LABELS = {
    perubahan_pt: 'Perubahan Badan Hukum (PT/CV)',
    perubahan_pemilik: 'Perubahan Pemilik / Penandatangan',
    perubahan_pt_dan_pemilik: 'Perubahan PT & Pemilik',
    rebranding: 'Perubahan Brand / Nama Dagang',
};

export function toRoman(number) {
    const n = Number(number);
    if (!Number.isFinite(n) || n <= 0) return 'I';

    const map = [
        [100, 'C'],
        [90, 'XC'],
        [50, 'L'],
        [40, 'XL'],
        [10, 'X'],
        [9, 'IX'],
        [5, 'V'],
        [4, 'IV'],
        [1, 'I'],
    ];

    let val = Math.floor(n);
    let out = '';
    for (const [arabic, roman] of map) {
        while (val >= arabic) {
            out += roman;
            val -= arabic;
        }
    }
    return out;
}

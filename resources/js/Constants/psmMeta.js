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
    penyesuaian_luas: 'Penyesuaian Luas',
    perubahan_harga: 'Perubahan Harga / Biaya',
    perpanjangan_sewa: 'Perpanjangan Masa Sewa',
    perubahan_unit: 'Perubahan / Tambah / Kurang Unit',
    perubahan_badan_hukum: 'Perubahan Badan Hukum / Brand',
    relaksasi_pembayaran: 'Relaksasi / Perubahan Termin',
    perubahan_pasal_lainnya: 'Perubahan Pasal Lainnya',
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

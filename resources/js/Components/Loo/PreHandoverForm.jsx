import { useEffect, useState } from 'react';
import { usePage } from '@inertiajs/react';
import FormField from '@/Components/Form/FormField';
import TextInput from '@/Components/Form/TextInput';
import DateInput from '@/Components/Form/DateInput';
import Button from '@/Components/Form/Button';
import { IconDownload } from '@/Components/Icons';
import RoomPhotoUploader from '@/Components/Loo/RoomPhotoUploader';

const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTHS_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

function formatFullDateID(iso) {
    if (!iso) return '';
    const d = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return '';
    const dd = String(d.getDate()).padStart(2, '0');
    return `${DAYS_ID[d.getDay()]}, ${dd} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;
}

function formatDateID(iso) {
    if (!iso) return '';
    const d = new Date(`${String(iso).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(d.getTime())) return '';
    const dd = String(d.getDate()).padStart(2, '0');
    return `${dd} ${MONTHS_ID[d.getMonth()]} ${d.getFullYear()}`;
}

function buildInitialState(defaults = {}, saved = null) {
    const out = { ...defaults };
    if (saved && typeof saved === 'object') {
        Object.entries(saved).forEach(([k, v]) => {
            if (k === 'room_photos') return;
            if (v !== null && v !== undefined && v !== '') {
                out[k] = v;
            }
        });
    }
    return out;
}

export default function PreHandoverForm({
    looId,
    section = null,
    defaults = {},
    priceAdjustment = null,
    submitting = false,
    readOnly = false,
    onSubmit,
}) {
    const { errors = {} } = usePage().props;
    const [form, setForm] = useState(() => buildInitialState(defaults, section?.data));
    const [existingPhotos, setExistingPhotos] = useState(() =>
        Array.isArray(section?.data?.room_photos) ? section.data.room_photos : []
    );
    const [newPhotos, setNewPhotos] = useState([]);
    const [isDirty, setIsDirty] = useState(false);

    useEffect(() => {
        setForm(buildInitialState(defaults, section?.data));
        setExistingPhotos(Array.isArray(section?.data?.room_photos) ? section.data.room_photos : []);
        setNewPhotos([]);
        setIsDirty(false);
    }, [section?.id, section?.filled_at]);

    const setField = (key, value) => {
        setIsDirty(true);
        setForm((prev) => ({ ...prev, [key]: value }));
    };

    const baselineArea = priceAdjustment?.current_accounting_area ?? priceAdjustment?.initial_area;
    const rawMeasured = form.measured_area_sqm;
    const measuredNum = rawMeasured !== '' && rawMeasured !== null && rawMeasured !== undefined
        ? Number(rawMeasured)
        : null;
    const hasMeasured = measuredNum !== null && !Number.isNaN(measuredNum);
    const isConfirmedForCurrent = Boolean(priceAdjustment?.confirmed)
        && hasMeasured
        && priceAdjustment?.confirmed_area != null
        && Math.abs(measuredNum - Number(priceAdjustment.confirmed_area)) < 0.005;
    const hasBaseline = baselineArea !== null && baselineArea !== undefined && !Number.isNaN(Number(baselineArea));
    const areaDiff = hasMeasured && hasBaseline ? Math.round((measuredNum - Number(baselineArea)) * 100) / 100 : null;
    const areaChanged = !isConfirmedForCurrent && hasMeasured && (!hasBaseline || Math.abs(areaDiff ?? 0) >= 0.005);

    const buildPayload = () => ({
        data: {
            ...form,
            room_photos_existing: existingPhotos,
        },
        files: newPhotos.length > 0 ? { room_photos: newPhotos } : {},
    });

    const inputProps = (name, placeholder = '') => ({
        value: form[name] ?? '',
        onChange: (e) => setField(name, e.target.value),
        error: errors[name],
        placeholder,
        disabled: readOnly,
    });

    const errorList = Object.values(errors).filter(Boolean);

    return (
        <div className="space-y-6">
            {errorList.length > 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700" role="alert">
                    <p className="font-semibold mb-1">Periksa kembali isian berikut:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                        {errorList.map((msg, i) => <li key={i}>{msg}</li>)}
                    </ul>
                </div>
            )}

            {/* Dokumen Word (.docx) hanya tampil setelah form Pengukuran Ulang disubmit */}
            {Boolean(section?.is_submitted) && (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                        <p className="text-xs font-semibold text-slate-800 uppercase tracking-wide">Dokumen Siap Diunduh (Word .docx)</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                            {isDirty && !readOnly
                                ? 'Ada perubahan yang belum disimpan — klik Simpan Draft atau Submit agar file Word memuat data terbaru.'
                                : 'Pengukuran ulang sudah selesai. Silakan unduh 2 dokumen Word sesuai format resmi.'}
                        </p>
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                        <a
                            href={`/loos/${looId}/fitout/export/pengukuran-ruang`}
                            className="inline-flex items-center gap-1.5 px-3 min-h-9 rounded-lg border border-slate-300 bg-white text-xs font-medium text-[#0F1E36] hover:bg-slate-100 transition-colors"
                        >
                            <IconDownload className="w-3.5 h-3.5" aria-hidden="true" />
                            Berita Acara Pengukuran Ruang (.docx)
                        </a>
                        <a
                            href={`/loos/${looId}/fitout/export/serah-terima-ruang`}
                            className="inline-flex items-center gap-1.5 px-3 min-h-9 rounded-lg border border-[#0F1E36] bg-[#0F1E36] text-xs font-medium text-white hover:bg-[#1a2f52] transition-colors"
                        >
                            <IconDownload className="w-3.5 h-3.5" aria-hidden="true" />
                            Berita Acara Serah Terima Ruang (.docx)
                        </a>
                    </div>
                </div>
            )}

            {/* Bagian 1: Data Pengukuran Ulang & Para Pihak */}
            <fieldset disabled={readOnly} className="rounded-lg border border-slate-200 p-4 sm:p-5 space-y-5">
                <legend className="px-2 text-xs font-semibold uppercase tracking-wide text-[#0F1E36]">
                    1. Data Pengukuran Ulang &amp; Para Pihak
                </legend>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <FormField label="No. Pengukuran Ruang" required error={errors.ba_measurement_number} compact>
                        <TextInput {...inputProps('ba_measurement_number', 'mis. 030 / TC / X / 26')} />
                    </FormField>
                    <FormField
                        label="Tanggal Pengukuran Ulang"
                        required
                        error={errors.measurement_date}
                        hint={form.measurement_date ? `Tercetak di Word: ${formatFullDateID(form.measurement_date)}` : undefined}
                        compact
                    >
                        <DateInput
                            value={form.measurement_date ?? ''}
                            onChange={(e) => setField('measurement_date', e.target.value)}
                            error={errors.measurement_date}
                            disabled={readOnly}
                        />
                    </FormField>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 pt-2 border-t border-slate-100">
                    {/* Pihak Pertama */}
                    <div className="space-y-3">
                        <p className="text-xs font-semibold text-slate-700 uppercase tracking-wide">Pihak Pertama (Pengelola)</p>
                        <FormField label="Nama" required error={errors.first_party_name} compact>
                            <TextInput {...inputProps('first_party_name', 'Nama pejabat pengelola')} />
                        </FormField>
                        <FormField label="Jabatan / Pekerjaan" required error={errors.first_party_position} compact>
                            <TextInput {...inputProps('first_party_position', 'mis. Deputy General Manager')} />
                        </FormField>
                        <FormField label="Alamat" required error={errors.first_party_address} compact>
                            <TextInput {...inputProps('first_party_address', 'Alamat mall / kantor pengelola')} />
                        </FormField>
                        <FormField label="Telp & Fax" required error={errors.first_party_phone} compact>
                            <TextInput {...inputProps('first_party_phone', 'mis. 0511-3278888 / 0511-3272345')} />
                        </FormField>
                    </div>

                    {/* Pihak Kedua */}
                    <div className="space-y-3">
                        <p className="text-xs font-semibold text-slate-700 uppercase tracking-wide">Pihak Kedua (Tenant)</p>
                        <FormField label="Nama Penanggung Jawab" required error={errors.second_party_name} compact>
                            <TextInput {...inputProps('second_party_name', 'Nama PIC tenant')} />
                        </FormField>
                        <FormField label="Nama Toko / Tenant" required error={errors.second_party_store_name} compact>
                            <TextInput {...inputProps('second_party_store_name', 'mis. Russ & Co')} />
                        </FormField>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <FormField label="Jabatan / Pekerjaan" required error={errors.second_party_position} compact>
                                <TextInput {...inputProps('second_party_position', 'mis. Penanggung Jawab')} />
                            </FormField>
                            <FormField label="Telp & Fax" required error={errors.second_party_phone} compact>
                                <TextInput {...inputProps('second_party_phone', 'mis. +62 812-...')} />
                            </FormField>
                        </div>
                        <FormField label="Lokasi Unit / Toko" required error={errors.unit_location} compact>
                            <TextInput {...inputProps('unit_location', 'mis. Lantai 3 Blok B No. 011')} />
                        </FormField>
                        <FormField label="Luas Area Hasil Pengukuran (m²)" required error={errors.measured_area_sqm} compact>
                            <TextInput
                                type="number"
                                step="0.01"
                                {...inputProps('measured_area_sqm', 'mis. 71')}
                            />
                        </FormField>

                        {/* Indikator Perbandingan Luas (tanpa angka rupiah) */}
                        {hasMeasured && (
                            <div
                                className={`rounded-lg border px-3 py-2.5 text-xs ${
                                    areaChanged
                                        ? 'border-amber-200 bg-amber-50 text-amber-900'
                                        : 'border-emerald-200 bg-emerald-50 text-emerald-900'
                                }`}
                            >
                                {isConfirmedForCurrent ? (
                                    <p>
                                        <span className="font-semibold">Sudah disesuaikan &amp; dikonfirmasi Accounting ({measuredNum} m²).</span>
                                        {priceAdjustment.confirmed_by ? ` Oleh ${priceAdjustment.confirmed_by}.` : ''} Tahap Sebelum Fitout sudah terbuka.
                                    </p>
                                ) : hasBaseline ? (
                                    areaChanged ? (
                                        <p>
                                            <span className="font-semibold">Perubahan luas terdeteksi:</span>{' '}
                                            Luas awal LOO <span className="font-semibold tabular-nums">{baselineArea} m²</span> → hasil ukur ulang{' '}
                                            <span className="font-semibold tabular-nums">{measuredNum} m²</span> (selisih{' '}
                                            <span className="font-semibold tabular-nums">{areaDiff > 0 ? `+${areaDiff}` : areaDiff} m²</span>).
                                            Setelah disubmit, LOO akan masuk status <span className="font-semibold">Penyesuaian Harga</span> oleh Accounting sebelum dapat lanjut ke Sebelum Fitout.
                                        </p>
                                    ) : (
                                        <p>
                                            <span className="font-semibold">Sesuai luas awal LOO ({baselineArea} m²).</span>{' '}
                                            Setelah disubmit, LOO langsung berlanjut ke tahap Sebelum Fitout.
                                        </p>
                                    )
                                ) : (
                                    <p>
                                        <span className="font-semibold">Luas awal di Accounting belum terisi.</span>{' '}
                                        Setelah disubmit, LOO akan masuk status <span className="font-semibold">Penyesuaian Harga</span> agar Accounting menetapkan luas &amp; harga final sebelum lanjut ke Sebelum Fitout.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </fieldset>

            {/* Bagian 2: Kondisi Ruang, Fisik & Utilitas */}
            <fieldset disabled={readOnly} className="rounded-lg border border-slate-200 p-4 sm:p-5 space-y-5">
                <legend className="px-2 text-xs font-semibold uppercase tracking-wide text-[#0F1E36]">
                    2. Kondisi Ruang, Fisik &amp; Utilitas
                </legend>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <FormField label="No. Serah Terima Ruang" required error={errors.ba_handover_number} compact>
                        <TextInput {...inputProps('ba_handover_number', 'mis. 029 / TC / X / 26')} />
                    </FormField>
                    <FormField label="Kota Penandatanganan" required error={errors.handover_city} compact>
                        <TextInput {...inputProps('handover_city', 'mis. Banjarmasin')} />
                    </FormField>
                    <FormField
                        label="Tanggal Serah Terima Ruang"
                        required
                        error={errors.handover_signed_date}
                        hint={form.handover_signed_date ? `Tercetak di Word: ${form.handover_city || 'Kota'}, ${formatDateID(form.handover_signed_date)}` : undefined}
                        compact
                    >
                        <DateInput
                            value={form.handover_signed_date ?? ''}
                            onChange={(e) => setField('handover_signed_date', e.target.value)}
                            error={errors.handover_signed_date}
                            disabled={readOnly}
                        />
                    </FormField>
                </div>

                {/* 1. Lokasi Unit */}
                <div className="pt-2 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-700 mb-3">1. Lokasi Unit</p>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <FormField label="Lantai" required error={errors.unit_floor} compact>
                            <TextInput {...inputProps('unit_floor', 'mis. 3 (Tiga)')} />
                        </FormField>
                        <FormField label="Blok" error={errors.unit_block} compact>
                            <TextInput {...inputProps('unit_block', 'mis. B')} />
                        </FormField>
                        <FormField label="Nomor" required error={errors.unit_number} compact>
                            <TextInput {...inputProps('unit_number', 'mis. 011')} />
                        </FormField>
                    </div>
                </div>

                {/* 2-5 & 8-9. Kondisi Fisik */}
                <div className="pt-2 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-700 mb-3">2–5 &amp; 8–9. Kondisi Fisik Ruang &amp; Kunci</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                        <FormField label="2. Kondisi Plafond" error={errors.condition_ceiling} compact>
                            <TextInput {...inputProps('condition_ceiling', 'mis. Bare')} />
                        </FormField>
                        <FormField label="3. Kondisi Lantai" error={errors.condition_floor} compact>
                            <TextInput {...inputProps('condition_floor', 'mis. Bare')} />
                        </FormField>
                        <FormField label="4. Kondisi Dinding" error={errors.condition_wall} compact>
                            <TextInput {...inputProps('condition_wall', 'mis. Partisi Gypsum')} />
                        </FormField>
                        <FormField label="5. Kondisi Pintu" error={errors.condition_door} compact>
                            <TextInput {...inputProps('condition_door', '-')} />
                        </FormField>
                        <FormField label="8. Kondisi Shopfront" error={errors.condition_shopfront} compact>
                            <TextInput {...inputProps('condition_shopfront', '-')} />
                        </FormField>
                        <FormField label="9. Kunci" error={errors.keys_condition} compact>
                            <TextInput {...inputProps('keys_condition', '-')} />
                        </FormField>
                    </div>
                </div>

                {/* 6. Kondisi Listrik */}
                <div className="pt-2 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-700 mb-3">6. Kondisi Listrik</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <FormField label="Meter Listrik" error={errors.electric_meter} compact>
                            <TextInput {...inputProps('electric_meter', '-')} />
                        </FormField>
                        <FormField label="Angka Kwh Meter" error={errors.electric_kwh} compact>
                            <TextInput {...inputProps('electric_kwh', 'mis. - Kwh')} />
                        </FormField>
                        <FormField label="Sakelar" error={errors.electric_switch} compact>
                            <TextInput {...inputProps('electric_switch', '-')} />
                        </FormField>
                        <FormField label="MCB" error={errors.electric_mcb} compact>
                            <TextInput {...inputProps('electric_mcb', '-')} />
                        </FormField>
                    </div>
                </div>

                {/* 7. Kondisi Mekanikal & 10. Dokumentasi */}
                <div className="pt-2 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-700 mb-3">7. Kondisi Mekanikal &amp; 10. Dokumentasi</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                        <FormField label="Ducting" error={errors.mech_ducting} compact>
                            <TextInput {...inputProps('mech_ducting', 'mis. 1 Main Line')} />
                        </FormField>
                        <FormField label="Sprinkler" error={errors.mech_sprinkler} compact>
                            <TextInput {...inputProps('mech_sprinkler', 'mis. 4 Titik')} />
                        </FormField>
                        <FormField label="Smoke Detector" error={errors.mech_smoke_detector} compact>
                            <TextInput {...inputProps('mech_smoke_detector', 'mis. 2 Titik')} />
                        </FormField>
                        <FormField label="10. Keterangan Dokumentasi" error={errors.documentation_note} compact>
                            <TextInput {...inputProps('documentation_note', 'Otomatis Terlampir jika ada foto')} />
                        </FormField>
                    </div>
                </div>
            </fieldset>

            {/* Bagian 3: Upload / Ambil Foto Dokumentasi Ruang */}
            <div className="rounded-lg border border-slate-200 p-4 sm:p-5 space-y-3">
                <div>
                    <p className="text-xs font-semibold uppercase tracking-wide text-[#0F1E36]">
                        3. Foto Dokumentasi Ruang
                    </p>
                    <p className="text-xs text-slate-500 mt-0.5">
                        Unggah dari galeri/komputer atau ambil langsung lewat kamera.
                    </p>
                </div>
                <RoomPhotoUploader
                    looId={looId}
                    existingPaths={existingPhotos}
                    newFiles={newPhotos}
                    onChangeExisting={(next) => { setIsDirty(true); setExistingPhotos(next); }}
                    onChangeNewFiles={(next) => { setIsDirty(true); setNewPhotos(next); }}
                    readOnly={readOnly}
                />
            </div>

            {!readOnly && (
                <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200">
                    <Button type="button" onClick={() => onSubmit(buildPayload(), false)} loading={submitting}>
                        Simpan Draft
                    </Button>
                    <Button type="button" variant="success" onClick={() => onSubmit(buildPayload(), true)} loading={submitting}>
                        Submit Pengukuran Ulang
                    </Button>
                </div>
            )}
        </div>
    );
}

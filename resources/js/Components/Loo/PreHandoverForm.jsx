import { useEffect, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import Badge from '@/Components/Badge';
import FormField from '@/Components/Form/FormField';
import TextInput from '@/Components/Form/TextInput';
import DateInput from '@/Components/Form/DateInput';
import Button from '@/Components/Form/Button';
import { IconDownload, IconFileText, IconLock, IconRefresh } from '@/Components/Icons';
import FilePreviewModal from '@/Components/Loo/FilePreviewModal';
import RoomPhotoUploader from '@/Components/Loo/RoomPhotoUploader';

const DAYS_ID = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const MONTHS_ID = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

const BARE_CONDITION_DEFAULTS = {
    condition_ceiling: 'Bare',
    condition_floor: 'Bare',
    condition_wall: '-',
    condition_door: '-',
    condition_shopfront: '-',
    keys_condition: '-',
    electric_meter: '-',
    electric_kwh: '-',
    electric_switch: '-',
    electric_mcb: '-',
    mech_ducting: '-',
    mech_sprinkler: '-',
    mech_smoke_detector: '-',
};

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
    context = null,
    priceAdjustment = null,
    submitting = false,
    readOnly = false,
    onSubmit,
    onOpenDivisionTab = null,
    canOpenAccounting = false,
}) {
    const { errors = {} } = usePage().props;
    const [form, setForm] = useState(() => buildInitialState(defaults, section?.data));
    const [existingPhotos, setExistingPhotos] = useState(() =>
        Array.isArray(section?.data?.room_photos) ? section.data.room_photos : []
    );
    const [newPhotos, setNewPhotos] = useState([]);
    const [isDirty, setIsDirty] = useState(false);
    const [pdfPreview, setPdfPreview] = useState(null);

    const isSubmitted = Boolean(section?.is_submitted);
    const isLocked = readOnly || isSubmitted;

    const defaultsKey = JSON.stringify(defaults ?? {});

    useEffect(() => {
        setForm(buildInitialState(defaults, section?.data));
        setExistingPhotos(Array.isArray(section?.data?.room_photos) ? section.data.room_photos : []);
        setNewPhotos([]);
        setIsDirty(false);
    }, [section?.id, section?.filled_at]);

    useEffect(() => {
        if (!section && !isDirty) {
            setForm(buildInitialState(defaults, null));
        }
    }, [defaultsKey]);

    const setField = (key, value) => {
        setIsDirty(true);
        setForm((prev) => ({ ...prev, [key]: value }));
    };

    const legalDiv = context?.legal_division ?? null;
    const tenantDiv = context?.tenant_division ?? null;
    const acctDiv = context?.accounting_division ?? null;
    const baPatternPreview = context?.ba_number_preview ?? '… / TC / …';

    const baselineArea = (priceAdjustment?.required || priceAdjustment?.confirmed)
        ? priceAdjustment?.initial_area
        : (acctDiv?.area_sqm_loo ?? priceAdjustment?.current_accounting_area ?? priceAdjustment?.initial_area);
    const rawMeasured = form.measured_area_sqm;
    const measuredNum = rawMeasured !== '' && rawMeasured !== null && rawMeasured !== undefined
        ? Number(rawMeasured)
        : null;
    const hasMeasured = measuredNum !== null && !Number.isNaN(measuredNum);
    const isConfirmedForCurrent = Boolean(priceAdjustment?.confirmed)
        && hasMeasured
        && priceAdjustment?.confirmed_area != null
        && Math.abs(measuredNum - Number(priceAdjustment.confirmed_area)) < 0.005;
    const hasBaseline = baselineArea !== null && baselineArea !== undefined && baselineArea !== '' && !Number.isNaN(Number(baselineArea));
    const baselineNum = hasBaseline ? Number(baselineArea) : null;
    const areaDiff = hasMeasured && hasBaseline ? Math.round((measuredNum - baselineNum) * 100) / 100 : null;
    const areaDiffPct = hasMeasured && hasBaseline && baselineNum > 0
        ? Math.round(((measuredNum - baselineNum) / baselineNum) * 10000) / 100
        : null;
    const areaChanged = !isConfirmedForCurrent && hasMeasured && (!hasBaseline || Math.abs(areaDiff ?? 0) >= 0.005);

    const unitMismatch = Boolean(tenantDiv?.has_units) && (
        (tenantDiv.formatted_location && String(form.unit_location ?? '').trim() !== String(tenantDiv.formatted_location).trim())
        || (tenantDiv.unit_floor && String(form.unit_floor ?? '').trim() !== String(tenantDiv.unit_floor).trim())
        || (tenantDiv.unit_number && String(form.unit_number ?? '').trim() !== String(tenantDiv.unit_number).trim())
    );

    const picMismatch = Boolean(legalDiv?.resolved_pic_name || legalDiv?.resolved_pic_phone) && (
        (legalDiv.resolved_pic_name && String(form.second_party_name ?? '').trim() !== String(legalDiv.resolved_pic_name).trim())
        || (legalDiv.resolved_pic_phone && String(form.second_party_phone ?? '').trim() !== String(legalDiv.resolved_pic_phone).trim())
    );

    const hasMissingFirstParty = !form.first_party_name || !form.first_party_position || !form.first_party_address || !form.first_party_phone;

    const syncFromLooData = () => {
        setIsDirty(true);
        setForm((prev) => ({
            ...prev,
            ...(defaults.second_party_name ? { second_party_name: defaults.second_party_name } : {}),
            ...(defaults.second_party_store_name ? { second_party_store_name: defaults.second_party_store_name } : {}),
            ...(defaults.second_party_phone ? { second_party_phone: defaults.second_party_phone } : {}),
            ...(defaults.unit_location ? { unit_location: defaults.unit_location } : {}),
            ...(defaults.unit_floor ? { unit_floor: defaults.unit_floor } : {}),
            ...(defaults.unit_block ? { unit_block: defaults.unit_block } : {}),
            ...(defaults.unit_number ? { unit_number: defaults.unit_number } : {}),
            ...((prev.measured_area_sqm === '' || prev.measured_area_sqm === null || prev.measured_area_sqm === undefined) && defaults.measured_area_sqm
                ? { measured_area_sqm: defaults.measured_area_sqm }
                : {}),
        }));
    };

    const syncUnitFromTenant = () => {
        if (!tenantDiv) return;
        setIsDirty(true);
        setForm((prev) => ({
            ...prev,
            unit_location: tenantDiv.formatted_location || prev.unit_location || '',
            unit_floor: tenantDiv.unit_floor || prev.unit_floor || '',
            unit_block: tenantDiv.unit_block || prev.unit_block || '',
            unit_number: tenantDiv.unit_number || prev.unit_number || '',
        }));
    };

    const syncPicFromLegal = () => {
        if (!legalDiv) return;
        setIsDirty(true);
        setForm((prev) => ({
            ...prev,
            second_party_name: legalDiv.resolved_pic_name || prev.second_party_name || '',
            second_party_phone: legalDiv.resolved_pic_phone || prev.second_party_phone || '',
        }));
    };

    const fillBareConditionDefaults = () => {
        setIsDirty(true);
        setForm((prev) => {
            const next = { ...prev };
            Object.entries(BARE_CONDITION_DEFAULTS).forEach(([k, val]) => {
                if (next[k] === undefined || next[k] === null || String(next[k]).trim() === '') {
                    next[k] = val;
                }
            });
            return next;
        });
    };

    const renderDivisionAction = (tabKey, label) => {
        if (onOpenDivisionTab) {
            return (
                <button
                    type="button"
                    onClick={() => onOpenDivisionTab(tabKey)}
                    className="inline-flex items-center font-semibold text-[#0F1E36] underline underline-offset-2 hover:text-[#1a2f52]"
                >
                    {label}
                </button>
            );
        }
        return (
            <Link
                href={`/loos/${looId}?tab=${tabKey}`}
                className="inline-flex items-center font-semibold text-[#0F1E36] underline underline-offset-2 hover:text-[#1a2f52]"
            >
                {label}
            </Link>
        );
    };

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
        disabled: isLocked,
    });

    const errorList = Object.values(errors).filter(Boolean);
    const totalPhotoCount = existingPhotos.length + newPhotos.length;

    const measurementPdfUrl = `/loos/${looId}/fitout/export/pengukuran-ruang`;
    const handoverPdfUrl = `/loos/${looId}/fitout/export/serah-terima-ruang`;

    return (
        <div className="space-y-5">
            {errorList.length > 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700" role="alert">
                    <p className="font-semibold mb-1">Periksa kembali isian berikut:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                        {errorList.map((msg, i) => <li key={i}>{msg}</li>)}
                    </ul>
                </div>
            )}

            {/* Banner Final: terkunci setelah disubmit */}
            {isSubmitted && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-4 py-3 flex items-start gap-2.5 text-xs text-emerald-900" role="status">
                    <IconLock className="w-4 h-4 text-emerald-700 shrink-0 mt-0.5" aria-hidden="true" />
                    <div>
                        <p className="font-semibold">Form Pengukuran Ulang sudah disubmit dan dikunci final</p>
                        <p className="mt-0.5 text-emerald-800">
                            Data dan foto tidak dapat diubah lagi. Kedua Berita Acara resmi (PDF) dapat dipreview langsung atau diunduh di bawah ini.
                        </p>
                    </div>
                </div>
            )}

            {/* Header Dokumen: Nomor Berita Acara Otomatis + Preview & Unduhan PDF */}
            <div className="rounded-lg border border-[#D8E1EC] bg-white p-4 space-y-3">
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    <div className="rounded-lg border border-[#D8E1EC] bg-[#F7F9FC] px-3.5 py-3 flex flex-col justify-between gap-2.5">
                        <div>
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-[#1B365D]/80">
                                    BA Pengukuran Ruang
                                </span>
                                <Badge color={form.ba_measurement_number ? 'blue' : 'gray'} size="sm">
                                    {form.ba_measurement_number ? 'Terbit' : 'Otomatis'}
                                </Badge>
                            </div>
                            <p className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                                {form.ba_measurement_number || 'Terbit otomatis saat disimpan'}
                            </p>
                            {!form.ba_measurement_number && (
                                <p className="text-[11px] text-slate-500 font-mono mt-0.5">Format: {baPatternPreview}</p>
                            )}
                        </div>
                        {isSubmitted && (
                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E4EAF2]">
                                <button
                                    type="button"
                                    onClick={() => setPdfPreview({
                                        label: 'BA Pengukuran Ruang (PDF)',
                                        subtitle: `No. ${form.ba_measurement_number || '—'}`,
                                        url: measurementPdfUrl,
                                        downloadUrl: `${measurementPdfUrl}?download=1`,
                                    })}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B365D] bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#142A4A] transition-colors"
                                >
                                    <IconFileText className="w-3.5 h-3.5" aria-hidden="true" />
                                    Preview PDF
                                </button>
                                <a
                                    href={`${measurementPdfUrl}?download=1`}
                                    download
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E1EC] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#9FB3CC] hover:text-[#1B365D] transition-colors"
                                >
                                    <IconDownload className="w-3.5 h-3.5" aria-hidden="true" />
                                    Download
                                </a>
                            </div>
                        )}
                    </div>

                    <div className="rounded-lg border border-[#D8E1EC] bg-[#F7F9FC] px-3.5 py-3 flex flex-col justify-between gap-2.5">
                        <div>
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-[#1B365D]/80">
                                    BA Serah Terima Ruang
                                </span>
                                <Badge color={form.ba_handover_number ? 'blue' : 'gray'} size="sm">
                                    {form.ba_handover_number ? 'Terbit' : 'Otomatis'}
                                </Badge>
                            </div>
                            <p className="mt-1 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                                {form.ba_handover_number || 'Terbit otomatis saat disimpan'}
                            </p>
                            {!form.ba_handover_number && (
                                <p className="text-[11px] text-slate-500 font-mono mt-0.5">Format: {baPatternPreview}</p>
                            )}
                        </div>
                        {isSubmitted && (
                            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E4EAF2]">
                                <button
                                    type="button"
                                    onClick={() => setPdfPreview({
                                        label: 'BA Serah Terima Ruang (PDF)',
                                        subtitle: `No. ${form.ba_handover_number || '—'} · ${totalPhotoCount} foto dokumentasi`,
                                        url: handoverPdfUrl,
                                        downloadUrl: `${handoverPdfUrl}?download=1`,
                                    })}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B365D] bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#142A4A] transition-colors"
                                >
                                    <IconFileText className="w-3.5 h-3.5" aria-hidden="true" />
                                    Preview PDF
                                </button>
                                <a
                                    href={`${handoverPdfUrl}?download=1`}
                                    download
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E1EC] bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#9FB3CC] hover:text-[#1B365D] transition-colors"
                                >
                                    <IconDownload className="w-3.5 h-3.5" aria-hidden="true" />
                                    Download
                                </a>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Strip Referensi Lintas Divisi (Tenant, Legal, Accounting) */}
            {(tenantDiv || legalDiv || acctDiv) && (
                <div className="rounded-xl border border-[#E2E5EA] bg-slate-50/70 p-4 space-y-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                            <p className="text-xs font-semibold uppercase tracking-wide text-[#0F1E36]">
                                Referensi Sumber Data LOO
                            </p>
                            <p className="text-[11px] text-slate-500 mt-0.5">
                                Lokasi unit dari Divisi Tenant, PIC Penanggung Jawab dari Divisi Legal, dan luas awal dari Divisi Accounting.
                            </p>
                        </div>
                        {!isLocked && (tenantDiv?.has_units || legalDiv?.resolved_pic_name || hasBaseline) && (
                            <Button type="button" variant="secondary" size="sm" onClick={syncFromLooData}>
                                <IconRefresh className="w-3.5 h-3.5" aria-hidden="true" />
                                Tarik Ulang Data LOO
                            </Button>
                        )}
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                        {/* Divisi Tenant: Unit */}
                        <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                    Divisi Tenant · Unit
                                </span>
                                <Badge color={tenantDiv?.has_units ? 'green' : 'yellow'} size="sm">
                                    {tenantDiv?.has_units ? 'Siap' : 'Kosong'}
                                </Badge>
                            </div>
                            {tenantDiv?.has_units ? (
                                <div className="space-y-1.5 text-[11px]">
                                    <div className="flex flex-wrap gap-1">
                                        {tenantDiv.unit_group_name && (
                                            <span className="rounded bg-[#0F1E36]/10 px-1.5 py-0.5 font-semibold text-[#0F1E36]">
                                                {tenantDiv.unit_group_name}
                                            </span>
                                        )}
                                        {(tenantDiv.units ?? []).map((u) => (
                                            <span key={u.id} className="rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-slate-800">
                                                {u.unit_code}
                                            </span>
                                        ))}
                                    </div>
                                    <p className="text-slate-700 font-medium">{tenantDiv.formatted_location || '—'}</p>
                                    <p className="text-slate-500 truncate">Brand: {tenantDiv.brand_name || '—'}</p>
                                    {tenantDiv.master_total_size != null && (
                                        <p className="text-slate-500">
                                            Luas master: <span className="font-mono font-medium text-slate-700 tabular-nums">{tenantDiv.master_total_size} m²</span>
                                        </p>
                                    )}
                                    {unitMismatch && !isLocked && (
                                        <button
                                            type="button"
                                            onClick={syncUnitFromTenant}
                                            className="text-[11px] font-semibold text-amber-800 underline underline-offset-2 hover:text-amber-950"
                                        >
                                            Samakan lokasi dengan Divisi Tenant →
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="text-[11px] text-amber-900 space-y-1">
                                    <p>Unit belum dipilih di Divisi Tenant.</p>
                                    {renderDivisionAction('manajemen_tenant', 'Lengkapi di Tab Tenant →')}
                                </div>
                            )}
                        </div>

                        {/* Divisi Legal: PIC Penanggung Jawab */}
                        <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                    Divisi Legal · PIC
                                </span>
                                <Badge
                                    color={legalDiv?.pic_source === 'legal' ? 'green' : legalDiv?.pic_source ? 'blue' : 'yellow'}
                                    size="sm"
                                >
                                    {legalDiv?.pic_source === 'legal'
                                        ? 'Tab Legal'
                                        : legalDiv?.pic_source === 'tenant'
                                            ? 'Fallback Tenant'
                                            : legalDiv?.pic_source === 'master'
                                                ? 'Fallback Master'
                                                : 'Kosong'}
                                </Badge>
                            </div>
                            {legalDiv?.resolved_pic_name || legalDiv?.resolved_pic_phone ? (
                                <div className="space-y-1 text-[11px]">
                                    <p className="font-medium text-slate-800">{legalDiv.resolved_pic_name || '—'}</p>
                                    <p className="font-mono text-slate-600 tabular-nums">{legalDiv.resolved_pic_phone || '—'}</p>
                                    {legalDiv.pic_source !== 'legal' && (
                                        <div>{renderDivisionAction('legalitas', 'Lengkapi PIC di Tab Legal →')}</div>
                                    )}
                                    {picMismatch && !isLocked && (
                                        <button
                                            type="button"
                                            onClick={syncPicFromLegal}
                                            className="block text-[11px] font-semibold text-amber-800 underline underline-offset-2 hover:text-amber-950"
                                        >
                                            Samakan nama/telp dengan PIC Legal →
                                        </button>
                                    )}
                                </div>
                            ) : (
                                <div className="text-[11px] text-amber-900 space-y-1">
                                    <p>PIC Legal belum diisi.</p>
                                    {renderDivisionAction('legalitas', 'Lengkapi di Tab Legal →')}
                                </div>
                            )}
                        </div>

                        {/* Divisi Accounting: Luas Awal LOO */}
                        <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                    Divisi Accounting · Luas LOO
                                </span>
                                <Badge color={!hasBaseline ? 'yellow' : areaChanged ? 'amber' : 'green'} size="sm">
                                    {!hasBaseline ? 'Kosong' : areaChanged ? 'Selisih' : 'Sesuai'}
                                </Badge>
                            </div>
                            <p className="font-mono text-lg font-semibold text-slate-900 tabular-nums">
                                {hasBaseline ? `${baselineNum} m²` : '—'}
                            </p>
                            {!hasBaseline ? (
                                <div className="text-[11px] text-amber-900">
                                    <span>Luas awal LOO belum diisi. </span>
                                    {canOpenAccounting && renderDivisionAction('biaya_termin', 'Isi di Tab Accounting →')}
                                </div>
                            ) : (
                                <p className="text-[11px] text-slate-500">
                                    Patokan pembanding untuk penyesuaian biaya.
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* Bagian 1: Hasil Pengukuran Lapangan & Pembanding Luas */}
            <fieldset disabled={isLocked} className="rounded-lg border border-[#D8E1EC] bg-white p-4 sm:p-5 space-y-4">
                <legend className="px-2 text-xs font-semibold text-[#1B365D]">
                    1. Pengukuran Ulang &amp; Pembanding Luas
                </legend>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    <div className="lg:col-span-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
                        <FormField
                            label="Tanggal Pengukuran Ulang"
                            required
                            error={errors.measurement_date}
                            hint={form.measurement_date ? `Tercetak di BA PDF: ${formatFullDateID(form.measurement_date)}` : undefined}
                            compact
                        >
                            <DateInput
                                value={form.measurement_date ?? ''}
                                onChange={(e) => setField('measurement_date', e.target.value)}
                                error={errors.measurement_date}
                                disabled={isLocked}
                            />
                        </FormField>

                        <FormField label="Luas Area Hasil Pengukuran" required error={errors.measured_area_sqm} compact>
                            <div
                                className={`flex items-stretch overflow-hidden rounded-lg border bg-white transition-colors focus-within:ring-2 ${
                                    errors.measured_area_sqm
                                        ? 'border-red-300 focus-within:border-red-500 focus-within:ring-red-100'
                                        : 'border-slate-300 focus-within:border-[#1B365D] focus-within:ring-[#1B365D]/10'
                                } ${isLocked ? 'bg-slate-50 opacity-75' : ''}`}
                            >
                                <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={form.measured_area_sqm ?? ''}
                                    disabled={isLocked}
                                    placeholder="mis. 71"
                                    onChange={(e) => setField('measured_area_sqm', e.target.value)}
                                    className="w-full min-w-0 bg-transparent px-3.5 py-2.5 font-mono text-base font-semibold text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none"
                                />
                                <span className="inline-flex items-center border-l border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-600 select-none">
                                    m²
                                </span>
                            </div>
                        </FormField>
                    </div>

                    <div className="lg:col-span-7 space-y-3">
                        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-[#E2E5EA] bg-[#E2E5EA]">
                            <div className="bg-slate-50 px-3.5 py-3">
                                <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Luas Awal LOO</dt>
                                <dd className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                                    {hasBaseline ? `${baselineNum} m²` : '—'}
                                </dd>
                            </div>
                            <div className="bg-white px-3.5 py-3">
                                <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Hasil Ukur</dt>
                                <dd className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                                    {hasMeasured ? `${measuredNum} m²` : '—'}
                                </dd>
                            </div>
                            <div className="bg-white px-3.5 py-3">
                                <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Selisih</dt>
                                <dd
                                    className={`mt-1 font-mono text-base font-semibold tabular-nums ${
                                        areaDiff === null
                                            ? 'text-slate-400'
                                            : Math.abs(areaDiff) < 0.005
                                                ? 'text-emerald-700'
                                                : 'text-amber-700'
                                    }`}
                                >
                                    {areaDiff !== null ? `${areaDiff > 0 ? '+' : ''}${areaDiff} m²` : '—'}
                                    {areaDiffPct !== null && Math.abs(areaDiff ?? 0) >= 0.005 && (
                                        <span className="ml-1 text-[11px] font-normal">
                                            ({areaDiffPct > 0 ? '+' : ''}{areaDiffPct}%)
                                        </span>
                                    )}
                                </dd>
                            </div>
                        </dl>

                        {!isLocked && hasBaseline && (!hasMeasured || areaChanged) && (
                            <div>
                                <button
                                    type="button"
                                    onClick={() => setField('measured_area_sqm', String(baselineNum))}
                                    className="text-xs font-medium text-[#0F1E36] underline underline-offset-2 hover:text-[#1a2f52]"
                                >
                                    Samakan hasil ukur dengan Luas Awal LOO ({baselineNum} m²)
                                </button>
                            </div>
                        )}

                        {hasMeasured && (
                            <div
                                className={`rounded-lg border px-3.5 py-2.5 text-xs leading-relaxed ${
                                    isConfirmedForCurrent || !areaChanged
                                        ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                                        : 'border-amber-200 bg-amber-50 text-amber-900'
                                }`}
                            >
                                {isConfirmedForCurrent ? (
                                    <p>
                                        <span className="font-semibold">Sudah disesuaikan &amp; dikonfirmasi Accounting ({measuredNum} m²).</span>
                                        {priceAdjustment.confirmed_by ? ` Oleh ${priceAdjustment.confirmed_by}.` : ''} Checklist Fitout dan persetujuan akhir Deputy GM terbuka penuh.
                                    </p>
                                ) : areaChanged ? (
                                    <p>
                                        <span className="font-semibold">{hasBaseline ? 'Perubahan luas terdeteksi:' : 'Luas awal di Accounting belum terisi:'}</span>{' '}
                                        Setelah disubmit, notifikasi otomatis dikirim ke <span className="font-semibold">Divisi Accounting</span> untuk penyesuaian harga, sementara <span className="font-semibold">Checklist Fitout tetap terbuka</span> untuk diisi secara parsial (hanya pengesahan akhir Deputy GM yang menunggu konfirmasi Accounting).
                                    </p>
                                ) : (
                                    <p>
                                        <span className="font-semibold">Sesuai luas awal LOO ({baselineNum} m²).</span>{' '}
                                        Setelah disubmit, LOO langsung melanjutkan alur ke Sebelum Fitout.
                                    </p>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            </fieldset>

            {/* Bagian 2: Para Pihak & Lokasi Unit */}
            <fieldset disabled={isLocked} className="rounded-lg border border-[#D8E1EC] bg-white p-4 sm:p-5 space-y-5">
                <legend className="px-2 text-xs font-semibold text-[#1B365D]">
                    2. Para Pihak &amp; Lokasi Unit
                </legend>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                    {/* Pihak Kedua (Tenant) */}
                    <div className="space-y-3">
                        <p className="text-xs font-semibold text-slate-700 uppercase tracking-wide">Pihak Kedua (Tenant / PIC Legal)</p>
                        <FormField label="Nama Penanggung Jawab" required error={errors.second_party_name} compact>
                            <TextInput {...inputProps('second_party_name', 'Nama PIC dari Tab Legal')} />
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
                    </div>

                    {/* Lokasi Unit */}
                    <div className="space-y-3">
                        <p className="text-xs font-semibold text-slate-700 uppercase tracking-wide">Detail Lokasi Unit</p>
                        <FormField label="Lokasi Unit / Toko (Judul & Surat)" required error={errors.unit_location} compact>
                            <TextInput {...inputProps('unit_location', 'mis. Lantai 3 Blok B No. 011')} />
                        </FormField>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <FormField label="Lantai" required error={errors.unit_floor} compact>
                                <TextInput {...inputProps('unit_floor', 'mis. 3')} />
                            </FormField>
                            <FormField label="Blok" error={errors.unit_block} compact>
                                <TextInput {...inputProps('unit_block', 'mis. B')} />
                            </FormField>
                            <FormField label="Nomor Unit" required error={errors.unit_number} compact>
                                <TextInput {...inputProps('unit_number', 'mis. 011')} />
                            </FormField>
                        </div>
                    </div>
                </div>

                {/* Pihak Pertama (Pengelola): Ringkas by default, buka jika perlu diubah atau belum lengkap */}
                <details
                    open={hasMissingFirstParty}
                    className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5"
                >
                    <summary className="cursor-pointer list-none flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-slate-700">
                        <span>
                            <span className="font-semibold text-[#0F1E36]">Pihak Pertama (Pengelola):</span>{' '}
                            {form.first_party_name ? `${form.first_party_name} · ${form.first_party_position}` : 'Belum lengkap — klik untuk mengisi'}
                        </span>
                        <span className="text-[11px] font-semibold text-[#0F1E36] underline underline-offset-2">
                            Ubah Data Pengelola
                        </span>
                    </summary>
                    <div className="mt-3 pt-3 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <FormField label="Nama Pihak Pertama" required error={errors.first_party_name} compact>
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
                </details>
            </fieldset>

            {/* Bagian 3: Berita Acara Serah Terima & Kondisi Ruang */}
            <fieldset disabled={isLocked} className="rounded-lg border border-[#D8E1EC] bg-white p-4 sm:p-5 space-y-5">
                <legend className="px-2 text-xs font-semibold text-[#1B365D]">
                    3. Serah Terima &amp; Kondisi Ruang (Fisik, Listrik, Mekanikal)
                </legend>

                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 flex-1">
                        <FormField label="Kota Penandatanganan" required error={errors.handover_city} compact>
                            <TextInput {...inputProps('handover_city', 'mis. Banjarmasin')} />
                        </FormField>
                        <FormField
                            label="Tanggal Serah Terima Ruang"
                            required
                            error={errors.handover_signed_date}
                            hint={form.handover_signed_date ? `Tercetak di BA PDF: ${form.handover_city || 'Kota'}, ${formatDateID(form.handover_signed_date)}` : undefined}
                            compact
                        >
                            <DateInput
                                value={form.handover_signed_date ?? ''}
                                onChange={(e) => setField('handover_signed_date', e.target.value)}
                                error={errors.handover_signed_date}
                                disabled={isLocked}
                            />
                        </FormField>
                    </div>
                    {!isLocked && (
                        <Button type="button" variant="secondary" size="sm" onClick={fillBareConditionDefaults} className="shrink-0">
                            Isi Standar Bare (-)
                        </Button>
                    )}
                </div>

                {/* Kondisi Fisik & Kunci */}
                <div className="pt-3 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-700 mb-3">Kondisi Fisik Ruang &amp; Kunci (Poin 2–5 &amp; 8–9)</p>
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

                {/* Kondisi Listrik */}
                <div className="pt-3 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-700 mb-3">Kondisi Listrik (Poin 6)</p>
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

                {/* Kondisi Mekanikal & Dokumentasi */}
                <div className="pt-3 border-t border-slate-100">
                    <p className="text-xs font-semibold text-slate-700 mb-3">Kondisi Mekanikal &amp; Dokumentasi (Poin 7 &amp; 10)</p>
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

            {/* Bagian 4: Upload / Ambil Foto Dokumentasi Ruang */}
            <div className="rounded-lg border border-[#D8E1EC] bg-white p-4 sm:p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                        <p className="text-xs font-semibold text-[#1B365D]">
                            4. Foto Dokumentasi Ruang
                        </p>
                        <p className="text-xs text-slate-500 mt-0.5">
                            Unggah dari galeri/komputer atau ambil langsung lewat kamera untuk lampiran halaman 2 BA Serah Terima (PDF).
                        </p>
                    </div>
                    <Badge color={totalPhotoCount > 0 ? 'blue' : 'gray'} size="sm">
                        {totalPhotoCount} foto
                    </Badge>
                </div>
                <RoomPhotoUploader
                    looId={looId}
                    existingPaths={existingPhotos}
                    newFiles={newPhotos}
                    onChangeExisting={(next) => { setIsDirty(true); setExistingPhotos(next); }}
                    onChangeNewFiles={(next) => { setIsDirty(true); setNewPhotos(next); }}
                    readOnly={isLocked}
                />
            </div>

            {/* Tombol aksi hanya tampil sebelum form disubmit (final) */}
            {!isLocked && (
                <div className="sticky bottom-3 z-20 rounded-lg border border-[#D8E1EC] bg-white/95 backdrop-blur px-4 py-3 shadow-md flex flex-wrap items-center justify-between gap-3">
                    <span className="text-xs text-slate-600">
                        {isDirty
                            ? 'Ada perubahan yang belum disimpan — simpan draft atau submit (bersifat final setelah disubmit).'
                            : 'Nomor BA terbit otomatis saat Simpan Draft atau Submit. Setelah disubmit, form akan terkunci final.'}
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                        <Button type="button" variant="secondary" onClick={() => onSubmit(buildPayload(), false)} loading={submitting}>
                            Simpan Draft
                        </Button>
                        <Button type="button" variant="success" onClick={() => onSubmit(buildPayload(), true)} loading={submitting}>
                            Submit Pengukuran Ulang
                        </Button>
                    </div>
                </div>
            )}

            <FilePreviewModal
                open={Boolean(pdfPreview)}
                onClose={() => setPdfPreview(null)}
                label={pdfPreview?.label ?? ''}
                subtitle={pdfPreview?.subtitle ?? null}
                url={pdfPreview?.url ?? ''}
                downloadUrl={pdfPreview?.downloadUrl ?? null}
                type="pdf"
            />
        </div>
    );
}

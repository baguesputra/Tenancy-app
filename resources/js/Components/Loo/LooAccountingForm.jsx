import { useEffect, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import Badge from '@/Components/Badge';
import Button from '@/Components/Form/Button';
import DateRangeInput, { CONTRACT_RANGE_PRESETS } from '@/Components/Form/DateRangeInput';
import FormField from '@/Components/Form/FormField';
import Textarea from '@/Components/Form/Textarea';
import { IconDownload, IconFileText, IconPlus, IconRefresh } from '@/Components/Icons';
import FilePreviewModal from '@/Components/Loo/FilePreviewModal';
import { formatDateID, formatDateTimeShortID } from '@/utils/format';

const OUTDOOR_KEYS = [
    'outdoor_area_sqm_loo',
    'outdoor_rent_per_sqm',
    'outdoor_monthly_rent',
    'outdoor_service_charge',
    'outdoor_promotion_fund',
];

function toNum(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isNaN(n) ? null : n;
}

function hasAnyOutdoorValue(obj) {
    return OUTDOOR_KEYS.some((k) => {
        const v = obj?.[k];
        return v !== null && v !== undefined && v !== '' && Number(v) > 0;
    });
}

function formatRp(v) {
    const n = toNum(v);
    if (n === null) return '—';
    return `Rp ${Math.round(n).toLocaleString('id-ID')}`;
}

function formatArea(v) {
    const n = toNum(v);
    if (n === null) return '—';
    const rounded = Math.round(n * 100) / 100;
    if (Math.abs(rounded - Math.round(rounded)) < 0.005) {
        return `${Math.round(rounded)} m²`;
    }
    return `${String(rounded).replace('.', ',')} m²`;
}

function formatDiffRp(before, after) {
    const a = toNum(before);
    const b = toNum(after);
    if (a === null || b === null) return '—';
    const d = Math.round(b - a);
    if (d === 0) return 'Rp 0';
    return `${d > 0 ? '+' : '-'}Rp ${Math.abs(d).toLocaleString('id-ID')}`;
}

function diffToneClass(before, after) {
    const a = toNum(before);
    const b = toNum(after);
    if (a === null || b === null) return 'text-slate-400';
    const d = b - a;
    if (Math.abs(d) < 0.005) return 'text-slate-500';
    return d > 0 ? 'text-emerald-700' : 'text-amber-700';
}

function formatContractPeriod(start, end) {
    if (!start || !end) return '—';
    const s = new Date(`${String(start).slice(0, 10)}T00:00:00`);
    const e = new Date(`${String(end).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime()) || e < s) return '—';
    const months = (e.getFullYear() - s.getFullYear()) * 12 + (e.getMonth() - s.getMonth());
    if (months <= 0) {
        const days = Math.max(1, Math.round((e - s) / 86400000));
        return `${days} hari`;
    }
    if (months >= 12 && months % 12 === 0) {
        return `${months / 12} thn`;
    }
    return `${months} bln`;
}

function CurrencyInput({ value, onChange, error, disabled = false, placeholder = '0', ariaLabel }) {
    const num = toNum(value);
    const display = num !== null ? Math.round(num).toLocaleString('id-ID') : '';

    return (
        <div
            className={`flex items-center overflow-hidden rounded-lg border bg-white transition-colors focus-within:ring-2 ${
                error
                    ? 'border-red-300 focus-within:border-red-500 focus-within:ring-red-100'
                    : 'border-[#D4D4D8] focus-within:border-[#1B365D] focus-within:ring-[#1B365D]/10'
            } ${disabled ? 'opacity-65' : ''}`}
        >
            <span className="pl-3 pr-1 text-xs font-medium text-slate-400 select-none">
                Rp
            </span>
            <input
                type="text"
                inputMode="numeric"
                aria-label={ariaLabel}
                value={display}
                disabled={disabled}
                placeholder={placeholder}
                onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '');
                    onChange(digits === '' ? '' : String(parseInt(digits, 10)));
                }}
                className="w-full min-w-0 bg-transparent pl-1 pr-3 py-2 text-right font-mono text-sm font-medium text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none"
            />
        </div>
    );
}

function UnitNumberInput({ value, onChange, suffix = '', step = '0.01', error, disabled = false, placeholder = '0', ariaLabel }) {
    return (
        <div
            className={`flex items-center overflow-hidden rounded-lg border bg-white transition-colors focus-within:ring-2 ${
                error
                    ? 'border-red-300 focus-within:border-red-500 focus-within:ring-red-100'
                    : 'border-[#D4D4D8] focus-within:border-[#1B365D] focus-within:ring-[#1B365D]/10'
            } ${disabled ? 'opacity-65' : ''}`}
        >
            <input
                type="number"
                min="0"
                step={step}
                aria-label={ariaLabel}
                value={value ?? ''}
                disabled={disabled}
                placeholder={placeholder}
                onChange={(e) => onChange(e.target.value)}
                className="w-full min-w-0 bg-transparent pl-3 pr-1.5 py-2 text-right font-mono text-sm font-medium text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none"
            />
            {suffix && (
                <span className="pr-3 pl-1 text-xs font-medium text-slate-400 select-none">
                    {suffix}
                </span>
            )}
        </div>
    );
}

function AccountingBaDocuments({ looId, priceAdjustment, onPreview, compactLabel = 'Berita Acara (PDF)' }) {
    if (!priceAdjustment?.pre_handover_submitted) {
        return null;
    }

    const measurementPdfUrl = `/loos/${looId}/fitout/export/pengukuran-ruang`;
    const handoverPdfUrl = `/loos/${looId}/fitout/export/serah-terima-ruang`;
    const photoCount = Number(priceAdjustment.room_photo_count ?? 0);

    const measurementSub = [
        priceAdjustment.ba_measurement_number || '—',
        priceAdjustment.measurement_date ? formatDateID(priceAdjustment.measurement_date) : null,
    ].filter(Boolean).join(' · ');

    const handoverSub = [
        priceAdjustment.ba_handover_number || '—',
        `${photoCount} foto`,
    ].filter(Boolean).join(' · ');

    const docs = [
        {
            key: 'measurement',
            title: 'BA Pengukuran Ruang',
            sub: measurementSub,
            url: measurementPdfUrl,
            downloadUrl: `${measurementPdfUrl}?download=1`,
            previewLabel: 'BA Pengukuran Ruang (PDF)',
            previewSubtitle: `No. ${priceAdjustment.ba_measurement_number || '—'}${priceAdjustment.measured_area !== null && priceAdjustment.measured_area !== undefined ? ` · Luas ${priceAdjustment.measured_area} m²` : ''}`,
        },
        {
            key: 'handover',
            title: 'BA Serah Terima Ruang',
            sub: handoverSub,
            url: handoverPdfUrl,
            downloadUrl: `${handoverPdfUrl}?download=1`,
            previewLabel: 'BA Serah Terima Ruang (PDF)',
            previewSubtitle: `No. ${priceAdjustment.ba_handover_number || '—'} · ${photoCount} foto dokumentasi`,
        },
    ];

    return (
        <div className="space-y-1.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                {compactLabel}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {docs.map((doc) => (
                    <div
                        key={doc.key}
                        className="flex items-center justify-between gap-2.5 rounded-lg border border-[#E4E4E7] bg-white px-3 py-2"
                    >
                        <div className="min-w-0">
                            <p className="text-xs font-semibold text-slate-800 truncate">{doc.title}</p>
                            <p className="font-mono text-[11px] text-slate-500 tabular-nums truncate mt-0.5">
                                {doc.sub}
                            </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                            <button
                                type="button"
                                onClick={() => onPreview({
                                    label: doc.previewLabel,
                                    subtitle: doc.previewSubtitle,
                                    url: doc.url,
                                    downloadUrl: doc.downloadUrl,
                                })}
                                className="inline-flex items-center gap-1 rounded-md bg-[#1B365D] px-2.5 py-1.5 text-[11px] font-semibold text-white hover:bg-[#142A4A] transition-colors"
                            >
                                <IconFileText className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Preview</span>
                            </button>
                            <a
                                href={doc.downloadUrl}
                                download
                                title={`Download ${doc.title} (PDF)`}
                                aria-label={`Download ${doc.title} (PDF)`}
                                className="inline-flex items-center justify-center rounded-md border border-[#E4E4E7] bg-white p-1.5 text-slate-600 hover:border-[#A1A1AA] hover:text-[#1B365D] transition-colors"
                            >
                                <IconDownload className="w-3.5 h-3.5" aria-hidden="true" />
                            </a>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

export default function LooAccountingForm({
    looId,
    section = null,
    priceAdjustment = null,
    tenantCategoryName = null,
    submitting = false,
    readOnly = false,
    onSubmit,
    onConfirmPriceAdjustment,
}) {
    const { errors = {} } = usePage().props;
    const [data, setData] = useState(() => ({ ...(section?.data ?? {}) }));
    const [hasOutdoor, setHasOutdoor] = useState(() => hasAnyOutdoorValue(section?.data ?? {}));
    const [adjustmentNotes, setAdjustmentNotes] = useState('');
    const [proRateServiceCharge, setProRateServiceCharge] = useState(false);
    const [recalcFitoutDp, setRecalcFitoutDp] = useState(false);
    const [showAllComparison, setShowAllComparison] = useState(false);
    const [baPreview, setBaPreview] = useState(null);

    useEffect(() => {
        const next = { ...(section?.data ?? {}) };
        setData(next);
        setHasOutdoor(hasAnyOutdoorValue(next));
        setAdjustmentNotes('');
    }, [section?.id, section?.filled_at]);

    const setField = (key, value) => setData((prev) => ({ ...prev, [key]: value }));
    const patchData = (patch) => setData((prev) => ({ ...prev, ...patch }));

    const toggleOutdoor = (enabled) => {
        setHasOutdoor(enabled);
        if (!enabled) {
            patchData(Object.fromEntries(OUTDOOR_KEYS.map((k) => [k, ''])));
        }
    };

    const savedAcct = section?.data ?? {};
    const areaNum = toNum(data.area_sqm_loo);
    const rateNum = toNum(data.rent_per_sqm);
    const monthlyNum = toNum(data.monthly_rent);
    const serviceNum = toNum(data.service_charge);
    const promoNum = toNum(data.promotion_fund);

    const outAreaNum = hasOutdoor ? toNum(data.outdoor_area_sqm_loo) : null;
    const outRateNum = hasOutdoor ? toNum(data.outdoor_rent_per_sqm) : null;
    const outMonthlyNum = hasOutdoor ? toNum(data.outdoor_monthly_rent) : null;
    const outServiceNum = hasOutdoor ? toNum(data.outdoor_service_charge) : null;
    const outPromoNum = hasOutdoor ? toNum(data.outdoor_promotion_fund) : null;

    const totalAreaSqm = (areaNum ?? 0) + (outAreaNum ?? 0);
    const hasAnyArea = areaNum !== null || outAreaNum !== null;

    const indoorMonthlySubtotal = (monthlyNum ?? 0) + (serviceNum ?? 0) + (promoNum ?? 0);
    const hasIndoorMonthly = monthlyNum !== null || serviceNum !== null || promoNum !== null;
    const outdoorMonthlySubtotal = (outMonthlyNum ?? 0) + (outServiceNum ?? 0) + (outPromoNum ?? 0);
    const hasOutdoorMonthly = outMonthlyNum !== null || outServiceNum !== null || outPromoNum !== null;

    const totalMonthlyBill = indoorMonthlySubtotal + (hasOutdoor ? outdoorMonthlySubtotal : 0);
    const hasAnyMonthlyComponent = hasIndoorMonthly || (hasOutdoor && hasOutdoorMonthly);

    const depositMonths = toNum(data.security_deposit);
    const combinedMonthlyRent = (monthlyNum ?? 0) + (outMonthlyNum ?? 0);
    const hasAnyMonthlyRent = monthlyNum !== null || (hasOutdoor && outMonthlyNum !== null);
    const estDepositRp = hasAnyMonthlyRent && depositMonths !== null
        ? Math.round(combinedMonthlyRent * depositMonths)
        : null;

    const internetDepositNum = toNum(data.internet_deposit);
    const internetInstallNum = toNum(data.internet_installation_fee);
    const hasInternetDeposit = internetDepositNum !== null && internetDepositNum > 0;
    const phoneDepositNum = toNum(data.phone_deposit);
    const phoneInstallNum = toNum(data.phone_installation_fee);
    const hasPhoneDeposit = phoneDepositNum !== null && phoneDepositNum > 0;

    const calculatedRentFromArea = areaNum !== null && areaNum > 0 && rateNum !== null && rateNum > 0
        ? Math.round(areaNum * rateNum)
        : null;
    const rentSyncDiffers = calculatedRentFromArea !== null && Math.round(monthlyNum ?? 0) !== calculatedRentFromArea;

    const calculatedOutRentFromArea = outAreaNum !== null && outAreaNum > 0 && outRateNum !== null && outRateNum > 0
        ? Math.round(outAreaNum * outRateNum)
        : null;
    const outRentSyncDiffers = calculatedOutRentFromArea !== null && Math.round(outMonthlyNum ?? 0) !== calculatedOutRentFromArea;

    const normalizedCategory = String(tenantCategoryName ?? '').trim().toLowerCase();
    const isAnchorCategory = normalizedCategory.includes('anchor');
    const isCategoryUnset = normalizedCategory === '';
    const hasSavedRevShare = data.revenue_sharing_pct !== null && data.revenue_sharing_pct !== undefined && data.revenue_sharing_pct !== '';
    const showRevenueSharing = isAnchorCategory || isCategoryUnset || hasSavedRevShare;

    // Context Penyesuaian Harga dari Pengukuran Ulang
    const savedTotalArea = (toNum(savedAcct.area_sqm_loo) ?? 0) + (toNum(savedAcct.outdoor_area_sqm_loo) ?? 0);
    const initialAreaNum = toNum(priceAdjustment?.initial_area ?? (toNum(savedAcct.area_sqm_loo) !== null ? savedTotalArea : null));
    const measuredNum = toNum(priceAdjustment?.measured_area);
    const explicitRate = Number(data.rent_per_sqm ?? 0);
    const savedMonthly = Number(savedAcct.monthly_rent ?? data.monthly_rent ?? 0);
    const effectiveRate = explicitRate > 0
        ? explicitRate
        : (initialAreaNum && initialAreaNum > 0 && savedMonthly > 0
            ? savedMonthly / initialAreaNum
            : 0);
    const areaRatio = initialAreaNum && initialAreaNum > 0 && measuredNum !== null
        ? measuredNum / initialAreaNum
        : null;
    const hasSavedServiceCharge = Number(savedAcct.service_charge ?? 0) > 0;
    const hasSavedFitoutDp = Number(savedAcct.fitout_dp_amount ?? 0) > 0;

    const beforeMonthly = toNum(savedAcct.monthly_rent);
    const beforeService = toNum(savedAcct.service_charge);
    const beforePromo = toNum(savedAcct.promotion_fund);
    const beforeOutMonthly = toNum(savedAcct.outdoor_monthly_rent);
    const beforeOutService = toNum(savedAcct.outdoor_service_charge);
    const beforeOutPromo = toNum(savedAcct.outdoor_promotion_fund);
    const beforeHasAnyMonthly = beforeMonthly !== null || beforeService !== null || beforePromo !== null
        || beforeOutMonthly !== null || beforeOutService !== null || beforeOutPromo !== null;
    const beforeTotalMonthly = beforeHasAnyMonthly
        ? (beforeMonthly ?? 0) + (beforeService ?? 0) + (beforePromo ?? 0) + (beforeOutMonthly ?? 0) + (beforeOutService ?? 0) + (beforeOutPromo ?? 0)
        : null;
    const beforeDepMonths = toNum(savedAcct.security_deposit);
    const beforeCombinedRent = (beforeMonthly ?? 0) + (beforeOutMonthly ?? 0);
    const beforeEstDeposit = (beforeMonthly !== null || beforeOutMonthly !== null) && beforeDepMonths !== null
        ? Math.round(beforeCombinedRent * beforeDepMonths)
        : null;

    const currentCombinedArea = hasAnyArea ? Math.round(totalAreaSqm * 100) / 100 : measuredNum;

    const allComparisonRows = [
        {
            label: 'Total Luas Area',
            alwaysShow: true,
            beforeText: initialAreaNum !== null ? `${initialAreaNum} m²` : '—',
            afterText: currentCombinedArea !== null ? `${currentCombinedArea} m²` : '—',
            diffText: priceAdjustment?.diff !== null && priceAdjustment?.diff !== undefined
                ? `${priceAdjustment.diff > 0 ? '+' : ''}${priceAdjustment.diff} m²`
                : '—',
            hasValue: true,
            changed: initialAreaNum !== null && currentCombinedArea !== null && Math.abs(initialAreaNum - currentCombinedArea) >= 0.005,
            tone: diffToneClass(initialAreaNum, currentCombinedArea),
        },
        { label: 'Harga per m² Indoor', beforeNum: savedAcct.rent_per_sqm, afterNum: data.rent_per_sqm },
        { label: 'Sewa Bulanan Indoor', alwaysShow: true, beforeNum: savedAcct.monthly_rent, afterNum: data.monthly_rent },
        { label: 'Service Charge Indoor', beforeNum: savedAcct.service_charge, afterNum: data.service_charge },
        { label: 'Biaya Promosi Indoor', beforeNum: savedAcct.promotion_fund, afterNum: data.promotion_fund },
        { label: 'Sewa Bulanan Outdoor', beforeNum: savedAcct.outdoor_monthly_rent, afterNum: outMonthlyNum },
        { label: 'Service Charge Outdoor', beforeNum: savedAcct.outdoor_service_charge, afterNum: outServiceNum },
        { label: 'Biaya Promosi Outdoor', beforeNum: savedAcct.outdoor_promotion_fund, afterNum: outPromoNum },
        { label: 'Est. Deposit Sewa (Gabungan)', beforeNum: beforeEstDeposit, afterNum: estDepositRp },
        { label: 'Deposit Internet', beforeNum: savedAcct.internet_deposit, afterNum: data.internet_deposit },
        { label: 'Biaya Pemasangan Internet', beforeNum: savedAcct.internet_installation_fee, afterNum: hasInternetDeposit ? data.internet_installation_fee : null },
        { label: 'Deposit Telepon', beforeNum: savedAcct.phone_deposit, afterNum: data.phone_deposit },
        { label: 'Biaya Pemasangan Telepon', beforeNum: savedAcct.phone_installation_fee, afterNum: hasPhoneDeposit ? data.phone_installation_fee : null },
        { label: 'DP Fitout (Gabungan)', beforeNum: savedAcct.fitout_dp_amount, afterNum: data.fitout_dp_amount },
    ].map((row) => {
        if (row.beforeText !== undefined) return row;
        const b = toNum(row.beforeNum);
        const a = toNum(row.afterNum);
        return {
            label: row.label,
            alwaysShow: Boolean(row.alwaysShow),
            beforeText: formatRp(b),
            afterText: formatRp(a),
            diffText: formatDiffRp(b, a),
            hasValue: (b !== null && b !== 0) || (a !== null && a !== 0),
            changed: b !== null && a !== null && Math.round(b) !== Math.round(a),
            tone: diffToneClass(b, a),
        };
    });

    const visibleComparisonRows = showAllComparison
        ? allComparisonRows
        : allComparisonRows.filter((row) => row.alwaysShow || row.hasValue || row.changed);
    const hiddenComparisonCount = allComparisonRows.length - visibleComparisonRows.length;

    const areaMissingError = errors.area_sqm_loo
        || ((data.area_sqm_loo !== undefined && data.area_sqm_loo !== '' && data.area_sqm_loo !== null && (areaNum === null || areaNum <= 0))
            ? 'Luas per LOO Indoor harus lebih besar dari 0.'
            : null);

    const serverErrorList = [
        'area_sqm_loo', 'rent_per_sqm', 'monthly_rent', 'service_charge', 'promotion_fund',
        'outdoor_area_sqm_loo', 'outdoor_rent_per_sqm', 'outdoor_monthly_rent', 'outdoor_service_charge', 'outdoor_promotion_fund',
        'security_deposit', 'internet_deposit', 'internet_installation_fee', 'phone_deposit', 'phone_installation_fee',
        'fitout_dp_pct', 'fitout_dp_amount', 'revenue_sharing_pct',
        'contract_start_date', 'contract_end_date', 'accounting_notes', 'price_adjustment_notes',
    ].map((k) => errors[k]).filter(Boolean);

    const applyNewAreaRecalculation = () => {
        if (measuredNum === null) return;
        const currentOutdoor = outAreaNum && outAreaNum > 0 ? outAreaNum : 0;
        const nextIndoorArea = Math.round(Math.max(0, measuredNum - currentOutdoor) * 100) / 100;
        const patch = { area_sqm_loo: nextIndoorArea };
        if (effectiveRate > 0) {
            patch.monthly_rent = Math.round(nextIndoorArea * effectiveRate);
            if (explicitRate <= 0) {
                patch.rent_per_sqm = Math.round(effectiveRate);
            }
        }
        if (proRateServiceCharge && areaRatio !== null && hasSavedServiceCharge) {
            patch.service_charge = Math.round(Number(savedAcct.service_charge) * areaRatio);
        }
        if (recalcFitoutDp && areaRatio !== null && hasSavedFitoutDp) {
            patch.fitout_dp_amount = Math.round(Number(savedAcct.fitout_dp_amount) * areaRatio);
        }
        patchData(patch);
    };

    const isPriceAdjustmentMode = Boolean(priceAdjustment?.required && priceAdjustment?.can_confirm);
    const adjustmentMeta = [
        priceAdjustment?.unit_location ? `Unit ${priceAdjustment.unit_location}` : null,
        priceAdjustment?.measurement_date ? formatDateID(priceAdjustment.measurement_date) : null,
        priceAdjustment?.measured_by || null,
    ].filter(Boolean).join(' · ');

    const areaDiffTone = priceAdjustment?.diff > 0
        ? 'text-emerald-700'
        : priceAdjustment?.diff < 0
            ? 'text-amber-700'
            : 'text-slate-600';

    const periodText = formatContractPeriod(data.contract_start_date, data.contract_end_date);
    const periodDateRange = data.contract_start_date && data.contract_end_date
        ? `${formatDateID(data.contract_start_date)} – ${formatDateID(data.contract_end_date)}`
        : null;

    const topSummaryStrip = (
        <dl className="grid grid-cols-2 sm:grid-cols-4 overflow-hidden rounded-lg border border-[#E4E4E7] bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#ECECEF]">
            <div className="bg-white px-3.5 py-2.5">
                <dt className="text-[11px] font-medium text-slate-500">Total Luas</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {hasAnyArea ? formatArea(totalAreaSqm) : '—'}
                </dd>
                {hasOutdoor && outAreaNum !== null && outAreaNum > 0 && (
                    <dd className="mt-0.5 text-[11px] font-mono text-slate-500 tabular-nums">
                        {areaNum ?? 0} in · {outAreaNum} out
                    </dd>
                )}
            </div>
            <div className="bg-white px-3.5 py-2.5">
                <dt className="text-[11px] font-medium text-slate-500">Total Tagihan / Bln</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {hasAnyMonthlyComponent ? formatRp(totalMonthlyBill) : '—'}
                </dd>
                {hasOutdoor && hasOutdoorMonthly && (
                    <dd className="mt-0.5 text-[11px] text-slate-500">Indoor + Outdoor</dd>
                )}
            </div>
            <div className="bg-white px-3.5 py-2.5">
                <dt className="text-[11px] font-medium text-slate-500">Est. Deposit Sewa</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {estDepositRp !== null ? formatRp(estDepositRp) : '—'}
                </dd>
                {depositMonths !== null && depositMonths > 0 && (
                    <dd className="mt-0.5 text-[11px] font-mono text-slate-500 tabular-nums">
                        {depositMonths} bulan sewa
                    </dd>
                )}
            </div>
            <div className="bg-white px-3.5 py-2.5">
                <dt className="text-[11px] font-medium text-slate-500">Durasi Kontrak</dt>
                <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {periodText}
                </dd>
                {periodDateRange && (
                    <dd className="mt-0.5 text-[11px] text-slate-500 truncate" title={periodDateRange}>
                        {periodDateRange}
                    </dd>
                )}
            </div>
        </dl>
    );

    const matrixRowCols = hasOutdoor
        ? 'grid-cols-1 sm:grid-cols-[minmax(0,0.9fr)_minmax(0,1fr)_minmax(0,1fr)]'
        : 'grid-cols-1 sm:grid-cols-[minmax(0,0.85fr)_minmax(0,1.25fr)]';

    const matrixRows = [
        {
            key: 'area',
            label: 'Luas per LOO',
            required: true,
            indoorError: areaMissingError,
            outdoorError: errors.outdoor_area_sqm_loo,
            indoorInput: (
                <UnitNumberInput
                    ariaLabel="Luas per LOO Indoor"
                    value={data.area_sqm_loo}
                    onChange={(val) => setField('area_sqm_loo', val)}
                    suffix="m²"
                    step="0.01"
                    error={areaMissingError}
                    disabled={readOnly}
                    placeholder="mis. 71"
                />
            ),
            outdoorInput: (
                <UnitNumberInput
                    ariaLabel="Luas per LOO Outdoor"
                    value={data.outdoor_area_sqm_loo}
                    onChange={(val) => setField('outdoor_area_sqm_loo', val)}
                    suffix="m²"
                    step="0.01"
                    error={errors.outdoor_area_sqm_loo}
                    disabled={readOnly}
                    placeholder="mis. 15"
                />
            ),
        },
        {
            key: 'rate',
            label: 'Harga per m²',
            indoorError: errors.rent_per_sqm,
            outdoorError: errors.outdoor_rent_per_sqm,
            indoorInput: (
                <CurrencyInput
                    ariaLabel="Harga per m² Indoor"
                    value={data.rent_per_sqm}
                    onChange={(val) => setField('rent_per_sqm', val)}
                    error={errors.rent_per_sqm}
                    disabled={readOnly}
                />
            ),
            outdoorInput: (
                <CurrencyInput
                    ariaLabel="Harga per m² Outdoor"
                    value={data.outdoor_rent_per_sqm}
                    onChange={(val) => setField('outdoor_rent_per_sqm', val)}
                    error={errors.outdoor_rent_per_sqm}
                    disabled={readOnly}
                />
            ),
        },
        {
            key: 'rent',
            label: 'Sewa Bulanan',
            indoorError: errors.monthly_rent,
            outdoorError: errors.outdoor_monthly_rent,
            indoorHint: !readOnly && rentSyncDiffers ? (
                <button
                    type="button"
                    onClick={() => setField('monthly_rent', String(calculatedRentFromArea))}
                    className="text-[11px] font-semibold text-[#1B365D] hover:underline"
                >
                    = Luas × Harga ({formatRp(calculatedRentFromArea)})
                </button>
            ) : null,
            outdoorHint: !readOnly && outRentSyncDiffers ? (
                <button
                    type="button"
                    onClick={() => setField('outdoor_monthly_rent', String(calculatedOutRentFromArea))}
                    className="text-[11px] font-semibold text-[#1B365D] hover:underline"
                >
                    = Luas × Harga ({formatRp(calculatedOutRentFromArea)})
                </button>
            ) : null,
            indoorInput: (
                <CurrencyInput
                    ariaLabel="Sewa Bulanan Indoor"
                    value={data.monthly_rent}
                    onChange={(val) => setField('monthly_rent', val)}
                    error={errors.monthly_rent}
                    disabled={readOnly}
                />
            ),
            outdoorInput: (
                <CurrencyInput
                    ariaLabel="Sewa Bulanan Outdoor"
                    value={data.outdoor_monthly_rent}
                    onChange={(val) => setField('outdoor_monthly_rent', val)}
                    error={errors.outdoor_monthly_rent}
                    disabled={readOnly}
                />
            ),
        },
        {
            key: 'service_charge',
            label: 'Service Charge',
            indoorError: errors.service_charge,
            outdoorError: errors.outdoor_service_charge,
            indoorInput: (
                <CurrencyInput
                    ariaLabel="Service Charge Indoor"
                    value={data.service_charge}
                    onChange={(val) => setField('service_charge', val)}
                    error={errors.service_charge}
                    disabled={readOnly}
                />
            ),
            outdoorInput: (
                <CurrencyInput
                    ariaLabel="Service Charge Outdoor"
                    value={data.outdoor_service_charge}
                    onChange={(val) => setField('outdoor_service_charge', val)}
                    error={errors.outdoor_service_charge}
                    disabled={readOnly}
                />
            ),
        },
        {
            key: 'promotion_fund',
            label: 'Biaya Promosi',
            indoorError: errors.promotion_fund,
            outdoorError: errors.outdoor_promotion_fund,
            indoorInput: (
                <CurrencyInput
                    ariaLabel="Biaya Promosi Indoor"
                    value={data.promotion_fund}
                    onChange={(val) => setField('promotion_fund', val)}
                    error={errors.promotion_fund}
                    disabled={readOnly}
                />
            ),
            outdoorInput: (
                <CurrencyInput
                    ariaLabel="Biaya Promosi Outdoor"
                    value={data.outdoor_promotion_fund}
                    onChange={(val) => setField('outdoor_promotion_fund', val)}
                    error={errors.outdoor_promotion_fund}
                    disabled={readOnly}
                />
            ),
        },
    ];

    const readOnlyLedgerRows = [
        { label: 'Luas per LOO', indoor: formatArea(areaNum), outdoor: formatArea(outAreaNum) },
        { label: 'Harga per m²', indoor: formatRp(rateNum), outdoor: formatRp(outRateNum) },
        { label: 'Sewa Bulanan', indoor: formatRp(monthlyNum), outdoor: formatRp(outMonthlyNum) },
        { label: 'Service Charge', indoor: formatRp(serviceNum), outdoor: formatRp(outServiceNum) },
        { label: 'Biaya Promosi', indoor: formatRp(promoNum), outdoor: formatRp(outPromoNum) },
    ];

    return (
        <div className="space-y-5">
            {serverErrorList.length > 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700" role="alert">
                    <p className="font-semibold mb-1">Periksa kembali isian berikut:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                        {serverErrorList.map((msg, i) => <li key={i}>{msg}</li>)}
                    </ul>
                </div>
            )}

            {/* Strip Ringkasan Angka Live (Opsi 1A — Paling Atas) */}
            {topSummaryStrip}

            {/* Panel Penyesuaian Harga (Aktif bila perlu konfirmasi Accounting) */}
            {isPriceAdjustmentMode && (
                <div className="rounded-lg border border-amber-300/80 bg-white overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-amber-200/80 bg-amber-50/75 px-4 py-2.5">
                        <div className="flex flex-wrap items-center gap-2 min-w-0">
                            <Badge color="amber" size="sm">Penyesuaian Harga</Badge>
                            {adjustmentMeta && (
                                <span className="text-xs text-amber-900/90 truncate">{adjustmentMeta}</span>
                            )}
                        </div>
                        <Link
                            href={`/loos/${looId}/fitout?step=pre_handover`}
                            className="text-xs font-semibold text-amber-900 hover:underline shrink-0"
                        >
                            Detail Ukur Ulang →
                        </Link>
                    </div>

                    <div className="p-4 space-y-4">
                        <dl className="grid grid-cols-3 overflow-hidden rounded-lg border border-[#E4E4E7] bg-white divide-x divide-[#ECECEF]">
                            <div className="bg-white px-3 py-2.5">
                                <dt className="text-[11px] font-medium text-slate-500">Luas Awal</dt>
                                <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-700 tabular-nums">
                                    {priceAdjustment.initial_area !== null ? `${priceAdjustment.initial_area} m²` : '—'}
                                </dd>
                            </div>
                            <div className="bg-white px-3 py-2.5">
                                <dt className="text-[11px] font-medium text-slate-500">Hasil Ukur Ulang</dt>
                                <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                                    {priceAdjustment.measured_area !== null ? `${priceAdjustment.measured_area} m²` : '—'}
                                </dd>
                            </div>
                            <div className="bg-white px-3 py-2.5">
                                <dt className="text-[11px] font-medium text-slate-500">Selisih</dt>
                                <dd className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${areaDiffTone}`}>
                                    {priceAdjustment.diff !== null ? (
                                        <>
                                            {priceAdjustment.diff > 0 ? `+${priceAdjustment.diff}` : priceAdjustment.diff} m²
                                            {priceAdjustment.diff_pct !== null && (
                                                <span className="ml-1 text-[11px] font-medium opacity-80">
                                                    ({priceAdjustment.diff_pct > 0 ? '+' : ''}{priceAdjustment.diff_pct}%)
                                                </span>
                                            )}
                                        </>
                                    ) : '—'}
                                </dd>
                            </div>
                        </dl>

                        <AccountingBaDocuments
                            looId={looId}
                            priceAdjustment={priceAdjustment}
                            onPreview={setBaPreview}
                            compactLabel="Berita Acara (PDF)"
                        />

                        <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                    Perbandingan Biaya
                                </p>
                                {(hiddenComparisonCount > 0 || showAllComparison) && (
                                    <button
                                        type="button"
                                        onClick={() => setShowAllComparison((prev) => !prev)}
                                        className="text-[11px] font-medium text-[#1B365D] hover:underline"
                                    >
                                        {showAllComparison
                                            ? 'Ringkas tabel'
                                            : `Tampilkan semua (+${hiddenComparisonCount})`}
                                    </button>
                                )}
                            </div>
                            <div className="overflow-x-auto rounded-lg border border-[#E4E4E7]">
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr className="border-b border-[#D4D4D8] bg-white text-left text-[11px] font-semibold text-slate-500">
                                            <th className="px-3 py-2">Komponen</th>
                                            <th className="px-3 py-2 text-right">Awal</th>
                                            <th className="px-3 py-2 text-right">Baru</th>
                                            <th className="px-3 py-2 text-right">Selisih</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-slate-100 bg-white">
                                        {visibleComparisonRows.map((row) => (
                                            <tr key={row.label} className={row.changed ? 'bg-amber-50/35' : undefined}>
                                                <td className="px-3 py-2 font-medium text-slate-700">{row.label}</td>
                                                <td className="px-3 py-2 text-right font-mono text-slate-500 tabular-nums">{row.beforeText}</td>
                                                <td className="px-3 py-2 text-right font-mono font-semibold text-slate-900 tabular-nums">{row.afterText}</td>
                                                <td className={`px-3 py-2 text-right font-mono font-medium tabular-nums ${row.tone}`}>{row.diffText}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                    <tfoot>
                                        <tr className="border-t-[1.5px] border-[#D4D4D8] bg-white font-semibold">
                                            <td className="px-3 py-2 text-slate-900">Total / Bln</td>
                                            <td className="px-3 py-2 text-right font-mono text-slate-600 tabular-nums">
                                                {formatRp(beforeTotalMonthly)}
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono text-slate-900 tabular-nums">
                                                {hasAnyMonthlyComponent ? formatRp(totalMonthlyBill) : '—'}
                                            </td>
                                            <td className={`px-3 py-2 text-right font-mono tabular-nums ${diffToneClass(beforeTotalMonthly, hasAnyMonthlyComponent ? totalMonthlyBill : null)}`}>
                                                {formatDiffRp(beforeTotalMonthly, hasAnyMonthlyComponent ? totalMonthlyBill : null)}
                                            </td>
                                        </tr>
                                    </tfoot>
                                </table>
                            </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
                            <div className="flex flex-wrap items-center gap-3.5 text-xs text-slate-600">
                                {areaRatio !== null && hasSavedServiceCharge && (
                                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={proRateServiceCharge}
                                            onChange={(e) => setProRateServiceCharge(e.target.checked)}
                                            className="h-3.5 w-3.5 rounded border-slate-300 text-[#1B365D]"
                                        />
                                        <span>Pro-rata Service Charge</span>
                                    </label>
                                )}
                                {areaRatio !== null && hasSavedFitoutDp && (
                                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={recalcFitoutDp}
                                            onChange={(e) => setRecalcFitoutDp(e.target.checked)}
                                            className="h-3.5 w-3.5 rounded border-slate-300 text-[#1B365D]"
                                        />
                                        <span>Pro-rata DP Fitout</span>
                                    </label>
                                )}
                                {effectiveRate > 0 && (!areaRatio || (!hasSavedServiceCharge && !hasSavedFitoutDp)) && (
                                    <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                                        Acuan: {formatRp(effectiveRate)}/m²
                                    </span>
                                )}
                            </div>
                            <Button type="button" variant="secondary" size="sm" onClick={applyNewAreaRecalculation} className="shrink-0">
                                <IconRefresh className="w-3.5 h-3.5" aria-hidden="true" />
                                {effectiveRate > 0 ? 'Hitung Ulang Sewa' : 'Terapkan Luas Baru'}
                            </Button>
                        </div>
                    </div>
                </div>
            )}

            {/* Banner Sudah Dikonfirmasi */}
            {priceAdjustment?.confirmed && !priceAdjustment?.required && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50/70 px-4 py-3 space-y-3 text-xs text-emerald-950">
                    <div className="flex flex-wrap items-center gap-2">
                        <Badge color="green" size="sm">Harga Disesuaikan</Badge>
                        <span className="font-mono font-semibold tabular-nums">
                            {priceAdjustment.initial_area !== null
                                ? `${priceAdjustment.initial_area} → ${priceAdjustment.confirmed_area} m²`
                                : `${priceAdjustment.confirmed_area} m²`}
                        </span>
                        <span className="text-emerald-800">
                            {[
                                priceAdjustment.confirmed_by,
                                priceAdjustment.confirmed_at ? formatDateTimeShortID(priceAdjustment.confirmed_at) : null,
                            ].filter(Boolean).join(' · ')}
                        </span>
                    </div>
                    {priceAdjustment.notes && (
                        <p className="text-emerald-800">Catatan: {priceAdjustment.notes}</p>
                    )}
                    <AccountingBaDocuments
                        looId={looId}
                        priceAdjustment={priceAdjustment}
                        onPreview={setBaPreview}
                        compactLabel="Arsip Berita Acara (PDF)"
                    />
                </div>
            )}

            {/* Mode Read-Only (Opsi 3A — Lembar Financial Ledger Bersih) */}
            {readOnly ? (
                <div className="space-y-4">
                    <div className="overflow-hidden rounded-lg border border-[#E4E4E7] bg-white">
                        <div className="border-b-[1.5px] border-[#D4D4D8] bg-white px-4 py-2.5 flex items-center justify-between gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                Rincian Luas &amp; Biaya Bulanan
                            </p>
                            {hasOutdoor && (
                                <span className="text-[11px] font-medium text-slate-500">Indoor + Outdoor</span>
                            )}
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full text-xs">
                                <thead>
                                    <tr className="border-b border-[#ECECEF] bg-white text-left text-[11px] font-semibold text-slate-500">
                                        <th className="px-4 py-2">Komponen</th>
                                        <th className="px-4 py-2 text-right">Indoor</th>
                                        {hasOutdoor && <th className="px-4 py-2 text-right">Outdoor</th>}
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {readOnlyLedgerRows.map((row) => (
                                        <tr key={row.label}>
                                            <td className="px-4 py-2.5 font-medium text-slate-700">{row.label}</td>
                                            <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                                                {row.indoor}
                                            </td>
                                            {hasOutdoor && (
                                                <td className="px-4 py-2.5 text-right font-mono font-medium text-slate-900 tabular-nums">
                                                    {row.outdoor}
                                                </td>
                                            )}
                                        </tr>
                                    ))}
                                </tbody>
                                <tfoot>
                                    <tr className="border-t-[1.5px] border-[#D4D4D8] bg-white font-semibold">
                                        <td className="px-4 py-2.5 text-slate-900">Subtotal / Bulan</td>
                                        <td className="px-4 py-2.5 text-right font-mono text-slate-900 tabular-nums">
                                            {hasIndoorMonthly ? formatRp(indoorMonthlySubtotal) : '—'}
                                        </td>
                                        {hasOutdoor && (
                                            <td className="px-4 py-2.5 text-right font-mono text-slate-900 tabular-nums">
                                                {hasOutdoorMonthly ? formatRp(outdoorMonthlySubtotal) : '—'}
                                            </td>
                                        )}
                                    </tr>
                                </tfoot>
                            </table>
                        </div>
                    </div>

                    <div className="border-t border-[#ECECEF] pt-4 grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-0 sm:divide-x sm:divide-[#ECECEF]">
                        <div className="sm:pr-5 space-y-2.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                Jaminan, DP Fitout &amp; Ketentuan
                            </p>
                            <dl className="divide-y divide-slate-100 text-xs">
                                <div className="flex items-center justify-between gap-3 py-1.5">
                                    <dt className="text-slate-600">Deposit Sewa</dt>
                                    <dd className="font-mono font-semibold text-slate-900 tabular-nums text-right">
                                        {depositMonths !== null ? `${depositMonths} bln` : '—'}
                                        {estDepositRp !== null ? ` (${formatRp(estDepositRp)})` : ''}
                                    </dd>
                                </div>
                                {hasInternetDeposit && (
                                    <div className="flex items-center justify-between gap-3 py-1.5">
                                        <dt className="text-slate-600">Deposit Internet</dt>
                                        <dd className="font-mono font-semibold text-slate-900 tabular-nums text-right">
                                            {formatRp(internetDepositNum)}
                                        </dd>
                                    </div>
                                )}
                                {hasInternetDeposit && internetInstallNum !== null && internetInstallNum > 0 && (
                                    <div className="flex items-center justify-between gap-3 py-1.5">
                                        <dt className="text-slate-600">Biaya Pemasangan Internet</dt>
                                        <dd className="font-mono font-semibold text-slate-900 tabular-nums text-right">
                                            {formatRp(internetInstallNum)}
                                        </dd>
                                    </div>
                                )}
                                {hasPhoneDeposit && (
                                    <div className="flex items-center justify-between gap-3 py-1.5">
                                        <dt className="text-slate-600">Deposit Telepon</dt>
                                        <dd className="font-mono font-semibold text-slate-900 tabular-nums text-right">
                                            {formatRp(phoneDepositNum)}
                                        </dd>
                                    </div>
                                )}
                                {hasPhoneDeposit && phoneInstallNum !== null && phoneInstallNum > 0 && (
                                    <div className="flex items-center justify-between gap-3 py-1.5">
                                        <dt className="text-slate-600">Biaya Pemasangan Telepon</dt>
                                        <dd className="font-mono font-semibold text-slate-900 tabular-nums text-right">
                                            {formatRp(phoneInstallNum)}
                                        </dd>
                                    </div>
                                )}
                                <div className="flex items-center justify-between gap-3 py-1.5">
                                    <dt className="text-slate-600">DP Fitout</dt>
                                    <dd className="font-mono font-semibold text-slate-900 tabular-nums text-right">
                                        {data.fitout_dp_pct !== null && data.fitout_dp_pct !== undefined && data.fitout_dp_pct !== ''
                                            ? `${data.fitout_dp_pct}%`
                                            : '—'}
                                        {toNum(data.fitout_dp_amount) !== null ? ` · ${formatRp(data.fitout_dp_amount)}` : ''}
                                    </dd>
                                </div>
                                {hasSavedRevShare && (
                                    <div className="flex items-center justify-between gap-3 py-1.5">
                                        <dt className="text-slate-600">Revenue Sharing</dt>
                                        <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                                            {data.revenue_sharing_pct}%
                                        </dd>
                                    </div>
                                )}
                            </dl>
                        </div>

                        <div className="sm:pl-5 space-y-2.5">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                Periode Kontrak &amp; Catatan
                            </p>
                            <dl className="divide-y divide-slate-100 text-xs">
                                <div className="flex items-center justify-between gap-3 py-1.5">
                                    <dt className="text-slate-600">Mulai Kontrak</dt>
                                    <dd className="font-medium text-slate-900">
                                        {data.contract_start_date ? formatDateID(data.contract_start_date) : '—'}
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-3 py-1.5">
                                    <dt className="text-slate-600">Akhir Kontrak</dt>
                                    <dd className="font-medium text-slate-900">
                                        {data.contract_end_date ? formatDateID(data.contract_end_date) : '—'}
                                    </dd>
                                </div>
                            </dl>
                            {data.accounting_notes && (
                                <p className="pt-1 text-xs text-slate-600 leading-relaxed">
                                    <span className="font-semibold text-slate-700">Catatan: </span>
                                    {data.accounting_notes}
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            ) : (
                <fieldset className="space-y-5">
                    {/* Blok 1: Tabel Matriks Luas & Biaya Bulanan (Opsi 2A) */}
                    <div className="space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                    Luas &amp; Biaya Bulanan
                                </p>
                            </div>
                            {!hasOutdoor ? (
                                <button
                                    type="button"
                                    onClick={() => toggleOutdoor(true)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#D4D4D8] bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-zinc-50 hover:border-[#A1A1AA] hover:text-slate-900 transition-colors"
                                >
                                    <IconPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Area Outdoor</span>
                                </button>
                            ) : (
                                <div className="flex items-center gap-2">
                                    <span className="inline-flex items-center rounded border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                        Indoor + Outdoor
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => toggleOutdoor(false)}
                                        className="text-xs font-medium text-rose-600 hover:text-rose-700 hover:underline"
                                    >
                                        Hapus Outdoor
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="overflow-hidden rounded-lg border border-[#E4E4E7] bg-white">
                            {/* Header Kolom Matriks (Desktop) */}
                            <div className={`hidden sm:grid ${matrixRowCols} gap-3 border-b-[1.5px] border-[#D4D4D8] bg-white px-4 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-500`}>
                                <div>Komponen</div>
                                <div className="text-right pr-1">Indoor</div>
                                {hasOutdoor && <div className="text-right pr-1">Outdoor (Opsional)</div>}
                            </div>

                            {/* 5 Baris Matriks Lurus Horizontal (Single Source of Truth) */}
                            <div className="divide-y divide-slate-100">
                                {matrixRows.map((row) => (
                                    <div
                                        key={row.key}
                                        className={`grid ${matrixRowCols} gap-2 sm:gap-3 items-start px-3.5 sm:px-4 py-2.5`}
                                    >
                                        <div className="sm:pt-2 text-xs font-medium text-slate-700">
                                            <span>{row.label}</span>
                                            {row.required && <span className="text-red-600 ml-0.5" aria-hidden="true">*</span>}
                                        </div>

                                        <div className="space-y-1">
                                            {hasOutdoor && (
                                                <span className="block sm:hidden text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                                    Indoor
                                                </span>
                                            )}
                                            {row.indoorInput}
                                            {row.indoorHint && <div>{row.indoorHint}</div>}
                                            {row.indoorError && (
                                                <p className="text-xs text-red-600 flex items-center gap-1" role="alert">
                                                    <span aria-hidden="true">⚠</span> {row.indoorError}
                                                </p>
                                            )}
                                        </div>

                                        {hasOutdoor && (
                                            <div className="space-y-1">
                                                <span className="block sm:hidden text-[10px] font-semibold uppercase tracking-wide text-slate-500">
                                                    Outdoor (Opsional)
                                                </span>
                                                {row.outdoorInput}
                                                {row.outdoorHint && <div>{row.outdoorHint}</div>}
                                                {row.outdoorError && (
                                                    <p className="text-xs text-red-600 flex items-center gap-1" role="alert">
                                                        <span aria-hidden="true">⚠</span> {row.outdoorError}
                                                    </p>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                ))}
                            </div>

                            {/* Footer Subtotal / Bulan */}
                            <div className={`grid ${matrixRowCols} gap-2 sm:gap-3 items-center border-t-[1.5px] border-[#D4D4D8] bg-white px-3.5 sm:px-4 py-2.5 text-xs`}>
                                <div className="font-semibold text-slate-800">Subtotal / Bulan</div>
                                <div className="flex items-center justify-between sm:justify-end gap-2 font-mono font-semibold text-slate-900 tabular-nums">
                                    {hasOutdoor && <span className="sm:hidden text-[11px] font-sans font-normal text-slate-500">Indoor</span>}
                                    <span>{hasIndoorMonthly ? formatRp(indoorMonthlySubtotal) : '—'}</span>
                                </div>
                                {hasOutdoor && (
                                    <div className="flex items-center justify-between sm:justify-end gap-2 font-mono font-semibold text-slate-900 tabular-nums">
                                        <span className="sm:hidden text-[11px] font-sans font-normal text-slate-500">Outdoor</span>
                                        <span>{hasOutdoorMonthly ? formatRp(outdoorMonthlySubtotal) : '—'}</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Blok 2: Jaminan, DP Fitout & Revenue Sharing (Grid 2-Kolom Simetris) */}
                    <div className="border-t border-[#ECECEF] pt-4 space-y-3">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                Jaminan &amp; DP Fitout
                            </p>
                            {hasOutdoor && (
                                <span className="text-[11px] text-slate-500">
                                    Berlaku gabungan Indoor &amp; Outdoor
                                </span>
                            )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5">
                            <FormField label="Deposit Sewa" error={errors.security_deposit} compact>
                                <UnitNumberInput
                                    ariaLabel="Deposit Sewa"
                                    value={data.security_deposit}
                                    onChange={(val) => setField('security_deposit', val)}
                                    suffix="bulan"
                                    step="0.01"
                                    error={errors.security_deposit}
                                    placeholder="mis. 3"
                                />
                            </FormField>
                            <div className="mb-3">
                                <span className="block text-xs font-medium text-slate-700 mb-1">
                                    Estimasi Nilai Deposit Sewa
                                </span>
                                <div className="flex items-center justify-between rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-sm">
                                    <span className="text-[11px] text-slate-500">
                                        {depositMonths ? `${depositMonths} × Sewa/bln` : 'Otomatis'}
                                    </span>
                                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                        {estDepositRp !== null ? formatRp(estDepositRp) : '—'}
                                    </span>
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5">
                            <FormField label="Deposit Internet" hint="Opsional" error={errors.internet_deposit} compact>
                                <CurrencyInput
                                    ariaLabel="Deposit Internet"
                                    value={data.internet_deposit}
                                    onChange={(val) => {
                                        const nextVal = toNum(val);
                                        patchData({
                                            internet_deposit: val,
                                            ...(nextVal !== null && nextVal > 0 ? {} : { internet_installation_fee: '' }),
                                        });
                                    }}
                                    error={errors.internet_deposit}
                                />
                            </FormField>
                            {hasInternetDeposit && (
                                <FormField label="Biaya Pemasangan Internet" error={errors.internet_installation_fee} compact>
                                    <CurrencyInput
                                        ariaLabel="Biaya Pemasangan Internet"
                                        value={data.internet_installation_fee}
                                        onChange={(val) => setField('internet_installation_fee', val)}
                                        error={errors.internet_installation_fee}
                                    />
                                </FormField>
                            )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5">
                            <FormField label="Deposit Telepon" hint="Opsional" error={errors.phone_deposit} compact>
                                <CurrencyInput
                                    ariaLabel="Deposit Telepon"
                                    value={data.phone_deposit}
                                    onChange={(val) => {
                                        const nextVal = toNum(val);
                                        patchData({
                                            phone_deposit: val,
                                            ...(nextVal !== null && nextVal > 0 ? {} : { phone_installation_fee: '' }),
                                        });
                                    }}
                                    error={errors.phone_deposit}
                                />
                            </FormField>
                            {hasPhoneDeposit && (
                                <FormField label="Biaya Pemasangan Telepon" error={errors.phone_installation_fee} compact>
                                    <CurrencyInput
                                        ariaLabel="Biaya Pemasangan Telepon"
                                        value={data.phone_installation_fee}
                                        onChange={(val) => setField('phone_installation_fee', val)}
                                        error={errors.phone_installation_fee}
                                    />
                                </FormField>
                            )}
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-0.5">
                            <FormField label="DP Fitout (%)" error={errors.fitout_dp_pct} compact>
                                <UnitNumberInput
                                    ariaLabel="DP Fitout (%)"
                                    value={data.fitout_dp_pct}
                                    onChange={(val) => setField('fitout_dp_pct', val)}
                                    suffix="%"
                                    step="0.01"
                                    error={errors.fitout_dp_pct}
                                    placeholder="mis. 20"
                                />
                            </FormField>
                            <FormField label="Nominal DP Fitout" error={errors.fitout_dp_amount} compact>
                                <CurrencyInput
                                    ariaLabel="Nominal DP Fitout"
                                    value={data.fitout_dp_amount}
                                    onChange={(val) => setField('fitout_dp_amount', val)}
                                    error={errors.fitout_dp_amount}
                                />
                            </FormField>
                        </div>

                        {showRevenueSharing && (
                            <div className="border-t border-[#ECECEF] pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <span className="text-xs font-semibold text-slate-800">Revenue Sharing</span>
                                        <span className="inline-flex items-center rounded bg-white border border-[#E4E4E7] px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                            {isAnchorCategory ? `Opsional · ${tenantCategoryName}` : 'Opsional · Anchor'}
                                        </span>
                                    </div>
                                    <p className="text-[11px] text-slate-500 mt-0.5">
                                        {isAnchorCategory
                                            ? 'Isi persentase bagi hasil omzet bila tenant menggunakan skema revenue sharing.'
                                            : 'Tersedia bila kategori tenant adalah Anchor (belum dipilih di Tab Tenant).'}
                                    </p>
                                    {errors.revenue_sharing_pct && (
                                        <p className="text-xs text-red-600 mt-1" role="alert">
                                            <span aria-hidden="true">⚠</span> {errors.revenue_sharing_pct}
                                        </p>
                                    )}
                                </div>
                                <div className="sm:w-44 shrink-0">
                                    <UnitNumberInput
                                        ariaLabel="Revenue Sharing (%)"
                                        value={data.revenue_sharing_pct}
                                        onChange={(val) => setField('revenue_sharing_pct', val)}
                                        suffix="%"
                                        step="0.01"
                                        error={errors.revenue_sharing_pct}
                                        placeholder="mis. 5"
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Blok 3: Periode Kontrak & Catatan */}
                    <div className="border-t border-[#ECECEF] pt-4 space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                Periode Kontrak &amp; Catatan
                            </p>
                            {periodText !== '—' && (
                                <span className="text-[11px] font-mono font-semibold text-slate-700 tabular-nums">
                                    Durasi {periodText}
                                </span>
                            )}
                        </div>
                        <FormField
                            label="Periode Kontrak"
                            error={errors.contract_start_date || errors.contract_end_date}
                            compact
                        >
                            <DateRangeInput
                                startDate={data.contract_start_date ?? ''}
                                endDate={data.contract_end_date ?? ''}
                                startPlaceholder="Tgl mulai kontrak"
                                endPlaceholder="Tgl akhir kontrak"
                                presets={CONTRACT_RANGE_PRESETS}
                                disabled={readOnly}
                                error={Boolean(errors.contract_start_date || errors.contract_end_date)}
                                onChange={({ start, end }) => setData((prev) => ({
                                    ...prev,
                                    contract_start_date: start,
                                    contract_end_date: end,
                                }))}
                            />
                        </FormField>
                        <FormField label="Catatan Accounting" error={errors.accounting_notes} compact>
                            <Textarea
                                value={data.accounting_notes ?? ''}
                                onChange={(e) => setField('accounting_notes', e.target.value)}
                                rows={2}
                                error={errors.accounting_notes}
                            />
                        </FormField>
                    </div>
                </fieldset>
            )}

            {/* Footer Aksi Tunggal */}
            {!readOnly && (
                isPriceAdjustmentMode ? (
                    <div className="border-t border-[#E4E4E7] pt-4 space-y-3">
                        <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                            <label htmlFor="price-adjustment-notes" className="text-xs font-medium text-slate-600 shrink-0">
                                Catatan konfirmasi
                            </label>
                            <input
                                id="price-adjustment-notes"
                                type="text"
                                value={adjustmentNotes}
                                onChange={(e) => setAdjustmentNotes(e.target.value)}
                                placeholder="Opsional — mis. disepakati sesuai BA pengukuran ulang"
                                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-[#1B365D] focus:outline-none focus:ring-2 focus:ring-[#1B365D]/10"
                            />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => onSubmit({ data, files: {} }, false)}
                                loading={submitting}
                            >
                                Simpan Draft
                            </Button>
                            <Button
                                type="button"
                                variant="success"
                                loading={submitting}
                                onClick={() => onConfirmPriceAdjustment(data, adjustmentNotes)}
                            >
                                Konfirmasi Penyesuaian Harga
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="border-t border-[#E4E4E7] pt-4 flex flex-wrap gap-2">
                        <Button type="button" onClick={() => onSubmit({ data, files: {} }, false)} loading={submitting}>
                            Simpan Draft
                        </Button>
                        <Button type="button" variant="success" onClick={() => onSubmit({ data, files: {} }, true)} loading={submitting}>
                            Submit Section
                        </Button>
                    </div>
                )
            )}

            <FilePreviewModal
                open={Boolean(baPreview)}
                onClose={() => setBaPreview(null)}
                label={baPreview?.label ?? ''}
                subtitle={baPreview?.subtitle ?? null}
                url={baPreview?.url ?? ''}
                downloadUrl={baPreview?.downloadUrl ?? null}
                type="pdf"
            />
        </div>
    );
}

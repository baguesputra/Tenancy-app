import { useEffect, useState } from 'react';
import { Link, usePage } from '@inertiajs/react';
import Badge from '@/Components/Badge';
import Button from '@/Components/Form/Button';
import DateInput from '@/Components/Form/DateInput';
import FormField from '@/Components/Form/FormField';
import Textarea from '@/Components/Form/Textarea';
import { IconDownload, IconFileText, IconRefresh } from '@/Components/Icons';
import FilePreviewModal from '@/Components/Loo/FilePreviewModal';
import { formatDateID, formatDateTimeShortID } from '@/utils/format';

function toNum(v) {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isNaN(n) ? null : n;
}

function formatRp(v) {
    const n = toNum(v);
    if (n === null) return '—';
    return `Rp ${Math.round(n).toLocaleString('id-ID')}`;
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

function CurrencyInput({ value, onChange, error, disabled = false, placeholder = '0' }) {
    const num = toNum(value);
    const display = num !== null ? Math.round(num).toLocaleString('id-ID') : '';

    return (
        <div
            className={`flex items-stretch overflow-hidden rounded-lg border bg-white transition-colors focus-within:ring-2 ${
                error
                    ? 'border-red-300 focus-within:border-red-500 focus-within:ring-red-100'
                    : 'border-slate-300 focus-within:border-[#1B365D] focus-within:ring-[#1B365D]/10'
            } ${disabled ? 'bg-slate-50 opacity-75' : ''}`}
        >
            <span className="inline-flex items-center border-r border-slate-200 bg-slate-50 px-3 text-xs font-semibold text-slate-500 select-none">
                Rp
            </span>
            <input
                type="text"
                inputMode="numeric"
                value={display}
                disabled={disabled}
                placeholder={placeholder}
                onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '');
                    onChange(digits === '' ? '' : String(parseInt(digits, 10)));
                }}
                className="w-full min-w-0 bg-transparent px-3 py-2 text-right font-mono text-sm font-medium text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none"
            />
        </div>
    );
}

function UnitNumberInput({ value, onChange, suffix = '', step = '0.01', error, disabled = false, placeholder = '0' }) {
    return (
        <div
            className={`flex items-stretch overflow-hidden rounded-lg border bg-white transition-colors focus-within:ring-2 ${
                error
                    ? 'border-red-300 focus-within:border-red-500 focus-within:ring-red-100'
                    : 'border-slate-300 focus-within:border-[#1B365D] focus-within:ring-[#1B365D]/10'
            } ${disabled ? 'bg-slate-50 opacity-75' : ''}`}
        >
            <input
                type="number"
                min="0"
                step={step}
                value={value ?? ''}
                disabled={disabled}
                placeholder={placeholder}
                onChange={(e) => onChange(e.target.value)}
                className="w-full min-w-0 bg-transparent px-3 py-2 text-right font-mono text-sm font-medium text-slate-900 tabular-nums placeholder:text-slate-400 focus:outline-none"
            />
            {suffix && (
                <span className="inline-flex items-center border-l border-slate-200 bg-slate-50 px-3 text-xs font-medium text-slate-500 select-none">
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
                        className="flex items-center justify-between gap-2.5 rounded-lg border border-[#D8E1EC] bg-[#F7F9FC] px-3 py-2"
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
                                className="inline-flex items-center justify-center rounded-md border border-[#D8E1EC] bg-white p-1.5 text-slate-600 hover:border-[#9FB3CC] hover:text-[#1B365D] transition-colors"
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
    submitting = false,
    readOnly = false,
    onSubmit,
    onConfirmPriceAdjustment,
}) {
    const { errors = {} } = usePage().props;
    const [data, setData] = useState(() => ({ ...(section?.data ?? {}) }));
    const [adjustmentNotes, setAdjustmentNotes] = useState('');
    const [proRateServiceCharge, setProRateServiceCharge] = useState(false);
    const [recalcFitoutDp, setRecalcFitoutDp] = useState(false);
    const [showAllComparison, setShowAllComparison] = useState(false);
    const [baPreview, setBaPreview] = useState(null);

    useEffect(() => {
        setData({ ...(section?.data ?? {}) });
        setAdjustmentNotes('');
    }, [section?.id, section?.filled_at]);

    const setField = (key, value) => setData((prev) => ({ ...prev, [key]: value }));
    const patchData = (patch) => setData((prev) => ({ ...prev, ...patch }));

    const savedAcct = section?.data ?? {};
    const areaNum = toNum(data.area_sqm_loo);
    const rateNum = toNum(data.rent_per_sqm);
    const monthlyNum = toNum(data.monthly_rent);
    const serviceNum = toNum(data.service_charge);
    const promoNum = toNum(data.promotion_fund);
    const depositMonths = toNum(data.security_deposit);

    const totalMonthlyBill = (monthlyNum ?? 0) + (serviceNum ?? 0) + (promoNum ?? 0);
    const hasAnyMonthlyComponent = monthlyNum !== null || serviceNum !== null || promoNum !== null;
    const estDepositRp = monthlyNum !== null && depositMonths !== null ? Math.round(monthlyNum * depositMonths) : null;
    const calculatedRentFromArea = areaNum !== null && areaNum > 0 && rateNum !== null && rateNum > 0
        ? Math.round(areaNum * rateNum)
        : null;
    const rentSyncDiffers = calculatedRentFromArea !== null && Math.round(monthlyNum ?? 0) !== calculatedRentFromArea;

    // Context Penyesuaian Harga dari Pengukuran Ulang
    const initialAreaNum = toNum(priceAdjustment?.initial_area ?? savedAcct.area_sqm_loo);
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
    const beforeTotalMonthly = (beforeMonthly !== null || beforeService !== null || beforePromo !== null)
        ? (beforeMonthly ?? 0) + (beforeService ?? 0) + (beforePromo ?? 0)
        : null;
    const beforeDepMonths = toNum(savedAcct.security_deposit);
    const beforeEstDeposit = beforeMonthly !== null && beforeDepMonths !== null
        ? Math.round(beforeMonthly * beforeDepMonths)
        : null;

    const allComparisonRows = [
        {
            label: 'Luas Area',
            alwaysShow: true,
            beforeText: initialAreaNum !== null ? `${initialAreaNum} m²` : '—',
            afterText: toNum(data.area_sqm_loo ?? measuredNum) !== null ? `${toNum(data.area_sqm_loo ?? measuredNum)} m²` : '—',
            diffText: priceAdjustment?.diff !== null && priceAdjustment?.diff !== undefined
                ? `${priceAdjustment.diff > 0 ? '+' : ''}${priceAdjustment.diff} m²`
                : '—',
            hasValue: true,
            changed: initialAreaNum !== null && toNum(data.area_sqm_loo ?? measuredNum) !== null && Math.abs(initialAreaNum - toNum(data.area_sqm_loo ?? measuredNum)) >= 0.005,
            tone: diffToneClass(initialAreaNum, toNum(data.area_sqm_loo ?? measuredNum)),
        },
        { label: 'Harga per m²', beforeNum: savedAcct.rent_per_sqm, afterNum: data.rent_per_sqm },
        { label: 'Sewa Bulanan', alwaysShow: true, beforeNum: savedAcct.monthly_rent, afterNum: data.monthly_rent },
        { label: 'Service Charge', beforeNum: savedAcct.service_charge, afterNum: data.service_charge },
        { label: 'Dana Promosi', beforeNum: savedAcct.promotion_fund, afterNum: data.promotion_fund },
        { label: 'Est. Deposit', beforeNum: beforeEstDeposit, afterNum: estDepositRp },
        { label: 'DP Fitout', beforeNum: savedAcct.fitout_dp_amount, afterNum: data.fitout_dp_amount },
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
            ? 'Luas per LOO harus lebih besar dari 0.'
            : null);

    const serverErrorList = [
        'area_sqm_loo', 'rent_per_sqm', 'monthly_rent', 'service_charge',
        'promotion_fund', 'security_deposit', 'fitout_dp_pct', 'fitout_dp_amount',
        'contract_start_date', 'contract_end_date', 'accounting_notes', 'price_adjustment_notes',
    ].map((k) => errors[k]).filter(Boolean);

    const applyNewAreaRecalculation = () => {
        if (measuredNum === null) return;
        const patch = { area_sqm_loo: measuredNum };
        if (effectiveRate > 0) {
            patch.monthly_rent = Math.round(measuredNum * effectiveRate);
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

            {/* Panel Penyesuaian Harga (Ringkas, Visual, Tanpa Paragraf Panjang) */}
            {isPriceAdjustmentMode && (
                <div className="rounded-lg border border-amber-300/80 bg-white overflow-hidden">
                    {/* Header tipis */}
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
                        {/* Strip Delta Luas (3 Angka Visual) */}
                        <dl className="grid grid-cols-3 gap-px overflow-hidden rounded-lg border border-[#D8E1EC] bg-[#D8E1EC]">
                            <div className="bg-[#F7F9FC] px-3 py-2.5">
                                <dt className="text-[11px] font-medium text-slate-500">Luas Awal</dt>
                                <dd className="mt-0.5 font-mono text-sm font-semibold text-slate-700 tabular-nums">
                                    {priceAdjustment.initial_area !== null ? `${priceAdjustment.initial_area} m²` : '—'}
                                </dd>
                            </div>
                            <div className="bg-white px-3 py-2.5">
                                <dt className="text-[11px] font-medium text-slate-500">Hasil Ukur Ulang</dt>
                                <dd className="mt-0.5 font-mono text-sm font-semibold text-[#1B365D] tabular-nums">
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

                        {/* Kedua Berita Acara PDF (Preview & Download) */}
                        <AccountingBaDocuments
                            looId={looId}
                            priceAdjustment={priceAdjustment}
                            onPreview={setBaPreview}
                            compactLabel="Berita Acara (PDF)"
                        />

                        {/* Tabel Pembanding Ringkas */}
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
                            <div className="overflow-x-auto rounded-lg border border-[#D8E1EC]">
                                <table className="w-full text-xs">
                                    <thead>
                                        <tr className="border-b border-[#CBD7E6] bg-white text-left text-[11px] font-semibold text-slate-500">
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
                                        <tr className="border-t border-[#CBD7E6] bg-[#F7F9FC] font-semibold">
                                            <td className="px-3 py-2 text-slate-900">Total / Bln</td>
                                            <td className="px-3 py-2 text-right font-mono text-slate-600 tabular-nums">
                                                {formatRp(beforeTotalMonthly)}
                                            </td>
                                            <td className="px-3 py-2 text-right font-mono text-[#1B365D] tabular-nums">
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

                        {/* Bar Hitung Ulang 1 Baris */}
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

            {/* Banner Sudah Dikonfirmasi (Ringkas + Arsip BA) */}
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

            {/* Form Input Accounting (2 Seksi Bersih tanpa Kotak Bertumpuk) */}
            <fieldset disabled={readOnly} className="space-y-5">
                {/* Seksi 1: Luas & Biaya */}
                <div className="space-y-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Luas &amp; Biaya Sewa
                    </p>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3.5 gap-y-0.5">
                        <FormField label="Luas per LOO" required error={areaMissingError} compact>
                            <UnitNumberInput
                                value={data.area_sqm_loo}
                                onChange={(val) => setField('area_sqm_loo', val)}
                                suffix="m²"
                                step="0.01"
                                error={areaMissingError}
                                disabled={readOnly}
                                placeholder="mis. 71"
                            />
                        </FormField>
                        <FormField label="Harga per m²" error={errors.rent_per_sqm} compact>
                            <CurrencyInput
                                value={data.rent_per_sqm}
                                onChange={(val) => setField('rent_per_sqm', val)}
                                error={errors.rent_per_sqm}
                                disabled={readOnly}
                            />
                        </FormField>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-3.5 gap-y-0.5">
                        <FormField
                            label="Sewa Bulanan"
                            error={errors.monthly_rent}
                            hint={
                                !readOnly && rentSyncDiffers ? (
                                    <button
                                        type="button"
                                        onClick={() => setField('monthly_rent', String(calculatedRentFromArea))}
                                        className="font-semibold text-[#1B365D] hover:underline"
                                    >
                                        Terapkan {formatRp(calculatedRentFromArea)}
                                    </button>
                                ) : undefined
                            }
                            compact
                        >
                            <CurrencyInput
                                value={data.monthly_rent}
                                onChange={(val) => setField('monthly_rent', val)}
                                error={errors.monthly_rent}
                                disabled={readOnly}
                            />
                        </FormField>
                        <FormField label="Service Charge" error={errors.service_charge} compact>
                            <CurrencyInput
                                value={data.service_charge}
                                onChange={(val) => setField('service_charge', val)}
                                error={errors.service_charge}
                                disabled={readOnly}
                            />
                        </FormField>
                        <FormField label="Dana Promosi" error={errors.promotion_fund} compact>
                            <CurrencyInput
                                value={data.promotion_fund}
                                onChange={(val) => setField('promotion_fund', val)}
                                error={errors.promotion_fund}
                                disabled={readOnly}
                            />
                        </FormField>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-x-3.5 gap-y-0.5">
                        <FormField
                            label="Deposit Jaminan"
                            error={errors.security_deposit}
                            hint={estDepositRp !== null ? `Est. ${formatRp(estDepositRp)}` : undefined}
                            compact
                        >
                            <UnitNumberInput
                                value={data.security_deposit}
                                onChange={(val) => setField('security_deposit', val)}
                                suffix="bulan"
                                step="0.01"
                                error={errors.security_deposit}
                                disabled={readOnly}
                                placeholder="mis. 3"
                            />
                        </FormField>
                        <FormField label="DP Fitout (%)" error={errors.fitout_dp_pct} compact>
                            <UnitNumberInput
                                value={data.fitout_dp_pct}
                                onChange={(val) => setField('fitout_dp_pct', val)}
                                suffix="%"
                                step="0.01"
                                error={errors.fitout_dp_pct}
                                disabled={readOnly}
                                placeholder="mis. 20"
                            />
                        </FormField>
                        <FormField label="Nominal DP Fitout" error={errors.fitout_dp_amount} compact>
                            <CurrencyInput
                                value={data.fitout_dp_amount}
                                onChange={(val) => setField('fitout_dp_amount', val)}
                                error={errors.fitout_dp_amount}
                                disabled={readOnly}
                            />
                        </FormField>
                    </div>

                    {/* Ringkasan 1 Baris (Pengganti KPI Duplikat) */}
                    <dl className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 rounded-lg border border-[#D8E1EC] bg-[#F7F9FC] px-3.5 py-2.5 text-xs">
                        <div className="flex items-baseline gap-2">
                            <dt className="text-slate-500">Total Tagihan / Bln</dt>
                            <dd className="font-mono font-semibold text-[#1B365D] tabular-nums">
                                {hasAnyMonthlyComponent ? formatRp(totalMonthlyBill) : '—'}
                            </dd>
                        </div>
                        <div className="flex items-baseline gap-2">
                            <dt className="text-slate-500">Est. Deposit</dt>
                            <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                                {estDepositRp !== null ? formatRp(estDepositRp) : '—'}
                            </dd>
                        </div>
                        <div className="flex items-baseline gap-2">
                            <dt className="text-slate-500">Periode</dt>
                            <dd className="font-mono font-semibold text-slate-900 tabular-nums">
                                {formatContractPeriod(data.contract_start_date, data.contract_end_date)}
                            </dd>
                        </div>
                    </dl>
                </div>

                {/* Seksi 2: Kontrak & Catatan */}
                <div className="border-t border-[#E4EAF2] pt-4 space-y-2.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Periode Kontrak &amp; Catatan
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3.5 gap-y-0.5">
                        <FormField label="Tgl Mulai Kontrak" error={errors.contract_start_date} compact>
                            <DateInput
                                value={data.contract_start_date ?? ''}
                                onChange={(e) => setField('contract_start_date', e.target.value)}
                                error={errors.contract_start_date}
                                disabled={readOnly}
                            />
                        </FormField>
                        <FormField label="Tgl Akhir Kontrak" error={errors.contract_end_date} compact>
                            <DateInput
                                value={data.contract_end_date ?? ''}
                                onChange={(e) => setField('contract_end_date', e.target.value)}
                                error={errors.contract_end_date}
                                disabled={readOnly}
                            />
                        </FormField>
                    </div>
                    <FormField label="Catatan Accounting" error={errors.accounting_notes} compact>
                        <Textarea
                            value={data.accounting_notes ?? ''}
                            onChange={(e) => setField('accounting_notes', e.target.value)}
                            rows={2}
                            disabled={readOnly}
                            error={errors.accounting_notes}
                        />
                    </FormField>
                </div>
            </fieldset>

            {/* Footer Aksi Tunggal */}
            {!readOnly && (
                isPriceAdjustmentMode ? (
                    <div className="border-t border-[#D8E1EC] pt-4 space-y-3">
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
                    <div className="border-t border-[#D8E1EC] pt-4 flex flex-wrap gap-2">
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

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
                    : 'border-slate-300 focus-within:border-[#0F1E36] focus-within:ring-[#0F1E36]/10'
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
                    : 'border-slate-300 focus-within:border-[#0F1E36] focus-within:ring-[#0F1E36]/10'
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

function AccountingBaDocuments({ looId, priceAdjustment, onPreview, variant = 'review' }) {
    if (!priceAdjustment?.pre_handover_submitted) {
        return null;
    }

    const measurementPdfUrl = `/loos/${looId}/fitout/export/pengukuran-ruang`;
    const handoverPdfUrl = `/loos/${looId}/fitout/export/serah-terima-ruang`;
    const photoCount = Number(priceAdjustment.room_photo_count ?? 0);

    const measurementMeta = [
        priceAdjustment.measurement_date ? formatDateID(priceAdjustment.measurement_date) : null,
        priceAdjustment.measured_area !== null && priceAdjustment.measured_area !== undefined
            ? `Luas ${priceAdjustment.measured_area} m²`
            : null,
    ].filter(Boolean).join(' · ');

    const handoverMeta = [
        priceAdjustment.handover_signed_date ? formatDateID(priceAdjustment.handover_signed_date) : null,
        `${photoCount} foto dokumentasi`,
    ].filter(Boolean).join(' · ');

    const isConfirmed = variant === 'confirmed';

    const docs = [
        {
            key: 'measurement',
            title: 'BA Pengukuran Ruang',
            number: priceAdjustment.ba_measurement_number || '—',
            meta: measurementMeta || 'Dokumen hasil ukur ulang ruang',
            url: measurementPdfUrl,
            downloadUrl: `${measurementPdfUrl}?download=1`,
            previewLabel: 'BA Pengukuran Ruang (PDF)',
            previewSubtitle: `No. ${priceAdjustment.ba_measurement_number || '—'}${measurementMeta ? ` · ${measurementMeta}` : ''}`,
        },
        {
            key: 'handover',
            title: 'BA Serah Terima Ruang',
            number: priceAdjustment.ba_handover_number || '—',
            meta: handoverMeta,
            url: handoverPdfUrl,
            downloadUrl: `${handoverPdfUrl}?download=1`,
            previewLabel: 'BA Serah Terima Ruang (PDF)',
            previewSubtitle: `No. ${priceAdjustment.ba_handover_number || '—'} · ${handoverMeta}`,
        },
    ];

    return (
        <div
            className={
                isConfirmed
                    ? 'mt-3 rounded-lg border border-emerald-200/90 bg-white p-3.5 space-y-2.5'
                    : 'rounded-lg border border-amber-200/90 bg-white p-3.5 space-y-2.5'
            }
        >
            <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                    <p className={`text-xs font-semibold ${isConfirmed ? 'text-emerald-950' : 'text-[#1B365D]'}`}>
                        {isConfirmed
                            ? 'Arsip Berita Acara Pengukuran Ulang (PDF)'
                            : 'Dokumen Berita Acara Pengukuran Ulang (Bahan Pertimbangan)'}
                    </p>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                        {isConfirmed
                            ? 'Kedua Berita Acara hasil pengukuran ulang dapat ditinjau ulang atau diunduh sebagai arsip.'
                            : 'Pratinjau kedua Berita Acara dalam format PDF sebagai bahan pertimbangan sebelum konfirmasi harga.'}
                    </p>
                </div>
                <Badge color="blue" size="sm">2 Dokumen PDF</Badge>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {docs.map((doc) => (
                    <div
                        key={doc.key}
                        className="rounded-lg border border-[#D8E1EC] bg-[#F7F9FC] px-3.5 py-3 flex flex-col justify-between gap-2.5"
                    >
                        <div className="min-w-0">
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[11px] font-semibold text-[#1B365D]/85 truncate">
                                    {doc.title}
                                </span>
                                <span className="inline-flex items-center rounded bg-[#EDF3FA] px-1.5 py-0.5 text-[10px] font-semibold text-[#1B365D] shrink-0">
                                    PDF
                                </span>
                            </div>
                            <p className="mt-1 font-mono text-xs font-semibold text-slate-900 tabular-nums truncate">
                                {doc.number}
                            </p>
                            <p className="mt-0.5 text-[11px] text-slate-500 truncate">
                                {doc.meta}
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#E4EAF2]">
                            <button
                                type="button"
                                onClick={() => onPreview({
                                    label: doc.previewLabel,
                                    subtitle: doc.previewSubtitle,
                                    url: doc.url,
                                    downloadUrl: doc.downloadUrl,
                                })}
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#1B365D] bg-[#1B365D] px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-[#142A4A] transition-colors"
                            >
                                <IconFileText className="w-3.5 h-3.5" aria-hidden="true" />
                                Preview PDF
                            </button>
                            <a
                                href={doc.downloadUrl}
                                download
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E1EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#9FB3CC] hover:text-[#1B365D] transition-colors"
                            >
                                <IconDownload className="w-3.5 h-3.5" aria-hidden="true" />
                                Download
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
    const dpPct = toNum(data.fitout_dp_pct);
    const dpAmountNum = toNum(data.fitout_dp_amount);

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

    const comparisonRows = [
        {
            label: 'Luas Area',
            beforeText: initialAreaNum !== null ? `${initialAreaNum} m²` : 'Belum diisi',
            afterText: toNum(data.area_sqm_loo ?? measuredNum) !== null ? `${toNum(data.area_sqm_loo ?? measuredNum)} m²` : '—',
            diffText: priceAdjustment?.diff !== null && priceAdjustment?.diff !== undefined
                ? `${priceAdjustment.diff > 0 ? '+' : ''}${priceAdjustment.diff} m²${priceAdjustment.diff_pct !== null && priceAdjustment.diff_pct !== undefined ? ` (${priceAdjustment.diff_pct > 0 ? '+' : ''}${priceAdjustment.diff_pct}%)` : ''}`
                : '—',
            changed: initialAreaNum !== null && toNum(data.area_sqm_loo ?? measuredNum) !== null && Math.abs(initialAreaNum - toNum(data.area_sqm_loo ?? measuredNum)) >= 0.005,
            tone: diffToneClass(initialAreaNum, toNum(data.area_sqm_loo ?? measuredNum)),
        },
        {
            label: 'Harga per m²',
            beforeNum: savedAcct.rent_per_sqm,
            afterNum: data.rent_per_sqm,
        },
        {
            label: 'Sewa Bulanan',
            beforeNum: savedAcct.monthly_rent,
            afterNum: data.monthly_rent,
        },
        {
            label: 'Service Charge',
            beforeNum: savedAcct.service_charge,
            afterNum: data.service_charge,
        },
        {
            label: 'Dana Promosi',
            beforeNum: savedAcct.promotion_fund,
            afterNum: data.promotion_fund,
        },
        {
            label: 'Est. Deposit Jaminan',
            beforeNum: beforeEstDeposit,
            afterNum: estDepositRp,
        },
        {
            label: 'Nominal DP Fitout',
            beforeNum: savedAcct.fitout_dp_amount,
            afterNum: data.fitout_dp_amount,
        },
    ].map((row) => {
        if (row.beforeText !== undefined) return row;
        const b = toNum(row.beforeNum);
        const a = toNum(row.afterNum);
        return {
            label: row.label,
            beforeText: formatRp(b),
            afterText: formatRp(a),
            diffText: formatDiffRp(b, a),
            changed: b !== null && a !== null && Math.round(b) !== Math.round(a),
            tone: diffToneClass(b, a),
        };
    });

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

    return (
        <div className="space-y-5">
            {serverErrorList.length > 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-xs text-red-700" role="alert">
                    <p className="font-semibold mb-1">Periksa kembali isian berikut:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                        {serverErrorList.map((msg, i) => <li key={i}>{msg}</li>)}
                    </ul>
                </div>
            )}

            {/* KPI Strip Ringkasan Finansial */}
            <dl className="grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-lg border border-[#E2E5EA] bg-[#E2E5EA]">
                <div className={`px-3.5 py-3 ${priceAdjustment?.required ? 'bg-amber-50/70' : 'bg-white'}`}>
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Luas Area LOO</dt>
                    <dd className="mt-1 flex items-baseline gap-1.5">
                        <span className="font-mono text-base font-semibold text-slate-900 tabular-nums">
                            {areaNum !== null ? `${areaNum} m²` : '—'}
                        </span>
                        {priceAdjustment?.required && measuredNum !== null && (
                            <span className="text-[11px] font-medium text-amber-800 tabular-nums">
                                → {measuredNum} m²
                            </span>
                        )}
                    </dd>
                </div>
                <div className="bg-white px-3.5 py-3">
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Total Tagihan / Bln</dt>
                    <dd className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums truncate">
                        {hasAnyMonthlyComponent ? formatRp(totalMonthlyBill) : '—'}
                    </dd>
                </div>
                <div className="bg-white px-3.5 py-3">
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Est. Deposit Jaminan</dt>
                    <dd className="mt-1 flex items-baseline gap-1.5">
                        <span className="font-mono text-base font-semibold text-slate-900 tabular-nums truncate">
                            {estDepositRp !== null ? formatRp(estDepositRp) : '—'}
                        </span>
                        {depositMonths !== null && (
                            <span className="text-[11px] text-slate-500 shrink-0 tabular-nums">({depositMonths} bln)</span>
                        )}
                    </dd>
                </div>
                <div className="bg-white px-3.5 py-3">
                    <dt className="text-[10px] font-semibold uppercase tracking-[0.12em] text-slate-500">Periode Kontrak</dt>
                    <dd className="mt-1 font-mono text-base font-semibold text-slate-900 tabular-nums">
                        {formatContractPeriod(data.contract_start_date, data.contract_end_date)}
                    </dd>
                </div>
            </dl>

            {/* Panel Penyesuaian Harga dari Pengukuran Ulang */}
            {isPriceAdjustmentMode && (
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 sm:p-5 space-y-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <p className="text-xs font-semibold uppercase tracking-wide text-amber-900">
                                    Penyesuaian Harga Hasil Pengukuran Ulang
                                </p>
                                <Badge color="amber" size="sm">Menunggu Konfirmasi</Badge>
                            </div>
                            <p className="text-xs text-amber-900">
                                Luas awal LOO{' '}
                                <span className="font-mono font-semibold tabular-nums">
                                    {priceAdjustment.initial_area !== null ? `${priceAdjustment.initial_area} m²` : 'Belum diisi'}
                                </span>
                                {' → '}
                                Hasil ukur ulang{' '}
                                <span className="font-mono font-semibold tabular-nums">{priceAdjustment.measured_area} m²</span>
                                {priceAdjustment.diff !== null && (
                                    <>
                                        {' '}
                                        (<span className="font-mono font-semibold tabular-nums">
                                            {priceAdjustment.diff > 0 ? `+${priceAdjustment.diff}` : priceAdjustment.diff} m²
                                            {priceAdjustment.diff_pct !== null ? ` / ${priceAdjustment.diff_pct > 0 ? '+' : ''}${priceAdjustment.diff_pct}%` : ''}
                                        </span>)
                                    </>
                                )}
                                .
                            </p>
                            {(priceAdjustment.unit_location || priceAdjustment.measurement_date || priceAdjustment.measured_by) && (
                                <p className="text-[11px] text-amber-800">
                                    {priceAdjustment.unit_location ? `Unit: ${priceAdjustment.unit_location}` : ''}
                                    {priceAdjustment.measurement_date ? `${priceAdjustment.unit_location ? ' · ' : ''}Tgl ukur: ${formatDateID(priceAdjustment.measurement_date)}` : ''}
                                    {priceAdjustment.measured_by ? ` · Oleh ${priceAdjustment.measured_by}` : ''}
                                </p>
                            )}
                        </div>
                        <Link
                            href={`/loos/${looId}/fitout?step=pre_handover`}
                            className="inline-flex items-center rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-50 transition-colors shrink-0"
                        >
                            Lihat Pengukuran Ulang →
                        </Link>
                    </div>

                    {/* Dokumen Berita Acara (Preview & Download PDF) */}
                    <AccountingBaDocuments
                        looId={looId}
                        priceAdjustment={priceAdjustment}
                        onPreview={setBaPreview}
                        variant="review"
                    />

                    {/* Tabel Pembanding Sebelum vs Sesudah */}
                    <div className="overflow-x-auto rounded-lg border border-amber-200 bg-white">
                        <table className="w-full text-xs">
                            <thead>
                                <tr className="border-b border-slate-200 bg-slate-50 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-600">
                                    <th className="px-3.5 py-2.5">Komponen Biaya</th>
                                    <th className="px-3.5 py-2.5 text-right">Sebelum (LOO Awal)</th>
                                    <th className="px-3.5 py-2.5 text-right">Sesudah (Draft Baru)</th>
                                    <th className="px-3.5 py-2.5 text-right">Selisih</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                                {comparisonRows.map((row) => (
                                    <tr key={row.label} className={row.changed ? 'bg-amber-50/40' : undefined}>
                                        <td className="px-3.5 py-2 font-medium text-slate-700">{row.label}</td>
                                        <td className="px-3.5 py-2 text-right font-mono text-slate-500 tabular-nums">{row.beforeText}</td>
                                        <td className="px-3.5 py-2 text-right font-mono font-semibold text-slate-900 tabular-nums">{row.afterText}</td>
                                        <td className={`px-3.5 py-2 text-right font-mono font-medium tabular-nums ${row.tone}`}>{row.diffText}</td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr className="border-t-2 border-slate-200 bg-slate-50/80 font-semibold">
                                    <td className="px-3.5 py-2.5 text-slate-900">Total Tagihan Bulanan</td>
                                    <td className="px-3.5 py-2.5 text-right font-mono text-slate-600 tabular-nums">
                                        {formatRp(beforeTotalMonthly)}
                                    </td>
                                    <td className="px-3.5 py-2.5 text-right font-mono text-[#0F1E36] tabular-nums">
                                        {hasAnyMonthlyComponent ? formatRp(totalMonthlyBill) : '—'}
                                    </td>
                                    <td className={`px-3.5 py-2.5 text-right font-mono tabular-nums ${diffToneClass(beforeTotalMonthly, hasAnyMonthlyComponent ? totalMonthlyBill : null)}`}>
                                        {formatDiffRp(beforeTotalMonthly, hasAnyMonthlyComponent ? totalMonthlyBill : null)}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>

                    {/* Opsi & Tombol Hitung Ulang */}
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-amber-200/80 bg-white px-3.5 py-3">
                        <div className="space-y-1.5">
                            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-700">
                                {areaRatio !== null && hasSavedServiceCharge && (
                                    <label className="inline-flex items-center gap-1.5 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={proRateServiceCharge}
                                            onChange={(e) => setProRateServiceCharge(e.target.checked)}
                                            className="h-3.5 w-3.5 rounded border-slate-300 text-[#0F1E36]"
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
                                            className="h-3.5 w-3.5 rounded border-slate-300 text-[#0F1E36]"
                                        />
                                        <span>Pro-rata Nominal DP Fitout</span>
                                    </label>
                                )}
                                {(!areaRatio || (!hasSavedServiceCharge && !hasSavedFitoutDp)) && (
                                    <span className="text-[11px] text-slate-500">
                                        {effectiveRate > 0
                                            ? `Tarif efektif acuan: ${formatRp(effectiveRate)}/m²`
                                            : 'Terapkan luas hasil ukur ulang lalu sesuaikan tarif di bawah.'}
                                    </span>
                                )}
                            </div>
                        </div>
                        <Button type="button" variant="secondary" size="sm" onClick={applyNewAreaRecalculation} className="shrink-0">
                            <IconRefresh className="w-3.5 h-3.5" aria-hidden="true" />
                            Terapkan Luas Baru{effectiveRate > 0 ? ' & Hitung Ulang Sewa' : ''}
                        </Button>
                    </div>
                </div>
            )}

            {/* Banner Sudah Dikonfirmasi */}
            {priceAdjustment?.confirmed && !priceAdjustment?.required && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900">
                    <p className="font-semibold">Penyesuaian harga sudah dikonfirmasi</p>
                    <p className="mt-0.5">
                        {priceAdjustment.initial_area !== null ? (
                            <>
                                Luas awal <span className="font-mono font-semibold tabular-nums">{priceAdjustment.initial_area} m²</span> → luas final{' '}
                            </>
                        ) : 'Luas final '}
                        <span className="font-mono font-semibold tabular-nums">{priceAdjustment.confirmed_area} m²</span>
                        {priceAdjustment.confirmed_by ? ` · ${priceAdjustment.confirmed_by}` : ''}
                        {priceAdjustment.confirmed_at ? ` · ${formatDateTimeShortID(priceAdjustment.confirmed_at)}` : ''}
                    </p>
                    {priceAdjustment.notes && (
                        <p className="mt-1 text-emerald-800">Catatan: {priceAdjustment.notes}</p>
                    )}
                    <AccountingBaDocuments
                        looId={looId}
                        priceAdjustment={priceAdjustment}
                        onPreview={setBaPreview}
                        variant="confirmed"
                    />
                </div>
            )}

            {/* 1. Luas & Tarif Sewa Dasar */}
            <fieldset disabled={readOnly} className="rounded-lg border border-[#E2E5EA] bg-white p-4 space-y-3">
                <legend className="px-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#0F1E36]">
                    1. Luas &amp; Tarif Sewa Dasar
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

                {calculatedRentFromArea !== null && !readOnly && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs">
                        <span className="text-slate-600">
                            Kalkulasi otomatis ({areaNum} m² × {formatRp(rateNum)}):{' '}
                            <span className="font-mono font-semibold text-slate-900 tabular-nums">{formatRp(calculatedRentFromArea)}</span>
                        </span>
                        {rentSyncDiffers ? (
                            <button
                                type="button"
                                onClick={() => setField('monthly_rent', String(calculatedRentFromArea))}
                                className="font-semibold text-[#0F1E36] underline underline-offset-2 hover:text-[#1a2f52]"
                            >
                                Terapkan ke Sewa Bulanan
                            </button>
                        ) : (
                            <Badge color="green" size="sm">Sesuai Sewa Bulanan</Badge>
                        )}
                    </div>
                )}
            </fieldset>

            {/* 2. Komponen Biaya Bulanan */}
            <fieldset disabled={readOnly} className="rounded-lg border border-[#E2E5EA] bg-white p-4 space-y-3">
                <legend className="px-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#0F1E36]">
                    2. Komponen Biaya Bulanan
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <FormField label="Sewa Bulanan" error={errors.monthly_rent} compact>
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
                <div className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs">
                    <span className="font-medium text-slate-600">Total Tagihan Rutin Bulanan</span>
                    <span className="font-mono text-sm font-semibold text-[#0F1E36] tabular-nums">
                        {hasAnyMonthlyComponent ? formatRp(totalMonthlyBill) : '—'}
                    </span>
                </div>
            </fieldset>

            {/* 3. Jaminan & DP Fitout */}
            <fieldset disabled={readOnly} className="rounded-lg border border-[#E2E5EA] bg-white p-4 space-y-3">
                <legend className="px-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#0F1E36]">
                    3. Jaminan &amp; DP Fitout
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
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
            </fieldset>

            {/* 4. Periode Kontrak & Catatan */}
            <fieldset disabled={readOnly} className="rounded-lg border border-[#E2E5EA] bg-white p-4 space-y-3">
                <legend className="px-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#0F1E36]">
                    4. Periode Kontrak &amp; Catatan
                </legend>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                        rows={3}
                        disabled={readOnly}
                        error={errors.accounting_notes}
                    />
                </FormField>
            </fieldset>

            {/* Footer Aksi */}
            {!readOnly && (
                isPriceAdjustmentMode ? (
                    <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-3">
                        <div>
                            <label htmlFor="price-adjustment-notes" className="block text-xs font-semibold text-amber-950 mb-1">
                                Catatan Konfirmasi Penyesuaian Harga (opsional)
                            </label>
                            <textarea
                                id="price-adjustment-notes"
                                rows={2}
                                value={adjustmentNotes}
                                onChange={(e) => setAdjustmentNotes(e.target.value)}
                                placeholder="Catatan hasil penyesuaian harga / kesepakatan ulang dengan tenant..."
                                className="w-full rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs text-slate-900 focus:outline-none focus:ring-2 focus:ring-amber-400"
                            />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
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
                                Simpan &amp; Konfirmasi Penyesuaian Harga
                            </Button>
                        </div>
                    </div>
                ) : (
                    <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-200">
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

import { useEffect, useMemo, useState } from 'react';
import { usePage } from '@inertiajs/react';
import Badge from '@/Components/Badge';
import Button from '@/Components/Form/Button';
import DateInput from '@/Components/Form/DateInput';
import FormField from '@/Components/Form/FormField';
import MultiSelect from '@/Components/Form/MultiSelect';
import SelectInput from '@/Components/Form/SelectInput';
import TextInput from '@/Components/Form/TextInput';
import Textarea from '@/Components/Form/Textarea';
import { formatDateID } from '@/utils/format';

const TENANT_FIELD_KEYS = [
    'brand_name',
    'trade_name',
    'tenant_category_id',
    'business_category',
    'product_categories',
    'unit_group_id',
    'unit_ids',
    'opening_target_date',
    'contact_person_name',
    'contact_person_phone',
    'contact_person_email',
    'emergency_contact_name',
    'emergency_contact_phone',
    'operating_hours_start',
    'operating_hours_end',
    'tenant_mgmt_notes',
];

// Cache paket tenant dari opsi unit yang sudah dimuat supaya unit paket
// selalu ikut terpilih/dilepas utuh tanpa lintas LOO.
const unitPackageRegistry = new Map();

function rememberPackages(looId, options = []) {
    if (!looId) return;

    options.forEach((o) => {
        const keyId = o.value ?? o.id;
        const pkg = o.package ?? [];
        if (keyId === undefined || keyId === null || !Array.isArray(pkg) || pkg.length < 2) {
            return;
        }
        const ids = pkg.map((p) => (typeof p === 'object' ? String(p.id) : String(p)));
        unitPackageRegistry.set(`${looId}:${String(keyId)}`, ids);
    });
}

function packageForUnit(looId, unitId) {
    return unitPackageRegistry.get(`${looId}:${String(unitId)}`) ?? [];
}

function fetchUnitOptions(looId) {
    return async (q) => {
        const res = await fetch(`/loos/${looId}/units?search=${encodeURIComponent(q)}`, {
            headers: { Accept: 'application/json' },
        });
        if (!res.ok) return [];
        const mapped = (await res.json()).map((o) => ({
            value: String(o.id),
            label: o.tenant_name ? `${o.name} · ${o.tenant_name}` : o.name,
            package: (o.package ?? []).map((p) => String(p.id)),
            packageLabels: Object.fromEntries((o.package ?? []).map((p) => [String(p.id), p.name])),
        }));
        rememberPackages(looId, mapped);

        return mapped;
    };
}

function formatOperatingHours(start, end) {
    const s = start ? String(start).slice(0, 5) : '';
    const e = end ? String(end).slice(0, 5) : '';
    if (s && e) return `${s} – ${e} WIB`;
    if (s) return `Mulai ${s} WIB`;
    if (e) return `Selesai ${e} WIB`;
    return '—';
}

export default function LooTenantForm({
    looId,
    section = null,
    options = {},
    unitCodes = [],
    unitGroupName = null,
    tenantCategoryName = null,
    submitting = false,
    readOnly = false,
    onSubmit = null,
}) {
    const { errors = {} } = usePage().props;
    const initial = section?.data ?? {};

    const [data, setData] = useState(() => ({ ...initial }));
    const [clientUnitError, setClientUnitError] = useState(null);

    useEffect(() => {
        setData({ ...(section?.data ?? {}) });
        setClientUnitError(null);
    }, [section?.id, section?.filled_at, section?.submitted_at, section?.data]);

    const unitOptions = useMemo(() => options?.units ?? [], [options?.units]);
    const unitGroups = useMemo(() => options?.unitGroups ?? [], [options?.unitGroups]);
    const tenantCategories = useMemo(() => options?.tenantCategories ?? [], [options?.tenantCategories]);
    const productCategories = useMemo(() => options?.productCategories ?? [], [options?.productCategories]);

    useEffect(() => {
        rememberPackages(looId, unitOptions);
    }, [looId, unitOptions]);

    const mappedUnitOptions = useMemo(
        () => unitOptions.map((o) => ({
            value: String(o.id),
            label: o.tenant_name ? `${o.name} · ${o.tenant_name}` : o.name,
            package: (o.package ?? []).map((p) => String(p.id)),
            packageLabels: Object.fromEntries((o.package ?? []).map((p) => [String(p.id), p.name])),
        })),
        [unitOptions]
    );

    const setField = (key, value) => setData((prev) => ({ ...prev, [key]: value }));

    const handleUnitGroupChange = (value) => {
        const group = unitGroups.find((g) => String(g.id) === String(value));
        setData((prev) => ({
            ...prev,
            unit_group_id: value,
            unit_ids: group ? (group.unit_ids ?? []).map(String) : [],
        }));
        setClientUnitError(null);
    };

    const handleUnitIdsChange = (value) => {
        const prev = (Array.isArray(data.unit_ids) ? data.unit_ids : []).map(String);
        const next = (Array.isArray(value) ? value : []).map(String);
        const nextSet = new Set(next);
        const removed = prev.filter((id) => !nextSet.has(id));
        let result = [...next];

        if (removed.length > 0 && next.length < prev.length) {
            removed.forEach((id) => {
                const pkg = packageForUnit(looId, id);
                if (pkg.length < 2) return;
                const drop = new Set(pkg);
                result = result.filter((v) => !drop.has(v));
            });
        } else {
            next.forEach((id) => {
                const pkg = packageForUnit(looId, id);
                if (pkg.length < 2) return;
                pkg.forEach((p) => {
                    if (!result.includes(p)) result.push(p);
                });
            });
        }

        setField('unit_ids', result);
        if (result.length > 0) setClientUnitError(null);
    };

    const selectedProducts = Array.isArray(data.product_categories) ? data.product_categories : [];
    const selectedProductStr = new Set(selectedProducts.map(String));

    const toggleProductCategory = (id) => {
        const strId = String(id);
        const next = selectedProductStr.has(strId)
            ? selectedProducts.filter((v) => String(v) !== strId)
            : [...selectedProducts, id];
        setField('product_categories', next);
    };

    const selectedGroup = unitGroups.find((g) => String(g.id) === String(data.unit_group_id ?? ''));
    const resolvedGroupName = selectedGroup?.name ?? unitGroupName ?? null;

    const matchedCategory = tenantCategories.find((c) => String(c.id) === String(data.tenant_category_id ?? ''));
    const resolvedTenantCategoryName = matchedCategory?.name ?? tenantCategoryName ?? null;
    const isAnchorCategory = String(resolvedTenantCategoryName ?? '').trim().toLowerCase().includes('anchor');

    const selectedProductLabels = productCategories
        .filter((o) => selectedProductStr.has(String(o.id)))
        .map((o) => o.name);

    const unitLabelById = useMemo(
        () => Object.fromEntries(unitOptions.map((u) => [String(u.id), u.name])),
        [unitOptions]
    );

    const selectedUnitIds = (Array.isArray(data.unit_ids) ? data.unit_ids : []).map(String);
    const resolvedUnitLabels = (() => {
        if (selectedGroup?.units_label) {
            return String(selectedGroup.units_label).split(',').map((s) => s.trim()).filter(Boolean);
        }
        const fromOptions = selectedUnitIds
            .map((id) => unitLabelById[id])
            .filter(Boolean);
        if (fromOptions.length > 0) return fromOptions;
        return Array.isArray(unitCodes) ? unitCodes : [];
    })();

    const hasActivePackage = !data.unit_group_id
        && selectedUnitIds.some((id) => packageForUnit(looId, id).length >= 2);

    const operatingHoursText = formatOperatingHours(data.operating_hours_start, data.operating_hours_end);

    // Mode A: Read-Only Summary (Opsi 2A)
    if (readOnly) {
        return (
            <div className="space-y-4">
                {/* Strip Ringkas */}
                <div className="grid grid-cols-1 sm:grid-cols-3 rounded-lg border border-[#E4E4E7] bg-white divide-y sm:divide-y-0 sm:divide-x divide-[#ECECEF]">
                    <div className="min-w-0 p-3.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Brand / Perusahaan</p>
                        <p className="mt-0.5 text-sm font-semibold text-slate-900 truncate">
                            {initial.brand_name || '—'}
                        </p>
                        {initial.trade_name && (
                            <p className="text-[11px] text-slate-500 truncate">{initial.trade_name}</p>
                        )}
                    </div>

                    <div className="min-w-0 p-3.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Unit &amp; Area</p>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                            {resolvedUnitLabels.length > 0 ? (
                                resolvedUnitLabels.map((code) => (
                                    <Badge key={code} color="blue" size="sm">
                                        <span className="font-mono tabular-nums">{code}</span>
                                    </Badge>
                                ))
                            ) : (
                                <span className="text-xs text-slate-400">—</span>
                            )}
                        </div>
                        {resolvedGroupName && (
                            <p className="mt-1 text-[11px] text-slate-500 truncate">
                                Area Gabungan: <span className="font-medium text-slate-700">{resolvedGroupName}</span>
                            </p>
                        )}
                    </div>

                    <div className="min-w-0 p-3.5">
                        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Target Opening &amp; Jam</p>
                        <p className="mt-0.5 text-sm font-semibold text-slate-900">
                            {initial.opening_target_date ? formatDateID(initial.opening_target_date) : '—'}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                            {operatingHoursText}
                        </p>
                    </div>
                </div>

                {/* Identitas & Kategori Usaha */}
                <div className="space-y-3 pt-1">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Identitas &amp; Kategori Usaha
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                        <div className="flex items-center justify-between gap-3 py-1 border-b border-slate-100 sm:border-b-0">
                            <span className="text-slate-500">Kategori Tenant</span>
                            <span className="flex items-center gap-1.5 font-medium text-slate-900">
                                {resolvedTenantCategoryName || '—'}
                                {isAnchorCategory && <Badge color="blue" size="sm">Anchor</Badge>}
                            </span>
                        </div>
                        <div className="flex items-center justify-between gap-3 py-1">
                            <span className="text-slate-500">Kategori Bisnis</span>
                            <span className="font-medium text-slate-900">{initial.business_category || '—'}</span>
                        </div>
                    </div>
                    <div className="pt-2 border-t border-[#ECECEF]">
                        <p className="text-[11px] font-medium text-slate-500 mb-1.5">Kategori Produk</p>
                        {selectedProductLabels.length > 0 ? (
                            <div className="flex flex-wrap gap-1.5">
                                {selectedProductLabels.map((name) => (
                                    <span
                                        key={name}
                                        className="inline-flex items-center rounded-full border border-[#E4E4E7] bg-white px-2.5 py-0.5 text-xs font-medium text-slate-700"
                                    >
                                        {name}
                                    </span>
                                ))}
                            </div>
                        ) : (
                            <span className="text-xs text-slate-400">—</span>
                        )}
                    </div>
                </div>

                {/* 2 Kartu Kontak Bersebelahan (Hairline Ledger) */}
                <div className="border-t border-[#ECECEF] pt-4 grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-0 sm:divide-x sm:divide-[#ECECEF]">
                    <div className="sm:pr-5 space-y-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Contact Person (Operasional)
                        </p>
                        <dl className="divide-y divide-slate-100 text-xs">
                            <div className="flex items-center justify-between gap-3 py-1.5">
                                <dt className="text-slate-500">Nama</dt>
                                <dd className="font-medium text-slate-900 text-right">{initial.contact_person_name || '—'}</dd>
                            </div>
                            <div className="flex items-center justify-between gap-3 py-1.5">
                                <dt className="text-slate-500">No. Telepon</dt>
                                <dd className="font-mono font-medium text-slate-900 tabular-nums text-right">
                                    {initial.contact_person_phone || '—'}
                                </dd>
                            </div>
                            <div className="flex items-center justify-between gap-3 py-1.5">
                                <dt className="text-slate-500">Email</dt>
                                <dd className="font-medium text-slate-900 text-right break-all">
                                    {initial.contact_person_email || '—'}
                                </dd>
                            </div>
                        </dl>
                    </div>

                    <div className="sm:pl-5 space-y-2.5">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            Kontak Darurat (Emergency)
                        </p>
                        <dl className="divide-y divide-slate-100 text-xs">
                            <div className="flex items-center justify-between gap-3 py-1.5">
                                <dt className="text-slate-500">Nama</dt>
                                <dd className="font-medium text-slate-900 text-right">{initial.emergency_contact_name || '—'}</dd>
                            </div>
                            <div className="flex items-center justify-between gap-3 py-1.5">
                                <dt className="text-slate-500">No. Telepon</dt>
                                <dd className="font-mono font-medium text-slate-900 tabular-nums text-right">
                                    {initial.emergency_contact_phone || '—'}
                                </dd>
                            </div>
                        </dl>
                    </div>
                </div>

                {initial.tenant_mgmt_notes && (
                    <div className="border-t border-[#ECECEF] pt-4 text-xs text-slate-700 leading-relaxed">
                        <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                            Catatan Tenant Mgmt
                        </p>
                        <p className="whitespace-pre-line">{initial.tenant_mgmt_notes}</p>
                    </div>
                )}
            </div>
        );
    }

    // Mode B: Edit Mode
    const serverErrorList = TENANT_FIELD_KEYS.map((k) => errors[k]).filter(Boolean);
    const hoursError = errors.operating_hours_start || errors.operating_hours_end || null;

    const handleSubmitClick = () => {
        if (selectedUnitIds.length === 0) {
            setClientUnitError('Pilih minimal satu unit atau Area Gabungan.');
            return;
        }
        onSubmit?.({ data, files: {} }, true);
    };

    return (
        <div className="space-y-5">
            {serverErrorList.length > 0 && (
                <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700" role="alert">
                    <p className="font-semibold mb-1">Periksa kembali isian berikut:</p>
                    <ul className="list-disc pl-4 space-y-0.5">
                        {serverErrorList.map((msg, i) => (
                            <li key={i}>{msg}</li>
                        ))}
                    </ul>
                </div>
            )}

            {/* Blok 1: Identitas & Kategori Usaha */}
            <div className="space-y-3.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Identitas &amp; Kategori Usaha
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField
                        label="Nama Brand / Toko"
                        compact
                        className="mb-0"
                        error={errors.brand_name}
                        id="tenant-brand_name"
                    >
                        <TextInput
                            id="tenant-brand_name"
                            value={data.brand_name ?? ''}
                            onChange={(e) => setField('brand_name', e.target.value)}
                            error={errors.brand_name}
                            placeholder="Nama brand / gerai di mal"
                        />
                    </FormField>

                    <FormField
                        label="Nama Dagang / Merk"
                        compact
                        className="mb-0"
                        error={errors.trade_name}
                        id="tenant-trade_name"
                    >
                        <TextInput
                            id="tenant-trade_name"
                            value={data.trade_name ?? ''}
                            onChange={(e) => setField('trade_name', e.target.value)}
                            error={errors.trade_name}
                            placeholder="Opsional — jika berbeda dari nama brand/gerai"
                        />
                    </FormField>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                        <FormField
                            label="Kategori Tenant"
                            compact
                            className="mb-0"
                            error={errors.tenant_category_id}
                            id="tenant-tenant_category_id"
                        >
                            <SelectInput
                                id="tenant-tenant_category_id"
                                value={data.tenant_category_id ?? ''}
                                onChange={(e) => setField('tenant_category_id', e.target.value)}
                                error={errors.tenant_category_id}
                            >
                                <option value="">Pilih...</option>
                                {tenantCategories.map((c) => (
                                    <option key={c.id} value={c.id}>{c.name}</option>
                                ))}
                            </SelectInput>
                        </FormField>
                        {isAnchorCategory && (
                            <p className="mt-1.5 flex items-center gap-1.5 text-[11px] text-slate-600">
                                <span className="h-1.5 w-1.5 rounded-full bg-[#1B365D] shrink-0" aria-hidden="true" />
                                <span>Kategori <strong className="font-semibold text-slate-900">Anchor</strong> mengaktifkan opsi Revenue Sharing (%) di tab Accounting.</span>
                            </p>
                        )}
                    </div>

                    <FormField
                        label="Kategori Bisnis"
                        compact
                        className="mb-0"
                        error={errors.business_category}
                        id="tenant-business_category"
                    >
                        <TextInput
                            id="tenant-business_category"
                            value={data.business_category ?? ''}
                            onChange={(e) => setField('business_category', e.target.value)}
                            error={errors.business_category}
                            placeholder="Contoh: F&B, Fashion, Lifestyle"
                        />
                    </FormField>
                </div>

                {/* Kategori Produk full width */}
                <div className="pt-1 border-t border-slate-100">
                    <div className="flex items-center justify-between gap-2 mb-2">
                        <span className="text-xs font-medium text-slate-700">Kategori Produk</span>
                        {selectedProductStr.size > 0 && (
                            <Badge color="blue" size="sm">
                                <span className="font-mono tabular-nums">{selectedProductStr.size}</span> dipilih
                            </Badge>
                        )}
                    </div>
                    {productCategories.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                            {productCategories.map((opt) => {
                                const on = selectedProductStr.has(String(opt.id));
                                return (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        aria-pressed={on}
                                        onClick={() => toggleProductCategory(opt.id)}
                                        className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                                            on
                                                ? 'bg-[#1B365D] text-white border-[#1B365D]'
                                                : 'bg-white text-slate-600 border-slate-200 hover:border-slate-300 hover:text-slate-900'
                                        }`}
                                    >
                                        {opt.name}
                                    </button>
                                );
                            })}
                        </div>
                    ) : (
                        <p className="text-xs text-slate-400">Belum ada daftar kategori produk.</p>
                    )}
                    {errors.product_categories && (
                        <p className="text-xs text-red-600 mt-1 flex items-center gap-1" role="alert">
                            <span aria-hidden="true">⚠</span> {errors.product_categories}
                        </p>
                    )}
                </div>
            </div>

            {/* Blok 2: Penempatan Unit & Jadwal Operasional */}
            <div className="border-t border-[#ECECEF] pt-5 space-y-4">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                    Penempatan Unit &amp; Operasional
                </p>

                <div className="space-y-3">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <FormField
                            label="Area Gabungan (opsional)"
                            compact
                            className="mb-0"
                            error={errors.unit_group_id}
                            id="tenant-unit_group_id"
                        >
                            <SelectInput
                                id="tenant-unit_group_id"
                                value={data.unit_group_id ?? ''}
                                onChange={(e) => handleUnitGroupChange(e.target.value)}
                                error={errors.unit_group_id}
                            >
                                <option value="">Pilih manual per unit...</option>
                                {unitGroups.map((g) => (
                                    <option key={g.id} value={g.id}>
                                        {g.units_label ? `${g.name} · ${g.units_label}` : g.name}
                                    </option>
                                ))}
                            </SelectInput>
                        </FormField>

                        <FormField
                            label="Unit"
                            required
                            compact
                            className="mb-0"
                            error={errors.unit_ids || clientUnitError}
                        >
                            <MultiSelect
                                value={selectedUnitIds}
                                options={mappedUnitOptions}
                                onChange={handleUnitIdsChange}
                                disabled={Boolean(data.unit_group_id)}
                                error={errors.unit_ids || clientUnitError}
                                placeholder="Cari atau pilih unit..."
                                fetchOptions={looId ? fetchUnitOptions(looId) : null}
                            />
                        </FormField>
                    </div>

                    {selectedGroup && (
                        <p className="flex items-start gap-2 text-xs text-slate-600">
                            <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-slate-400 shrink-0" aria-hidden="true" />
                            <span>
                                Unit otomatis terkunci mengikuti Area Gabungan{' '}
                                <strong className="font-semibold text-slate-900">{selectedGroup.name}</strong>
                                {selectedGroup.units_label ? ` (${selectedGroup.units_label})` : ''}.{' '}
                                Kosongkan Area Gabungan jika ingin memilih unit manual.
                            </span>
                        </p>
                    )}

                    {hasActivePackage && (
                        <p className="flex items-center gap-2 text-xs text-slate-500">
                            <span className="h-1.5 w-1.5 rounded-full bg-slate-400 shrink-0" aria-hidden="true" />
                            <span>Unit yang tergabung dalam paket tenant yang sama otomatis dipilih dan dilepas secara bersamaan.</span>
                        </p>
                    )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <FormField
                        label="Target Opening"
                        compact
                        className="mb-0"
                        error={errors.opening_target_date}
                        id="tenant-opening_target_date"
                    >
                        <DateInput
                            id="tenant-opening_target_date"
                            value={data.opening_target_date ?? ''}
                            onChange={(e) => setField('opening_target_date', e.target.value)}
                            error={errors.opening_target_date}
                        />
                    </FormField>

                    <FormField
                        label="Jam Operasional"
                        compact
                        className="mb-0"
                        error={hoursError}
                    >
                        <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-2">
                            <TextInput
                                type="time"
                                aria-label="Jam Operasional Mulai"
                                value={data.operating_hours_start ?? ''}
                                onChange={(e) => setField('operating_hours_start', e.target.value)}
                                error={errors.operating_hours_start}
                            />
                            <span className="text-xs font-medium text-slate-400 select-none">–</span>
                            <TextInput
                                type="time"
                                aria-label="Jam Operasional Selesai"
                                value={data.operating_hours_end ?? ''}
                                onChange={(e) => setField('operating_hours_end', e.target.value)}
                                error={errors.operating_hours_end}
                            />
                        </div>
                    </FormField>
                </div>
            </div>

            {/* Blok 3: Kontak Tenant (2 Kolom Dipisah Hairline Vertikal) */}
            <div className="border-t border-[#ECECEF] pt-5 grid grid-cols-1 sm:grid-cols-2 gap-5 sm:gap-0 sm:divide-x sm:divide-[#ECECEF]">
                <div className="sm:pr-5 space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Contact Person (Operasional)
                    </p>
                    <FormField
                        label="Nama"
                        compact
                        className="mb-0"
                        error={errors.contact_person_name}
                        id="tenant-contact_person_name"
                    >
                        <TextInput
                            id="tenant-contact_person_name"
                            value={data.contact_person_name ?? ''}
                            onChange={(e) => setField('contact_person_name', e.target.value)}
                            error={errors.contact_person_name}
                        />
                    </FormField>
                    <FormField
                        label="No. Telepon"
                        compact
                        className="mb-0"
                        error={errors.contact_person_phone}
                        id="tenant-contact_person_phone"
                    >
                        <TextInput
                            id="tenant-contact_person_phone"
                            inputMode="tel"
                            value={data.contact_person_phone ?? ''}
                            onChange={(e) => setField('contact_person_phone', e.target.value)}
                            error={errors.contact_person_phone}
                        />
                    </FormField>
                    <FormField
                        label="Email"
                        compact
                        className="mb-0"
                        error={errors.contact_person_email}
                        id="tenant-contact_person_email"
                    >
                        <TextInput
                            id="tenant-contact_person_email"
                            type="email"
                            value={data.contact_person_email ?? ''}
                            onChange={(e) => setField('contact_person_email', e.target.value)}
                            error={errors.contact_person_email}
                        />
                    </FormField>
                </div>

                <div className="sm:pl-5 space-y-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                        Kontak Darurat (Emergency)
                    </p>
                    <FormField
                        label="Nama"
                        compact
                        className="mb-0"
                        error={errors.emergency_contact_name}
                        id="tenant-emergency_contact_name"
                    >
                        <TextInput
                            id="tenant-emergency_contact_name"
                            value={data.emergency_contact_name ?? ''}
                            onChange={(e) => setField('emergency_contact_name', e.target.value)}
                            error={errors.emergency_contact_name}
                        />
                    </FormField>
                    <FormField
                        label="No. Telepon"
                        compact
                        className="mb-0"
                        error={errors.emergency_contact_phone}
                        id="tenant-emergency_contact_phone"
                    >
                        <TextInput
                            id="tenant-emergency_contact_phone"
                            inputMode="tel"
                            value={data.emergency_contact_phone ?? ''}
                            onChange={(e) => setField('emergency_contact_phone', e.target.value)}
                            error={errors.emergency_contact_phone}
                        />
                    </FormField>
                </div>
            </div>

            {/* Blok 4: Catatan */}
            <div className="border-t border-[#ECECEF] pt-5">
                <FormField
                    label="Catatan Tenant Mgmt"
                    compact
                    className="mb-0"
                    error={errors.tenant_mgmt_notes}
                    id="tenant-tenant_mgmt_notes"
                >
                    <Textarea
                        id="tenant-tenant_mgmt_notes"
                        value={data.tenant_mgmt_notes ?? ''}
                        onChange={(e) => setField('tenant_mgmt_notes', e.target.value)}
                        rows={2}
                        error={errors.tenant_mgmt_notes}
                    />
                </FormField>
            </div>

            {/* Footer Aksi */}
            <div className="border-t border-[#E4E4E7] pt-4 flex flex-wrap gap-2">
                <Button type="button" onClick={() => onSubmit?.({ data, files: {} }, false)} loading={submitting}>
                    Simpan Draft
                </Button>
                <Button type="button" variant="success" onClick={handleSubmitClick} loading={submitting}>
                    Submit Section
                </Button>
            </div>
        </div>
    );
}

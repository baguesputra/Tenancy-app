import { Head, Link, router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import Badge from '@/Components/Badge';
import ConfirmModal, { ConfirmRow } from '@/Components/ConfirmModal';
import DataTable from '@/Components/DataTable';
import EmptyState from '@/Components/EmptyState';
import { FilterReset } from '@/Components/FilterBar';
import SelectInput from '@/Components/Form/SelectInput';
import TextInput from '@/Components/Form/TextInput';
import Pagination from '@/Components/Pagination';
import PageHeader from '@/Components/Settings/PageHeader';
import TenantEditSlideOver from '@/Components/Tenants/TenantEditSlideOver';
import {
    IconAlert,
    IconArrowRight,
    IconClipboard,
    IconDownload,
    IconEdit,
    IconSearch,
} from '@/Components/Icons';
import useCan from '@/hooks/useCan';
import { buildExportUrl } from '@/utils/exportUrl';
import initials from '@/utils/initials';

function remainingDays(endDate) {
    if (!endDate) return null;
    const end = new Date(`${String(endDate).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(end.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.round((end.getTime() - today.getTime()) / 86400000);
}

function LeaseHint({ days }) {
    if (days === null || days > 90) return null;
    if (days < 0) {
        return <span className="mt-0.5 block text-[11px] font-semibold text-[#D64545]">Kontrak berakhir {Math.abs(days)} hr lalu</span>;
    }
    if (days === 0) {
        return <span className="mt-0.5 block text-[11px] font-semibold text-[#D64545]">Kontrak berakhir hari ini</span>;
    }
    return (
        <span className={`mt-0.5 block font-mono text-[11px] font-semibold ${days <= 30 ? 'text-[#D64545]' : 'text-amber-700'}`}>
            Sisa {days} hari
        </span>
    );
}

function TenantAvatar({ logoUrl, name, sizeClass = 'h-9 w-9' }) {
    if (logoUrl) {
        return (
            <img
                src={logoUrl}
                alt={`Logo ${name}`}
                className={`${sizeClass} shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-0.5`}
                loading="lazy"
            />
        );
    }

    return (
        <span
            className={`${sizeClass} flex shrink-0 items-center justify-center rounded-lg bg-[#1B365D] text-xs font-semibold tracking-wider text-white`}
            aria-hidden="true"
        >
            {initials(name)}
        </span>
    );
}

export default function Index({
    tenants,
    filters = {},
    tenantCategories = [],
    productCategories = [],
    branches = [],
    canPickBranch = false,
    tenantScope = {},
    summary = { total: 0, active: 0, inactive: 0, pending_permits: 0, tenants_with_pending_permits: 0, tenants_with_open_capa: 0, tenants_expiring_soon: 0 },
}) {
    const { auth } = usePage().props;
    const { can } = useCan();
    const canEdit = can('tenants.edit');
    const canDelete = can('tenants.delete');
    const canExportTenancies = can('tenancies.view');
    const editOwnOnlyIds = (tenantScope.editOwnOnlyCategoryIds ?? null)?.map(String) ?? null;
    const canEditRow = (t) => {
        if (!canEdit) return false;
        if (editOwnOnlyIds === null || editOwnOnlyIds === undefined) return true;
        if (!editOwnOnlyIds.includes(String(t.tenant_category_id))) return true;
        return String(t.created_by) === String(auth.user?.id);
    };
    const canDeleteRow = (t) =>
        canDelete && t.loo_id == null && (t.tenancies_count ?? 0) === 0 && (t.inspections_count ?? 0) === 0;

    const [searchText, setSearchText] = useState(filters.search ?? '');
    const [editingTenant, setEditingTenant] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const confirmDeleteTenant = () => {
        if (!confirmDelete) return;
        setDeleting(true);
        router.delete(`/tenants/${confirmDelete.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setConfirmDelete(null);
            },
        });
    };

    const updateFilter = (key, value, extra = {}) => {
        router.get(
            '/tenant-profiles',
            { ...filters, ...extra, [key]: value || undefined },
            { preserveState: true, preserveScroll: true, replace: true }
        );
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            if (searchText !== (filters.search ?? '')) {
                updateFilter('search', searchText);
            }
        }, 400);
        return () => clearTimeout(timer);
    }, [searchText]); // eslint-disable-line react-hooks/exhaustive-deps

    const hasFilter = Boolean(filters.search || filters.tenant_category_id || filters.product_category_id || filters.source || filters.status || filters.expiring_in_days);

    const resetFilters = () => {
        setSearchText('');
        router.get('/tenant-profiles', {}, { preserveScroll: true, replace: true });
    };

    const openCapaTenants = summary.tenants_with_open_capa ?? 0;
    const pendingPermitTenants = summary.tenants_with_pending_permits ?? 0;
    const expiringSoonTenants = summary.tenants_expiring_soon ?? 0;

    const stats = [
        {
            key: '',
            label: 'Total Tenant',
            value: summary.total ?? tenants.total ?? 0,
            hint: `${tenants.total ?? summary.total ?? 0} tampil`,
            active: !filters.status && !filters.expiring_in_days,
            onClick: () => router.get(
                '/tenant-profiles',
                { ...filters, status: undefined, expiring_in_days: undefined },
                { preserveState: true, preserveScroll: true, replace: true }
            ),
        },
        {
            key: 'active',
            label: 'Tenant Aktif',
            value: summary.active ?? 0,
            hint: `${summary.inactive ?? 0} nonaktif`,
            active: filters.status === 'active',
            onClick: () => updateFilter('status', filters.status === 'active' ? '' : 'active'),
        },
        {
            key: 'has_open_capa',
            label: 'CAPA Terbuka',
            value: openCapaTenants,
            hint: openCapaTenants > 0 ? 'Tenant punya temuan aktif' : 'Semua temuan terverifikasi',
            alert: openCapaTenants > 0,
            active: filters.status === 'has_open_capa',
            onClick: () => updateFilter('status', filters.status === 'has_open_capa' ? '' : 'has_open_capa'),
        },
        {
            key: 'has_pending_permit',
            label: 'Antrean Izin',
            value: pendingPermitTenants,
            hint: `${summary.pending_permits ?? 0} dokumen izin pending`,
            active: filters.status === 'has_pending_permit',
            onClick: () => updateFilter('status', filters.status === 'has_pending_permit' ? '' : 'has_pending_permit'),
        },
        {
            key: 'expiring_30',
            label: 'Masa Sewa ≤ 30h',
            value: expiringSoonTenants,
            hint: expiringSoonTenants > 0 ? 'Masa sewa aktif berakhir ≤ 30 hari lagi' : 'Tidak ada masa sewa berakhir ≤ 30 hari',
            alert: expiringSoonTenants > 0,
            active: String(filters.expiring_in_days ?? '') === '30',
            onClick: () => updateFilter(
                'expiring_in_days',
                String(filters.expiring_in_days ?? '') === '30' ? '' : '30',
                { status: undefined }
            ),
        },
    ];

    const columns = [
        { key: 'tenant', label: 'Tenant', width: '28%' },
        { key: 'unit', label: 'Unit & Masa Sewa', width: '17%' },
        { key: 'category', label: 'Kategori', width: '15%' },
        { key: 'health', label: 'Kesehatan Operasional', width: '25%' },
        { key: 'status', label: 'Status', width: '10%' },
        { key: 'action', label: '', width: '8%', align: 'right' },
    ];

    return (
        <>
            <Head title="Profil Tenant" />
            <div className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-5 sm:px-8 sm:py-7">
                <PageHeader
                    eyebrow="Operasional Tenant"
                    title="Profil Tenant"
                    description={`${summary.total ?? tenants.total ?? 0} profil tenant terdaftar`}
                    actions={canExportTenancies && (
                        <a
                            href={buildExportUrl('/tenancies/export', {
                                search: filters.search,
                                expiring_in_days: filters.expiring_in_days,
                                tenant_category_id: filters.tenant_category_id,
                                product_category_id: filters.product_category_id,
                                source: filters.source,
                            })}
                            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 hover:border-slate-400 hover:text-slate-900 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                        >
                            <IconDownload className="h-4 w-4 text-slate-500" aria-hidden="true" />
                            <span>Export Rekap Sewa</span>
                        </a>
                    )}
                />

                {/* Unified Workbench Sheet: Health Tabs + Filter + Table */}
                <div className="overflow-hidden rounded-lg surface-card">
                    {/* Baris 1: Compact Status Ledger Bar */}
                    <div
                        role="group"
                        aria-label="Filter kesehatan tenant"
                        className="flex flex-wrap items-center gap-x-1 border-b border-[#ECECEF] bg-white px-3"
                    >
                        {stats.map((stat) => {
                            const isActive = stat.active;

                            return (
                                <button
                                    key={stat.key || 'total'}
                                    type="button"
                                    onClick={stat.onClick}
                                    aria-pressed={isActive}
                                    title={stat.hint}
                                    className={`relative -mb-px inline-flex items-center gap-2 border-b-2 px-3 py-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${
                                        isActive
                                            ? stat.alert
                                                ? 'border-[#D64545] font-semibold text-[#D64545]'
                                                : 'border-[#1B365D] font-semibold text-[#1B365D]'
                                            : 'border-transparent font-medium text-slate-500 hover:text-slate-900'
                                    }`}
                                >
                                    {stat.alert && stat.value > 0 && (
                                        <span className="h-1.5 w-1.5 rounded-full bg-[#D64545]" aria-hidden="true" />
                                    )}
                                    <span>{stat.label}</span>
                                    <span className={`font-mono text-xs tabular-nums ${isActive ? (stat.alert ? 'font-semibold text-[#D64545]' : 'font-semibold text-[#1B365D]') : stat.alert && stat.value > 0 ? 'font-semibold text-[#D64545]' : 'text-slate-400'}`}>
                                        {stat.value}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Baris 2: Integrated Filter Toolbar */}
                    <div className="border-b border-[#ECECEF] bg-white px-4 py-3">
                        <div className="flex flex-col gap-2.5 lg:flex-row">
                            <div className="min-w-0 flex-1">
                                <TextInput
                                    leadingIcon={<IconSearch className="h-4 w-4" />}
                                    clearable
                                    onClear={() => setSearchText('')}
                                    placeholder="Cari nama tenant, badan hukum, unit, atau telepon…"
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                    className="min-h-[42px]"
                                    aria-label="Cari tenant"
                                />
                            </div>

                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:flex-row lg:items-center">
                                <SelectInput
                                    value={filters.tenant_category_id ?? ''}
                                    onChange={(e) => updateFilter('tenant_category_id', e.target.value)}
                                    className="min-h-[42px] lg:w-40"
                                    aria-label="Filter kategori tenant"
                                >
                                    <option value="">Semua Kategori Tenant</option>
                                    {tenantCategories.map((c) => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </SelectInput>

                                <SelectInput
                                    value={filters.product_category_id ?? ''}
                                    onChange={(e) => updateFilter('product_category_id', e.target.value)}
                                    className="min-h-[42px] lg:w-40"
                                    aria-label="Filter kategori produk"
                                >
                                    <option value="">Semua Kategori Produk</option>
                                    {productCategories.map((c) => (
                                        <option key={c.id} value={c.id}>{c.name}</option>
                                    ))}
                                </SelectInput>

                                <SelectInput
                                    value={filters.source ?? ''}
                                    onChange={(e) => updateFilter('source', e.target.value)}
                                    className="min-h-[42px] lg:w-36"
                                    aria-label="Filter sumber tenant"
                                >
                                    <option value="">Semua Sumber</option>
                                    <option value="loo">Dari LOO</option>
                                    <option value="legacy">Legacy</option>
                                </SelectInput>

                                <SelectInput
                                    value={filters.status ?? ''}
                                    onChange={(e) => updateFilter('status', e.target.value)}
                                    className="min-h-[42px] lg:w-40"
                                    aria-label="Filter status profil"
                                >
                                    <option value="">Semua Status</option>
                                    <option value="active">Aktif</option>
                                    <option value="inactive">Nonaktif</option>
                                    <option value="has_open_capa">Ada CAPA Terbuka</option>
                                    <option value="has_pending_permit">Ada Antrean Izin</option>
                                </SelectInput>

                                <SelectInput
                                    value={filters.expiring_in_days ?? ''}
                                    onChange={(e) => updateFilter('expiring_in_days', e.target.value)}
                                    className="min-h-[42px] lg:w-44"
                                    aria-label="Filter masa sewa akan berakhir"
                                >
                                    <option value="">Semua Masa Sewa</option>
                                    <option value="30">Berakhir ≤ 30 hari</option>
                                    <option value="60">Berakhir ≤ 60 hari</option>
                                    <option value="90">Berakhir ≤ 90 hari</option>
                                    <option value="180">Berakhir ≤ 180 hari</option>
                                </SelectInput>

                                {hasFilter && <FilterReset onClick={resetFilters} />}
                            </div>
                        </div>
                    </div>

                    {/* Desktop Data Table */}
                    <div className="hidden sm:block">
                        <DataTable
                            embedded
                            columns={columns}
                            caption="Direktori profil operasional tenant"
                            footer={<Pagination meta={tenants} links={tenants.links} />}
                        >
                        {tenants.data.map((t) => {
                            const activeTenancy = t.active_tenancy ?? t.activeTenancy;
                            const activeUnit = activeTenancy?.unit;
                            const leaseDays = remainingDays(activeTenancy?.end_date);
                            const completedSidak = t.inspections_completed_count ?? 0;
                            const openCapa = t.open_findings_count ?? 0;
                            const pendingPermits = t.permits_pending_count ?? 0;
                            const categoryName = t.product_category?.name ?? t.productCategory?.name;
                            const tenantType = t.tenant_category?.name ?? t.tenantCategory?.name;

                            return (
                                <tr
                                    key={t.id}
                                    onClick={() => router.visit(`/tenant-profiles/${t.id}/detail`)}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            router.visit(`/tenant-profiles/${t.id}/detail`);
                                        }
                                    }}
                                    tabIndex={0}
                                    role="link"
                                    aria-label={`Buka detail profil ${t.name}`}
                                    className="row-interactive group focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D]"
                                >
                                    <td className="px-3.5 py-2.5 align-middle">
                                        <div className="flex min-w-0 items-center gap-2.5">
                                            <TenantAvatar logoUrl={t.logo_url} name={t.name} sizeClass="h-8 w-8" />
                                            <div className="min-w-0">
                                                <span className="block max-w-[240px] truncate text-[13px] font-semibold text-slate-900 transition-colors group-hover:text-[#1B365D]">
                                                    {t.name}
                                                </span>
                                                <span className="mt-0.5 block max-w-[240px] truncate text-[11px] text-slate-500">
                                                    {[t.legal_entity_name, t.branch?.name, (t.loo_id || Number(t.completed_loos_count) > 0) ? 'LOO' : 'Legacy'].filter(Boolean).join(' · ')}
                                                </span>
                                            </div>
                                        </div>
                                    </td>

                                    <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                                        {activeUnit ? (
                                            <div>
                                                <span className="font-mono text-xs font-semibold text-slate-900">
                                                    {activeUnit.unit_code}
                                                </span>
                                                {activeUnit.floor && (
                                                    <span className="ml-1.5 text-[11px] text-slate-500">Lt. {activeUnit.floor}</span>
                                                )}
                                                <LeaseHint days={leaseDays} />
                                            </div>
                                        ) : (
                                            <span className="text-xs italic text-slate-400">Tanpa unit aktif</span>
                                        )}
                                    </td>

                                    <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                                        <span className="block max-w-[160px] truncate text-xs font-medium text-slate-700">
                                            {categoryName || '—'}
                                        </span>
                                        {tenantType && tenantType !== categoryName && (
                                            <span className="mt-0.5 block max-w-[160px] truncate text-[11px] text-slate-500">
                                                {tenantType}
                                            </span>
                                        )}
                                    </td>

                                    <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                                        <div className="flex items-center gap-1.5 whitespace-nowrap">
                                            {openCapa > 0 && (
                                                <span
                                                    className="inline-flex items-center gap-1 rounded-md border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[11px] font-semibold text-rose-700"
                                                    title={`${openCapa} temuan CAPA belum terverifikasi`}
                                                >
                                                    <IconAlert className="h-3 w-3 shrink-0" aria-hidden="true" />
                                                    <span className="font-mono tabular-nums">{openCapa}</span>
                                                    <span>CAPA</span>
                                                </span>
                                            )}

                                            {pendingPermits > 0 && (
                                                <span
                                                    className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-800"
                                                    title={`${pendingPermits} surat izin menunggu persetujuan`}
                                                >
                                                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />
                                                    <span className="font-mono tabular-nums">{pendingPermits}</span>
                                                    <span>Izin</span>
                                                </span>
                                            )}

                                            <span
                                                className="inline-flex items-center gap-1 text-xs text-slate-500"
                                                title={`${completedSidak} sidak selesai`}
                                            >
                                                <IconClipboard className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                                                <span className="font-mono tabular-nums">{completedSidak}</span>
                                                <span>sidak</span>
                                            </span>
                                        </div>
                                    </td>

                                    <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                                        <Badge color={t.is_active ? 'green' : 'gray'} size="sm" dot>
                                            {t.is_active ? 'Aktif' : 'Nonaktif'}
                                        </Badge>
                                    </td>

                                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right align-middle">
                                        <div className="inline-flex items-center justify-end gap-1.5">
                                            {canEditRow(t) && (
                                                <button
                                                    type="button"
                                                    onClick={(e) => {
                                                        e.stopPropagation();
                                                        setEditingTenant(t);
                                                    }}
                                                    title={`Edit profil ${t.name}`}
                                                    aria-label={`Edit profil ${t.name}`}
                                                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-transparent text-slate-400 hover:border-[#E4E4E7] hover:bg-white hover:text-[#1B365D] transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                                >
                                                    <IconEdit className="h-3.5 w-3.5" aria-hidden="true" />
                                                </button>
                                            )}
                                            <IconArrowRight
                                                className="h-3.5 w-3.5 text-slate-300 transition-all group-hover:translate-x-0.5 group-hover:text-[#1B365D]"
                                                aria-hidden="true"
                                            />
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}

                        {tenants.data.length === 0 && (
                            <tr>
                                <td colSpan={6} className="px-5 py-8">
                                    <EmptyState
                                        variant={hasFilter ? 'search' : 'empty'}
                                        size="md"
                                        title={hasFilter ? 'Tenant Tidak Ditemukan' : 'Belum Ada Profil Tenant'}
                                        description={
                                            hasFilter
                                                ? 'Coba ubah kata kunci atau reset filter pencarian.'
                                                : 'Belum ada data profil tenant yang terdaftar dalam sistem.'
                                        }
                                        action={
                                            hasFilter && (
                                                <button
                                                    type="button"
                                                    onClick={resetFilters}
                                                    className="rounded-lg bg-[#1B365D]/10 px-4 py-2 text-xs font-semibold text-[#1B365D] transition-colors hover:bg-[#1B365D]/15"
                                                >
                                                    Reset Pencarian
                                                </button>
                                            )
                                        }
                                    />
                                </td>
                            </tr>
                        )}
                    </DataTable>
                </div>

                {/* Mobile View */}
                <div className="space-y-3 sm:hidden">
                    {tenants.data.map((t) => {
                        const activeTenancy = t.active_tenancy ?? t.activeTenancy;
                        const activeUnit = activeTenancy?.unit;
                        const leaseDays = remainingDays(activeTenancy?.end_date);
                        const completedSidak = t.inspections_completed_count ?? 0;
                        const openCapa = t.open_findings_count ?? 0;
                        const pendingPermits = t.permits_pending_count ?? 0;
                        const categoryName = t.product_category?.name ?? t.productCategory?.name;

                        return (
                            <Link
                                key={t.id}
                                href={`/tenant-profiles/${t.id}/detail`}
                                className="block rounded-lg surface-card card-interactive p-4 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                            >
                                <div className="flex items-center gap-3">
                                    <TenantAvatar logoUrl={t.logo_url} name={t.name} sizeClass="h-11 w-11" />
                                    <div className="min-w-0 flex-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <p className="truncate text-sm font-bold text-slate-900">
                                                {t.name}
                                            </p>
                                            <Badge color={t.is_active ? 'green' : 'gray'} size="sm">
                                                {t.is_active ? 'Aktif' : 'Nonaktif'}
                                            </Badge>
                                        </div>
                                        <p className="mt-0.5 truncate text-xs text-slate-500">
                                            {[categoryName || 'Tanpa Kategori', activeUnit?.unit_code].filter(Boolean).join(' · ')}
                                        </p>
                                    </div>
                                </div>

                                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
                                    <div className="flex flex-wrap items-center gap-2">
                                        {openCapa > 0 && (
                                            <span className="inline-flex items-center gap-1 rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700">
                                                {openCapa} CAPA
                                            </span>
                                        )}
                                        {pendingPermits > 0 && (
                                            <span className="inline-flex items-center gap-1 rounded-full border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                                                {pendingPermits} Izin Antre
                                            </span>
                                        )}
                                        <span className="font-mono text-slate-600">{completedSidak} sidak</span>
                                        {leaseDays !== null && leaseDays <= 90 && (
                                            <span className={`font-semibold ${leaseDays <= 30 ? 'text-[#D64545]' : 'text-amber-700'}`}>
                                                · {leaseDays < 0 ? 'Kontrak berakhir' : `Sisa ${leaseDays} hr`}
                                            </span>
                                        )}
                                    </div>

                                    <span className="inline-flex items-center gap-1 font-semibold text-[#1B365D]">
                                        <span>Detail</span>
                                        <IconArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                    </span>
                                </div>
                            </Link>
                        );
                    })}

                    {tenants.data.length === 0 && (
                        <div className="p-6">
                            <EmptyState
                                variant={hasFilter ? 'search' : 'empty'}
                                size="sm"
                                title={hasFilter ? 'Tenant Tidak Ditemukan' : 'Belum Ada Profil'}
                                description={
                                    hasFilter
                                        ? 'Coba ubah kata kunci atau reset filter pencarian.'
                                        : 'Belum ada data tenant.'
                                }
                            />
                        </div>
                    )}

                    <div className="border-t border-[#ECECEF] bg-white">
                        <Pagination meta={tenants} links={tenants.links} />
                    </div>
                </div>
                </div>
            </div>

            <TenantEditSlideOver
                open={Boolean(editingTenant)}
                onClose={() => setEditingTenant(null)}
                tenant={editingTenant}
                tenantCategories={tenantCategories}
                productCategories={productCategories}
                branches={branches}
                canPickBranch={canPickBranch}
                canDelete={editingTenant ? canDeleteRow(editingTenant) : false}
                looUrl={editingTenant?.loo_id ? `/loos/${editingTenant.loo_id}` : null}
                onRequestDelete={(t) => setConfirmDelete(t)}
            />

            <ConfirmModal
                open={Boolean(confirmDelete)}
                onClose={() => setConfirmDelete(null)}
                onConfirm={confirmDeleteTenant}
                loading={deleting}
                confirmVariant="danger"
                title={`Hapus Tenant ${confirmDelete?.name ?? ''}?`}
                confirmLabel="Ya, Hapus"
                note="Hanya tenant legacy tanpa riwayat kontrak atau sidak yang dapat dihapus permanen."
            >
                <ConfirmRow label="Nama Tenant" value={confirmDelete?.name} />
                <ConfirmRow label="Badan Hukum" value={confirmDelete?.legal_entity_name} />
                <ConfirmRow label="Cabang" value={confirmDelete?.branch?.name} />
            </ConfirmModal>
        </>
    );
}

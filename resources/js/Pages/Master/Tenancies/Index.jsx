import { Head, useForm, router } from '@inertiajs/react';
import { useState, useEffect } from 'react';
import PageHeader from '@/Components/Settings/PageHeader';
import SlideOver from '@/Components/SlideOver';
import FormField from '@/Components/Form/FormField';
import FormSection from '@/Components/Form/FormSection';
import TextInput from '@/Components/Form/TextInput';
import Textarea from '@/Components/Form/Textarea';
import SelectInput from '@/Components/Form/SelectInput';
import SearchableSelect from '@/Components/Form/SearchableSelect';
import DateInput from '@/Components/Form/DateInput';
import NumberInput from '@/Components/Form/NumberInput';
import FileInput from '@/Components/Form/FileInput';
import Button from '@/Components/Form/Button';
import Badge from '@/Components/Badge';
import DataTable from '@/Components/DataTable';
import EmptyState from '@/Components/EmptyState';
import Pagination from '@/Components/Pagination';
import FilterBar, { FilterReset } from '@/Components/FilterBar';
import ConfirmModal, { ConfirmRow } from '@/Components/ConfirmModal';
import { IconPlus, IconEdit, IconTrash, IconDownload, IconSearch, IconDocument } from '@/Components/Icons';
import { buildExportUrl } from '@/utils/exportUrl';
import { formatDateID } from '@/utils/format';

const statusColor = { draft: 'gray', active: 'green', ended: 'yellow', terminated: 'red' };
const statusLabel = { draft: 'Draft', active: 'Aktif', ended: 'Berakhir', terminated: 'Diakhiri' };

function remainingDays(endDate) {
    if (!endDate) return null;
    const end = new Date(`${String(endDate).slice(0, 10)}T00:00:00`);
    if (Number.isNaN(end.getTime())) return null;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    return Math.round((end.getTime() - today.getTime()) / 86400000);
}

function LeaseCountdown({ tenancy }) {
    if (tenancy.status !== 'active' || !tenancy.end_date) return null;
    const days = remainingDays(tenancy.end_date);
    if (days === null) return null;

    if (days < 0) {
        return <span className="mt-0.5 block font-mono text-[11px] font-semibold text-[#D64545]">Berakhir {Math.abs(days)} hari lalu</span>;
    }
    if (days === 0) {
        return <span className="mt-0.5 block text-[11px] font-semibold text-[#D64545]">Berakhir hari ini</span>;
    }
    const tone = days <= 30 ? 'text-[#D64545] font-semibold' : days <= 90 ? 'text-amber-700 font-semibold' : 'text-slate-500';
    return <span className={`mt-0.5 block font-mono text-[11px] tabular-nums ${tone}`}>Sisa {days} hari</span>;
}

function formatRupiah(value) {
    const num = Number(value);
    if (!value || Number.isNaN(num) || num <= 0) return null;
    return `Rp ${Math.round(num).toLocaleString('id-ID')}`;
}

export default function Index({ tenancies, summary = { total: 0, active: 0, draft: 0, ended: 0, terminated: 0 }, filters = {}, units, tenants }) {
    const [panelOpen, setPanelOpen] = useState(false);
    const [editingTenancy, setEditingTenancy] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [searchText, setSearchText] = useState(filters.search ?? '');
    const [showFinancial, setShowFinancial] = useState(false);

    const { data, setData, post, processing, errors, reset, clearErrors } = useForm({
        unit_id: '', tenant_id: '', contract_number: '', contract_document: null,
        start_date: '', end_date: '', signed_date: '', status: 'draft',
        rent_value: '', rent_period: '', service_charge: '', deposit_value: '', payment_term: '',
        percentage_rent_rate: '', percentage_rent_breakpoint: '', notes: '',
    });

    const openEdit = (tenancy) => {
        setEditingTenancy(tenancy);
        setData({
            unit_id: tenancy.unit_id, tenant_id: tenancy.tenant_id,
            contract_number: tenancy.contract_number ?? '', contract_document: null,
            start_date: tenancy.start_date, end_date: tenancy.end_date ?? '', signed_date: tenancy.signed_date ?? '',
            status: tenancy.status,
            rent_value: tenancy.rent_value ?? '', rent_period: tenancy.rent_period ?? '',
            service_charge: tenancy.service_charge ?? '', deposit_value: tenancy.deposit_value ?? '',
            payment_term: tenancy.payment_term ?? '',
            percentage_rent_rate: tenancy.percentage_rent_rate ?? '', percentage_rent_breakpoint: tenancy.percentage_rent_breakpoint ?? '',
            notes: tenancy.notes ?? '',
        });
        clearErrors();
        setPanelOpen(true);
    };

    const closePanel = () => {
        setPanelOpen(false);
        setEditingTenancy(null);
        reset();
        clearErrors();
    };

    const submit = (e) => {
        e.preventDefault();
        if (!editingTenancy) return;

        post(`/tenancies/${editingTenancy.id}`, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: closePanel,
            data: { ...data, _method: 'put' },
        });
    };

    const askDelete = (tenancy) => setConfirmDelete(tenancy);

    const confirmDeleteTenancy = () => {
        if (!confirmDelete) return;
        setDeleting(true);
        router.delete(`/tenancies/${confirmDelete.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setConfirmDelete(null);
            },
        });
    };

    const updateFilter = (key, value) => {
        router.get('/tenancies', { ...filters, [key]: value || undefined }, { preserveState: true, preserveScroll: true, replace: true });
    };

    useEffect(() => {
        const t = setTimeout(() => {
            if (searchText !== (filters.search ?? '')) updateFilter('search', searchText);
        }, 400);
        return () => clearTimeout(t);
    }, [searchText]); // eslint-disable-line react-hooks/exhaustive-deps

    const hasFilter = filters.search || filters.status || filters.expiring_in_days;
    const resetFilters = () => {
        setSearchText('');
        router.get('/tenancies', {}, { preserveScroll: true, replace: true });
    };

    const stats = [
        { key: '', label: 'Total Kontrak', value: summary.total, dot: 'bg-[#1B365D]' },
        { key: 'active', label: 'Aktif', value: summary.active, dot: 'bg-emerald-500' },
        { key: 'draft', label: 'Draft', value: summary.draft, dot: 'bg-slate-400' },
        { key: 'ended', label: 'Berakhir', value: summary.ended, dot: 'bg-amber-500' },
        { key: 'terminated', label: 'Diakhiri', value: summary.terminated, dot: 'bg-rose-500' },
    ];

    const columns = [
        { key: 'tenant', label: 'Tenant & Kontrak', width: '24%' },
        { key: 'unit', label: 'Unit & Cabang', width: '15%' },
        { key: 'period', label: 'Periode & Sisa Sewa', width: '23%' },
        { key: 'commercial', label: 'Nilai Sewa', width: '18%', align: 'right' },
        { key: 'status', label: 'Status', width: '13%', align: 'right' },
        { key: 'actions', label: '', width: '7%', align: 'right' },
    ];

    const periodLabel = (t) => `${formatDateID(t.start_date)} s/d ${t.end_date ? formatDateID(t.end_date) : 'sekarang'}`;
    const activeStatus = filters.status ?? '';

    const renderActions = (t) => (
        <div className="flex gap-1 justify-end">
            <button
                type="button"
                onClick={(e) => { e.stopPropagation(); askDelete(t); }}
                aria-label={`Hapus tenancy ${t.tenant?.name}`}
                title="Hapus"
                className="flex h-8 w-8 items-center justify-center rounded-md text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors focus-visible:outline-2 focus-visible:outline-rose-500"
            >
                <IconTrash className="w-4 h-4" />
            </button>
        </div>
    );

    const emptyBlock = (
        <EmptyState
            variant={hasFilter ? 'search' : 'empty'}
            size="sm"
            title={hasFilter ? 'Kontrak Tidak Ditemukan' : 'Belum Ada Kontrak Tenancy'}
            description={hasFilter ? 'Coba ubah kata kunci atau reset filter.' : 'Kontrak dibuat otomatis dari LOO yang selesai.'}
            action={hasFilter ? (
                <button
                    type="button"
                    onClick={resetFilters}
                    className="text-sm font-semibold text-[#1B365D] hover:underline focus-visible:outline-2 focus-visible:outline-[#1B365D] rounded"
                >
                    Reset filter
                </button>
            ) : undefined}
        />
    );

    return (
        <>
            <Head title="Kontrak / Tenancy" />
            <div className="px-4 sm:px-8 py-4 sm:py-6 flex-1 max-w-7xl w-full mx-auto">
                <PageHeader
                    eyebrow="Master Data"
                    title="Kontrak / Tenancy"
                    description={`${summary.total} kontrak tercatat · ${summary.active} aktif`}
                    actions={
                        <>
                            <p className="hidden sm:block text-xs text-slate-500">Kontrak dibuat otomatis dari LOO yang selesai</p>
                            <a
                                href={buildExportUrl('/tenancies/export', filters)}
                                className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-slate-300 bg-white px-3.5 text-xs font-semibold text-slate-700 shadow-2xs hover:bg-slate-50 hover:border-slate-400 hover:text-slate-900 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                            >
                                <IconDownload className="w-4 h-4 text-slate-500" aria-hidden="true" />
                                <span>Export Excel</span>
                            </a>
                        </>
                    }
                />

                <div className="overflow-hidden rounded-lg surface-card">
                    {/* Baris 1: Compact Status Ledger Bar */}
                    <div role="group" aria-label="Ringkasan status kontrak" className="flex flex-wrap items-center gap-x-1 border-b border-[#ECECEF] bg-white px-3">
                        {stats.map((s) => {
                            const isActive = activeStatus === s.key;
                            return (
                                <button
                                    key={s.label}
                                    type="button"
                                    onClick={() => updateFilter('status', isActive && s.key !== '' ? '' : s.key)}
                                    aria-pressed={isActive}
                                    className={`relative -mb-px inline-flex items-center gap-2 border-b-2 px-3 py-3 text-[13px] transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${
                                        isActive
                                            ? 'border-[#1B365D] font-semibold text-[#1B365D]'
                                            : 'border-transparent font-medium text-slate-500 hover:text-slate-900'
                                    }`}
                                >
                                    <span>{s.label}</span>
                                    <span className={`font-mono text-xs tabular-nums ${isActive ? 'font-semibold text-[#1B365D]' : 'text-slate-400'}`}>
                                        {s.value}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    {/* Baris 2: Integrated Filter Toolbar */}
                    <div className="border-b border-[#ECECEF] bg-white px-4 py-3 flex flex-col sm:flex-row gap-2 w-full">
                        <div className="flex-1 min-w-0">
                            <TextInput
                                leadingIcon={<IconSearch className="w-4 h-4" />}
                                clearable
                                onClear={() => setSearchText('')}
                                placeholder="Cari tenant / unit / nomor kontrak…"
                                value={searchText}
                                onChange={(e) => setSearchText(e.target.value)}
                                aria-label="Cari tenancy"
                            />
                        </div>
                        <SelectInput
                            value={filters.expiring_in_days ?? ''}
                            onChange={(e) => updateFilter('expiring_in_days', e.target.value)}
                            className="sm:w-52"
                            aria-label="Filter kontrak akan berakhir"
                        >
                            <option value="">Semua Masa Sewa</option>
                            <option value="30">Berakhir ≤ 30 hari</option>
                            <option value="60">Berakhir ≤ 60 hari</option>
                            <option value="90">Berakhir ≤ 90 hari</option>
                            <option value="180">Berakhir ≤ 180 hari</option>
                        </SelectInput>
                        {hasFilter && <FilterReset onClick={resetFilters} />}
                    </div>

                    <div className="hidden sm:block">
                        <DataTable embedded columns={columns} caption="Daftar kontrak sewa tenant" footer={<Pagination meta={tenancies} links={tenancies.links} />}>
                        {tenancies.data.map((t) => {
                            const rentText = formatRupiah(t.rent_value);
                            const periodUnit = t.rent_period === 'tahunan' ? '/thn' : t.rent_period === 'bulanan' ? '/bln' : '';

                            return (
                                <tr
                                    key={t.id}
                                    onClick={() => openEdit(t)}
                                    onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openEdit(t); } }}
                                    tabIndex={0}
                                    className={`group focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${
                                        editingTenancy?.id === t.id ? 'row-selected' : 'row-interactive'
                                    }`}
                                >
                                    <td className="px-3.5 py-2.5 align-middle">
                                        <span className="block max-w-[230px] truncate text-[13px] font-semibold text-slate-900 group-hover:text-[#1B365D]" title={t.tenant?.name}>
                                            {t.tenant?.name ?? '—'}
                                        </span>
                                        <span className="mt-0.5 block truncate font-mono text-[11px] text-slate-500">
                                            {t.contract_number || 'Belum ada no. kontrak'}
                                        </span>
                                    </td>
                                    <td className="px-3.5 py-2.5 align-middle">
                                        <span className="block truncate font-mono text-xs font-semibold text-slate-800">
                                            {t.unit?.unit_code ?? '—'}
                                        </span>
                                        <span className="mt-0.5 block truncate text-[11px] text-slate-500">
                                            {t.unit?.branch?.name ?? '—'}
                                        </span>
                                    </td>
                                    <td className="whitespace-nowrap px-3.5 py-2.5 align-middle">
                                        <span className="block text-xs font-medium text-slate-700">{periodLabel(t)}</span>
                                        <LeaseCountdown tenancy={t} />
                                    </td>
                                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right align-middle">
                                        {rentText ? (
                                            <span className="block font-mono text-xs font-semibold tabular-nums text-slate-900">
                                                {rentText}<span className="font-sans font-normal text-slate-500">{periodUnit}</span>
                                            </span>
                                        ) : (
                                            <span className="block text-xs text-slate-400">—</span>
                                        )}
                                        {t.contract_document_path ? (
                                            <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700">
                                                <IconDocument className="h-3 w-3" aria-hidden="true" />
                                                <span>Dokumen ada</span>
                                            </span>
                                        ) : (
                                            <span className="mt-0.5 block text-[11px] text-slate-400">Tanpa dokumen</span>
                                        )}
                                    </td>
                                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right align-middle">
                                        <Badge color={statusColor[t.status]} size="sm" dot>
                                            {statusLabel[t.status] ?? t.status}
                                        </Badge>
                                    </td>
                                    <td className="whitespace-nowrap px-3.5 py-2.5 text-right align-middle">{renderActions(t)}</td>
                                </tr>
                            );
                        })}
                        {tenancies.data.length === 0 && (
                            <tr>
                                <td colSpan={columns.length} className="px-5 py-6">
                                    {emptyBlock}
                                </td>
                            </tr>
                        )}
                    </DataTable>
                </div>

                    <div className="sm:hidden divide-y divide-[#ECECEF]">
                        {tenancies.data.map((t) => {
                            const rentText = formatRupiah(t.rent_value);
                            return (
                                <div
                                    key={t.id}
                                    onClick={() => openEdit(t)}
                                    className="bg-white px-4 py-3.5 row-interactive cursor-pointer"
                                >
                                    <div className="flex items-start justify-between gap-2 mb-1.5">
                                        <div className="min-w-0">
                                            <p className="truncate text-sm font-semibold text-slate-900">{t.tenant?.name}</p>
                                            <p className="mt-0.5 truncate text-xs text-slate-500">
                                                <span className="font-mono font-medium text-slate-700">{t.unit?.unit_code}</span>
                                                {t.contract_number ? ` · ${t.contract_number}` : ''}
                                            </p>
                                        </div>
                                        <Badge color={statusColor[t.status]} size="sm" dot>{statusLabel[t.status] ?? t.status}</Badge>
                                    </div>
                                    <p className="text-xs text-slate-500">{periodLabel(t)}</p>
                                    <LeaseCountdown tenancy={t} />
                                    {rentText && (
                                        <p className="mt-1 font-mono text-xs font-semibold tabular-nums text-slate-800">{rentText}</p>
                                    )}
                                    <div className="grid grid-cols-2 gap-2 mt-3">
                                        <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); openEdit(t); }}
                                            className="py-2 min-h-[40px] rounded-lg border border-[#D4D4D8] bg-white text-xs font-semibold text-slate-700 hover:bg-zinc-50 active:bg-slate-100 transition-colors"
                                        >
                                            Edit
                                        </button>
                                        <button
                                            type="button"
                                            onClick={(e) => { e.stopPropagation(); askDelete(t); }}
                                            className="py-2 min-h-[40px] rounded-lg text-xs font-semibold text-rose-600 bg-rose-50 active:bg-rose-100 transition-colors"
                                        >
                                            Hapus
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                        {tenancies.data.length === 0 && (
                            <div className="p-4">
                                {emptyBlock}
                            </div>
                        )}
                        {tenancies.last_page > 1 && (
                            <div className="border-t border-[#ECECEF] bg-white">
                                <Pagination meta={tenancies} links={tenancies.links} />
                            </div>
                        )}
                    </div>
                </div>
            </div>

            <SlideOver
                open={panelOpen}
                onClose={closePanel}
                title={editingTenancy ? 'Edit Tenancy' : 'Tambah Tenancy'}
                subtitle={editingTenancy ? `${editingTenancy.tenant?.name} · ${editingTenancy.unit?.unit_code}` : 'Lengkapi unit, tenant, dan kontrak'}
                icon={<IconEdit className="w-4 h-4" />}
                footer={
                    <div className="flex gap-2">
                        <Button type="button" variant="secondary" onClick={closePanel} className="shrink-0">Batal</Button>
                        <Button type="submit" form="tenancy-form" loading={processing} className="flex-1 justify-center">
                            {editingTenancy ? 'Simpan Perubahan' : 'Tambah Tenancy'}
                        </Button>
                    </div>
                }
            >
                <form id="tenancy-form" onSubmit={submit}>
                    <FormSection variant="drawer" title="Unit & Tenant" description="Unit yang disewa dan tenant penyewa">
                        <div className="grid grid-cols-2 gap-2.5">
                            <FormField compact label="Unit" error={errors.unit_id} required>
                                <SearchableSelect
                                    value={data.unit_id}
                                    onChange={(e) => setData('unit_id', e.target.value)}
                                    options={units.map((u) => ({ value: u.id, label: u.unit_code }))}
                                    placeholder="Cari unit..."
                                    error={errors.unit_id}
                                />
                            </FormField>
                            <FormField compact label="Tenant" error={errors.tenant_id} required>
                                <SearchableSelect
                                    value={data.tenant_id}
                                    onChange={(e) => setData('tenant_id', e.target.value)}
                                    options={tenants.map((t) => ({ value: t.id, label: t.name }))}
                                    placeholder="Cari tenant..."
                                    error={errors.tenant_id}
                                />
                            </FormField>
                        </div>
                        <FormField
                            compact label="Status" error={errors.status}
                            hint={data.status === 'active' ? 'Tenancy aktif lain di unit yang sama akan otomatis diakhiri.' : null}
                        >
                            <SelectInput value={data.status} onChange={(e) => setData('status', e.target.value)}>
                                <option value="draft">Draft</option>
                                <option value="active">Aktif</option>
                                <option value="ended">Berakhir</option>
                                <option value="terminated">Diakhiri</option>
                            </SelectInput>
                        </FormField>
                    </FormSection>

                    <FormSection variant="drawer" title="Kontrak" description="Nomor, dokumen, dan periode kontrak">
                        <FormField compact label="Nomor Kontrak" error={errors.contract_number}>
                            <TextInput value={data.contract_number} onChange={(e) => setData('contract_number', e.target.value)} />
                        </FormField>
                        <FormField compact label="Dokumen Kontrak" error={errors.contract_document}>
                            <FileInput accept=".pdf,.jpg,.jpeg,.png" onChange={(e) => setData('contract_document', e.target.files[0])} />
                            {editingTenancy?.contract_document_path && (
                                <a href={`/storage/${editingTenancy.contract_document_path}`} target="_blank" rel="noreferrer" className="text-xs text-[#2F6FED] underline mt-1.5 inline-block">
                                    Lihat dokumen saat ini
                                </a>
                            )}
                        </FormField>
                        <div className="grid grid-cols-3 gap-2.5">
                            <FormField compact label="Mulai" error={errors.start_date} required>
                                <DateInput value={data.start_date} onChange={(e) => setData('start_date', e.target.value)} />
                            </FormField>
                            <FormField compact label="Berakhir" error={errors.end_date}>
                                <DateInput value={data.end_date} onChange={(e) => setData('end_date', e.target.value)} />
                            </FormField>
                            <FormField compact label="TTD" error={errors.signed_date}>
                                <DateInput value={data.signed_date} onChange={(e) => setData('signed_date', e.target.value)} />
                            </FormField>
                        </div>
                    </FormSection>

                    <FormSection variant="drawer" title="Finansial" description="Sewa, charge, deposit, dan bagi hasil" collapsible expanded={showFinancial} onToggle={() => setShowFinancial((v) => !v)}>
                        <div className="grid grid-cols-2 gap-2.5">
                            <FormField compact label="Nilai Sewa (Rp)" error={errors.rent_value}>
                                <NumberInput value={data.rent_value} onChange={(e) => setData('rent_value', e.target.value)} />
                            </FormField>
                            <FormField compact label="Periode" error={errors.rent_period}>
                                <SelectInput value={data.rent_period} onChange={(e) => setData('rent_period', e.target.value)}>
                                    <option value="">Pilih...</option>
                                    <option value="bulanan">Bulanan</option>
                                    <option value="tahunan">Tahunan</option>
                                </SelectInput>
                            </FormField>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                            <FormField compact label="Service Charge (Rp)" error={errors.service_charge}>
                                <NumberInput value={data.service_charge} onChange={(e) => setData('service_charge', e.target.value)} />
                            </FormField>
                            <FormField compact label="Deposit (Rp)" error={errors.deposit_value}>
                                <NumberInput value={data.deposit_value} onChange={(e) => setData('deposit_value', e.target.value)} />
                            </FormField>
                        </div>
                        <FormField compact label="Termin Pembayaran" error={errors.payment_term}>
                            <TextInput value={data.payment_term} onChange={(e) => setData('payment_term', e.target.value)} />
                        </FormField>
                        <div className="grid grid-cols-2 gap-2.5">
                            <FormField compact label="Percentage Rent (%)" error={errors.percentage_rent_rate}>
                                <NumberInput step="0.01" value={data.percentage_rent_rate} onChange={(e) => setData('percentage_rent_rate', e.target.value)} />
                            </FormField>
                            <FormField compact label="Breakpoint (Rp)" error={errors.percentage_rent_breakpoint}>
                                <NumberInput value={data.percentage_rent_breakpoint} onChange={(e) => setData('percentage_rent_breakpoint', e.target.value)} />
                            </FormField>
                        </div>
                    </FormSection>

                    <FormSection variant="drawer" title="Catatan" description="Catatan tambahan kontrak" collapsible expanded={showFinancial} onToggle={() => setShowFinancial((v) => !v)}>
                        <FormField compact label="Catatan" error={errors.notes}>
                            <Textarea value={data.notes} onChange={(e) => setData('notes', e.target.value)} />
                        </FormField>
                    </FormSection>
                </form>
            </SlideOver>

            <ConfirmModal
                open={!!confirmDelete}
                onClose={() => setConfirmDelete(null)}
                onConfirm={confirmDeleteTenancy}
                loading={deleting}
                title="Hapus Tenancy?"
                confirmLabel="Ya, Hapus"
                confirmVariant="danger"
                note={confirmDelete?.status !== 'draft'
                    ? 'Tenancy non-draft ditolak server — ubah status jadi terminated.'
                    : 'Kontrak terhapus permanen dan tidak bisa dibatalkan.'}
            >
                <ConfirmRow label="Tenant" value={confirmDelete?.tenant?.name} />
                <ConfirmRow label="Unit" value={confirmDelete?.unit?.unit_code} />
                <ConfirmRow label="Periode" value={confirmDelete ? periodLabel(confirmDelete) : ''} />
            </ConfirmModal>
        </>
    );
}

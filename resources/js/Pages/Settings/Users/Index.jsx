import SettingsLayout from '@/Layouts/SettingsLayout';
import { Head, useForm, router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import FormField from '@/Components/Form/FormField';
import FormSection from '@/Components/Form/FormSection';
import TextInput from '@/Components/Form/TextInput';
import SelectInput from '@/Components/Form/SelectInput';
import Button from '@/Components/Form/Button';
import Badge from '@/Components/Badge';
import DataTable from '@/Components/DataTable';
import Pagination from '@/Components/Pagination';
import SlideOver from '@/Components/SlideOver';
import ConfirmModal, { ConfirmRow } from '@/Components/ConfirmModal';
import EmptyState from '@/Components/EmptyState';
import { FilterReset } from '@/Components/FilterBar';
import PageHeader from '@/Components/Settings/PageHeader';
import StatTiles from '@/Components/Settings/StatTiles';
import { IconPlus, IconEdit, IconTrash, IconRefresh, IconSearch } from '@/Components/Icons';

import initials from '@/utils/initials';
import { getRoleLabel, getRoleDescription, getRoleColor } from '@/utils/roles';
const randomPassword = (length = 12) => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
    const bytes = crypto.getRandomValues(new Uint8Array(length));
    return Array.from(bytes, (b) => chars[b % chars.length]).join('');
};

const branchGate = (branches, branchId) => branches.find((b) => String(b.id) === String(branchId))?.gate_id ?? null;
const cocokCabang = (branches, item, branchId) => {
    if (!branchId || !item.company_gate_id) return true;
    const gateId = branchGate(branches, branchId);
    return !!gateId && item.company_gate_id === gateId;
};
const opsiCabang = (branches, list, branchId) => list.filter((item) => cocokCabang(branches, item, branchId));

export default function Index({ users, filters = {}, summary = { total: 0 }, roles = [], departments = [], divisions = [], positions = [], branches = [] }) {
    const { auth } = usePage().props;
    const [searchText, setSearchText] = useState(filters.search ?? '');
    const [panel, setPanel] = useState(null);
    const [confirmDelete, setConfirmDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);
    const [showPassword, setShowPassword] = useState(false);

    const { data, setData, post, put, processing, errors, reset, clearErrors } = useForm({
        name: '', employee_number: '', branch_id: '', department_id: '', division_id: '', position_id: '', role: '', password: '',
    });

    const labelOpsi = (list, item) => {
        if (list.filter((x) => x.name === item.name).length <= 1) return item.name;
        const bedaCabang = list.some((x) => x.company_gate_id && x.company_gate_id !== item.company_gate_id && x.name === item.name);
        const branch = branches.find((b) => b.gate_id === item.company_gate_id);
        if (bedaCabang && branch) return `${item.name} (${branch.name})`;
        const dept = departments.find((d) => d.id === item.department_id);
        return dept && dept.name !== item.name ? `${item.name} (${dept.name})` : item.name;
    };

    const deptOpsiFilter = opsiCabang(branches, departments, filters.branch_id);
    const divOpsiFilter = opsiCabang(branches, divisions, filters.branch_id);
    const posOpsiFilter = opsiCabang(branches, positions, filters.branch_id)
        .filter((p) => !filters.department_id || !p.department_id || String(p.department_id) === String(filters.department_id));

    const deptOpsiForm = opsiCabang(branches, departments, data.branch_id);
    const divOpsiForm = opsiCabang(branches, divisions, data.branch_id)
        .filter((d) => !data.department_id || !d.department_id || String(d.department_id) === String(data.department_id));
    const posOpsiForm = opsiCabang(branches, positions, data.branch_id)
        .filter((p) => !data.department_id || !p.department_id || String(p.department_id) === String(data.department_id))
        .filter((p) => !data.division_id || !p.division_id || String(p.division_id) === String(data.division_id));

    const pilihCabangForm = (value) => {
        const dept = opsiCabang(branches, departments, value).map((d) => String(d.id));
        const div = opsiCabang(branches, divisions, value).map((d) => String(d.id));
        const pos = opsiCabang(branches, positions, value).map((p) => String(p.id));
        setData({
            ...data,
            branch_id: value,
            department_id: dept.includes(String(data.department_id)) ? data.department_id : '',
            division_id: div.includes(String(data.division_id)) ? data.division_id : '',
            position_id: pos.includes(String(data.position_id)) ? data.position_id : '',
        });
    };

    const pilihDepartemenForm = (value) => {
        setData({ ...data, department_id: value, division_id: '', position_id: '' });
    };

    const pilihDivisiForm = (value) => {
        const cocok = opsiCabang(branches, positions, data.branch_id)
            .filter((p) => !value || !p.division_id || String(p.division_id) === String(value))
            .map((p) => String(p.id));
        setData({ ...data, division_id: value, position_id: cocok.includes(String(data.position_id)) ? data.position_id : '' });
    };

    useEffect(() => {
        const t = setTimeout(() => {
            if (searchText !== (filters.search ?? '')) {
                router.get('/settings/users', { ...filters, search: searchText || undefined }, { preserveState: true, preserveScroll: true, replace: true });
            }
        }, 400);
        return () => clearTimeout(t);
    }, [searchText]);

    const updateFilter = (key, value) => {
        router.get('/settings/users', { ...filters, [key]: value || undefined }, { preserveState: true, preserveScroll: true, replace: true });
    };

    const hasFilter = filters.search || filters.role || filters.branch_id || filters.department_id || filters.division_id || filters.position_id;
    const resetFilters = () => {
        setSearchText('');
        router.get('/settings/users', {}, { preserveScroll: true, replace: true });
    };

    const openCreate = () => {
        reset();
        clearErrors();
        setData({ name: '', employee_number: '', branch_id: '', department_id: '', division_id: '', position_id: '', role: '', password: randomPassword() });
        setShowPassword(false);
        setPanel({ type: 'create', user: null });
    };

    const openEdit = (user) => {
        reset();
        clearErrors();
        setData({
            name: user.name,
            employee_number: user.employee_number,
            branch_id: user.branch_id,
            department_id: user.department_id ?? '',
            division_id: user.division_id ?? '',
            position_id: user.position_id ?? '',
            role: user.roles[0]?.name ?? '',
            password: '',
        });
        setShowPassword(false);
        setPanel({ type: 'edit', user });
    };

    const closePanel = () => setPanel(null);

    const isSelf = (user) => String(user?.id) === String(auth.user?.id);

    const submit = (e) => {
        e.preventDefault();
        if (!panel) return;
        const options = { preserveScroll: true, onSuccess: closePanel };
        panel.type === 'create' ? post('/settings/users', options) : put(`/settings/users/${panel.user.id}`, options);
    };

    const askDelete = (user) => setConfirmDelete(user);

    const confirmDeleteUser = () => {
        if (!confirmDelete) return;
        setDeleting(true);
        router.delete(`/settings/users/${confirmDelete.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setConfirmDelete(null);
                if (panel?.user?.id === confirmDelete.id) closePanel();
            },
        });
    };

    const stats = [
        { key: 'total', label: 'Total User', value: summary.total ?? users.total },
        { key: 'roles', label: 'Role Tersedia', value: roles.length },
        { key: 'branches', label: 'Cabang', value: branches.length },
    ];

    const columns = [
        { key: 'user', label: 'User', width: '32%' },
        { key: 'role', label: 'Role', width: '18%' },
        { key: 'org', label: 'Organisasi', width: '28%' },
        { key: 'placement', label: 'Cabang & Perusahaan', width: '22%', align: 'right' },
    ];

    return (
        <SettingsLayout>
            <Head title="Manajemen User" />
            <div>
                <PageHeader
                    title="Manajemen User"
                    description={`${users.total} user terdaftar · klik baris untuk kelola`}
                    actions={<Button onClick={openCreate} iconLeft={<IconPlus className="w-4 h-4" />}>Tambah User</Button>}
                />

                <StatTiles items={stats} />

                <div className="overflow-hidden rounded-lg surface-card">
                    <div className="border-b border-[#ECECEF] bg-white px-4 py-3 space-y-2">
                        <div className="flex flex-col lg:flex-row gap-2">
                            <div className="min-w-0 flex-1">
                                <TextInput
                                    leadingIcon={<IconSearch className="w-4 h-4" />}
                                    clearable
                                    onClear={() => setSearchText('')}
                                    placeholder="Cari nama atau NIP..."
                                    value={searchText}
                                    onChange={(e) => setSearchText(e.target.value)}
                                    aria-label="Cari nama atau NIP user"
                                />
                            </div>
                            <SelectInput value={filters.role ?? ''} onChange={(e) => updateFilter('role', e.target.value)} className="lg:w-44" aria-label="Filter role">
                                <option value="">Semua Role</option>
                                {roles.map((r) => <option key={r} value={r}>{getRoleLabel(r)}</option>)}
                            </SelectInput>
                            <SelectInput value={filters.branch_id ?? ''} onChange={(e) => updateFilter('branch_id', e.target.value)} className="lg:w-52" aria-label="Filter cabang">
                                <option value="">Semua Cabang</option>
                                {branches.map((b) => <option key={b.id} value={b.id}>{b.company_name ?? b.name}</option>)}
                            </SelectInput>
                            {hasFilter && (
                                <FilterReset onClick={resetFilters} />
                            )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                            <SelectInput value={filters.department_id ?? ''} onChange={(e) => updateFilter('department_id', e.target.value)} aria-label="Filter departemen">
                                <option value="">Semua Departemen</option>
                                {deptOpsiFilter.map((d) => <option key={d.id} value={d.id}>{labelOpsi(departments, d)}</option>)}
                            </SelectInput>
                            <SelectInput value={filters.division_id ?? ''} onChange={(e) => updateFilter('division_id', e.target.value)} aria-label="Filter divisi">
                                <option value="">Semua Divisi</option>
                                {divOpsiFilter.map((d) => <option key={d.id} value={d.id}>{labelOpsi(divisions, d)}</option>)}
                            </SelectInput>
                            <SelectInput value={filters.position_id ?? ''} onChange={(e) => updateFilter('position_id', e.target.value)} aria-label="Filter jabatan">
                                <option value="">Semua Jabatan</option>
                                {posOpsiFilter.map((p) => <option key={p.id} value={p.id}>{labelOpsi(positions, p)}</option>)}
                            </SelectInput>
                        </div>
                    </div>
                    <p aria-live="polite" className="sr-only">{users.total} user ditemukan</p>

                    <div className="hidden sm:block">
                    <DataTable embedded columns={columns} footer={<Pagination meta={users} links={users.links} />}>
                    {users.data.map((user) => (
                        <tr
                            key={user.id}
                            onClick={() => openEdit(user)}
                            onKeyDown={(e) => {
                                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openEdit(user); }
                            }}
                            tabIndex={0}
                            className={`group focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D] ${panel?.user?.id === user.id ? 'row-selected' : 'row-interactive'}`}
                        >
                            <td className="px-3.5 py-2.5">
                                <div className="flex items-center gap-2.5 min-w-0">
                                    {user.photo_url ? (
                                        <img src={user.photo_url} alt={user.name} className="w-8 h-8 rounded-lg object-cover shrink-0 border border-slate-200" loading="lazy" />
                                    ) : (
                                        <span className="w-8 h-8 rounded-lg bg-[#1B365D] text-white text-xs font-semibold flex items-center justify-center shrink-0" aria-hidden="true">
                                            {initials(user.name)}
                                        </span>
                                    )}
                                    <span className="min-w-0">
                                        <span className="flex items-center gap-1.5 min-w-0">
                                            <span className="text-[13px] font-semibold text-slate-900 truncate">{user.name}</span>
                                            {isSelf(user) && <span className="shrink-0 text-[10px] font-semibold text-blue-700 bg-blue-50 ring-1 ring-inset ring-blue-200 rounded-md px-1.5 py-0.5">Anda</span>}
                                        </span>
                                        <span className="block text-[11px] text-slate-500 truncate font-mono">{user.employee_number}</span>
                                    </span>
                                </div>
                            </td>
                            <td className="px-3.5 py-2.5 whitespace-nowrap">
                                <Badge color={getRoleColor(user.roles[0]?.name)} size="sm">{getRoleLabel(user.roles[0]?.name)}</Badge>
                            </td>
                            <td className="px-3.5 py-2.5">
                                <span className="block text-[13px] text-slate-700 truncate">{user.department?.name ?? '—'}</span>
                                <span className="block text-[11px] text-slate-500 truncate">{[user.division?.name, user.position?.name].filter(Boolean).join(' · ') || '—'}</span>
                            </td>
                            <td className="px-3.5 py-2.5 text-right">
                                <span className="block text-[13px] font-medium text-slate-800 truncate">{user.branch?.name ?? '—'}</span>
                                <span className="block text-[11px] text-slate-500 truncate">{user.branch?.company_name ?? '—'}</span>
                            </td>
                        </tr>
                    ))}
                    {users.data.length === 0 && (
                        <tr>
                            <td colSpan={4} className="px-4 py-6">
                                <EmptyState
                                    variant={hasFilter ? 'search' : 'empty'}
                                    size="sm"
                                    title="Belum ada user ditemukan."
                                    description={hasFilter ? 'Coba ubah kata kunci atau reset filter.' : 'Klik Tambah User untuk data pertama.'}
                                    action={hasFilter ? (
                                        <button onClick={resetFilters} className="text-sm text-[#1B365D] font-medium hover:underline focus-visible:outline-2 focus-visible:outline-[#1B365D] rounded">
                                            Reset filter
                                        </button>
                                    ) : undefined}
                                />
                            </td>
                        </tr>
                    )}
                </DataTable>
                </div>

                    <div className="sm:hidden divide-y divide-[#ECECEF]">
                        {users.data.map((user) => (
                            <div
                                key={user.id}
                                onClick={() => openEdit(user)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openEdit(user); }
                                }}
                                tabIndex={0}
                                className="cursor-pointer bg-white px-4 py-3.5 row-interactive focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D]"
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    {user.photo_url ? (
                                        <img src={user.photo_url} alt={user.name} className="w-9 h-9 rounded-lg object-cover shrink-0 border border-slate-200" loading="lazy" />
                                    ) : (
                                        <span className="w-9 h-9 rounded-lg bg-[#1B365D] text-white text-xs font-semibold flex items-center justify-center shrink-0" aria-hidden="true">
                                            {initials(user.name)}
                                        </span>
                                    )}
                                    <div className="flex-1 min-w-0">
                                        <p className="text-sm font-semibold text-slate-900 truncate">
                                            {user.name}
                                            {isSelf(user) && <span className="ml-2 text-[10px] font-semibold text-blue-700 bg-blue-50 ring-1 ring-inset ring-blue-200 rounded-md px-1.5 py-0.5">Anda</span>}
                                        </p>
                                        <p className="text-xs text-slate-500 truncate font-mono">{user.employee_number}</p>
                                    </div>
                                    <Badge color={getRoleColor(user.roles[0]?.name)} size="sm">{getRoleLabel(user.roles[0]?.name)}</Badge>
                                </div>
                                <p className="text-xs text-slate-500 mt-2 truncate">
                                    {[user.branch?.company_name, user.department?.name, user.division?.name, user.position?.name].filter(Boolean).join(' · ') || '—'} · {user.branch?.name ?? '—'}
                                </p>
                            </div>
                        ))}
                        {users.data.length === 0 && (
                            <div className="px-5 py-8">
                                <EmptyState
                                    variant={hasFilter ? 'search' : 'empty'}
                                    size="sm"
                                    title="Belum ada user ditemukan."
                                    description={hasFilter ? 'Coba ubah kata kunci atau reset filter.' : 'Klik Tambah User untuk data pertama.'}
                                    action={hasFilter ? (
                                        <button onClick={resetFilters} className="text-sm text-[#1B365D] font-medium hover:underline rounded">Reset filter</button>
                                    ) : (
                                        <Button onClick={openCreate} className="justify-center !py-3 min-h-[48px]">Tambah User</Button>
                                    )}
                                />
                            </div>
                        )}
                        <div className="border-t border-[#ECECEF] bg-white">
                            <Pagination meta={users} links={users.links} />
                        </div>
                    </div>
                </div>

                <SlideOver
                    open={!!panel}
                    onClose={closePanel}
                    title={panel?.type === 'create' ? 'Tambah User' : 'Edit User'}
                    subtitle={panel?.type === 'create' ? 'Lengkapi identitas dan hak akses' : panel?.user.name}
                    icon={panel?.type === 'create' ? <IconPlus className="w-4 h-4" /> : <IconEdit className="w-4 h-4" />}
                    footer={
                        <div className="flex gap-2">
                            {panel?.type === 'edit' && !isSelf(panel.user) && (
                                <Button type="button" variant="danger" onClick={() => askDelete(panel.user)} className="shrink-0" aria-label={`Hapus ${panel.user.name}`}>
                                    <IconTrash className="w-4 h-4" />
                                </Button>
                            )}
                            <Button type="button" variant="secondary" onClick={closePanel} className="shrink-0">Batal</Button>
                            <Button type="submit" form="user-form" loading={processing} className="flex-1 justify-center">
                                {panel?.type === 'create' ? 'Tambah User' : 'Simpan Perubahan'}
                            </Button>
                        </div>
                    }
                >
                    <form id="user-form" onSubmit={submit}>
                        {panel?.type === 'edit' && panel.user?.gate_id && (
                            <p className="text-xs text-blue-700 bg-blue-50 border border-blue-200 rounded-lg px-3.5 py-2.5 mb-3">
                                User dari Gate — identitas & organisasi ikut sync, hanya role yang bisa diubah.
                            </p>
                        )}
                        <div className="bg-white rounded-lg border border-slate-200 p-4 mb-3 shadow-sm">
                            <div className="flex items-center gap-4">
                                {(panel?.user?.photo_url) ? (
                                    <img src={panel.user.photo_url} alt={panel?.user?.name ?? 'Foto user'} className="w-20 h-20 rounded-2xl object-cover shrink-0" />
                                ) : (
                                    <span className="w-20 h-20 rounded-2xl bg-[#1B365D] text-white text-xl font-semibold flex items-center justify-center shrink-0" aria-hidden="true">
                                        {initials(data.name || panel?.user?.name || '?')}
                                    </span>
                                )}
                                <div className="min-w-0 flex-1">
                                    <p className="text-base font-semibold text-slate-900 truncate">{data.name?.trim() || panel?.user?.name || 'User baru'}</p>
                                    <p className="text-xs text-slate-500 mt-0.5 truncate font-mono">{data.employee_number || 'NIP belum diisi'}</p>
                                    <div className="mt-1.5">
                                        {data.role ? <Badge color={getRoleColor(data.role)}>{getRoleLabel(data.role)}</Badge> : <Badge color="gray">Role belum dipilih</Badge>}
                                    </div>
                                </div>
                            </div>
                        </div>

                        {panel?.type === 'edit' && panel.user?.gate_id && (
                            <>
                                <FormSection variant="drawer" title="Identitas" description="Tersinkron dari Gate">
                                    <dl className="space-y-2 text-sm">
                                        <ConfirmRow label="Nama" value={panel.user.name} />
                                        <ConfirmRow label="NIP" value={panel.user.employee_number} />
                                        <ConfirmRow label="Email" value={panel.user.email} />
                                        <ConfirmRow label="Status" value={<Badge color="green">Aktif</Badge>} />
                                    </dl>
                                </FormSection>
                                <FormSection variant="drawer" title="Penempatan">
                                    <dl className="space-y-2 text-sm">
                                        <ConfirmRow label="Perusahaan" value={panel.user.branch?.company_name} />
                                        <ConfirmRow label="Cabang" value={panel.user.branch?.name} />
                                        <ConfirmRow label="Departemen" value={panel.user.department?.name} />
                                        <ConfirmRow label="Divisi" value={panel.user.division?.name} />
                                        <ConfirmRow label="Jabatan" value={panel.user.position?.name} />
                                    </dl>
                                </FormSection>
                            </>
                        )}

                        {!(panel?.type === 'edit' && panel.user?.gate_id) && (
                        <>
                        <FormSection variant="drawer" title="Identitas" description="Nama tampil dan nomor induk pegawai">
                            <FormField compact label="Nama" error={errors.name} required>
                                <TextInput value={data.name} onChange={(e) => setData('name', e.target.value)} placeholder="Nama lengkap" autoComplete="off" />
                            </FormField>
                            <FormField compact label="Employee Number" error={errors.employee_number} required>
                                <TextInput value={data.employee_number} onChange={(e) => setData('employee_number', e.target.value)} placeholder="TOP-000000" autoComplete="off" />
                            </FormField>
                        </FormSection>

                        <FormSection variant="drawer" title="Penempatan & Hak Akses" description="Cabang, departemen, dan role">
                            <FormField compact label="Cabang" error={errors.branch_id} required>
                                <SelectInput value={data.branch_id} onChange={(e) => pilihCabangForm(e.target.value)}>
                                    <option value="">Pilih...</option>
                                    {branches.map((b) => <option key={b.id} value={b.id}>{b.company_name ?? b.name}</option>)}
                                </SelectInput>
                            </FormField>
                            <FormField compact label="Departemen" error={errors.department_id} hint="Kosongkan jika tidak relevan (misal manager)">
                                <SelectInput value={data.department_id} onChange={(e) => pilihDepartemenForm(e.target.value)}>
                                    <option value="">Tidak ada</option>
                                    {deptOpsiForm.map((d) => <option key={d.id} value={d.id}>{labelOpsi(departments, d)}</option>)}
                                </SelectInput>
                            </FormField>
                            <div className="grid grid-cols-2 gap-2.5">
                                <FormField compact label="Divisi" error={errors.division_id}>
                                    <SelectInput value={data.division_id} onChange={(e) => pilihDivisiForm(e.target.value)}>
                                        <option value="">Tidak ada</option>
                                        {divOpsiForm.map((d) => <option key={d.id} value={d.id}>{labelOpsi(divisions, d)}</option>)}
                                    </SelectInput>
                                </FormField>
                                <FormField compact label="Jabatan" error={errors.position_id}>
                                    <SelectInput value={data.position_id} onChange={(e) => setData('position_id', e.target.value)}>
                                        <option value="">Tidak ada</option>
                                        {posOpsiForm.map((p) => <option key={p.id} value={p.id}>{labelOpsi(positions, p)}</option>)}
                                    </SelectInput>
                                </FormField>
                            </div>
                            <FormField compact label="Role" error={errors.role} hint={data.role ? getRoleDescription(data.role) : 'Pilih sesuai fungsi kerja user'} required>
                                <SelectInput value={data.role} onChange={(e) => setData('role', e.target.value)}>
                                    <option value="">Pilih...</option>
                                    {roles.map((r) => <option key={r} value={r}>{getRoleLabel(r)}</option>)}
                                </SelectInput>
                            </FormField>
                        </FormSection>
                        </>
                        )}

                        {panel?.type === 'edit' && panel.user?.gate_id && (
                            <FormSection variant="drawer" title="Hak Akses" description="Hanya role yang bisa diubah">
                                <FormField compact label="Role" error={errors.role} hint={data.role ? getRoleDescription(data.role) : 'Pilih sesuai fungsi kerja user'} required>
                                    <SelectInput value={data.role} onChange={(e) => setData('role', e.target.value)}>
                                        <option value="">Pilih...</option>
                                        {roles.map((r) => <option key={r} value={r}>{getRoleLabel(r)}</option>)}
                                    </SelectInput>
                                </FormField>
                            </FormSection>
                        )}

                        {!(panel?.type === 'edit' && panel.user?.gate_id) && (
                        <FormSection variant="drawer" title="Password" description={panel?.type === 'create' ? 'Minimal 8 karakter' : 'Kosongkan jika tidak ingin ganti'}>
                            <FormField
                                compact
                                label={panel?.type === 'create' ? 'Password' : 'Password Baru'}
                                error={errors.password}
                                required={panel?.type === 'create'}
                            >
                                <div className="flex gap-2">
                                    <div className="relative flex-1">
                                        <TextInput
                                            type={showPassword ? 'text' : 'password'}
                                            value={data.password}
                                            onChange={(e) => setData('password', e.target.value)}
                                            placeholder="••••••••"
                                            autoComplete="new-password"
                                            className="!pr-11"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowPassword(!showPassword)}
                                            className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-medium text-slate-400 hover:text-slate-700"
                                            aria-label={showPassword ? 'Sembunyikan password' : 'Tampilkan password'}
                                        >
                                            {showPassword ? 'Hide' : 'Show'}
                                        </button>
                                    </div>
                                    <Button type="button" variant="secondary" className="!px-3" onClick={() => setData('password', randomPassword())} aria-label="Generate password acak">
                                        <IconRefresh className="w-4 h-4" />
                                    </Button>
                                </div>
                            </FormField>
                        </FormSection>
                        )}

                        {panel?.type === 'edit' && isSelf(panel.user) && (
                            <p className="text-xs text-amber-600 bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5">
                                Ini akun Anda sendiri — hapus diri dinonaktifkan demi keamanan.
                            </p>
                        )}
                    </form>
                </SlideOver>

                <ConfirmModal
                    open={!!confirmDelete}
                    onClose={() => setConfirmDelete(null)}
                    onConfirm={confirmDeleteUser}
                    loading={deleting}
                    title="Hapus User?"
                    confirmLabel="Ya, Hapus"
                    confirmVariant="danger"
                    note="User terhapus permanen dan tidak bisa login lagi. Tindakan ini tidak bisa dibatalkan."
                >
                    <ConfirmRow label="Nama" value={confirmDelete?.name} />
                    <ConfirmRow label="NIP" value={confirmDelete?.employee_number} />
                    <ConfirmRow label="Role" value={getRoleLabel(confirmDelete?.roles?.[0]?.name)} />
                </ConfirmModal>
            </div>
        </SettingsLayout>
    );
}


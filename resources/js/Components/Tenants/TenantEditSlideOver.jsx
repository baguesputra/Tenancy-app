import { Link, useForm } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import Badge from '@/Components/Badge';
import Button from '@/Components/Form/Button';
import Checkbox from '@/Components/Form/Checkbox';
import FileInput from '@/Components/Form/FileInput';
import FormField from '@/Components/Form/FormField';
import FormSection from '@/Components/Form/FormSection';
import SelectInput from '@/Components/Form/SelectInput';
import TextInput from '@/Components/Form/TextInput';
import Textarea from '@/Components/Form/Textarea';
import { IconEdit, IconExternalLink, IconLock, IconPlus, IconTrash } from '@/Components/Icons';
import SlideOver from '@/Components/SlideOver';
import initials from '@/utils/initials';

const emptyContact = () => ({ name: '', position: '', phone: '', email: '', type: '' });

const buildInitialData = (tenant) => ({
    name: tenant?.name ?? '',
    trade_name: tenant?.trade_name ?? '',
    business_category: tenant?.business_category ?? '',
    legal_entity_name: tenant?.legal_entity_name ?? '',
    entity_type: tenant?.entity_type ?? '',
    company_phone: tenant?.company_phone ?? '',
    company_email: tenant?.company_email ?? '',
    company_address: tenant?.company_address ?? '',
    operating_hours_start: tenant?.operating_hours_start ? String(tenant.operating_hours_start).slice(0, 5) : '',
    operating_hours_end: tenant?.operating_hours_end ? String(tenant.operating_hours_end).slice(0, 5) : '',
    description: tenant?.description ?? '',
    tenant_category_id: tenant?.tenant_category_id ?? '',
    product_category_id: tenant?.product_category_id ?? '',
    branch_id: tenant?.branch_id ?? '',
    is_active: tenant?.is_active ?? true,
    pic_name: tenant?.pic_name ?? '',
    pic_position: tenant?.pic_position ?? '',
    pic_phone: tenant?.pic_phone ?? '',
    logo: null,
    contacts: tenant?.contacts?.length
        ? tenant.contacts.map((c) => ({
            id: c.id ?? undefined,
            name: c.name ?? '',
            position: c.position ?? '',
            phone: c.phone ?? '',
            email: c.email ?? '',
            type: c.type ?? '',
        }))
        : [emptyContact()],
});

export default function TenantEditSlideOver({
    open,
    onClose,
    tenant,
    tenantCategories = [],
    productCategories = [],
    branches = [],
    canPickBranch = false,
    canDelete = false,
    looUrl = null,
    onRequestDelete = null,
}) {
    const isLooBacked = Boolean(tenant?.is_loo_backed ?? tenant?.loo_id != null);
    const [logoPreview, setLogoPreview] = useState(tenant?.logo_url ?? null);

    const { data, setData, post, processing, errors, clearErrors, transform } = useForm(buildInitialData(tenant));

    useEffect(() => {
        if (!open || !tenant) return undefined;
        setData(buildInitialData(tenant));
        setLogoPreview(tenant.logo_url ?? null);
        clearErrors();
        return undefined;
    }, [open, tenant?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => () => {
        if (logoPreview && logoPreview.startsWith('blob:')) {
            URL.revokeObjectURL(logoPreview);
        }
    }, [logoPreview]);

    const handleClose = () => {
        if (logoPreview && logoPreview.startsWith('blob:')) {
            URL.revokeObjectURL(logoPreview);
        }
        onClose?.();
    };

    const onLogoChange = (e) => {
        const file = e.target.files?.[0] ?? null;
        setData('logo', file);
        if (logoPreview && logoPreview.startsWith('blob:')) {
            URL.revokeObjectURL(logoPreview);
        }
        setLogoPreview(file ? URL.createObjectURL(file) : (tenant?.logo_url ?? null));
    };

    const clearPickedLogo = () => {
        setData('logo', null);
        if (logoPreview && logoPreview.startsWith('blob:')) {
            URL.revokeObjectURL(logoPreview);
        }
        setLogoPreview(tenant?.logo_url ?? null);
    };

    const updateContact = (idx, field, value) => {
        const next = [...data.contacts];
        next[idx] = { ...next[idx], [field]: value };
        setData('contacts', next);
    };

    const addContact = () => setData('contacts', [...data.contacts, emptyContact()]);
    const removeContact = (idx) => setData('contacts', data.contacts.filter((_, i) => i !== idx));

    const submit = (e) => {
        e.preventDefault();
        if (!tenant) return;
        transform((current) => ({
            ...current,
            _method: 'put',
            is_active: current.is_active ? 1 : 0,
        }));
        post(`/tenants/${tenant.id}`, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => handleClose(),
        });
    };

    const displayName = (data.name || '').trim() || tenant?.name || 'Profil Tenant';
    const tenantCatName =
        tenantCategories.find((c) => String(c.id) === String(data.tenant_category_id))?.name
        ?? tenant?.tenant_category?.name
        ?? tenant?.tenantCategory?.name;
    const productCatName =
        productCategories.find((c) => String(c.id) === String(data.product_category_id))?.name
        ?? tenant?.product_category?.name
        ?? tenant?.productCategory?.name;
    const branchName =
        branches.find((b) => String(b.id) === String(data.branch_id))?.name
        ?? tenant?.branch?.name;
    const meta = [tenantCatName, productCatName, branchName].filter(Boolean).join(' · ');

    return (
        <SlideOver
            open={open}
            onClose={handleClose}
            title={tenant ? `Edit Profil — ${tenant.name}` : 'Edit Profil Tenant'}
            subtitle={isLooBacked ? 'Logo, status aktif, kontak perusahaan, dan PIC operasional' : 'Identitas lengkap, legalitas, logo, dan kontak PIC'}
            icon={<IconEdit className="w-4 h-4" />}
            maxWidth="max-w-xl"
            footer={
                <div className="flex items-center justify-between gap-2">
                    <div>
                        {canDelete && onRequestDelete && (
                            <Button
                                type="button"
                                variant="secondary"
                                onClick={() => {
                                    handleClose();
                                    onRequestDelete(tenant);
                                }}
                                className="!border-rose-200 !text-rose-700 hover:!bg-rose-50 hover:!border-rose-300"
                            >
                                <IconTrash className="w-3.5 h-3.5 mr-1.5" aria-hidden="true" />
                                Hapus Tenant
                            </Button>
                        )}
                    </div>
                    <div className="flex items-center gap-2 ml-auto">
                        <Button type="button" variant="secondary" onClick={handleClose}>
                            Batal
                        </Button>
                        <Button type="submit" form="tenant-profile-edit-form" loading={processing}>
                            Simpan Perubahan
                        </Button>
                    </div>
                </div>
            }
        >
            <form id="tenant-profile-edit-form" onSubmit={submit} className="space-y-5">
                {/* Kartu Identitas & Unggah Logo */}
                <div className="rounded-lg border border-[#E4E4E7] bg-white p-4 space-y-3">
                    <div className="flex items-center gap-3.5">
                        {logoPreview ? (
                            <img
                                src={logoPreview}
                                alt={`Logo ${displayName}`}
                                className="h-16 w-16 rounded-lg object-contain bg-white border border-[#E4E4E7] p-1.5 shrink-0"
                            />
                        ) : (
                            <span
                                className="h-16 w-16 rounded-lg bg-[#1B365D] text-white text-lg font-semibold flex items-center justify-center shrink-0"
                                aria-hidden="true"
                            >
                                {initials(displayName)}
                            </span>
                        )}
                        <div className="min-w-0 flex-1">
                            <p className="text-sm font-semibold text-slate-900 truncate">{displayName}</p>
                            {meta ? (
                                <p className="text-xs text-slate-500 mt-0.5 truncate">{meta}</p>
                            ) : (
                                <p className="text-xs text-slate-400 mt-0.5">Kelola detail profil tenant di bawah</p>
                            )}
                            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                <Badge color={data.is_active ? 'green' : 'gray'} size="sm" dot>
                                    {data.is_active ? 'Aktif' : 'Nonaktif'}
                                </Badge>
                                <span className="inline-flex items-center rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                    {isLooBacked ? 'Dari LOO' : 'Legacy'}
                                </span>
                            </div>
                        </div>
                    </div>

                    <FormField compact label="Logo Tenant" error={errors.logo} className="mb-0">
                        <FileInput
                            compact
                            accept=".jpg,.jpeg,.png,.webp"
                            file={data.logo}
                            currentFile={tenant?.logo_url ? { name: 'Logo tersimpan' } : null}
                            onChange={onLogoChange}
                            onClear={data.logo ? clearPickedLogo : null}
                            maxSize={2 * 1024 * 1024}
                        />
                    </FormField>
                </div>

                {isLooBacked ? (
                    <>
                        <div className="rounded-lg border border-[#E4E4E7] bg-white px-3.5 py-3 text-xs text-slate-600 flex items-start justify-between gap-3">
                            <div className="flex items-start gap-2.5 min-w-0">
                                <IconLock className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
                                <span className="leading-relaxed">
                                    Identitas badan hukum, nama brand, dan berkas legalitas bersumber dari LOO &amp; Adendum PSM (tidak dapat diubah dari sini). Anda dapat memperbarui logo, status operasional, jam &amp; kontak operasional, serta narahubung.
                                </span>
                            </div>
                            {looUrl && (
                                <Link
                                    href={looUrl}
                                    className="inline-flex items-center gap-1 font-semibold text-[#1B365D] hover:underline shrink-0"
                                >
                                    <span>Buka LOO</span>
                                    <IconExternalLink className="w-3 h-3" aria-hidden="true" />
                                </Link>
                            )}
                        </div>

                        <FormSection variant="drawer" title="Status, Jam & Kontak Operasional" description="Kanal korespondensi resmi & jam buka toko">
                            <div className="space-y-3">
                                <div className="flex items-center justify-between rounded-lg border border-[#E4E4E7] bg-white px-3 py-2.5">
                                    <span className="text-xs font-medium text-slate-700">Status operasional tenant</span>
                                    <Checkbox
                                        label={data.is_active ? 'Aktif' : 'Nonaktif'}
                                        checked={Boolean(data.is_active)}
                                        onChange={(e) => setData('is_active', e.target.checked)}
                                    />
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <FormField compact label="Jam Operasional Mulai" error={errors.operating_hours_start} className="mb-0">
                                        <TextInput
                                            type="time"
                                            value={data.operating_hours_start}
                                            onChange={(e) => setData('operating_hours_start', e.target.value)}
                                        />
                                    </FormField>
                                    <FormField compact label="Jam Operasional Selesai" error={errors.operating_hours_end} className="mb-0">
                                        <TextInput
                                            type="time"
                                            value={data.operating_hours_end}
                                            onChange={(e) => setData('operating_hours_end', e.target.value)}
                                        />
                                    </FormField>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <FormField compact label="Telepon Perusahaan" error={errors.company_phone} className="mb-0">
                                        <TextInput
                                            value={data.company_phone}
                                            onChange={(e) => setData('company_phone', e.target.value)}
                                            placeholder="021 / 08xx-xxxx-xxxx"
                                        />
                                    </FormField>
                                    <FormField compact label="Email Perusahaan" error={errors.company_email} className="mb-0">
                                        <TextInput
                                            type="email"
                                            value={data.company_email}
                                            onChange={(e) => setData('company_email', e.target.value)}
                                            placeholder="toko@perusahaan.com"
                                        />
                                    </FormField>
                                </div>
                                <FormField compact label="Alamat Korespondensi" error={errors.company_address} className="mb-0">
                                    <Textarea
                                        value={data.company_address}
                                        onChange={(e) => setData('company_address', e.target.value)}
                                        rows={2}
                                        placeholder="Alamat lengkap kantor/korespondensi"
                                    />
                                </FormField>
                                <FormField compact label="Catatan Operasional" error={errors.description} className="mb-0">
                                    <Textarea
                                        value={data.description}
                                        onChange={(e) => setData('description', e.target.value)}
                                        rows={2}
                                        placeholder="Catatan jam muat, akses operasional, atau keterangan toko"
                                    />
                                </FormField>
                            </div>
                        </FormSection>
                    </>
                ) : (
                    <>
                        <FormSection variant="drawer" title="Identitas Bisnis" description="Nama brand, badan hukum, kategori, dan status">
                            <div className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <FormField compact label="Nama Brand / Toko" error={errors.name} required className="mb-0">
                                        <TextInput
                                            value={data.name}
                                            onChange={(e) => setData('name', e.target.value)}
                                            placeholder="cth. Kopi Senja"
                                        />
                                    </FormField>
                                    <FormField compact label="Nama Dagang / Merk" error={errors.trade_name} className="mb-0">
                                        <TextInput
                                            value={data.trade_name}
                                            onChange={(e) => setData('trade_name', e.target.value)}
                                            placeholder="Opsional"
                                        />
                                    </FormField>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                    <FormField compact label="Nama Badan Hukum" error={errors.legal_entity_name} className="mb-0 sm:col-span-2">
                                        <TextInput
                                            value={data.legal_entity_name}
                                            onChange={(e) => setData('legal_entity_name', e.target.value)}
                                            placeholder="cth. PT Senja Abadi"
                                        />
                                    </FormField>
                                    <FormField compact label="Jenis Badan Hukum" error={errors.entity_type} className="mb-0">
                                        <SelectInput
                                            value={data.entity_type}
                                            onChange={(e) => setData('entity_type', e.target.value)}
                                        >
                                            <option value="">Pilih...</option>
                                            <option value="PT">PT</option>
                                            <option value="CV">CV</option>
                                            <option value="Perorangan">Perorangan</option>
                                        </SelectInput>
                                    </FormField>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <FormField compact label="Kategori Tenant" error={errors.tenant_category_id} required className="mb-0">
                                        <SelectInput
                                            value={data.tenant_category_id}
                                            onChange={(e) => setData('tenant_category_id', e.target.value)}
                                        >
                                            <option value="">Pilih...</option>
                                            {tenantCategories.map((c) => (
                                                <option key={c.id} value={c.id}>{c.name}</option>
                                            ))}
                                        </SelectInput>
                                    </FormField>
                                    <FormField compact label="Kategori Produk" error={errors.product_category_id} required className="mb-0">
                                        <SelectInput
                                            value={data.product_category_id}
                                            onChange={(e) => setData('product_category_id', e.target.value)}
                                        >
                                            <option value="">Pilih...</option>
                                            {productCategories.map((c) => (
                                                <option key={c.id} value={c.id}>{c.name}</option>
                                            ))}
                                        </SelectInput>
                                    </FormField>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <FormField compact label="Kategori Bisnis" error={errors.business_category} className="mb-0">
                                        <TextInput
                                            value={data.business_category}
                                            onChange={(e) => setData('business_category', e.target.value)}
                                            placeholder="cth. Coffee & Bakery"
                                        />
                                    </FormField>
                                    {canPickBranch && (
                                        <FormField compact label="Cabang" error={errors.branch_id} required className="mb-0">
                                            <SelectInput
                                                value={data.branch_id}
                                                onChange={(e) => setData('branch_id', e.target.value)}
                                            >
                                                <option value="">Pilih...</option>
                                                {branches.map((b) => (
                                                    <option key={b.id} value={b.id}>{b.name}</option>
                                                ))}
                                            </SelectInput>
                                        </FormField>
                                    )}
                                </div>

                                <div className="flex items-center justify-between rounded-lg border border-[#E4E4E7] bg-white px-3 py-2.5">
                                    <span className="text-xs font-medium text-slate-700">Status operasional tenant</span>
                                    <Checkbox
                                        label={data.is_active ? 'Aktif' : 'Nonaktif'}
                                        checked={Boolean(data.is_active)}
                                        onChange={(e) => setData('is_active', e.target.checked)}
                                    />
                                </div>
                            </div>
                        </FormSection>

                        <FormSection variant="drawer" title="Jam & Kontak Operasional" description="Jam operasional & kanal korespondensi toko">
                            <div className="space-y-3">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <FormField compact label="Jam Operasional Mulai" error={errors.operating_hours_start} className="mb-0">
                                        <TextInput
                                            type="time"
                                            value={data.operating_hours_start}
                                            onChange={(e) => setData('operating_hours_start', e.target.value)}
                                        />
                                    </FormField>
                                    <FormField compact label="Jam Operasional Selesai" error={errors.operating_hours_end} className="mb-0">
                                        <TextInput
                                            type="time"
                                            value={data.operating_hours_end}
                                            onChange={(e) => setData('operating_hours_end', e.target.value)}
                                        />
                                    </FormField>
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    <FormField compact label="Telepon" error={errors.company_phone} className="mb-0">
                                        <TextInput
                                            value={data.company_phone}
                                            onChange={(e) => setData('company_phone', e.target.value)}
                                            placeholder="08xx-xxxx-xxxx"
                                        />
                                    </FormField>
                                    <FormField compact label="Email" error={errors.company_email} className="mb-0">
                                        <TextInput
                                            type="email"
                                            value={data.company_email}
                                            onChange={(e) => setData('company_email', e.target.value)}
                                            placeholder="toko@email.com"
                                        />
                                    </FormField>
                                </div>
                                <FormField compact label="Alamat" error={errors.company_address} className="mb-0">
                                    <Textarea
                                        value={data.company_address}
                                        onChange={(e) => setData('company_address', e.target.value)}
                                        rows={2}
                                        placeholder="Alamat lengkap toko/kantor"
                                    />
                                </FormField>
                                <FormField compact label="Catatan Operasional" error={errors.description} className="mb-0">
                                    <Textarea
                                        value={data.description}
                                        onChange={(e) => setData('description', e.target.value)}
                                        rows={2}
                                        placeholder="Catatan jam muat, akses operasional, atau keterangan toko"
                                    />
                                </FormField>
                            </div>
                        </FormSection>
                    </>
                )}

                <FormSection
                    variant="drawer"
                    title={`PIC / Narahubung (${data.contacts.length})`}
                    description="PIC Operasional pertama otomatis tersinkron sebagai PIC utama di Denah Lantai, Sidak, dan Surat Izin Kerja."
                >
                    <div className="space-y-2.5">
                        {data.contacts.map((contact, idx) => (
                            <div key={idx} className="rounded-lg border border-[#E4E4E7] bg-white p-3 space-y-2">
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-semibold text-slate-700">PIC {idx + 1}</span>
                                    {data.contacts.length > 1 && (
                                        <button
                                            type="button"
                                            onClick={() => removeContact(idx)}
                                            className="text-xs font-medium text-rose-600 hover:text-rose-700 rounded focus-visible:outline-2 focus-visible:outline-rose-500"
                                        >
                                            Hapus
                                        </button>
                                    )}
                                </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                    <TextInput
                                        placeholder="Nama *"
                                        value={contact.name}
                                        onChange={(e) => updateContact(idx, 'name', e.target.value)}
                                        error={errors[`contacts.${idx}.name`]}
                                        aria-label={`Nama PIC ${idx + 1}`}
                                    />
                                    <TextInput
                                        placeholder="Jabatan"
                                        value={contact.position ?? ''}
                                        onChange={(e) => updateContact(idx, 'position', e.target.value)}
                                        aria-label={`Jabatan PIC ${idx + 1}`}
                                    />
                                    <TextInput
                                        placeholder="Telepon"
                                        value={contact.phone ?? ''}
                                        onChange={(e) => updateContact(idx, 'phone', e.target.value)}
                                        aria-label={`Telepon PIC ${idx + 1}`}
                                    />
                                    <TextInput
                                        placeholder="Email"
                                        type="email"
                                        value={contact.email ?? ''}
                                        onChange={(e) => updateContact(idx, 'email', e.target.value)}
                                        aria-label={`Email PIC ${idx + 1}`}
                                    />
                                </div>
                                <SelectInput
                                    value={contact.type ?? ''}
                                    onChange={(e) => updateContact(idx, 'type', e.target.value)}
                                    className="!py-2 text-xs"
                                    aria-label={`Tipe PIC ${idx + 1}`}
                                >
                                    <option value="">Tipe kontak...</option>
                                    <option value="operasional">Operasional (PIC Utama)</option>
                                    {(!isLooBacked || contact.type === 'legal') && (
                                        <option value="legal">Legal</option>
                                    )}
                                    <option value="finance">Finance</option>
                                    <option value="darurat">Darurat</option>
                                </SelectInput>
                            </div>
                        ))}
                        <Button
                            type="button"
                            variant="secondary"
                            onClick={addContact}
                            className="text-xs w-full justify-center border-dashed"
                        >
                            <IconPlus className="w-3.5 h-3.5 mr-1" aria-hidden="true" />
                            Tambah PIC
                        </Button>
                    </div>
                </FormSection>
            </form>
        </SlideOver>
    );
}

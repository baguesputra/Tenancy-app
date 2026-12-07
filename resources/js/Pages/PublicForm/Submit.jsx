import { Head, useForm } from '@inertiajs/react';
import { useEffect } from 'react';
import Button from '@/Components/Form/Button';
import DateInput from '@/Components/Form/DateInput';
import FormField from '@/Components/Form/FormField';
import SelectInput from '@/Components/Form/SelectInput';
import Textarea from '@/Components/Form/Textarea';
import TextInput from '@/Components/Form/TextInput';
import { IconCar, IconDocument, IconShieldCheck } from '@/Components/Icons';

export default function Submit({
    accessMode = 'invite',
    formType = 'parkir',
    actionUrl = '',
    branchName = 'Duta Mall',
    inviteInfo = null,
    todayDate = '',
    challenge = { guard: '', question: '' },
}) {
    const isParkir = formType === 'parkir';
    const isCounter = accessMode === 'counter';
    const hasLockedTenant = !isCounter && Boolean(inviteInfo?.tenantName);

    const { data, setData, post, processing, errors } = useForm({
        _form_guard: challenge?.guard ?? '',
        challenge_answer: '',
        website_url: '',
        counter_code: '',

        // Parkir fields
        request_date: todayDate,
        store_name_snapshot: '',
        floor_snapshot: '',
        block_snapshot: '',
        unit_number_snapshot: '',
        vehicle_plate: '',
        vehicle_type: 'mobil',
        pic_name: '',
        applicant_name: '',
        applicant_position: '',

        // Customer fields
        customer_company_name: '',
        customer_invoice_address: '',
        customer_company_phone: '',
        customer_npwp_number: '',
        customer_npwp_name: '',
        customer_npwp_address: '',
        customer_pic_name: '',
        customer_pic_position: '',
        customer_pic_ktp: '',
        customer_pic_phone: '',
        customer_pic_email: '',
        customer_tenant_relation: inviteInfo?.tenantName ?? '',
        customer_billing_description: '',
        customer_amount: '',
        customer_city: branchName,
        customer_request_date: todayDate,
        customer_notes: '',
    });

    useEffect(() => {
        setData((prev) => ({
            ...prev,
            _form_guard: challenge?.guard ?? '',
            challenge_answer: '',
        }));
    }, [challenge?.guard]);

    const handleSubmit = (e) => {
        e.preventDefault();
        post(actionUrl, {
            preserveScroll: true,
        });
    };

    const formTitle = isParkir ? 'Formulir Langganan Parkir' : 'Customer Isi Form';
    const formDesc = isParkir
        ? 'Pengajuan pendaftaran langganan parkir kendaraan tenant.'
        : 'Pengisian data perusahaan, PIC, dan rincian administrasi customer.';

    return (
        <div className="min-h-screen bg-[#F7F9FC] px-4 py-6 sm:py-10">
            <Head title={`${formTitle} — ${branchName}`} />
            <div className="mx-auto w-full max-w-2xl space-y-4">
                <header className="rounded-xl border border-[#D8E1EC] bg-white p-5 sm:p-6">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                        <img src="/images/logo.png" alt="Duta Mall" className="h-9 w-auto object-contain" />
                        <span className="inline-flex items-center rounded-full border border-[#D8E1EC] bg-[#F7F9FC] px-3 py-1 text-xs font-semibold text-[#1B365D]">
                            {branchName}
                        </span>
                    </div>
                    <div className="mt-4 flex items-start gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-[#1B365D]/5 text-[#1B365D]">
                            {isParkir ? <IconCar className="h-5 w-5" /> : <IconDocument className="h-5 w-5" />}
                        </div>
                        <div>
                            <h1 className="text-lg font-bold text-slate-900 sm:text-xl">{formTitle}</h1>
                            <p className="mt-0.5 text-xs text-slate-500 sm:text-sm">{formDesc}</p>
                        </div>
                    </div>

                    {hasLockedTenant && (
                        <div className="mt-4 rounded-lg border border-[#D8E1EC] bg-[#F7F9FC] px-3.5 py-2.5 text-xs text-slate-700">
                            <div className="font-semibold text-slate-900">
                                Tenant Terkait: {inviteInfo.tenantName}
                                {inviteInfo.unitLabel ? ` (${inviteInfo.unitLabel})` : ''}
                            </div>
                            {inviteInfo.label && <div className="mt-0.5 text-slate-500">{inviteInfo.label}</div>}
                        </div>
                    )}
                </header>

                {errors.rate_limit && (
                    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                        {errors.rate_limit}
                    </div>
                )}
                {errors.form && (
                    <div role="alert" className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-700">
                        {errors.form}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    {/* Field honeypot anti-bot tersembunyi */}
                    <div
                        aria-hidden="true"
                        style={{ position: 'absolute', left: '-10000px', top: 'auto', width: '1px', height: '1px', overflow: 'hidden' }}
                    >
                        <label htmlFor="website_url">Website</label>
                        <input
                            id="website_url"
                            type="text"
                            name="website_url"
                            tabIndex={-1}
                            autoComplete="off"
                            value={data.website_url}
                            onChange={(e) => setData('website_url', e.target.value)}
                        />
                    </div>

                    {isCounter && (
                        <section className="rounded-xl border border-[#D8E1EC] bg-white p-5 space-y-3">
                            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#1B365D]">
                                <IconShieldCheck className="h-4 w-4" aria-hidden="true" />
                                <span>Kode Konter Tenancy</span>
                            </div>
                            <FormField
                                label="Masukkan Kode Konter Harian"
                                required
                                error={errors.counter_code}
                                hint="Tanyakan atau lihat 6 karakter kode harian yang tampil di layar konter petugas Tenancy."
                            >
                                <TextInput
                                    value={data.counter_code}
                                    onChange={(e) => setData('counter_code', e.target.value.toUpperCase())}
                                    placeholder="Contoh: AB12CD"
                                    maxLength={16}
                                    className="font-mono uppercase tracking-widest"
                                    error={errors.counter_code}
                                />
                            </FormField>
                        </section>
                    )}

                    {isParkir ? (
                        <>
                            <section className="rounded-xl border border-[#D8E1EC] bg-white p-5 space-y-4">
                                <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
                                    Data Tenant & Kendaraan
                                </h2>

                                {!hasLockedTenant && (
                                    <>
                                        <FormField label="Nama Toko / Tenant" required error={errors.store_name_snapshot}>
                                            <TextInput
                                                value={data.store_name_snapshot}
                                                onChange={(e) => setData('store_name_snapshot', e.target.value)}
                                                placeholder="Masukkan nama toko / brand Anda"
                                                error={errors.store_name_snapshot}
                                            />
                                        </FormField>
                                        <div className="grid grid-cols-3 gap-3">
                                            <FormField label="Lantai" error={errors.floor_snapshot}>
                                                <TextInput
                                                    value={data.floor_snapshot}
                                                    onChange={(e) => setData('floor_snapshot', e.target.value)}
                                                    placeholder="cth. GF"
                                                    error={errors.floor_snapshot}
                                                />
                                            </FormField>
                                            <FormField label="Blok" error={errors.block_snapshot}>
                                                <TextInput
                                                    value={data.block_snapshot}
                                                    onChange={(e) => setData('block_snapshot', e.target.value)}
                                                    placeholder="cth. A"
                                                    error={errors.block_snapshot}
                                                />
                                            </FormField>
                                            <FormField label="No. Unit" error={errors.unit_number_snapshot}>
                                                <TextInput
                                                    value={data.unit_number_snapshot}
                                                    onChange={(e) => setData('unit_number_snapshot', e.target.value)}
                                                    placeholder="cth. 01"
                                                    error={errors.unit_number_snapshot}
                                                />
                                            </FormField>
                                        </div>
                                    </>
                                )}

                                <FormField label="Tanggal Pengajuan" required error={errors.request_date}>
                                    <DateInput
                                        value={data.request_date}
                                        onChange={(e) => setData('request_date', e.target.value)}
                                        error={errors.request_date}
                                    />
                                </FormField>

                                <FormField
                                    label="Nomor Polisi (NOPOL)"
                                    required
                                    error={errors.vehicle_plate}
                                    hint="Satu formulir berlaku untuk 1 kendaraan."
                                >
                                    <TextInput
                                        value={data.vehicle_plate}
                                        onChange={(e) => setData('vehicle_plate', e.target.value.toUpperCase())}
                                        placeholder="cth. DA 1234 AB"
                                        className="font-mono uppercase"
                                        error={errors.vehicle_plate}
                                    />
                                </FormField>

                                <FormField label="Jenis Kendaraan" required error={errors.vehicle_type}>
                                    <SelectInput
                                        value={data.vehicle_type}
                                        onChange={(e) => setData('vehicle_type', e.target.value)}
                                        error={errors.vehicle_type}
                                    >
                                        <option value="mobil">Mobil Penumpang (R4)</option>
                                        <option value="motor">Sepeda Motor (R2)</option>
                                    </SelectInput>
                                </FormField>
                            </section>

                            <section className="rounded-xl border border-[#D8E1EC] bg-white p-5 space-y-4">
                                <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
                                    Data Pemohon & Penanggung Jawab
                                </h2>
                                <FormField label="Nama Penanggung Jawab Tenant" required error={errors.pic_name}>
                                    <TextInput
                                        value={data.pic_name}
                                        onChange={(e) => setData('pic_name', e.target.value)}
                                        placeholder="Nama lengkap penanggung jawab"
                                        error={errors.pic_name}
                                    />
                                </FormField>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <FormField label="Nama Pemohon" required error={errors.applicant_name}>
                                        <TextInput
                                            value={data.applicant_name}
                                            onChange={(e) => setData('applicant_name', e.target.value)}
                                            placeholder="Nama lengkap pemohon"
                                            error={errors.applicant_name}
                                        />
                                    </FormField>
                                    <FormField label="Jabatan" required error={errors.applicant_position}>
                                        <TextInput
                                            value={data.applicant_position}
                                            onChange={(e) => setData('applicant_position', e.target.value)}
                                            placeholder="cth. Store Manager"
                                            error={errors.applicant_position}
                                        />
                                    </FormField>
                                </div>
                            </section>
                        </>
                    ) : (
                        <>
                            <section className="rounded-xl border border-[#D8E1EC] bg-white p-5 space-y-4">
                                <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
                                    Identitas Perusahaan & NPWP
                                </h2>
                                <FormField label="Nama Perusahaan" required error={errors.customer_company_name}>
                                    <TextInput
                                        value={data.customer_company_name}
                                        onChange={(e) => setData('customer_company_name', e.target.value)}
                                        error={errors.customer_company_name}
                                    />
                                </FormField>
                                <FormField label="Alamat Pengiriman Invoice" required error={errors.customer_invoice_address}>
                                    <Textarea
                                        rows={3}
                                        value={data.customer_invoice_address}
                                        onChange={(e) => setData('customer_invoice_address', e.target.value)}
                                        error={errors.customer_invoice_address}
                                    />
                                </FormField>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <FormField label="No. Telp/HP Perusahaan" required error={errors.customer_company_phone}>
                                        <TextInput
                                            value={data.customer_company_phone}
                                            onChange={(e) => setData('customer_company_phone', e.target.value)}
                                            error={errors.customer_company_phone}
                                        />
                                    </FormField>
                                    <FormField label="Hubungan / Nama Tenant" error={errors.customer_tenant_relation}>
                                        <TextInput
                                            value={data.customer_tenant_relation}
                                            onChange={(e) => setData('customer_tenant_relation', e.target.value)}
                                            placeholder="Opsional"
                                            error={errors.customer_tenant_relation}
                                        />
                                    </FormField>
                                </div>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                    <FormField label="No. NPWP" error={errors.customer_npwp_number}>
                                        <TextInput
                                            value={data.customer_npwp_number}
                                            onChange={(e) => setData('customer_npwp_number', e.target.value)}
                                            error={errors.customer_npwp_number}
                                        />
                                    </FormField>
                                    <FormField label="Nama di NPWP" error={errors.customer_npwp_name}>
                                        <TextInput
                                            value={data.customer_npwp_name}
                                            onChange={(e) => setData('customer_npwp_name', e.target.value)}
                                            error={errors.customer_npwp_name}
                                        />
                                    </FormField>
                                    <FormField label="Alamat di NPWP" error={errors.customer_npwp_address}>
                                        <TextInput
                                            value={data.customer_npwp_address}
                                            onChange={(e) => setData('customer_npwp_address', e.target.value)}
                                            error={errors.customer_npwp_address}
                                        />
                                    </FormField>
                                </div>
                            </section>

                            <section className="rounded-xl border border-[#D8E1EC] bg-white p-5 space-y-4">
                                <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
                                    Data PIC
                                </h2>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                                    <FormField label="Nama PIC" required error={errors.customer_pic_name}>
                                        <TextInput
                                            value={data.customer_pic_name}
                                            onChange={(e) => setData('customer_pic_name', e.target.value)}
                                            error={errors.customer_pic_name}
                                        />
                                    </FormField>
                                    <FormField label="Jabatan" required error={errors.customer_pic_position}>
                                        <TextInput
                                            value={data.customer_pic_position}
                                            onChange={(e) => setData('customer_pic_position', e.target.value)}
                                            error={errors.customer_pic_position}
                                        />
                                    </FormField>
                                    <FormField label="No. KTP" required error={errors.customer_pic_ktp}>
                                        <TextInput
                                            value={data.customer_pic_ktp}
                                            onChange={(e) => setData('customer_pic_ktp', e.target.value)}
                                            error={errors.customer_pic_ktp}
                                        />
                                    </FormField>
                                    <FormField label="No. Telp/HP" required error={errors.customer_pic_phone}>
                                        <TextInput
                                            value={data.customer_pic_phone}
                                            onChange={(e) => setData('customer_pic_phone', e.target.value)}
                                            error={errors.customer_pic_phone}
                                        />
                                    </FormField>
                                    <FormField label="E-mail" required error={errors.customer_pic_email}>
                                        <TextInput
                                            type="email"
                                            value={data.customer_pic_email}
                                            onChange={(e) => setData('customer_pic_email', e.target.value)}
                                            error={errors.customer_pic_email}
                                        />
                                    </FormField>
                                </div>
                            </section>

                            <section className="rounded-xl border border-[#D8E1EC] bg-white p-5 space-y-4">
                                <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
                                    Rincian Tagihan & Administrasi
                                </h2>
                                <FormField label="Keterangan Tagihan" required error={errors.customer_billing_description}>
                                    <Textarea
                                        rows={2}
                                        value={data.customer_billing_description}
                                        onChange={(e) => setData('customer_billing_description', e.target.value)}
                                        error={errors.customer_billing_description}
                                    />
                                </FormField>
                                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                                    <FormField label="Nominal (di luar PPN)" required error={errors.customer_amount}>
                                        <TextInput
                                            type="number"
                                            min="0"
                                            step="0.01"
                                            value={data.customer_amount}
                                            onChange={(e) => setData('customer_amount', e.target.value)}
                                            error={errors.customer_amount}
                                        />
                                    </FormField>
                                    <FormField label="Kota" required error={errors.customer_city}>
                                        <TextInput
                                            value={data.customer_city}
                                            onChange={(e) => setData('customer_city', e.target.value)}
                                            error={errors.customer_city}
                                        />
                                    </FormField>
                                    <FormField label="Tanggal" required error={errors.customer_request_date}>
                                        <DateInput
                                            value={data.customer_request_date}
                                            onChange={(e) => setData('customer_request_date', e.target.value)}
                                            error={errors.customer_request_date}
                                        />
                                    </FormField>
                                </div>
                                <FormField label="Catatan" error={errors.customer_notes}>
                                    <Textarea
                                        rows={2}
                                        value={data.customer_notes}
                                        onChange={(e) => setData('customer_notes', e.target.value)}
                                        error={errors.customer_notes}
                                    />
                                </FormField>
                            </section>
                        </>
                    )}

                    {/* Verifikasi lokal anti-bot */}
                    <section className="rounded-xl border border-[#D8E1EC] bg-white p-5 space-y-3">
                        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide text-[#1B365D]">
                            <IconShieldCheck className="h-4 w-4" aria-hidden="true" />
                            <span>Verifikasi Keamanan</span>
                        </div>
                        <FormField
                            label={challenge?.question || 'Verifikasi hitung singkat'}
                            required
                            error={errors.challenge_answer}
                            hint="Untuk memastikan pengisian dilakukan oleh manusia, bukan sistem otomatis."
                        >
                            <TextInput
                                inputMode="numeric"
                                value={data.challenge_answer}
                                onChange={(e) => setData('challenge_answer', e.target.value)}
                                placeholder="Masukkan hasil penjumlahan"
                                error={errors.challenge_answer}
                            />
                        </FormField>

                        <div className="pt-2">
                            <Button type="submit" loading={processing} className="w-full min-h-[44px]">
                                Kirim Formulir ke Tenancy
                            </Button>
                        </div>
                    </section>
                </form>

                <p className="text-center text-[11px] text-slate-400">
                    Formulir Resmi Duta Mall Tenancy · Data Anda akan diverifikasi oleh tim Tenancy terlebih dahulu.
                </p>
            </div>
        </div>
    );
}

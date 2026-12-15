import { Head, router, useForm } from '@inertiajs/react';
import { useEffect, useMemo, useState } from 'react';
import Badge from '@/Components/Badge';
import ConfirmModal from '@/Components/ConfirmModal';
import Button from '@/Components/Form/Button';
import FormField from '@/Components/Form/FormField';
import SearchableSelect from '@/Components/Form/SearchableSelect';
import SelectInput from '@/Components/Form/SelectInput';
import TextInput from '@/Components/Form/TextInput';
import Modal from '@/Components/Modal';
import PermitPdfPreviewModal from '@/Components/Permits/PermitPdfPreviewModal';
import PageHeader from '@/Components/Settings/PageHeader';
import {
    IconCheck,
    IconExternalLink,
    IconPlus,
    IconPrinter,
    IconQr,
    IconRefresh,
    IconShieldCheck,
    IconTrash,
} from '@/Components/Icons';
import { formatDateTimeID } from '@/utils/format';

const STATUS_BADGE = {
    active: { label: 'Aktif', color: 'green' },
    exhausted: { label: 'Terpakai', color: 'gray' },
    expired: { label: 'Kedaluwarsa', color: 'yellow' },
    revoked: { label: 'Dicabut', color: 'red' },
};

export default function PublicForms({
    branches = [],
    activeBranch,
    counter,
    invites = [],
    tenants = [],
    createdInviteId = null,
}) {
    const [copiedKey, setCopiedKey] = useState(null);
    const [confirmState, setConfirmState] = useState(null);
    const [actionLoading, setActionLoading] = useState(false);
    const [inviteModal, setInviteModal] = useState(null);
    const [posterPreview, setPosterPreview] = useState(null);

    const { data, setData, post, processing, errors, reset } = useForm({
        branch_id: activeBranch?.id ?? '',
        form_type: 'parkir',
        tenant_id: '',
        max_uses: '1',
        expires_hours: '24',
        label: '',
    });

    useEffect(() => {
        setData('branch_id', activeBranch?.id ?? '');
    }, [activeBranch?.id]);

    useEffect(() => {
        if (!createdInviteId) return;
        const found = invites.find((i) => i.id === createdInviteId);
        if (found) setInviteModal(found);
    }, [createdInviteId, invites]);

    const tenantOptions = useMemo(
        () =>
            tenants.map((t) => ({
                value: String(t.id),
                label: t.unit_label ? `${t.name} (${t.unit_label})` : t.name,
            })),
        [tenants],
    );

    const copyText = (key, text) => {
        if (!text) return;
        navigator.clipboard?.writeText(text);
        setCopiedKey(key);
        setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2000);
    };

    const submitInvite = (e) => {
        e.preventDefault();
        post('/permit-requests/public-forms/invites', {
            preserveScroll: true,
            onSuccess: () => {
                reset('tenant_id', 'label');
                setData((prev) => ({ ...prev, branch_id: activeBranch?.id ?? '', max_uses: '1', expires_hours: '24' }));
            },
        });
    };

    const runConfirmedAction = () => {
        if (!confirmState) return;
        setActionLoading(true);
        const onFinish = () => {
            setActionLoading(false);
            setConfirmState(null);
        };

        if (confirmState.type === 'rotate') {
            router.post('/permit-requests/public-forms/counter/rotate', { branch_id: activeBranch?.id }, { preserveScroll: true, onFinish });
        } else if (confirmState.type === 'toggle') {
            router.post('/permit-requests/public-forms/counter/toggle', { branch_id: activeBranch?.id, is_enabled: !counter.is_enabled }, { preserveScroll: true, onFinish });
        } else if (confirmState.type === 'revoke') {
            router.post(`/permit-requests/public-forms/invites/${confirmState.invite.id}/revoke`, {}, { preserveScroll: true, onFinish });
        }
    };

    const openPoster = (type = 'all') => {
        const label =
            type === 'all'
                ? 'Poster QR Form Publik (Parkir & Customer)'
                : type === 'parkir'
                ? 'Poster QR Formulir Langganan Parkir'
                : 'Poster QR Customer Isi Form';
        setPosterPreview({
            title: label,
            subtitle: `${activeBranch?.name} · QR Konter Harian (1 Halaman)`,
            url: `/permit-requests/public-forms/poster/${type}?branch_id=${activeBranch?.id}`,
            openedAt: Date.now(),
        });
    };

    const waInviteMessage = (invite) => {
        const prefix = invite.form_type === 'parkir' ? 'Formulir Langganan Parkir' : 'Formulir Data Customer';
        const tenantLine = invite.tenant_name ? ` untuk ${invite.tenant_name}` : '';
        return `Halo, berikut tautan resmi pengisian ${prefix}${tenantLine} (Duta Mall ${activeBranch?.name}). Tautan ini hanya berlaku ${invite.max_uses}x pengisian:\n${invite.url}`;
    };

    return (
        <>
            <Head title="QR Form Publik Tenant" />
            <div className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-5 sm:px-8 sm:py-6">
                <PageHeader
                    eyebrow="Akses Pengisian Tenant"
                    title="QR Form Publik (Parkir & Customer)"
                    description="Bagikan QR undangan sekali pakai atau tempel QR konter dengan kode harian untuk pengisian mandiri oleh tenant."
                    actions={
                        branches.length > 1 ? (
                            <div className="w-56">
                                <SelectInput
                                    value={String(activeBranch?.id ?? '')}
                                    onChange={(e) => router.get('/permit-requests/public-forms', { branch_id: e.target.value }, { preserveState: false })}
                                >
                                    {branches.map((b) => (
                                        <option key={b.id} value={b.id}>{b.name}</option>
                                    ))}
                                </SelectInput>
                            </div>
                        ) : null
                    }
                />

                {/* Pola B — QR Meja Konter + Kode Harian Berotasi */}
                <section className="rounded-lg border border-[#E4E4E7] bg-white overflow-hidden">
                    <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECECEF] bg-[#FFFFFF] px-5 py-4">
                        <div className="min-w-0">
                            <div className="flex items-center gap-2">
                                <h2 className="text-sm font-semibold text-slate-900">
                                    QR Meja Konter Tenancy ({activeBranch?.name})
                                </h2>
                                <Badge color={counter.is_enabled ? 'green' : 'red'} size="sm">
                                    {counter.is_enabled ? 'Aktif' : 'Dinonaktifkan'}
                                </Badge>
                            </div>
                            <p className="mt-0.5 text-xs text-slate-500">
                                Poster QR bisa dicetak permanen di konter; tenant wajib memasukkan kode harian ini agar form tidak bisa disalahgunakan dari luar konter.
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <button
                                type="button"
                                onClick={() => openPoster('all')}
                                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg bg-[#1B365D] px-3.5 text-xs font-semibold text-white hover:bg-[#142A4A] transition-colors"
                            >
                                <IconPrinter className="h-4 w-4" aria-hidden="true" />
                                <span>Cetak Poster QR (1 Halaman)</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setConfirmState({ type: 'toggle' })}
                                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border px-3 text-xs font-semibold transition-colors ${
                                    counter.is_enabled
                                        ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                        : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                }`}
                            >
                                <IconShieldCheck className="h-4 w-4" aria-hidden="true" />
                                <span>{counter.is_enabled ? 'Nonaktifkan Semua Form Publik' : 'Aktifkan Kembali Form Publik'}</span>
                            </button>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-12">
                        {/* Kartu Kode Konter Harian */}
                        <div className="lg:col-span-4 rounded-lg border border-[#E4E4E7] bg-[#FFFFFF] p-4 flex flex-col justify-between gap-4">
                            <div>
                                <div className="flex items-center justify-between gap-2">
                                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                                        Kode Konter Hari Ini
                                    </span>
                                    <span className="text-[11px] font-mono text-slate-500">{counter.code_date}</span>
                                </div>
                                <div className="mt-2.5 flex items-center justify-between gap-2 rounded-lg border border-[#D4D4D8] bg-white px-4 py-3">
                                    <span className="font-mono text-2xl font-bold tracking-[0.22em] text-slate-900">
                                        {counter.counter_code}
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => copyText('counter-code', counter.counter_code)}
                                        className="rounded-md border border-[#E4E4E7] bg-[#FFFFFF] px-2.5 py-1 text-xs font-semibold text-slate-700 hover:border-[#A1A1AA] hover:text-[#1B365D]"
                                    >
                                        {copiedKey === 'counter-code' ? 'Tersalin' : 'Salin'}
                                    </button>
                                </div>
                                <p className="mt-2 text-xs text-slate-500 leading-relaxed">
                                    Kode berotasi otomatis setiap berganti hari WITA. Tunjukkan hanya ke tenant yang berada di konter; ganti segera bila bocor.
                                </p>
                                {counter.rotated_by_name && (
                                    <p className="mt-1.5 text-[11px] text-slate-400">
                                        Terakhir diganti oleh {counter.rotated_by_name}
                                    </p>
                                )}
                            </div>

                            <Button
                                type="button"
                                variant="secondary"
                                iconLeft={<IconRefresh className="h-3.5 w-3.5" />}
                                onClick={() => setConfirmState({ type: 'rotate' })}
                                className="w-full"
                            >
                                Ganti Kode Sekarang
                            </Button>
                        </div>

                        {/* 2 Kartu QR Konter: Parkir & Customer */}
                        <div className="lg:col-span-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
                            {[
                                {
                                    key: 'parkir',
                                    title: 'QR Langganan Parkir (Konter)',
                                    desc: 'Untuk tenant mengajukan pendaftaran parkir berlangganan langsung di konter.',
                                    url: counter.parkir_url,
                                    qr: counter.parkir_qr,
                                },
                                {
                                    key: 'customer',
                                    title: 'QR Customer Isi Form (Konter)',
                                    desc: 'Untuk customer atau tenant mengisi data penagihan dan kontak resmi.',
                                    url: counter.customer_url,
                                    qr: counter.customer_qr,
                                },
                            ].map((card) => (
                                <div key={card.key} className="rounded-lg border border-[#E4E4E7] bg-white p-4 flex flex-col justify-between gap-3">
                                    <div className="flex items-start gap-3.5">
                                        <div className="shrink-0 rounded-lg border border-[#ECECEF] bg-white p-2">
                                            <img src={card.qr} alt={card.title} className="h-24 w-24 object-contain" />
                                        </div>
                                        <div className="min-w-0">
                                            <h3 className="text-sm font-semibold text-slate-900">{card.title}</h3>
                                            <p className="mt-1 text-xs text-slate-500 leading-relaxed">{card.desc}</p>
                                        </div>
                                    </div>
                                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100">
                                        <button
                                            type="button"
                                            onClick={() => copyText(`url-${card.key}`, card.url)}
                                            className="inline-flex flex-1 min-h-[34px] items-center justify-center rounded-lg border border-[#E4E4E7] bg-white px-3 text-xs font-semibold text-slate-700 hover:border-[#A1A1AA] hover:text-[#1B365D]"
                                        >
                                            {copiedKey === `url-${card.key}` ? 'Link Tersalin' : 'Salin Link'}
                                        </button>
                                        <a
                                            href={card.url}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex min-h-[34px] items-center justify-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-3 text-xs font-semibold text-slate-700 hover:border-[#A1A1AA] hover:text-[#1B365D]"
                                            title="Buka halaman form di tab baru"
                                        >
                                            <span>Buka Form</span>
                                            <IconExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                                        </a>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* Pola A — Buat & Kelola QR Undangan Terikat */}
                <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                    <section className="lg:col-span-4 rounded-lg border border-[#E4E4E7] bg-white p-5 self-start">
                        <h2 className="text-sm font-semibold text-slate-900">Buat QR / Link Undangan</h2>
                        <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                            Paling aman untuk dikirim lewat WhatsApp: link otomatis terkunci ke tenant terkait dan langsung hangus setelah kuota habis.
                        </p>

                        <form onSubmit={submitInvite} className="mt-4 space-y-4">
                            <div>
                                <span className="mb-1.5 block text-xs font-semibold text-slate-700">Jenis Formulir</span>
                                <div className="grid grid-cols-2 gap-2">
                                    {[
                                        { value: 'parkir', label: 'Langganan Parkir' },
                                        { value: 'customer', label: 'Customer Isi Form' },
                                    ].map((opt) => (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => setData('form_type', opt.value)}
                                            aria-pressed={data.form_type === opt.value}
                                            className={`rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                                                data.form_type === opt.value
                                                    ? 'border-[#1B365D] bg-[#1B365D] text-white'
                                                    : 'border-[#E4E4E7] bg-white text-slate-700 hover:bg-slate-50'
                                            }`}
                                        >
                                            {opt.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <FormField
                                label={data.form_type === 'parkir' ? 'Tenant Tujuan' : 'Tenant Terkait (Opsional)'}
                                required={data.form_type === 'parkir'}
                                error={errors.tenant_id}
                                hint={data.form_type === 'parkir' ? 'Unit & nama tenant otomatis terkunci di form publik.' : 'Kosongkan bila untuk customer umum non-tenant.'}
                            >
                                <SearchableSelect
                                    value={data.tenant_id}
                                    onChange={(e) => setData('tenant_id', e.target.value)}
                                    options={tenantOptions}
                                    placeholder={data.form_type === 'parkir' ? 'Pilih tenant aktif...' : 'Opsional — pilih tenant terkait'}
                                    error={errors.tenant_id}
                                />
                            </FormField>

                            <div className="grid grid-cols-2 gap-3">
                                <FormField label="Kuota Isi" error={errors.max_uses} required>
                                    <SelectInput value={data.max_uses} onChange={(e) => setData('max_uses', e.target.value)}>
                                        <option value="1">1× isi (Sekali pakai)</option>
                                        <option value="2">2× isi</option>
                                        <option value="3">3× isi</option>
                                        <option value="5">5× isi</option>
                                        <option value="10">10× isi</option>
                                    </SelectInput>
                                </FormField>

                                <FormField label="Masa Berlaku" error={errors.expires_hours} required>
                                    <SelectInput value={data.expires_hours} onChange={(e) => setData('expires_hours', e.target.value)}>
                                        <option value="24">24 Jam</option>
                                        <option value="72">3 Hari</option>
                                        <option value="168">7 Hari</option>
                                    </SelectInput>
                                </FormField>
                            </div>

                            <FormField label="Catatan Undangan (Opsional)" error={errors.label}>
                                <TextInput
                                    value={data.label}
                                    onChange={(e) => setData('label', e.target.value)}
                                    placeholder="cth. Untuk PIC Pak Budi — 2 mobil"
                                />
                            </FormField>

                            <Button type="submit" loading={processing} iconLeft={<IconPlus className="h-4 w-4" />} className="w-full">
                                Buat QR & Link Undangan
                            </Button>
                        </form>
                    </section>

                    <section className="lg:col-span-8 rounded-lg border border-[#E4E4E7] bg-white overflow-hidden">
                        <div className="border-b border-[#ECECEF] bg-[#FFFFFF] px-5 py-3.5 flex items-center justify-between gap-2">
                            <div>
                                <h2 className="text-sm font-semibold text-slate-900">Riwayat Link Undangan Terbaru</h2>
                                <p className="text-xs text-slate-500">Semua link publik tetap membutuhkan verifikasi Tenancy sebelum terbit approval.</p>
                            </div>
                            <span className="text-xs font-mono text-slate-500">{invites.length} tautan</span>
                        </div>

                        {invites.length === 0 ? (
                            <div className="px-6 py-12 text-center text-xs text-slate-500">
                                Belum ada tautan undangan untuk cabang ini. Buat undangan di sebelah kiri atau gunakan QR Meja Konter di atas.
                            </div>
                        ) : (
                            <div className="divide-y divide-[#ECECEF]">
                                {invites.map((invite) => {
                                    const badge = STATUS_BADGE[invite.status] ?? { label: invite.status, color: 'gray' };
                                    return (
                                        <div key={invite.id} className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                                            <div className="min-w-0">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="text-sm font-semibold text-slate-900">{invite.form_label}</span>
                                                    <Badge color={badge.color} size="sm">{badge.label}</Badge>
                                                    <span className="rounded border border-[#E4E4E7] bg-white px-1.5 py-0.5 font-mono text-[11px] font-semibold text-slate-600 tabular-nums">
                                                        {invite.used_count}/{invite.max_uses} terpakai
                                                    </span>
                                                </div>
                                                <p className="mt-1 text-xs text-slate-600 truncate">
                                                    {invite.tenant_name || 'Customer Umum'}
                                                    {invite.label ? ` · ${invite.label}` : ''}
                                                </p>
                                                <p className="mt-0.5 text-[11px] text-slate-400">
                                                    Berlaku s/d {formatDateTimeID(invite.expires_at)} · dibuat oleh {invite.created_by_name}
                                                </p>
                                            </div>
                                            <div className="flex shrink-0 items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() => setInviteModal(invite)}
                                                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-2.5 text-xs font-semibold text-slate-700 hover:border-[#A1A1AA] hover:text-[#1B365D]"
                                                >
                                                    <IconQr className="h-3.5 w-3.5" aria-hidden="true" />
                                                    <span>QR & Link</span>
                                                </button>
                                                {invite.status === 'active' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => setConfirmState({ type: 'revoke', invite })}
                                                        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                                                    >
                                                        <IconTrash className="h-3.5 w-3.5" aria-hidden="true" />
                                                        <span>Cabut</span>
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </section>
                </div>
            </div>

            {/* Modal QR Undangan */}
            <Modal
                open={Boolean(inviteModal)}
                onClose={() => setInviteModal(null)}
                title={inviteModal ? `QR Undangan — ${inviteModal.form_label}` : 'QR Undangan'}
                icon={<IconQr className="h-4 w-4 text-slate-600" aria-hidden="true" />}
                maxWidth="max-w-md"
            >
                {inviteModal && (
                    <div className="space-y-4">
                        <div className="rounded-lg border border-[#E4E4E7] bg-[#FFFFFF] px-3.5 py-2.5 text-xs">
                            <div className="font-semibold text-slate-900">{inviteModal.tenant_name || 'Customer Umum'}</div>
                            {inviteModal.label && <div className="text-slate-600 mt-0.5">{inviteModal.label}</div>}
                            <div className="text-slate-500 mt-0.5">
                                Kuota: {inviteModal.used_count}/{inviteModal.max_uses} · Berlaku s/d {formatDateTimeID(inviteModal.expires_at)}
                            </div>
                        </div>

                        <div className="flex flex-col items-center justify-center rounded-lg border border-[#ECECEF] bg-white p-4">
                            <img src={inviteModal.qr_svg} alt="QR Undangan Form Publik" className="h-52 w-52 object-contain" />
                            <span className="mt-2 text-[11px] text-slate-500 text-center">
                                Pindai QR ini untuk mengisi formulir tanpa login.
                            </span>
                            <a
                                href={inviteModal.qr_svg}
                                download={`QR-Undangan-${inviteModal.form_type}-${(inviteModal.tenant_name || 'Customer-Umum').replace(/[^A-Za-z0-9\-]+/g, '-')}.png`}
                                className="mt-2.5 inline-flex items-center gap-1 text-xs font-semibold text-[#1B365D] hover:underline"
                            >
                                Unduh Gambar QR (PNG)
                            </a>
                        </div>

                        <div className="rounded-lg border border-[#E4E4E7] bg-[#FFFFFF] px-3 py-2 text-[11px] font-mono text-slate-600 break-all">
                            {inviteModal.url}
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <Button
                                type="button"
                                variant="secondary"
                                iconLeft={copiedKey === 'modal-url' ? <IconCheck className="h-3.5 w-3.5 text-emerald-600" /> : undefined}
                                onClick={() => copyText('modal-url', inviteModal.url)}
                            >
                                {copiedKey === 'modal-url' ? 'Link Tersalin' : 'Salin Link'}
                            </Button>
                            <Button
                                type="button"
                                iconLeft={copiedKey === 'modal-wa' ? <IconCheck className="h-3.5 w-3.5" /> : undefined}
                                onClick={() => copyText('modal-wa', waInviteMessage(inviteModal))}
                            >
                                {copiedKey === 'modal-wa' ? 'Teks WA Tersalin' : 'Salin Pesan WA'}
                            </Button>
                        </div>
                    </div>
                )}
            </Modal>

            <ConfirmModal
                open={Boolean(confirmState)}
                onClose={() => !actionLoading && setConfirmState(null)}
                onConfirm={runConfirmedAction}
                loading={actionLoading}
                variant={confirmState?.type === 'toggle' && counter.is_enabled ? 'danger' : confirmState?.type === 'revoke' ? 'danger' : 'warning'}
                title={
                    confirmState?.type === 'rotate'
                        ? 'Ganti Kode Konter Sekarang?'
                        : confirmState?.type === 'revoke'
                        ? 'Cabut Tautan Undangan?'
                        : counter.is_enabled
                        ? 'Nonaktifkan Semua Form Publik Cabang?'
                        : 'Aktifkan Kembali Form Publik Cabang?'
                }
                message={
                    confirmState?.type === 'rotate'
                        ? 'Kode konter lama langsung tidak berlaku. Pastikan petugas memberitahukan kode baru kepada tenant yang sedang mengisi.'
                        : confirmState?.type === 'revoke'
                        ? 'Tautan undangan ini tidak akan bisa dibuka atau diisi lagi setelah dicabut.'
                        : counter.is_enabled
                        ? 'Menonaktifkan akses publik akan memblokir seluruh QR konter maupun tautan undangan cabang ini seketika.'
                        : 'Akses pengisian formulir publik via QR konter dan undangan aktif akan dibuka kembali.'
                }
                confirmLabel={
                    confirmState?.type === 'rotate'
                        ? 'Ya, Ganti Kode'
                        : confirmState?.type === 'revoke'
                        ? 'Ya, Cabut Link'
                        : counter.is_enabled
                        ? 'Nonaktifkan'
                        : 'Aktifkan'
                }
            />

            <PermitPdfPreviewModal
                open={Boolean(posterPreview)}
                onClose={() => setPosterPreview(null)}
                title={posterPreview?.title}
                subtitle={posterPreview?.subtitle}
                url={posterPreview?.url ?? ''}
                cacheKey={posterPreview?.openedAt}
            />
        </>
    );
}

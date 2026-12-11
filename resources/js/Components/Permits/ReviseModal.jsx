import { createPortal } from 'react-dom';
import { useEffect, useState } from 'react';
import { router } from '@inertiajs/react';
import DateInput from '@/Components/Form/DateInput';
import DateRangeInput, { buildDurationRangePresets } from '@/Components/Form/DateRangeInput';
import Textarea from '@/Components/Form/Textarea';
import TextInput from '@/Components/Form/TextInput';
import FormField from '@/Components/Form/FormField';
import Button from '@/Components/Form/Button';
import { getPermitDurationRule } from '@/utils/format';

const SPECIAL_ACTIVITY_TYPES = ['pameran', 'event', 'meeting_internal', 'stock_opname', 'training', 'langganan_parkir', 'customer_form'];

const FIELD_LABEL = {
    work_start_date: 'Tgl mulai', work_end_date: 'Tgl selesai', work_end_time: 'Jam selesai', access_route: 'Akses',
    customer_company_name: 'Nama perusahaan', customer_invoice_address: 'Alamat invoice', customer_company_phone: 'Telepon perusahaan',
    customer_npwp_number: 'NPWP', customer_npwp_name: 'Nama di NPWP', customer_npwp_address: 'Alamat NPWP',
    customer_pic_name: 'Nama PIC', customer_pic_position: 'Jabatan PIC', customer_pic_ktp: 'No. KTP PIC',
    customer_pic_phone: 'Telepon PIC', customer_pic_email: 'Email PIC', customer_tenant_relation: 'Hubungan tenant',
    customer_billing_description: 'Keterangan tagihan', customer_amount: 'Nominal (di luar PPN)', customer_city: 'Kota',
    customer_notes: 'Catatan', customer_request_date: 'Tanggal pengajuan',
};

export function RevisionTimeline({ revisions = [] }) {
    if (!revisions.length) return null;
    return (
        <div className="space-y-3">
            {revisions.map((r) => (
                <div key={r.id} className="rounded-lg border border-[#E4E4E7] bg-white p-3.5">
                    <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-bold text-slate-900">Revisi #{r.revision_no}</p>
                        <p className="text-[11px] text-slate-400">{r.revised_by_name ? `${r.revised_by_name} · ` : ''}{new Date(r.created_at).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</p>
                    </div>
                    <ul className="mt-2 space-y-1 text-xs text-slate-700">
                        {Object.entries(r.changes ?? {}).map(([f, c]) => (
                            <li key={f}>
                                <span className="font-medium">{FIELD_LABEL[f] ?? f}:</span>{' '}
                                <span className="line-through text-slate-400">{c.old ?? '—'}</span>
                                {' → '}
                                <span className="font-semibold text-slate-900">{c.new ?? '—'}</span>
                            </li>
                        ))}
                    </ul>
                    <p className="mt-2 text-xs text-slate-600 border border-[#E4E4E7] bg-white rounded-lg px-2.5 py-2">“{r.reason}”</p>
                </div>
            ))}
        </div>
    );
}

export default function ReviseModal({ open, onClose, permit, postUrl }) {
    const [sending, setSending] = useState(false);
    const [form, setForm] = useState({ work_start_date: '', work_end_date: '', work_end_time: '', access_route: '', reason: '' });
    const isCustomer = (permit?.activity_types ?? []).includes('customer_form');
    const isLimited = !(permit?.activity_types ?? []).some((t) => SPECIAL_ACTIVITY_TYPES.includes(t));
    const durationRule = getPermitDurationRule(permit?.activity_types);

    useEffect(() => {
        if (open && permit) {
            if (isCustomer) {
                setForm({ ...permit.customer_form_data, customer_request_date: (permit.customer_form_data?.customer_request_date ?? permit.request_date ?? '').slice(0, 10), reason: '' });
                return;
            }
            setForm({
                work_start_date: (permit.work_start_date ?? '').slice(0, 10),
                work_end_date: (permit.work_end_date ?? '').slice(0, 10),
                work_end_time: (permit.work_end_time ?? '').slice(0, 5),
                access_route: permit.access_route ?? '',
                reason: '',
            });
        }
    }, [open, permit, isCustomer]);

    useEffect(() => {
        if (!open) return;
        const onKey = (e) => { if (e.key === 'Escape') onClose?.(); };
        document.addEventListener('keydown', onKey);
        return () => document.removeEventListener('keydown', onKey);
    }, [open, onClose]);

    if (!open || !permit) return null;

    const submit = (e) => {
        e.preventDefault();
        setSending(true);
        router.post(postUrl, form, {
            preserveScroll: true,
            onFinish: () => setSending(false),
            onSuccess: () => onClose?.(),
        });
    };

    return createPortal(
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-label="Ajukan revisi">
            <div className="absolute inset-0 bg-black/60" onClick={onClose} aria-hidden="true" />
            <form onSubmit={submit} className="relative w-full max-w-md max-h-[92vh] overflow-y-auto bg-white rounded-2xl shadow-xl">
                <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100">
                    <div>
                        <p className="text-sm font-semibold text-slate-900">Ajukan Revisi</p>
                        <p className="text-xs text-slate-500 font-mono">{permit.permit_number}</p>
                    </div>
                    <button type="button" onClick={onClose} aria-label="Tutup" className="h-10 w-10 flex items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 min-h-[44px] min-w-[44px]">
                        <svg className="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}><path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" /></svg>
                    </button>
                </div>
                <div className="p-5 space-y-3">
                    <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                        {isCustomer ? 'Perubahan dicatat di riwayat dan otomatis disetujui oleh Tenancy.' : 'Revisi mengulang approval Marketing/Keuangan/BS/Security. Tenancy tetap disetujui.'}
                    </p>
                    {isCustomer ? (
                        <>
                            {[
                                ['customer_company_name', 'Nama Perusahaan PT/CV'], ['customer_invoice_address', 'Alamat Pengiriman Invoice'],
                                ['customer_company_phone', 'No. Telp/HP Perusahaan'], ['customer_npwp_number', 'No. NPWP Perusahaan'],
                                ['customer_npwp_name', 'Nama di NPWP'], ['customer_npwp_address', 'Alamat di NPWP'],
                                ['customer_pic_name', 'Nama PIC'], ['customer_pic_position', 'Jabatan PIC'], ['customer_pic_ktp', 'No. KTP'],
                                ['customer_pic_phone', 'No. Telp/HP PIC'], ['customer_pic_email', 'E-mail'],
                                ['customer_tenant_relation', 'Hubungan Tenant'], ['customer_billing_description', 'Keterangan Tagihan'],
                                ['customer_amount', 'Nominal (di luar PPN)'], ['customer_city', 'Kota'], ['customer_notes', 'Catatan'],
                            ].map(([field, label]) => (
                                <FormField key={field} compact label={label}>
                                    {field.includes('address') || field.includes('description') || field.includes('notes')
                                        ? <Textarea rows={2} value={form[field] ?? ''} onChange={(e) => setForm({ ...form, [field]: e.target.value })} />
                                        : <TextInput type={field === 'customer_pic_email' ? 'email' : field === 'customer_amount' ? 'number' : 'text'} value={form[field] ?? ''} onChange={(e) => setForm({ ...form, [field]: e.target.value })} />}
                                </FormField>
                            ))}
                            <FormField compact label="Tanggal Pengajuan" required>
                                <DateInput value={form.customer_request_date ?? ''} onChange={(e) => setForm({ ...form, customer_request_date: e.target.value })} />
                            </FormField>
                        </>
                    ) : (
                    <>
                    <FormField
                        compact
                        label="Periode & Jam Selesai Revisi"
                        hint={
                            !isLimited
                                ? undefined
                                : durationRule.maxDays
                                    ? `Maks. ${durationRule.maxDays} hari`
                                    : durationRule.defaultDays === 30
                                        ? 'Fit Out · default 30 hari (ke depan bebas)'
                                        : 'Pull Out · default 14 hari (ke depan bebas)'
                        }
                        required
                    >
                        <DateRangeInput
                            showTime="end"
                            startDate={form.work_start_date}
                            endDate={form.work_end_date}
                            endTime={form.work_end_time}
                            endTimeLabel="Jam selesai"
                            startPlaceholder="Tgl mulai"
                            endPlaceholder="Tgl selesai"
                            maxDays={isLimited ? durationRule.maxDays : null}
                            presets={buildDurationRangePresets(
                                isLimited && durationRule.maxDays === 7
                                    ? [2, 3, 5, 7]
                                    : durationRule.defaultDays === 30
                                        ? [7, 14, 30]
                                        : durationRule.defaultDays === 14
                                            ? [3, 7, 14]
                                            : [3, 7, 14, 30]
                            )}
                            onChange={({ start, end, endTime }) => setForm((prev) => ({
                                ...prev,
                                work_start_date: start,
                                work_end_date: end,
                                work_end_time: endTime,
                            }))}
                        />
                    </FormField>
                    <FormField compact label="Akses masuk/keluar">
                        <TextInput value={form.access_route} onChange={(e) => setForm({ ...form, access_route: e.target.value })} placeholder="cth. Loading dock barat" />
                    </FormField>
                    </>
                    )}
                    <FormField compact label="Alasan revisi" required hint="Min. 10 karakter, tampil ke BS & Security.">
                        <Textarea value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} rows={3} placeholder="cth. Bongkar panggung mundur karena hujan, tambah 1 hari." />
                    </FormField>
                </div>
                <div className="flex gap-2 p-5 pt-0">
                    <Button type="button" variant="secondary" onClick={onClose} className="shrink-0">Batal</Button>
                    <Button type="submit" loading={sending} className="flex-1 justify-center">Kirim Revisi</Button>
                </div>
            </form>
        </div>,
        document.body
    );
}

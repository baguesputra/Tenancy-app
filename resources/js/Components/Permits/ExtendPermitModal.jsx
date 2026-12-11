import { router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';
import Button from '@/Components/Form/Button';
import DateRangeInput, { buildDurationRangePresets, PERMIT_TIME_PRESETS } from '@/Components/Form/DateRangeInput';
import FormField from '@/Components/Form/FormField';
import Textarea from '@/Components/Form/Textarea';
import { IconRefresh } from '@/Components/Icons';
import Modal from '@/Components/Modal';
import { addDaysISO, formatDateID, getPermitDurationRule, todayISO } from '@/utils/format';

function diffDaysInclusive(startIso, endIso) {
    if (!startIso || !endIso) return null;
    const s = new Date(`${startIso}T00:00:00`);
    const e = new Date(`${endIso}T00:00:00`);
    if (Number.isNaN(s.getTime()) || Number.isNaN(e.getTime())) return null;
    return Math.round((e.getTime() - s.getTime()) / 86400000) + 1;
}

export default function ExtendPermitModal({ open, onClose, permit, defaults }) {
    const { errors: serverErrors = {} } = usePage().props;
    const [sending, setSending] = useState(false);
    const [clientError, setClientError] = useState('');
    const [form, setForm] = useState({
        work_start_date: '',
        work_end_date: '',
        work_start_time: '',
        work_end_time: '',
        extension_note: '',
    });

    const isPameran = (permit?.activity_types ?? []).includes('pameran');
    const fallbackRule = getPermitDurationRule(permit?.activity_types);
    const defaultDays = defaults?.default_days ?? fallbackRule.defaultDays;
    const maxDays = defaults && 'max_days' in defaults ? defaults.max_days : fallbackRule.maxDays;
    const today = todayISO();

    useEffect(() => {
        if (!open || !permit) return;
        setClientError('');
        setForm({
            work_start_date: defaults?.work_start_date ?? '',
            work_end_date: defaults?.work_end_date ?? '',
            work_start_time: defaults?.work_start_time ?? '',
            work_end_time: defaults?.work_end_time ?? '',
            extension_note: '',
        });
    }, [open, permit, defaults]);

    const durationDays = diffDaysInclusive(form.work_start_date, form.work_end_date);

    const applyDurationPreset = (days) => {
        if (!form.work_start_date) return;
        setForm((prev) => ({
            ...prev,
            work_end_date: addDaysISO(prev.work_start_date, days - 1),
        }));
    };

    if (!permit) return null;

    const ktpCount = permit.ktp_photos?.length ?? 0;
    const goodsCount = permit.goods?.length ?? 0;
    const verifiedGoodsCount = (permit.goods ?? []).filter((g) => g.is_verified).length;
    const workerCount = permit.workers?.length ?? 0;
    const nextExtNumber = (permit.extension_number ?? 0) + 1;

    const submit = (e) => {
        e.preventDefault();
        setClientError('');

        if (!form.work_start_date || !form.work_end_date) {
            setClientError('Tanggal mulai dan tanggal selesai wajib diisi.');
            return;
        }
        if (durationDays !== null && durationDays < 1) {
            setClientError('Tanggal selesai tidak boleh sebelum tanggal mulai.');
            return;
        }
        if (maxDays && durationDays !== null && durationDays > maxDays) {
            setClientError(`Durasi maksimal perpanjangan adalah ${maxDays} hari (1 minggu).`);
            return;
        }
        if (form.extension_note.trim().length < 5) {
            setClientError('Keterangan perpanjangan minimal 5 karakter.');
            return;
        }

        setSending(true);
        router.post(
            `/permit-requests/${permit.id}/extend`,
            {
                work_start_date: form.work_start_date,
                work_end_date: form.work_end_date,
                work_start_time: form.work_start_time || null,
                work_end_time: form.work_end_time || null,
                extension_note: form.extension_note.trim(),
            },
            {
                preserveScroll: true,
                onSuccess: () => onClose?.(),
                onFinish: () => setSending(false),
            },
        );
    };

    return (
        <Modal
            open={open}
            onClose={() => !sending && onClose?.()}
            title={`Perpanjang Surat Izin (#${nextExtNumber})`}
            icon={<IconRefresh className="h-4 w-4 text-slate-600" aria-hidden="true" />}
            maxWidth="max-w-lg"
        >
            <form onSubmit={submit} className="space-y-4">
                <div className="rounded-lg border border-[#E4E4E7] bg-white p-3 text-xs space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-mono font-bold text-slate-900">{permit.permit_number}</span>
                        <span className="rounded bg-indigo-50 px-2 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
                            Lanjut ke Perpanjangan #{nextExtNumber}
                        </span>
                    </div>
                    <p className="text-slate-600 truncate">{permit.store_name_snapshot}</p>
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-slate-600">
                        <span className="rounded bg-white px-2 py-0.5 border border-slate-200">
                            Foto KTP dibawa: <strong className="text-slate-900">{ktpCount}</strong>
                        </span>
                        {goodsCount > 0 && (
                            <span className="rounded bg-white px-2 py-0.5 border border-slate-200">
                                Material/Barang dibawa: <strong className="text-slate-900">{verifiedGoodsCount}/{goodsCount}</strong> terverifikasi
                            </span>
                        )}
                        {workerCount > 0 && (
                            <span className="rounded bg-white px-2 py-0.5 border border-slate-200">
                                Tenaga kerja: <strong className="text-slate-900">{workerCount}</strong>
                            </span>
                        )}
                    </div>
                </div>

                <div className="space-y-2">
                    <FormField
                        compact
                        label="Periode & Jam Perpanjangan Baru"
                        required
                        hint={
                            maxDays
                                ? `Default ${defaultDays} hari, maks. ${maxDays} hari (jam opsional)`
                                : defaultDays === 30
                                    ? 'Otomatis 30 hari (Fit Out · tanggal sebelum mulai terkunci, ke depan bebas)'
                                    : defaultDays === 14
                                        ? 'Otomatis 14 hari (Pull Out · tanggal sebelum mulai terkunci, ke depan bebas)'
                                        : 'Default 1 minggu (tanggal sebelum mulai terkunci, ke depan bebas)'
                        }
                        error={serverErrors.work_start_date || serverErrors.work_end_date || serverErrors.work_start_time || serverErrors.work_end_time}
                    >
                        <DateRangeInput
                            showTime
                            startDate={form.work_start_date}
                            endDate={form.work_end_date}
                            startTime={form.work_start_time}
                            endTime={form.work_end_time}
                            startTimeLabel="Jam mulai (opsional)"
                            endTimeLabel="Jam selesai (opsional)"
                            timePresets={PERMIT_TIME_PRESETS}
                            startPlaceholder="Tanggal mulai baru"
                            endPlaceholder="Tanggal selesai baru"
                            minDate={defaults?.work_start_date && defaults.work_start_date < today ? defaults.work_start_date : today}
                            maxDays={maxDays}
                            presets={buildDurationRangePresets(
                                maxDays === 7
                                    ? [2, 3, 5, 7]
                                    : defaultDays === 30
                                        ? [7, 14, 30]
                                        : defaultDays === 14
                                            ? [3, 7, 14]
                                            : [3, 7, 14, 30]
                            )}
                            error={Boolean(serverErrors.work_start_date || serverErrors.work_end_date || serverErrors.work_start_time || serverErrors.work_end_time)}
                            onChange={({ start, end, startTime, endTime }) => setForm((prev) => ({
                                ...prev,
                                work_start_date: start,
                                work_end_date: end,
                                work_start_time: startTime,
                                work_end_time: endTime,
                            }))}
                        />
                    </FormField>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-[11px] font-medium text-slate-500">Durasi cepat:</span>
                            {(maxDays === 7
                                ? [
                                    { label: '2 Hari', days: 2 },
                                    { label: '3 Hari', days: 3 },
                                    { label: '5 Hari', days: 5 },
                                    { label: '1 Minggu', days: 7 },
                                ]
                                : defaultDays === 30
                                    ? [
                                        { label: '7 Hari', days: 7 },
                                        { label: '14 Hari', days: 14 },
                                        { label: '30 Hari', days: 30 },
                                    ]
                                    : defaultDays === 14
                                        ? [
                                            { label: '3 Hari', days: 3 },
                                            { label: '7 Hari', days: 7 },
                                            { label: '14 Hari', days: 14 },
                                        ]
                                        : [
                                            { label: '3 Hari', days: 3 },
                                            { label: '7 Hari', days: 7 },
                                            { label: '14 Hari', days: 14 },
                                            { label: '30 Hari', days: 30 },
                                        ]
                            ).map((preset) => {
                                const active = durationDays === preset.days;
                                return (
                                    <button
                                        key={preset.days}
                                        type="button"
                                        onClick={() => applyDurationPreset(preset.days)}
                                        className={`rounded-md px-2 py-1 text-[11px] font-semibold transition-colors ${
                                            active
                                                ? 'bg-[#1B365D] text-white'
                                                : 'border border-[#E4E4E7] bg-white text-slate-700 hover:bg-zinc-50 hover:border-[#A1A1AA]'
                                        }`}
                                    >
                                        {preset.label}
                                    </button>
                                );
                            })}
                        </div>
                        {durationDays !== null && durationDays >= 1 && (
                            <span className="font-mono text-[11px] font-semibold text-slate-700">
                                {durationDays} hari ({formatDateID(form.work_start_date)} – {formatDateID(form.work_end_date)})
                            </span>
                        )}
                    </div>
                </div>

                <FormField
                    compact
                    label="Keterangan Perpanjangan"
                    required
                    hint="Tercatat pada surat baru & lampiran PDF resmi (min. 5 karakter)."
                    error={serverErrors.extension_note}
                >
                    <Textarea
                        data-autofocus
                        rows={3}
                        value={form.extension_note}
                        onChange={(e) => setForm({ ...form, extension_note: e.target.value })}
                        placeholder="cth. Pekerjaan instalasi listrik & plafon belum rampung, dilanjutkan 1 minggu."
                    />
                </FormField>

                <div className="rounded-lg border border-sky-200 bg-sky-50/70 px-3 py-2.5 text-xs text-sky-900 space-y-1 leading-relaxed">
                    <p>
                        {isPameran
                            ? 'Surat perpanjangan Pameran akan mengikuti alur persetujuan Marketing → Keuangan → Building Service → Security.'
                            : 'Surat perpanjangan akan otomatis disetujui pada tahap Tenancy dan langsung diteruskan ke tahap persetujuan berikutnya hingga Security.'}
                    </p>
                    {permit.status === 'pending' && (
                        <p className="text-sky-800">
                            Surat lama (<strong>{permit.permit_number}</strong>) akan otomatis ditutup dengan riwayat terhubung.
                        </p>
                    )}
                </div>

                {(clientError || serverErrors.permit) && (
                    <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
                        {clientError || serverErrors.permit}
                    </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={sending}>
                        Batal
                    </Button>
                    <Button type="submit" loading={sending}>
                        Terbitkan Perpanjangan
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

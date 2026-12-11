import { useForm } from '@inertiajs/react';
import { useEffect } from 'react';
import Modal from '@/Components/Modal';
import Button from '@/Components/Form/Button';
import DateInput from '@/Components/Form/DateInput';
import DateRangeInput, { CONTRACT_RANGE_PRESETS } from '@/Components/Form/DateRangeInput';
import FormField from '@/Components/Form/FormField';
import SelectInput from '@/Components/Form/SelectInput';
import Textarea from '@/Components/Form/Textarea';
import { IconAlert, IconCalendarEvent } from '@/Components/Icons';

function todayWitaIso() {
    const now = new Date();
    const offset = new Date(now.getTime() + 8 * 60 * 60 * 1000);
    return offset.toISOString().slice(0, 10);
}

/**
 * Modal terkendali untuk mengakhiri hunian atau menyesuaikan tanggal & catatan masa sewa
 * langsung dari Profil Tenant, tanpa membuka akses edit bebas ke nominal/unit/berkas SSOT.
 */
export default function TenancyLifecycleModal({
    open,
    mode = 'dates',
    contract = null,
    tenantName = '',
    onClose,
}) {
    const isEndMode = mode === 'end';
    const isNonActive = contract && contract.status !== 'active';

    const { data, setData, put, processing, errors, clearErrors } = useForm({
        status: 'active',
        start_date: '',
        end_date: '',
        notes: '',
    });

    useEffect(() => {
        if (!open || !contract) return;

        const today = todayWitaIso();
        const rawStart = contract.start_date ? String(contract.start_date).slice(0, 10) : '';
        const rawEnd = contract.end_date ? String(contract.end_date).slice(0, 10) : '';

        let initialEnd = rawEnd;
        if (isEndMode) {
            initialEnd = rawEnd && rawEnd <= today ? rawEnd : today;
        }

        setData({
            status: isEndMode ? 'ended' : (contract.status || 'active'),
            start_date: rawStart,
            end_date: initialEnd,
            notes: contract.notes ?? '',
        });
        clearErrors();
    }, [open, contract, isEndMode]); // eslint-disable-line react-hooks/exhaustive-deps

    const submit = (e) => {
        e.preventDefault();
        if (!contract) return;

        put(`/tenancies/${contract.id}`, {
            preserveScroll: true,
            onSuccess: () => onClose?.(),
        });
    };

    const unitCode = contract?.unit?.unit_code ?? '—';

    return (
        <Modal
            open={open && Boolean(contract)}
            onClose={onClose}
            title={isEndMode ? `Akhiri Hunian ${unitCode}` : `Ubah Masa Sewa ${unitCode}`}
            icon={isEndMode
                ? <IconAlert className="h-4 w-4 text-[#D64545]" />
                : <IconCalendarEvent className="h-4 w-4 text-[#1B365D]" />}
        >
            <form onSubmit={submit} className="space-y-4">
                <div className="rounded-lg border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-xs text-slate-600">
                    <span className="font-semibold text-slate-900">{tenantName}</span>
                    <span className="mx-1.5 text-slate-300">·</span>
                    <span className="font-mono font-semibold text-slate-800">{unitCode}</span>
                    {contract?.contract_number && (
                        <>
                            <span className="mx-1.5 text-slate-300">·</span>
                            <span className="font-mono text-slate-500">{contract.contract_number}</span>
                        </>
                    )}
                </div>

                {isEndMode ? (
                    <div className="rounded-lg border border-rose-200 bg-rose-50/70 px-3.5 py-2.5 text-xs text-rose-900">
                        Mengakhiri hunian akan mengosongkan status unit terkait pada Denah Lantai, Okupansi, dan Sidak.
                    </div>
                ) : (
                    <div className="rounded-lg border border-[#E4E4E7] bg-zinc-50/70 px-3.5 py-2.5 text-xs text-slate-600">
                        Khusus penyesuaian tanggal masa sewa atau catatan hunian. Perubahan nilai sewa, unit, atau badan hukum tetap mengikuti LOO / Adendum PSM.
                    </div>
                )}

                {isEndMode && (
                    <FormField compact label="Alasan / Status Akhir" error={errors.status} required>
                        <SelectInput value={data.status} onChange={(e) => setData('status', e.target.value)}>
                            <option value="ended">Berakhir — Selesai Masa Sewa</option>
                            <option value="terminated">Diakhiri Dini — Terminated</option>
                        </SelectInput>
                    </FormField>
                )}

                {!isEndMode && isNonActive && (
                    <FormField
                        compact
                        label="Status Hunian"
                        error={errors.status}
                        hint={data.status === 'active' ? 'Hunian aktif lain di unit yang sama akan otomatis diakhiri.' : null}
                    >
                        <SelectInput value={data.status} onChange={(e) => setData('status', e.target.value)}>
                            <option value="active">Aktif</option>
                            <option value="ended">Berakhir</option>
                            <option value="terminated">Diakhiri</option>
                        </SelectInput>
                    </FormField>
                )}

                {isEndMode ? (
                    <FormField compact label="Tanggal Efektif Berakhir" error={errors.end_date} required>
                        <DateInput
                            value={data.end_date}
                            onChange={(e) => setData('end_date', e.target.value)}
                            error={errors.end_date}
                        />
                    </FormField>
                ) : (
                    <FormField compact label="Periode Sewa" error={errors.start_date || errors.end_date} required>
                        <DateRangeInput
                            startDate={data.start_date ?? ''}
                            endDate={data.end_date ?? ''}
                            startPlaceholder="Tanggal mulai"
                            endPlaceholder="Tanggal berakhir"
                            presets={CONTRACT_RANGE_PRESETS}
                            allowOpenEnd
                            error={Boolean(errors.start_date || errors.end_date)}
                            onChange={({ start, end }) => setData((prev) => ({
                                ...prev,
                                start_date: start,
                                end_date: end,
                            }))}
                        />
                    </FormField>
                )}

                <FormField compact label="Catatan Hunian" error={errors.notes}>
                    <Textarea
                        rows={3}
                        value={data.notes}
                        onChange={(e) => setData('notes', e.target.value)}
                        placeholder={isEndMode ? 'Contoh: Tenant tutup lebih awal / selesai kontrak' : 'Catatan tambahan masa sewa atau serah terima…'}
                    />
                </FormField>

                <div className="flex items-center justify-end gap-2 border-t border-[#ECECEF] pt-3">
                    <Button type="button" variant="secondary" onClick={onClose} disabled={processing}>
                        Batal
                    </Button>
                    <Button
                        type="submit"
                        variant={isEndMode ? 'danger' : 'primary'}
                        loading={processing}
                    >
                        {isEndMode ? 'Konfirmasi Akhiri Hunian' : 'Simpan Masa Sewa'}
                    </Button>
                </div>
            </form>
        </Modal>
    );
}

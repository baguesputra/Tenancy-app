import SettingsLayout from '@/Layouts/SettingsLayout';
import { Head, useForm } from '@inertiajs/react';
import Button from '@/Components/Form/Button';
import TimeRangeInput from '@/Components/Form/TimeRangeInput';
import Toggle from '@/Components/Form/Toggle';
import Badge from '@/Components/Badge';
import PageHeader from '@/Components/Settings/PageHeader';

export default function Index({ setting = {}, dayLabels = {}, summary = null }) {
    const form = useForm({
        enabled: setting?.enabled ?? true,
        windows: setting?.windows ?? {},
    });

    const setWindow = (day, field, value) => {
        form.setData((prev) => ({
            ...prev,
            windows: {
                ...prev.windows,
                [day]: { ...prev.windows[day], [field]: value },
            },
        }));
    };

    const setWindowRange = (day, open, close) => {
        form.setData((prev) => ({
            ...prev,
            windows: {
                ...prev.windows,
                [day]: { ...prev.windows[day], open, close },
            },
        }));
    };

    const submit = (e) => {
        e.preventDefault();
        form.put('/settings/permit-scan', { preserveScroll: true });
    };

    return (
        <SettingsLayout>
            <Head title="Jam Akses QR" />
            <div>
                <PageHeader
                    title="Jam Akses QR"
                    description="Batas jam scan QR surat izin kerja & keluar-masuk barang"
                    meta={<Badge color={form.data.enabled ? 'green' : 'gray'}>{form.data.enabled ? 'Pembatasan aktif' : 'Tanpa pembatasan'}</Badge>}
                />

                <form onSubmit={submit} className="overflow-hidden rounded-lg surface-card">
                    <div className="border-b border-slate-200 px-4 py-4 sm:px-5">
                        <Toggle
                            label="Batasi akses QR sesuai jam di bawah"
                            description="Di luar jadwal, halaman scan menampilkan pesan QR tidak aktif."
                            checked={!!form.data.enabled}
                            onChange={(next) => form.setData('enabled', next)}
                        />
                        {summary && (
                            <p className="mt-3 inline-flex rounded-lg bg-white px-2.5 py-1.5 text-[11px] font-medium text-slate-700 ring-1 ring-inset ring-[#E4E4E7]">
                                {summary}
                            </p>
                        )}
                    </div>

                    <div className="hidden grid-cols-[9rem_5rem_minmax(0,18rem)] items-center gap-4 border-b-[1.5px] border-[#D4D4D8] bg-white px-4 py-2.5 text-[11.5px] font-semibold tracking-[0.01em] text-slate-600 sm:grid sm:px-5">
                        <span>Hari</span>
                        <span>Aktif</span>
                        <span>Jam Akses QR</span>
                    </div>

                    <div className="divide-y divide-[#EDF2F7]">
                        {Object.entries(dayLabels).map(([day, label]) => {
                            const window = form.data.windows?.[day] ?? { open: '22:10', close: '08:50', enabled: true };
                            const active = form.data.enabled && window.enabled;

                            return (
                                <div key={day} className="grid grid-cols-1 items-center gap-3 px-4 py-3 sm:grid-cols-[9rem_5rem_minmax(0,18rem)] sm:gap-4 sm:px-5">
                                    <span className={`text-sm font-medium ${active ? 'text-slate-900' : 'text-slate-400'}`}>{label}</span>
                                    <span className="flex items-center gap-2">
                                        <Toggle
                                            checked={!!window.enabled}
                                            disabled={!form.data.enabled}
                                            onChange={(next) => setWindow(day, 'enabled', next)}
                                            ariaLabel={`Aktifkan akses QR hari ${label}`}
                                        />
                                        <span className="text-xs text-slate-500 sm:hidden">Aktif</span>
                                    </span>
                                    <TimeRangeInput
                                        size="sm"
                                        startTime={window.open ?? ''}
                                        endTime={window.close ?? ''}
                                        startAriaLabel={`Jam buka ${label}`}
                                        endAriaLabel={`Jam tutup ${label}`}
                                        showOvernightBadge
                                        disabled={!active}
                                        onChange={({ start, end }) => setWindowRange(day, start, end)}
                                    />
                                </div>
                            );
                        })}
                    </div>

                    <div className="flex flex-col gap-2 bg-white border-t border-[#EBF0F7] px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-5">
                        <p className="text-[11px] text-slate-500">
                            Jam tutup pagi berlaku untuk sesi yang dibuka malam sebelumnya. Hari tanpa centang = akses QR tutup seharian.
                        </p>
                        <Button type="submit" disabled={form.processing}>
                            {form.processing ? 'Menyimpan…' : 'Simpan'}
                        </Button>
                    </div>

                    <p aria-live="polite" className="px-4 pb-3 text-xs text-red-600 sm:px-5">
                        {form.recentlySuccessful ? 'Tersimpan.' : Object.values(form.errors)[0] ?? ''}
                    </p>
                </form>
            </div>
        </SettingsLayout>
    );
}
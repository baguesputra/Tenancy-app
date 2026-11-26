import { useState } from 'react';
import { Head, useForm } from '@inertiajs/react';
import Button from '@/Components/Form/Button';
import FormField from '@/Components/Form/FormField';
import TextInput from '@/Components/Form/TextInput';

function PasswordToggle({ shown, onToggle, label }) {
    return (
        <button
            type="button"
            onClick={onToggle}
            aria-label={label}
            className="p-2 text-slate-400 hover:text-slate-600 focus-visible:outline-2 focus-visible:outline-[#0F1E36] rounded"
        >
            <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                {shown ? (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18M10.6 5.1A9.8 9.8 0 0112 5c7 0 10 7 10 7a17 17 0 01-2.9 3.1M6.6 6.6A16.4 16.4 0 002 12s3 7 10 7c1.5 0 2.8-.3 4-.8" />
                ) : (
                    <path strokeLinecap="round" strokeLinejoin="round" d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7zm10 3a3 3 0 100-6 3 3 0 000 6z" />
                )}
            </svg>
        </button>
    );
}

export default function ChangePassword() {
    const [showCurrent, setShowCurrent] = useState(false);
    const [showNew, setShowNew] = useState(false);
    const [showConfirm, setShowConfirm] = useState(false);

    const { data, setData, put, processing, errors } = useForm({
        current_password: '',
        password: '',
        password_confirmation: '',
    });

    const submit = (e) => {
        e.preventDefault();
        put('/password/change');
    };

    return (
        <div className="min-h-screen flex items-center justify-center bg-[#F4F6FA] px-4 py-10">
            <Head title="Ubah Kata Sandi" />

            <div className="w-full max-w-md">
                <div className="text-center mb-6">
                    <img src="/images/logo.png" alt="Tenant App" className="h-10 w-auto mx-auto mb-3" />
                    <h1 className="text-lg font-bold tracking-tight text-slate-900">Sistem Manajemen Tenant</h1>
                </div>

                <form
                    onSubmit={submit}
                    className="bg-white rounded-xl border border-[#E2E5EA] shadow-sm p-6 sm:p-8 space-y-4"
                >
                    <div className="border-b border-slate-100 pb-4">
                        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-slate-400">Keamanan Akun</p>
                        <h2 className="mt-1 text-lg font-semibold text-slate-900">Ganti Password</h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Wajib ganti password sebelum melanjutkan ke sistem.
                        </p>
                    </div>

                    <FormField label="Password Saat Ini" name="current_password" required error={errors.current_password}>
                        <div className="relative">
                            <TextInput
                                id="current_password"
                                name="current_password"
                                type={showCurrent ? 'text' : 'password'}
                                value={data.current_password}
                                onChange={(e) => setData('current_password', e.target.value)}
                                autoComplete="current-password"
                                error={errors.current_password}
                                className="pr-10"
                            />
                            <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
                                <PasswordToggle
                                    shown={showCurrent}
                                    onToggle={() => setShowCurrent((v) => !v)}
                                    label={showCurrent ? 'Sembunyikan password saat ini' : 'Tampilkan password saat ini'}
                                />
                            </div>
                        </div>
                    </FormField>

                    <FormField label="Password Baru" name="password" required error={errors.password} hint="Minimal 8 karakter">
                        <div className="relative">
                            <TextInput
                                id="password"
                                name="password"
                                type={showNew ? 'text' : 'password'}
                                value={data.password}
                                onChange={(e) => setData('password', e.target.value)}
                                autoComplete="new-password"
                                error={errors.password}
                                className="pr-10"
                            />
                            <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
                                <PasswordToggle
                                    shown={showNew}
                                    onToggle={() => setShowNew((v) => !v)}
                                    label={showNew ? 'Sembunyikan password baru' : 'Tampilkan password baru'}
                                />
                            </div>
                        </div>
                    </FormField>

                    <FormField label="Konfirmasi Password Baru" name="password_confirmation" required error={errors.password_confirmation}>
                        <div className="relative">
                            <TextInput
                                id="password_confirmation"
                                name="password_confirmation"
                                type={showConfirm ? 'text' : 'password'}
                                value={data.password_confirmation}
                                onChange={(e) => setData('password_confirmation', e.target.value)}
                                autoComplete="new-password"
                                error={errors.password_confirmation}
                                className="pr-10"
                            />
                            <div className="absolute right-1.5 top-1/2 -translate-y-1/2">
                                <PasswordToggle
                                    shown={showConfirm}
                                    onToggle={() => setShowConfirm((v) => !v)}
                                    label={showConfirm ? 'Sembunyikan konfirmasi password' : 'Tampilkan konfirmasi password'}
                                />
                            </div>
                        </div>
                    </FormField>

                    <div className="pt-2">
                        <Button
                            type="submit"
                            loading={processing}
                            className="w-full justify-center py-2.5"
                        >
                            Simpan Password Baru
                        </Button>
                    </div>
                </form>
            </div>
        </div>
    );
}

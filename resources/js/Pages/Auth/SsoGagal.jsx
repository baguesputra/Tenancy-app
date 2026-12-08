import { Head } from '@inertiajs/react';

export default function SsoGagal({ error, ssoLogoutUrl }) {
    return (
        <div className="min-h-screen flex items-center justify-center bg-[#F4F6FA] px-4">
            <Head title="Login SSO Gagal" />
            <div className="w-full max-w-md text-center">
                <div className="mb-6">
                    <img src="/images/logo.png" alt="Tenant App" className="h-10 w-auto mx-auto mb-3" />
                    <h1 className="text-lg font-bold text-slate-900">Sistem Manajemen Tenant</h1>
                </div>

                <div className="bg-white rounded-2xl shadow-sm border border-[#E4E4E7] p-6">
                    <h2 className="text-base font-semibold text-slate-900 mb-2">Login SSO Gagal</h2>
                    <p className="text-sm text-slate-500 mb-5">
                        {error || 'Terjadi kesalahan saat login via SSO. Silakan coba lagi atau hubungi admin.'}
                    </p>

                    <div className="space-y-2.5">
                        <a
                            href="/auth/sso/redirect"
                            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold rounded-lg bg-[#1B365D] text-white hover:bg-[#142A4A] transition-colors"
                        >
                            Coba Lagi
                        </a>
                        <a
                            href={ssoLogoutUrl ?? 'https://gate.appdutamall.com/dashboard'}
                            className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-sm font-semibold rounded-lg border border-[#E4E4E7] text-slate-600 hover:bg-slate-50 transition-colors"
                        >
                            Kembali ke Portal Perusahaan
                        </a>
                    </div>
                </div>
            </div>
        </div>
    );
}

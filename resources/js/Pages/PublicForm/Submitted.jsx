import { Head } from '@inertiajs/react';
import { IconCheck } from '@/Components/Icons';

export default function Submitted({ receipt = null }) {
    return (
        <div className="min-h-screen bg-[#F7F9FC] px-4 py-10 sm:py-16">
            <Head title="Formulir Diterima" />
            <div className="mx-auto w-full max-w-md rounded-2xl border border-[#D8E1EC] bg-white p-6 sm:p-8 text-center shadow-xs">
                <img src="/images/logo.png" alt="Duta Mall" className="mx-auto h-9 w-auto object-contain" />

                <div className="mx-auto mt-6 flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
                    <IconCheck className="h-6 w-6" aria-hidden="true" />
                </div>

                <h1 className="mt-4 text-lg font-bold text-slate-900">
                    Formulir Berhasil Dikirim
                </h1>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">
                    Terima kasih. Data pengajuan Anda sudah masuk ke sistem dan sedang menunggu verifikasi dari petugas Tenancy.
                </p>

                {receipt && (
                    <dl className="mt-5 space-y-2 rounded-xl border border-[#E4EAF2] bg-[#F7F9FC] p-4 text-left text-xs">
                        <div className="flex justify-between gap-3">
                            <dt className="text-slate-500">Jenis</dt>
                            <dd className="font-semibold text-slate-900 text-right">{receipt.formLabel}</dd>
                        </div>
                        {receipt.summaryName && (
                            <div className="flex justify-between gap-3">
                                <dt className="text-slate-500">Nama / Tenant</dt>
                                <dd className="font-semibold text-slate-900 text-right">{receipt.summaryName}</dd>
                            </div>
                        )}
                        <div className="flex justify-between gap-3">
                            <dt className="text-slate-500">Cabang</dt>
                            <dd className="font-medium text-slate-800 text-right">{receipt.branchName}</dd>
                        </div>
                        <div className="flex justify-between gap-3">
                            <dt className="text-slate-500">Waktu Kirim</dt>
                            <dd className="font-medium text-slate-800 text-right">{receipt.submittedAt}</dd>
                        </div>
                    </dl>
                )}

                <p className="mt-6 text-[11px] text-slate-400">
                    Anda dapat menutup halaman ini. Untuk tindak lanjut, silakan hubungi kantor atau konter Tenancy.
                </p>
            </div>
        </div>
    );
}

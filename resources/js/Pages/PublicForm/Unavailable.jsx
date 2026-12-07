import { Head } from '@inertiajs/react';
import { IconAlert } from '@/Components/Icons';

export default function Unavailable({
    title = 'Tautan Formulir Tidak Tersedia',
    message = 'Tautan ini tidak aktif atau sudah kedaluwarsa.',
    branchName = null,
}) {
    return (
        <div className="min-h-screen bg-[#F7F9FC] px-4 py-10 sm:py-16">
            <Head title={title} />
            <div className="mx-auto w-full max-w-md rounded-2xl border border-[#D8E1EC] bg-white p-6 sm:p-8 text-center shadow-xs">
                <img src="/images/logo.png" alt="Duta Mall" className="mx-auto h-9 w-auto object-contain" />

                <div className="mx-auto mt-6 flex h-12 w-12 items-center justify-center rounded-full bg-amber-50 text-amber-600 ring-1 ring-amber-200">
                    <IconAlert className="h-6 w-6" aria-hidden="true" />
                </div>

                {branchName && (
                    <span className="mt-4 inline-flex items-center rounded-full border border-[#D8E1EC] bg-[#F7F9FC] px-2.5 py-0.5 text-[11px] font-semibold text-[#1B365D]">
                        {branchName}
                    </span>
                )}

                <h1 className="mt-3 text-lg font-bold text-slate-900">{title}</h1>
                <p className="mt-2 text-xs leading-relaxed text-slate-600 sm:text-sm">{message}</p>

                <p className="mt-6 text-[11px] text-slate-400">
                    Silakan hubungi petugas konter Tenancy untuk mendapatkan QR atau kode aktif terbaru.
                </p>
            </div>
        </div>
    );
}

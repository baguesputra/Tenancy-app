import { Head } from '@inertiajs/react';

export default function Closed({ permit_number, store_name, next_open_label, summary }) {
    return (
        <div className="min-h-screen bg-[#F4F6FA] flex items-center justify-center p-6">
            <Head title={permit_number ? `Akses Ditutup — ${permit_number}` : 'Di Luar Jam Akses'} />
            <div className="w-full max-w-md bg-white border border-[#E4E4E7] rounded-2xl p-6 sm:p-8 text-center">
                <img src="/images/logo.png" alt="Duta Mall" className="h-10 w-auto mx-auto" />
                <p className="mt-4 inline-flex items-center px-2.5 py-1 text-xs font-medium rounded-full bg-amber-100 text-amber-800">Di luar jam akses</p>
                <h1 className="mt-2 font-mono text-lg font-bold text-slate-900">{permit_number}</h1>
                <p className="mt-1 text-sm text-slate-500">{store_name}</p>
                <p className="mt-3 text-sm text-slate-600">
                    QR keluar-masuk barang hanya bisa dipindai pada jam yang ditentukan.
                    {next_open_label && (
                        <>
                            <br />
                            Akses dibuka kembali{' '}
                            <span className="font-semibold text-slate-900">{next_open_label}</span>.
                        </>
                    )}
                </p>
                {summary && <p className="mt-3 text-xs text-slate-500">Jadwal akses: {summary}</p>}
                {!next_open_label && (
                    <p className="mt-2 text-xs text-slate-400">Hubungi kantor manajemen bila butuh akses di luar jadwal.</p>
                )}
            </div>
        </div>
    );
}
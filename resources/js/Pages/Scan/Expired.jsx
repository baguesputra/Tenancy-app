import { Head } from '@inertiajs/react';

export default function Expired({ permit_number, store_name, expires_label }) {
    return (
        <div className="min-h-screen bg-[#F4F6FA] flex items-center justify-center p-6">
            <Head title={permit_number ? `Kedaluwarsa — ${permit_number}` : 'Surat Izin Kedaluwarsa'} />
            <div className="w-full max-w-md bg-white border border-[#E4E4E7] rounded-2xl p-6 sm:p-8 text-center">
                <img src="/images/logo.png" alt="Duta Mall" className="h-10 w-auto mx-auto" />
                <p className="mt-4 inline-flex items-center px-2.5 py-1 text-xs font-medium rounded-full bg-red-100 text-red-700">Kedaluwarsa</p>
                <h1 className="mt-2 font-mono text-lg font-bold text-slate-900">{permit_number}</h1>
                <p className="mt-1 text-sm text-slate-500">{store_name}</p>
                <p className="mt-3 text-sm text-slate-600">
                    Kartu loading ini sudah tidak berlaku sejak<br />
                    <span className="font-semibold text-slate-900">{expires_label ?? '—'}</span>
                </p>
                <p className="mt-2 text-xs text-slate-400">Minta tenant mengajukan surat izin baru ke kantor manajemen.</p>
            </div>
        </div>
    );
}

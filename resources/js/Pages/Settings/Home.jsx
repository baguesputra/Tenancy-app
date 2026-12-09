import { Head, router } from '@inertiajs/react';
import { useEffect } from 'react';
import useCan from '@/hooks/useCan';
import { SETTINGS_ITEMS } from '@/Components/Settings/settingsItems';

/**
 * `/settings` bukan halaman sendiri: modulnya sudah menjadi menu di sidebar.
 * Pengunjung yang sampai di sini (tautan lama, ketik langsung) dialihkan ke
 * modul pertama yang boleh ia buka.
 */
export default function Home() {
    const { can } = useCan();
    const first = SETTINGS_ITEMS.find((item) => can(item.permission));

    useEffect(() => {
        if (first) router.visit(first.href, { replace: true });
    }, [first]);

    return (
        <>
            <Head title="Pengaturan" />
            <div className="flex-1 px-4 py-4 sm:px-8 sm:py-6">
                <div className="mx-auto w-full max-w-3xl">
                    <h1 className="text-xl font-semibold tracking-tight text-slate-900">Pengaturan</h1>
                    <p className="mt-1 text-sm text-slate-500">
                        {first ? 'Membuka modul…' : 'Tidak ada modul yang bisa diakses dengan akun ini.'}
                    </p>
                </div>
            </div>
        </>
    );
}

import { Head, Link } from '@inertiajs/react';
import PageHeader from '@/Components/Settings/PageHeader';
import UnitForm from './Partials/UnitForm';

export default function Create(props) {
    return (
        <div className="p-4 sm:p-6 lg:p-8 max-w-3xl mx-auto">
            <Head title="Tambah Unit" />

            <PageHeader
                eyebrow="Master Data"
                title="Tambah Unit"
                description="Daftarkan unit sewa baru lengkap dengan lantai, luas area, dan cabang terkait."
                actions={
                    <Link
                        href="/units"
                        className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 bg-white border border-[#E4E4E7] rounded-lg hover:bg-zinc-50 hover:text-[#1B365D] transition-colors"
                    >
                        Kembali ke Daftar Unit
                    </Link>
                }
            />

            <div className="surface-card rounded-lg p-5 sm:p-6">
                <UnitForm {...props} />
            </div>
        </div>
    );
}

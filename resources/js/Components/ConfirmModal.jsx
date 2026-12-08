import Modal from '@/Components/Modal';
import Button from '@/Components/Form/Button';

export default function ConfirmModal({
    open,
    onClose,
    onConfirm,
    title = 'Ajukan Surat Izin?',
    loading = false,
    confirmLabel = 'Ya, Ajukan',
    confirmVariant = 'success',
    children,
    note = 'Pastikan data di review sudah benar. Setelah diajukan, surat izin masuk tahap persetujuan dan tidak bisa diubah.',
}) {
    const isDanger = confirmVariant === 'danger';

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={title}
            maxWidth="max-w-md"
            icon={
                isDanger ? (
                    <svg className="w-4 h-4 text-red-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.25}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v3.75m0 3.75h.008v.008H12v-.008zM10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                    </svg>
                ) : (
                    <svg className="w-4 h-4 text-[#1FA24C]" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                )
            }
        >
            {children && (
                <dl className="bg-white border border-[#E4E4E7] rounded-lg px-4 py-1 divide-y divide-[#ECECEF] text-sm mb-4">
                    {children}
                </dl>
            )}
            <p className="text-xs text-slate-500 leading-relaxed mb-5">{note}</p>
            <div className="flex gap-2">
                <Button type="button" variant="secondary" onClick={onClose} disabled={loading} className="flex-1 justify-center">
                    Batal
                </Button>
                <Button type="button" variant={confirmVariant} onClick={onConfirm} loading={loading} className="flex-1 justify-center">
                    {loading ? 'Memproses...' : confirmLabel}
                </Button>
            </div>
        </Modal>
    );
}

export function ConfirmRow({ label, value }) {
    return (
        <div className="flex justify-between gap-3 py-2">
            <dt className="text-slate-500 shrink-0">{label}</dt>
            <dd className="text-slate-900 font-medium text-right min-w-0 truncate">{value || '—'}</dd>
        </div>
    );
}

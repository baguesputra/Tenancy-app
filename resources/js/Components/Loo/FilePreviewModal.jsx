import Modal from '@/Components/Modal';
import { IconDownload, IconExternalLink } from '@/Components/Icons';

export default function FilePreviewModal({
    open,
    onClose,
    label = '',
    subtitle = null,
    url = '',
    downloadUrl = null,
    type = 'image',
}) {
    const isPdf = type === 'pdf';
    const resolvedDownloadUrl = downloadUrl || url;

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={label}
            maxWidth={isPdf ? 'max-w-4xl' : 'max-w-3xl'}
        >
            <div className="space-y-3">
                {isPdf && url && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#D8E1EC] bg-[#F7F9FC] px-3.5 py-2">
                        <span className="text-xs text-slate-600 truncate">
                            {subtitle || 'Pratinjau dokumen PDF — gunakan tombol di samping untuk mengunduh atau membuka di tab baru.'}
                        </span>
                        <div className="flex items-center gap-2 shrink-0">
                            <a
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#D8E1EC] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#9FB3CC] hover:text-[#1B365D] transition-colors"
                            >
                                <IconExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Tab Baru</span>
                            </a>
                            <a
                                href={resolvedDownloadUrl}
                                download
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#142A4A] transition-colors"
                            >
                                <IconDownload className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Download PDF</span>
                            </a>
                        </div>
                    </div>
                )}

                <div className="rounded-lg border border-[#D8E1EC] bg-[#F7F9FC] flex items-center justify-center overflow-hidden">
                    {isPdf ? (
                        <iframe src={url} title={label} className="w-full h-[72vh] border-0 bg-white" />
                    ) : (
                        <img src={url} alt={label} className="max-w-full max-h-[68vh] mx-auto" />
                    )}
                </div>
            </div>
        </Modal>
    );
}

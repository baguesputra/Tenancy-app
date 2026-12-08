import { useEffect, useRef, useState } from 'react';
import Modal from '@/Components/Modal';
import { IconDocument, IconDownload, IconExternalLink, IconPrinter } from '@/Components/Icons';

function appendQuery(url, params) {
    if (!url) return '';
    const sep = url.includes('?') ? '&' : '?';
    const qs = Object.entries(params)
        .filter(([, v]) => v !== null && v !== undefined && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join('&');
    return qs ? `${url}${sep}${qs}` : url;
}

export default function PermitPdfPreviewModal({
    open,
    onClose,
    title = 'Pratinjau Dokumen',
    subtitle = null,
    url = '',
    cacheKey = null,
}) {
    const iframeRef = useRef(null);
    const [loaded, setLoaded] = useState(false);

    const previewUrl = url ? appendQuery(url, { preview: 1, _t: cacheKey }) : '';
    const downloadUrl = url;

    useEffect(() => {
        setLoaded(false);
    }, [previewUrl, open]);

    const handlePrint = () => {
        if (!previewUrl) return;
        try {
            const win = iframeRef.current?.contentWindow;
            if (win) {
                win.focus();
                win.print();
                return;
            }
        } catch {
            // Fallback ke tab baru bila iframe print diblokir browser
        }
        window.open(previewUrl, '_blank', 'noopener,noreferrer');
    };

    return (
        <Modal
            open={open}
            onClose={onClose}
            title={title}
            icon={<IconDocument className="w-4 h-4 text-[#1B365D]" aria-hidden="true" />}
            maxWidth="max-w-5xl"
        >
            <div className="space-y-3">
                {url && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E4E7] bg-[#FFFFFF] px-3.5 py-2">
                        <span className="text-xs text-slate-600 truncate min-w-0">
                            {subtitle || 'Pratinjau dokumen PDF — cetak langsung atau unduh bila diperlukan.'}
                        </span>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={handlePrint}
                                disabled={!loaded || !previewUrl}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-[#1B365D] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#142A4A] disabled:opacity-60 disabled:cursor-not-allowed transition-colors"
                            >
                                <IconPrinter className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>{loaded ? 'Print' : 'Memuat...'}</span>
                            </button>
                            <a
                                href={downloadUrl}
                                download
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#A1A1AA] hover:text-[#1B365D] transition-colors"
                            >
                                <IconDownload className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Download PDF</span>
                            </a>
                            <a
                                href={previewUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:border-[#A1A1AA] hover:text-[#1B365D] transition-colors"
                            >
                                <IconExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Tab Baru</span>
                            </a>
                        </div>
                    </div>
                )}

                <div className="relative rounded-lg border border-[#E4E4E7] bg-[#FFFFFF] overflow-hidden h-[calc(75vh-116px)] min-h-[380px]">
                    {!loaded && previewUrl && (
                        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#FFFFFF] text-xs text-slate-500 z-10 pointer-events-none">
                            <span className="h-5 w-5 animate-spin rounded-full border-2 border-[#1B365D] border-t-transparent" aria-hidden="true" />
                            <span>Menyiapkan pratinjau PDF...</span>
                        </div>
                    )}
                    {previewUrl && (
                        <iframe
                            ref={iframeRef}
                            key={previewUrl}
                            src={previewUrl}
                            title={title}
                            onLoad={() => setLoaded(true)}
                            className="w-full h-full border-0 bg-white"
                        />
                    )}
                </div>
            </div>
        </Modal>
    );
}

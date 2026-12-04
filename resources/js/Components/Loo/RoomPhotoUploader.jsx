import { useEffect, useMemo, useRef, useState } from 'react';
import PhotoPreviewModal from '@/Components/Sidak/PhotoPreviewModal';

function compressImage(source, name) {
    return new Promise((resolve) => {
        const url = source instanceof Blob ? URL.createObjectURL(source) : source;
        const img = new Image();
        img.onload = () => {
            URL.revokeObjectURL(url);
            const maxSide = 1600;
            const scale = Math.min(1, maxSide / Math.max(img.width, img.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(img.width * scale);
            canvas.height = Math.round(img.height * scale);
            canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
            canvas.toBlob(
                (blob) => resolve(blob ? new File([blob], name, { type: 'image/jpeg' }) : source),
                'image/jpeg',
                0.82
            );
        };
        img.onerror = () => {
            URL.revokeObjectURL(url);
            resolve(source);
        };
        img.src = url;
    });
}

function sectionFileUrl(looId, sectionKey, path) {
    return `/loos/${looId}/sections/${sectionKey}/file?path=${encodeURIComponent(path)}`;
}

export default function RoomPhotoUploader({
    looId,
    sectionKey = 'pre_handover',
    existingPaths = [],
    newFiles = [],
    onChangeExisting,
    onChangeNewFiles,
    maxPhotos = null,
    emptyText = 'Belum ada foto dokumentasi ruang.',
    readOnly = false,
}) {
    const [error, setError] = useState('');
    const [cameraOpen, setCameraOpen] = useState(false);
    const [cameraError, setCameraError] = useState('');
    const [previewIndex, setPreviewIndex] = useState(null);
    const [newUrls, setNewUrls] = useState([]);

    const fileInputRef = useRef(null);
    const cameraInputRef = useRef(null);
    const videoRef = useRef(null);
    const streamRef = useRef(null);

    const cameraSupported = typeof navigator !== 'undefined'
        && !!navigator.mediaDevices?.getUserMedia
        && (window.isSecureContext || ['localhost', '127.0.0.1', '[::1]'].includes(window.location.hostname));

    useEffect(() => {
        const urls = newFiles.map((f) => URL.createObjectURL(f));
        setNewUrls(urls);
        return () => urls.forEach((u) => URL.revokeObjectURL(u));
    }, [newFiles]);

    useEffect(() => () => stopCamera(), []);

    const stopCamera = () => {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
    };

    const closeCamera = () => {
        stopCamera();
        setCameraOpen(false);
    };

    const totalCount = existingPaths.length + newFiles.length;
    const remainingSlots = maxPhotos !== null ? Math.max(0, maxPhotos - totalCount) : Infinity;
    const atLimit = maxPhotos !== null && remainingSlots === 0;

    const appendFiles = async (fileList) => {
        const picked = Array.from(fileList ?? []);
        if (picked.length === 0) return;

        const invalid = picked.find((f) => !f.type.startsWith('image/'));
        if (invalid) {
            setError('Semua file harus berupa gambar (JPG, PNG, atau WEBP).');
            return;
        }

        if (maxPhotos !== null && remainingSlots <= 0) {
            setError(`Batas maksimal ${maxPhotos} foto sudah tercapai. Hapus foto lama jika ingin mengganti.`);
            return;
        }

        let filesToProcess = picked;
        let limitNotice = '';
        if (maxPhotos !== null && picked.length > remainingSlots) {
            filesToProcess = picked.slice(0, remainingSlots);
            limitNotice = `Hanya ${remainingSlots} foto yang ditambahkan karena batas maksimal ${maxPhotos} foto.`;
        }

        setError(limitNotice);
        const compressed = await Promise.all(
            filesToProcess.map((f, idx) =>
                compressImage(f, `${f.name.replace(/\.\w+$/, '') || `foto-${Date.now()}-${idx}`}.jpg`)
            )
        );
        onChangeNewFiles([...newFiles, ...compressed]);
    };

    const handleFileChange = async (e) => {
        const files = e.target.files;
        await appendFiles(files);
        e.target.value = '';
    };

    const openCamera = async () => {
        setCameraError('');
        const tryCamera = (constraints) => navigator.mediaDevices.getUserMedia(constraints);
        try {
            let stream;
            try {
                stream = await tryCamera({ video: { facingMode: 'environment' }, audio: false });
            } catch {
                stream = await tryCamera({ video: true, audio: false });
            }
            streamRef.current = stream;
            setCameraOpen(true);
            requestAnimationFrame(async () => {
                const video = videoRef.current;
                if (!video) return;
                video.srcObject = stream;
                try { await video.play(); } catch {}
            });
        } catch (err) {
            const name = err?.name ?? '';
            if (name === 'NotAllowedError') setCameraError('Izin kamera ditolak. Klik ikon gembok di address bar lalu Allow kamera.');
            else if (name === 'NotFoundError' || name === 'OverconstrainedError') setCameraError('Tidak ada kamera terdeteksi. Gunakan Unggah Foto.');
            else if (name === 'SecurityError') setCameraError('Kamera butuh HTTPS atau localhost. Gunakan Unggah Foto.');
            else setCameraError('Kamera tidak dapat diakses. Pastikan tidak dipakai aplikasi lain.');
        }
    };

    const capturePhoto = async () => {
        const video = videoRef.current;
        if (!video || !video.videoWidth) return;
        if (maxPhotos !== null && remainingSlots <= 0) {
            closeCamera();
            setError(`Batas maksimal ${maxPhotos} foto sudah tercapai.`);
            return;
        }
        const canvas = document.createElement('canvas');
        canvas.width = video.videoWidth;
        canvas.height = video.videoHeight;
        canvas.getContext('2d').drawImage(video, 0, 0);
        const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.92));
        closeCamera();
        if (!blob) return;
        const compressed = await compressImage(blob, `dokumentasi-${Date.now()}.jpg`);
        setError('');
        onChangeNewFiles([...newFiles, compressed]);
    };

    const gallery = useMemo(() => {
        const saved = existingPaths.map((path, i) => ({
            key: `saved-${path}`,
            url: sectionFileUrl(looId, sectionKey, path),
            caption: `Foto Tersimpan ${i + 1}`,
            kind: 'saved',
            index: i,
        }));
        const queued = newUrls.map((url, i) => ({
            key: `new-${i}-${newFiles[i]?.name ?? ''}`,
            url,
            caption: newFiles[i]?.name || `Foto Baru ${i + 1}`,
            kind: 'new',
            index: i,
        }));
        return [...saved, ...queued];
    }, [looId, sectionKey, existingPaths, newUrls, newFiles]);

    return (
        <div className="space-y-3">
            {error && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">
                    {error}
                </p>
            )}
            {cameraError && (
                <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2" role="alert">
                    {cameraError}
                </p>
            )}

            {!readOnly && (
                <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            disabled={atLimit}
                            onClick={() => fileInputRef.current?.click()}
                            className="inline-flex items-center gap-2 px-3.5 min-h-10 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-[#1B365D] hover:text-[#1B365D] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                        >
                            <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5m-13.5-9L12 3m0 0l4.5 4.5M12 3v13.5" />
                            </svg>
                            Unggah Foto
                        </button>

                        <button
                            type="button"
                            disabled={atLimit}
                            onClick={() => cameraInputRef.current?.click()}
                            className="inline-flex items-center gap-2 px-3.5 min-h-10 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-[#1B365D] hover:text-[#1B365D] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                        >
                            <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                                <path strokeLinecap="round" strokeLinejoin="round" d="M6.827 6.175A2.31 2.31 0 015.186 7.23c-.38.054-.757.112-1.134.175C2.999 7.58 2.25 8.507 2.25 9.574V18a2.25 2.25 0 002.25 2.25h15A2.25 2.25 0 0021.75 18V9.574c0-1.067-.75-1.994-1.802-2.169a47.865 47.865 0 00-1.134-.175 2.31 2.31 0 01-1.64-1.055l-.822-1.316a2.192 2.192 0 00-1.736-1.039 48.774 48.774 0 00-5.232 0 2.192 2.192 0 00-1.736 1.039l-.821 1.316z" />
                                <path strokeLinecap="round" strokeLinejoin="round" d="M16.5 12.75a4.5 4.5 0 11-9 0 4.5 4.5 0 019 0z" />
                            </svg>
                            Ambil Foto (Kamera HP)
                        </button>

                        {cameraSupported && (
                            <button
                                type="button"
                                disabled={atLimit}
                                onClick={openCamera}
                                className="inline-flex items-center gap-2 px-3.5 min-h-10 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700 hover:border-[#1B365D] hover:text-[#1B365D] disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
                            >
                                <svg className="w-4 h-4 text-slate-500" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 10.5l4.72-4.72a.75.75 0 011.28.53v11.38a.75.75 0 01-1.28.53l-4.72-4.72M4.5 18.75h9a2.25 2.25 0 002.25-2.25v-9a2.25 2.25 0 00-2.25-2.25h-9A2.25 2.25 0 002.25 7.5v9a2.25 2.25 0 002.25 2.25z" />
                                </svg>
                                Kamera Live
                            </button>
                        )}

                        {maxPhotos !== null && (
                            <span className={`ml-auto font-mono text-xs tabular-nums font-medium ${atLimit ? 'text-amber-700' : 'text-slate-500'}`}>
                                {totalCount}/{maxPhotos} foto
                            </span>
                        )}

                        <input
                            ref={fileInputRef}
                            type="file"
                            multiple
                            accept="image/*"
                            className="hidden"
                            onChange={handleFileChange}
                        />
                        <input
                            ref={cameraInputRef}
                            type="file"
                            accept="image/*"
                            capture="environment"
                            className="hidden"
                            onChange={handleFileChange}
                        />
                    </div>
                    {atLimit && (
                        <p className="text-[11px] text-amber-800">
                            Batas maksimal {maxPhotos} foto tercapai. Hapus salah satu foto jika ingin mengganti.
                        </p>
                    )}
                </div>
            )}

            {gallery.length === 0 ? (
                <p className="text-xs text-slate-500 rounded-lg border border-dashed border-slate-200 bg-slate-50/70 px-4 py-6 text-center">
                    {emptyText}
                </p>
            ) : (
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                    {gallery.map((item, idx) => (
                        <div key={item.key} className="group relative rounded-lg border border-slate-200 bg-slate-50 overflow-hidden">
                            <button
                                type="button"
                                onClick={() => setPreviewIndex(idx)}
                                className="block w-full aspect-[4/3] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#0F1E36]"
                                title="Klik untuk perbesar"
                            >
                                <img
                                    src={item.url}
                                    alt={item.caption}
                                    loading="lazy"
                                    className="w-full h-full object-cover"
                                />
                            </button>
                            <span
                                className={`absolute bottom-1.5 left-1.5 px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                    item.kind === 'new'
                                        ? 'bg-amber-600 text-white'
                                        : 'bg-slate-900/70 text-white'
                                }`}
                            >
                                {item.kind === 'new' ? 'Belum disimpan' : 'Tersimpan'}
                            </span>
                            {!readOnly && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        if (item.kind === 'saved') {
                                            onChangeExisting(existingPaths.filter((_, i) => i !== item.index));
                                        } else {
                                            onChangeNewFiles(newFiles.filter((_, i) => i !== item.index));
                                        }
                                    }}
                                    aria-label={`Hapus ${item.caption}`}
                                    className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 text-white text-xs flex items-center justify-center hover:bg-red-600 transition-colors"
                                >
                                    ×
                                </button>
                            )}
                        </div>
                    ))}
                </div>
            )}

            {previewIndex !== null && (
                <PhotoPreviewModal
                    photos={gallery.map((g) => ({ url: g.url, caption: g.caption }))}
                    index={previewIndex}
                    onClose={() => setPreviewIndex(null)}
                />
            )}

            {cameraOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4" role="dialog" aria-modal="true" aria-label="Ambil foto ruang">
                    <div className="w-full max-w-lg bg-black rounded-2xl overflow-hidden">
                        <video ref={videoRef} autoPlay playsInline muted className="w-full aspect-[4/3] object-cover bg-black" />
                        {cameraError && (
                            <p className="text-xs text-red-300 px-4 py-2">{cameraError}</p>
                        )}
                        <div className="grid grid-cols-2 gap-2 p-3">
                            <button
                                type="button"
                                onClick={closeCamera}
                                className="px-3 py-2.5 text-sm font-medium text-white bg-white/10 hover:bg-white/20 rounded-xl transition-colors"
                            >
                                Batal
                            </button>
                            <button
                                type="button"
                                onClick={capturePhoto}
                                className="px-3 py-2.5 text-sm font-medium text-black bg-white hover:bg-gray-200 rounded-xl transition-colors"
                            >
                                Jepret
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

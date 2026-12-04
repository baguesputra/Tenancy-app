import { useState } from 'react';
import Modal from '@/Components/Modal';
import Button from '@/Components/Form/Button';
import FileInput from '@/Components/Form/FileInput';
import Badge from '@/Components/Badge';

/**
 * Modal Auto-Detect Poligon dari file AutoCAD (.svg / .dxf) via Point-in-Polygon.
 * Menggunakan komponen FileInput standar dan pesan error inline (tanpa window.alert).
 */
export default function CadImportModal({
    open,
    onClose,
    activeBranchId,
    activeFloor,
    floorName = '',
    onApplyMatches,
}) {
    const [cadFile, setCadFile] = useState(null);
    const [cadMatches, setCadMatches] = useState([]);
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState('');

    const matchedCount = cadMatches.filter((m) => m.matched && m.unit_id).length;

    const resetAndClose = () => {
        setCadFile(null);
        setCadMatches([]);
        setErrorMsg('');
        setLoading(false);
        onClose();
    };

    const handleFileChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setCadFile(file);
        setErrorMsg('');
        setCadMatches([]);
        setLoading(true);

        const formData = new FormData();
        formData.append('file', file);
        formData.append('branch_id', activeBranchId);
        formData.append('floor', activeFloor);

        try {
            const res = await fetch('/floor-plans/parse-cad', {
                method: 'POST',
                headers: {
                    'X-CSRF-TOKEN': document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') || '',
                    Accept: 'application/json',
                },
                body: formData,
            });
            const data = await res.json();
            if (!res.ok || !data.success) {
                setErrorMsg(data.message || 'Gagal mengekstrak poligon dari file CAD. Periksa format SVG/DXF.');
                return;
            }
            const list = data.matches || [];
            setCadMatches(list);
            if (list.length === 0) {
                setErrorMsg('Tidak ditemukan poligon atau label kode unit yang dapat dibaca pada file tersebut.');
            }
        } catch (_err) {
            setErrorMsg('Terjadi kesalahan jaringan saat memproses file CAD.');
        } finally {
            setLoading(false);
        }
    };

    const handleApply = () => {
        const matchedItems = cadMatches.filter((m) => m.matched && m.unit_id);
        if (matchedItems.length === 0) {
            setErrorMsg('Belum ada poligon yang cocok dengan kode unit di lantai ini.');
            return;
        }
        onApplyMatches(matchedItems);
        resetAndClose();
    };

    return (
        <Modal
            open={open}
            onClose={resetAndClose}
            title={`Import Poligon CAD · ${floorName || `Lantai ${activeFloor}`}`}
            maxWidth="max-w-xl"
        >
            <div className="space-y-4">
                <p className="text-xs text-slate-500 leading-relaxed">
                    Unggah file <code className="font-mono">.svg</code> atau <code className="font-mono">.dxf</code> dari AutoCAD. Sistem mendeteksi poligon ruangan dan mencocokkan label teks kode unit secara otomatis via <em>Point-in-Polygon</em>.
                </p>

                <FileInput
                    name="cad_file"
                    accept=".svg,.dxf"
                    maxSize={30 * 1024 * 1024}
                    file={cadFile}
                    onClear={() => {
                        setCadFile(null);
                        setCadMatches([]);
                        setErrorMsg('');
                    }}
                    onChange={handleFileChange}
                    hint="Format SVG atau DXF untuk lantai aktif — maksimal 30 MB."
                />

                {loading && (
                    <div className="rounded-lg border border-[#D8E1EC] bg-[#F7F9FC] px-4 py-6 text-center text-xs font-medium text-slate-600">
                        Mengekstrak koordinat poligon &amp; mencocokkan kode unit…
                    </div>
                )}

                {errorMsg && (
                    <div className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700" role="alert">
                        {errorMsg}
                    </div>
                )}

                {cadMatches.length > 0 && (
                    <div className="rounded-lg border border-[#D8E1EC] bg-white overflow-hidden">
                        <div className="flex items-center justify-between px-3.5 py-2 border-b border-[#CBD7E6] bg-white text-xs">
                            <span className="font-semibold text-[#1B365D]/85">
                                Hasil Deteksi ({cadMatches.length} poligon)
                            </span>
                            <span className="font-mono text-[11px] font-semibold text-emerald-700 tabular-nums">
                                {matchedCount} cocok dengan database
                            </span>
                        </div>
                        <div className="max-h-60 overflow-y-auto thin-scrollbar-light divide-y divide-[#EBF0F6] text-xs">
                            {cadMatches.map((m, idx) => (
                                <div key={`${m.unit_code || 'poly'}-${idx}`} className="px-3.5 py-2 flex items-center justify-between gap-2">
                                    <div className="min-w-0">
                                        <span className="font-mono font-semibold text-slate-900">
                                            {m.unit_code || '(Tanpa Label)'}
                                        </span>
                                        <span className="ml-2 font-mono text-[10.5px] text-slate-400 tabular-nums">
                                            {m.polygon_points?.length || 0} titik
                                        </span>
                                    </div>
                                    <Badge size="sm" dot color={m.matched ? 'green' : 'gray'}>
                                        {m.matched ? 'Cocok' : 'Tidak Ditemukan'}
                                    </Badge>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EBF0F6]">
                    <Button type="button" variant="secondary" onClick={resetAndClose}>
                        Tutup
                    </Button>
                    {matchedCount > 0 && (
                        <Button type="button" onClick={handleApply}>
                            Terapkan {matchedCount} Poligon Cocok
                        </Button>
                    )}
                </div>
            </div>
        </Modal>
    );
}

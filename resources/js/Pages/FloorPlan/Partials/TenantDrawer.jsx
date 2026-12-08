import { Link } from '@inertiajs/react';
import SlideOver from '@/Components/SlideOver';
import Badge from '@/Components/Badge';
import useCan from '@/hooks/useCan';
import { IconBuilding, IconDoor, IconExternalLink } from '@/Components/Icons';
import { useFloorMapStore } from '@/Stores/useFloorMapStore';
import { STATUS_COLORS } from '../utils/geometry';

export default function TenantDrawer({ units = [] }) {
    const { can } = useCan();
    const { selectedUnitId, setSelectedUnitId } = useFloorMapStore();

    const unit = units.find((u) => u.id === selectedUnitId);
    if (!unit) return null;

    const tenant = unit.tenant;
    const statusCfg = STATUS_COLORS[unit.status] || STATUS_COLORS.Kosong;
    const isInternal = unit.status === 'Internal' || unit.usage_type === 'internal';
    const isCommon = unit.status === 'Fasilitas' || unit.usage_type === 'common';
    const isPipeline = unit.status === 'LOO' || unit.status === 'Fitout';

    return (
        <SlideOver
            open={!!unit}
            onClose={() => setSelectedUnitId(null)}
            title={`Unit ${unit.unit_code}`}
            subtitle={`Lantai ${unit.floor} · Blok ${unit.block || '—'} · No. ${unit.unit_number || '—'}`}
            maxWidth="max-w-lg"
        >
            <div className="space-y-4 text-sm">
                {/* Strip Metrik Ringkas Unit (Crisp Ledger Style) */}
                <dl className="grid grid-cols-2 gap-px rounded-lg overflow-hidden surface-strip">
                    <div className="bg-white px-4 py-3">
                        <dt className="text-[11px] font-medium text-slate-500">Status Hunian</dt>
                        <dd className="mt-1.5 flex items-center gap-2 flex-wrap">
                            <Badge color={statusCfg.badgeColor} dot>{unit.status}</Badge>
                        </dd>
                    </div>
                    <div className="bg-white px-4 py-3">
                        <dt className="text-[11px] font-medium text-slate-500">Luas Area</dt>
                        <dd className="mt-1.5 font-mono text-[15px] font-semibold text-slate-900 tabular-nums">
                            {unit.size ? `${unit.size} m²` : '—'}
                        </dd>
                    </div>
                </dl>

                {/* Penanda Area Gabungan jika unit tergabung dalam UnitGroup */}
                {unit.group_name && (
                    <div className="flex items-center justify-between rounded-lg border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-xs">
                        <span className="text-slate-500 font-medium">Area Gabungan</span>
                        <span className="font-mono font-semibold text-slate-900">{unit.group_name}</span>
                    </div>
                )}

                {/* Konten sesuai status sebenarnya (Tenant / Internal / Fasilitas / Pipeline / Kosong) */}
                {tenant ? (
                    <div className="space-y-4">
                        <div className="rounded-lg border border-[#E4E4E7] bg-white p-4">
                            <div className="flex items-center gap-3.5">
                                {tenant.logo_url ? (
                                    <img
                                        src={tenant.logo_url}
                                        alt={tenant.name}
                                        className="w-13 h-13 object-contain rounded-lg border border-[#E4E4E7] bg-white p-1.5 shrink-0"
                                    />
                                ) : (
                                    <div className="w-13 h-13 rounded-lg bg-white border border-[#E4E4E7] text-slate-700 flex items-center justify-center font-bold text-base shrink-0">
                                        {tenant.name.slice(0, 2).toUpperCase()}
                                    </div>
                                )}
                                <div className="min-w-0 flex-1">
                                    <h3 className="font-semibold text-[15px] text-slate-900 leading-snug truncate">
                                        {tenant.name}
                                    </h3>
                                    {tenant.trade_name && tenant.trade_name !== tenant.name && (
                                        <p className="text-xs text-slate-500 truncate mt-0.5">
                                            Merk Dagang: {tenant.trade_name}
                                        </p>
                                    )}
                                    <div className="mt-1.5 flex items-center gap-1.5 flex-wrap">
                                        <span className="inline-flex items-center rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700">
                                            {tenant.category}
                                        </span>
                                        {tenant.contract_number && (
                                            <span className="inline-flex items-center rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 font-mono text-[11px] font-medium text-slate-700">
                                                {tenant.contract_number}
                                            </span>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {/* Kontak & PIC */}
                            <dl className="mt-4 pt-3.5 border-t border-[#ECECEF] grid grid-cols-1 gap-3">
                                <div>
                                    <dt className="text-[11px] font-medium text-slate-500">Penanggung Jawab (PIC)</dt>
                                    <dd className="mt-0.5 text-[13px] font-semibold text-slate-900">
                                        {tenant.pic_name || '—'}
                                    </dd>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div className="min-w-0">
                                        <dt className="text-[11px] font-medium text-slate-500">Telepon PIC</dt>
                                        <dd className="mt-0.5 text-[13px] text-slate-700 truncate">
                                            {tenant.pic_phone ? (
                                                <a href={`tel:${tenant.pic_phone}`} className="hover:text-[#1B365D] underline-offset-2 hover:underline font-mono text-xs">
                                                    {tenant.pic_phone}
                                                </a>
                                            ) : '—'}
                                        </dd>
                                    </div>
                                    <div className="min-w-0">
                                        <dt className="text-[11px] font-medium text-slate-500">Email Perusahaan</dt>
                                        <dd className="mt-0.5 text-[13px] text-slate-700 truncate">
                                            {tenant.company_email ? (
                                                <a href={`mailto:${tenant.company_email}`} className="hover:text-[#1B365D] underline-offset-2 hover:underline text-xs">
                                                    {tenant.company_email}
                                                </a>
                                            ) : '—'}
                                        </dd>
                                    </div>
                                </div>
                            </dl>
                        </div>

                        {/* Aksi Primer & Sekunder */}
                        <div className="flex items-center gap-2">
                            <Link
                                href={`/tenant-profiles/${tenant.id}`}
                                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 bg-[#1B365D] hover:bg-[#142A4A] text-white text-xs font-semibold rounded-lg transition-colors"
                            >
                                <span>Buka Profil Tenant</span>
                                <IconExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                            </Link>
                            <Link
                                href={`/units?search=${encodeURIComponent(unit.unit_code)}`}
                                className="px-3.5 py-2.5 bg-white hover:bg-zinc-50 text-slate-700 text-xs font-semibold rounded-lg border border-[#E4E4E7] hover:border-[#A1A1AA] transition-colors"
                            >
                                Kelola Unit
                            </Link>
                        </div>
                    </div>
                ) : isInternal ? (
                    <div className="rounded-lg border border-[#E4E4E7] bg-white p-5">
                        <div className="flex items-start gap-3">
                            <span className="h-9 w-9 shrink-0 rounded-lg bg-indigo-50 border border-indigo-200/70 text-indigo-700 flex items-center justify-center">
                                <IconBuilding className="w-4 h-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <h4 className="text-sm font-semibold text-slate-900">Pemakaian Internal Manajemen</h4>
                                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                                    Unit ini dialokasikan untuk operasional internal gedung dan tidak masuk hitungan okupansi sewa tenant.
                                </p>
                                {unit.internal_department && (
                                    <div className="mt-3 rounded-md border border-[#ECECEF] bg-[#FFFFFF] px-3 py-2">
                                        <span className="block text-[10.5px] font-medium text-slate-500">Departemen Pengguna</span>
                                        <span className="mt-0.5 block text-xs font-semibold text-slate-900">
                                            {unit.internal_department}
                                        </span>
                                    </div>
                                )}
                            </div>
                        </div>
                        <div className="mt-4 pt-3.5 border-t border-[#ECECEF] flex justify-end">
                            <Link
                                href={`/units?search=${encodeURIComponent(unit.unit_code)}`}
                                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-zinc-50 text-[#1B365D] text-xs font-semibold rounded-lg border border-[#E4E4E7] hover:border-[#A1A1AA] transition-colors"
                            >
                                Buka Detail di Master Unit
                            </Link>
                        </div>
                    </div>
                ) : isCommon ? (
                    <div className="rounded-lg border border-[#E4E4E7] bg-white p-5">
                        <div className="flex items-start gap-3">
                            <span className="h-9 w-9 shrink-0 rounded-lg bg-violet-50 border border-violet-200/70 text-violet-700 flex items-center justify-center">
                                <IconBuilding className="w-4 h-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <h4 className="text-sm font-semibold text-slate-900">Area Fasilitas Umum</h4>
                                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                                    Ruang ini diklasifikasikan sebagai fasilitas bersama (non-komersial) dan tidak disewakan ke tenant.
                                </p>
                            </div>
                        </div>
                        <div className="mt-4 pt-3.5 border-t border-[#ECECEF] flex justify-end">
                            <Link
                                href={`/units?search=${encodeURIComponent(unit.unit_code)}`}
                                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-zinc-50 text-[#1B365D] text-xs font-semibold rounded-lg border border-[#E4E4E7] hover:border-[#A1A1AA] transition-colors"
                            >
                                Buka Detail di Master Unit
                            </Link>
                        </div>
                    </div>
                ) : isPipeline ? (
                    <div className="rounded-lg border border-[#E4E4E7] bg-white p-5">
                        <div className="flex items-start gap-3">
                            <span className="h-9 w-9 shrink-0 rounded-lg bg-amber-50 border border-amber-200/70 text-amber-700 flex items-center justify-center">
                                <IconDoor className="w-4 h-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0 flex-1">
                                <h4 className="text-sm font-semibold text-slate-900">
                                    Sedang dalam Proses {unit.status}
                                </h4>
                                <p className="mt-1 text-xs leading-relaxed text-slate-500">
                                    Unit ini sedang berada pada tahap {unit.status === 'LOO' ? 'Letter of Offer (LOO) berjalan' : 'Fitout / persiapan operasional'} sebelum tenancy aktif penuh.
                                </p>
                            </div>
                        </div>
                        <div className="mt-4 pt-3.5 border-t border-[#ECECEF] flex items-center justify-end gap-2">
                            {can('loos.view') && (
                                <Link
                                    href="/loos"
                                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#1B365D] hover:bg-[#142A4A] text-white text-xs font-semibold rounded-lg transition-colors"
                                >
                                    Lihat Daftar LOO
                                </Link>
                            )}
                            <Link
                                href={`/units?search=${encodeURIComponent(unit.unit_code)}`}
                                className="inline-flex items-center gap-1.5 px-3 py-2 bg-white hover:bg-zinc-50 text-slate-700 text-xs font-semibold rounded-lg border border-[#E4E4E7] hover:border-[#A1A1AA] transition-colors"
                            >
                                Kelola Unit
                            </Link>
                        </div>
                    </div>
                ) : (
                    <div className="rounded-lg border border-dashed border-[#D4D4D8] bg-[#FFFFFF] p-6 text-center">
                        <div className="w-10 h-10 mx-auto rounded-lg bg-white border border-[#E4E4E7] flex items-center justify-center text-slate-400 mb-2.5">
                            <IconDoor className="w-5 h-5" aria-hidden="true" />
                        </div>
                        <h4 className="font-semibold text-slate-800 text-sm">Unit Kosong · Siap Sewa</h4>
                        <p className="text-xs text-slate-500 mt-1 max-w-xs mx-auto leading-relaxed">
                            Unit belum memiliki kontrak aktif. Anda dapat memulai proses penawaran melalui modul Letter of Offer (LOO).
                        </p>
                        <div className="mt-4 flex items-center justify-center gap-2 flex-wrap">
                            {can('loos.create') && (
                                <Link
                                    href="/loos/create"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1B365D] hover:bg-[#142A4A] text-white text-xs font-semibold rounded-lg transition-colors"
                                >
                                    + Buat LOO
                                </Link>
                            )}
                            <Link
                                href={`/units?search=${encodeURIComponent(unit.unit_code)}`}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white hover:bg-slate-50 text-slate-700 text-xs font-semibold rounded-lg border border-[#E4E4E7] hover:border-[#A1A1AA] transition-colors"
                            >
                                Detail Master Unit
                            </Link>
                        </div>
                    </div>
                )}
            </div>
        </SlideOver>
    );
}

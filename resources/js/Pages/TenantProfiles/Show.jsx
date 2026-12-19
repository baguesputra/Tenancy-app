import { Head, Link, router } from '@inertiajs/react';
import { useMemo, useState } from 'react';
import Badge from '@/Components/Badge';
import ConfirmModal, { ConfirmRow } from '@/Components/ConfirmModal';
import EmptyState from '@/Components/EmptyState';
import TextInput from '@/Components/Form/TextInput';
import FilePreviewModal from '@/Components/Loo/FilePreviewModal';
import Modal from '@/Components/Modal';
import CapaFindingsPanel from '@/Components/Sidak/CapaFindingsPanel';
import PhotoPreviewModal from '@/Components/Sidak/PhotoPreviewModal';
import TenancyLifecycleModal from '@/Components/Tenants/TenancyLifecycleModal';
import TenantEditSlideOver from '@/Components/Tenants/TenantEditSlideOver';
import {
    IconAlert,
    IconArrowRight,
    IconBuilding,
    IconCalendarEvent,
    IconCheck,
    IconChevronDown,
    IconChevronLeft,
    IconChevronRight,
    IconClipboard,
    IconDocument,
    IconDownload,
    IconEdit,
    IconExternalLink,
    IconFileText,
    IconFolderDoc,
    IconHandshake,
    IconLock,
    IconQr,
    IconSearch,
} from '@/Components/Icons';
import useCan from '@/hooks/useCan';
import { formatDateID, formatDateRange, formatTimeRange } from '@/utils/format';
import initials from '@/utils/initials';

const sidakColor = { draft: 'gray', completed: 'green' };
const sidakLabel = { draft: 'Draft', completed: 'Selesai' };
const permitColor = { pending: 'yellow', completed: 'green', rejected: 'red' };
const permitLabel = { pending: 'Antre Persetujuan', completed: 'Selesai', rejected: 'Ditolak' };
const psmStatusColor = { draft: 'gray', review: 'blue', ready_to_sign: 'amber', signed: 'green', expired: 'amber', terminated: 'red', cancelled: 'gray' };
const psmStatusLabel = { draft: 'Draft', review: 'Review', ready_to_sign: 'Siap TTD', signed: 'Ditandatangani', expired: 'Berakhir', terminated: 'Diakhiri', cancelled: 'Dibatalkan' };

const rupiah = (v) => (v === null || v === undefined || v === '' ? '—' : `Rp ${Number(v).toLocaleString('id-ID')}`);

function daysLabel(days) {
    if (days === null || days === undefined) return 'Tanpa Batas Waktu';
    if (days < 0) return `Berakhir ${Math.abs(days)} hari lalu`;
    if (days === 0) return 'Berakhir hari ini';
    return `${days} hari tersisa`;
}

function getTenancyProgress(startDate, endDate) {
    if (!startDate || !endDate) return null;
    const start = new Date(startDate).getTime();
    const end = new Date(endDate).getTime();
    const now = Date.now();
    if (Number.isNaN(start) || Number.isNaN(end) || end <= start) return null;
    if (now <= start) return 0;
    if (now >= end) return 100;
    return Math.min(100, Math.max(0, Math.round(((now - start) / (end - start)) * 100)));
}

function formatWaLink(phone) {
    if (!phone) return null;
    const clean = phone.replace(/[^0-9]/g, '');
    if (!clean) return null;
    const normalized = clean.startsWith('0') ? `62${clean.slice(1)}` : clean.startsWith('62') ? clean : `62${clean}`;
    return `https://wa.me/${normalized}`;
}

const validTabs = ['profile', 'inspections', 'capa', 'permits'];

function initialTab() {
    if (typeof window === 'undefined') return 'profile';
    const q = new URLSearchParams(window.location.search).get('tab');
    if (q === 'sidak' || q === 'operasional') return 'inspections';
    if (q === 'izin') return 'permits';
    if (q === 'ringkasan' || q === 'kontrak' || q === 'kontak') return 'profile';
    return validTabs.includes(q) ? q : 'profile';
}

const PAGE_SIZE = 8;

/* ───────── Specialty Icons Not in Icons.jsx ───────── */
const IconPhone = (p) => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" {...p}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 6.75c0 8.284 6.716 15 15 15h2.25a2.25 2.25 0 002.25-2.25v-1.372c0-.516-.351-.966-.852-1.091l-4.423-1.106c-.44-.11-.902.055-1.173.417l-.97 1.293c-.282.376-.769.542-1.21.38a12.035 12.035 0 01-7.143-7.143c-.162-.441.004-.928.38-1.21l1.293-.97c.363-.271.527-.734.417-1.173L6.963 3.102a1.125 1.125 0 00-1.091-.852H4.5A2.25 2.25 0 002.25 4.5v2.25z" />
    </svg>
);

const IconMail = (p) => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" {...p}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M21.75 6.75v10.5a2.25 2.25 0 01-2.25 2.25h-15a2.25 2.25 0 01-2.25-2.25V6.75m19.5 0A2.25 2.25 0 0019.5 4.5h-15a2.25 2.25 0 00-2.25 2.25m19.5 0v.243a2.25 2.25 0 01-1.07 1.916l-7.5 4.615a2.25 2.25 0 01-2.36 0L3.32 8.91a2.25 2.25 0 01-1.07-1.916V6.75" />
    </svg>
);

const IconWhatsApp = (p) => (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" {...p}>
        <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
    </svg>
);

const IconMapPin = (p) => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" {...p}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15 10.5a3 3 0 11-6 0 3 3 0 016 0z" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 10.5c0 7.142-7.5 11.25-7.5 11.25S4.5 17.642 4.5 10.5a7.5 7.5 0 1115 0z" />
    </svg>
);

const IconCopy = (p) => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" {...p}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.666 3.888A2.25 2.25 0 0013.5 2.25h-3c-1.03 0-1.9.693-2.166 1.638m7.332 0c.055.194.084.4.084.612v0a.75.75 0 01-.75.75H9.75a.75.75 0 01-.75-.75v0c0-.212.03-.418.084-.612m7.332 0c.646.049 1.288.11 1.927.184 1.1.128 1.907 1.077 1.907 2.185V19.5a2.25 2.25 0 01-2.25 2.25H6.75A2.25 2.25 0 014.5 19.5V6.257c0-1.108.806-2.057 1.907-2.185a48.208 48.208 0 011.927-.184" />
    </svg>
);

const IconClock = (p) => (
    <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" {...p}>
        <path strokeLinecap="round" strokeLinejoin="round" d="M12 6v6h4.5m4.5 0a9 9 0 11-18 0 9 9 0 0118 0z" />
    </svg>
);

function NumberedPagination({ page, totalPages, totalItems, pageSize, onPageChange, itemName = 'inspeksi' }) {
    const startItem = (page - 1) * pageSize + 1;
    const endItem = Math.min(page * pageSize, totalItems);

    const getPageNumbers = () => {
        const pages = [];
        const maxVisible = 7;
        if (totalPages <= maxVisible) {
            for (let i = 1; i <= totalPages; i++) pages.push(i);
            return pages;
        }
        pages.push(1);
        let start = Math.max(2, page - 2);
        let end = Math.min(totalPages - 1, page + 2);
        if (page <= 4) end = Math.min(totalPages - 1, maxVisible - 1);
        if (page >= totalPages - 3) start = Math.max(2, totalPages - (maxVisible - 2));
        if (start > 2) pages.push('...');
        for (let i = start; i <= end; i++) pages.push(i);
        if (end < totalPages - 1) pages.push('...');
        pages.push(totalPages);
        return pages;
    };

    return (
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 bg-white px-4 py-3">
            <span className="text-xs text-slate-500">
                Menampilkan <strong className="font-mono text-slate-900">{startItem}</strong>–
                <strong className="font-mono text-slate-900">{endItem}</strong> dari{' '}
                <strong className="font-mono text-slate-900">{totalItems}</strong> {itemName}
            </span>

            <div className="flex items-center gap-1">
                <button
                    type="button"
                    disabled={page === 1}
                    onClick={() => onPageChange(page - 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="Halaman sebelumnya"
                >
                    <IconChevronLeft className="h-4 w-4" />
                </button>

                {getPageNumbers().map((p, idx) =>
                    p === '...' ? (
                        <span key={`ellipsis-${idx}`} className="flex h-8 w-8 items-center justify-center text-xs text-slate-400">
                            …
                        </span>
                    ) : (
                        <button
                            key={p}
                            type="button"
                            onClick={() => onPageChange(p)}
                            className={`flex h-8 w-8 items-center justify-center rounded-lg font-mono text-xs font-semibold transition-colors ${
                                p === page ? 'bg-[#1B365D] text-white' : 'text-slate-600 hover:bg-slate-100'
                            }`}
                        >
                            {p}
                        </button>
                    )
                )}

                <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => onPageChange(page + 1)}
                    className="flex h-8 w-8 items-center justify-center rounded-lg text-slate-600 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-40"
                    aria-label="Halaman selanjutnya"
                >
                    <IconChevronRight className="h-4 w-4" />
                </button>
            </div>
        </div>
    );
}

export default function Show({
    tenant,
    tenancies = [],
    inspections = [],
    findings = [],
    permits = [],
    contactsByType = {},
    unitQr,
    canViewCommercial = false,
    canManageTenancies = false,
    looSource = null,
    looSources = [],
    psmContracts = [],
    canViewPsm = false,
    legalDocs = [],
    canViewLegalDocs = false,
    isRestrictedLegalView = false,
    lastLegalAddendum = null,
    canEdit = false,
    canDelete = false,
    tenantCategories = [],
    productCategories = [],
    branches = [],
    canPickBranch = false,
}) {
    const { can } = useCan();
    const [activeTab, setActiveTab] = useState(initialTab);

    const [editOpen, setEditOpen] = useState(false);
    const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [legalPreview, setLegalPreview] = useState(null);
    const [lifecycleModal, setLifecycleModal] = useState(null);

    const [modalSidak, setModalSidak] = useState(null);
    const [sidakCache, setSidakCache] = useState({});
    const [sidakLoading, setSidakLoading] = useState(false);

    const [modalPermit, setModalPermit] = useState(null);
    const [permitCache, setPermitCache] = useState({});
    const [permitLoading, setPermitLoading] = useState(false);

    const [sidakSearch, setSidakSearch] = useState('');
    const [sidakFilter, setSidakFilter] = useState('all');
    const [sidakPage, setSidakPage] = useState(1);

    const [permitSearch, setPermitSearch] = useState('');
    const [permitFilter, setPermitFilter] = useState('all');
    const [permitPage, setPermitPage] = useState(1);

    const [qrModalOpen, setQrModalOpen] = useState(false);
    const [copiedKey, setCopiedKey] = useState(null);

    const handleDeleteTenant = () => {
        setDeleting(true);
        router.delete(`/tenants/${tenant.id}`, {
            onFinish: () => {
                setDeleting(false);
                setConfirmDeleteOpen(false);
            },
        });
    };

    const selectTab = (key) => {
        setActiveTab(key);
        const url = new URL(window.location.href);
        url.searchParams.set('tab', key);
        window.history.replaceState({}, '', url);
    };

    const copyText = (text, key) => {
        if (!text) return;
        navigator.clipboard?.writeText(text);
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 2000);
    };

    const openSidakModal = (i) => {
        setModalSidak(i);
        if (!sidakCache[i.id]) {
            setSidakLoading(true);
            fetch(`/tenant-profiles/${tenant.id}/inspections/${i.id}`, {
                headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            })
                .then((r) => r.json())
                .then((d) => setSidakCache((prev) => ({ ...prev, [i.id]: d })))
                .catch(() => setSidakCache((prev) => ({ ...prev, [i.id]: null })))
                .finally(() => setSidakLoading(false));
        }
    };

    const openPermitModal = (p) => {
        setModalPermit(p);
        if (!permitCache[p.id]) {
            setPermitLoading(true);
            fetch(`/tenant-profiles/${tenant.id}/permits/${p.id}`, {
                headers: { Accept: 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
            })
                .then((r) => r.json())
                .then((d) => setPermitCache((prev) => ({ ...prev, [p.id]: d.permit })))
                .catch(() => setPermitCache((prev) => ({ ...prev, [p.id]: null })))
                .finally(() => setPermitLoading(false));
        }
    };

    const activeTenancy = tenant.active_tenancy ?? tenancies.find((t) => t.status === 'active');
    const unitCode = activeTenancy?.unit?.unit_code ?? '—';
    const unitMeta = [
        activeTenancy?.unit?.floor ? `Lt. ${activeTenancy.unit.floor}` : null,
        activeTenancy?.unit?.block ? `Blok ${activeTenancy.unit.block}` : null,
        activeTenancy?.unit?.size ? `${activeTenancy.unit.size} m²` : null,
    ].filter(Boolean).join(' · ');

    const completedSidak = inspections.filter((i) => i.status === 'completed').length;
    const flaggedSidak = inspections.filter((i) => i.is_flagged).length;
    const pendingPermits = permits.filter((p) => p.status === 'pending').length;
    const openCapaCount = findings.filter((f) => f.status !== 'verified').length;
    const totalContacts = Object.values(contactsByType).reduce((acc, list) => acc + list.length, 0);

    const primaryContact = useMemo(() => {
        for (const list of Object.values(contactsByType)) {
            const found = list.find((c) => c.phone) || list[0];
            if (found) return found;
        }
        return null;
    }, [contactsByType]);

    const quickPhone = primaryContact?.phone || tenant.pic_phone || null;
    const quickWa = formatWaLink(quickPhone);

    const hasLooOrigin = Boolean(tenant.is_loo_backed || tenant.has_loo);
    const operatingHours = tenant.operating_hours_start && tenant.operating_hours_end
        ? formatTimeRange(tenant.operating_hours_start, tenant.operating_hours_end)
        : (tenant.operating_hours_start || tenant.operating_hours_end || null);

    const legacyArchiveFields = !hasLooOrigin
        ? [
            tenant.npwp_number ? { key: 'npwp_number', label: 'NPWP (Arsip Legacy)', value: tenant.npwp_number, icon: 'document', mono: true, copyable: true } : null,
            tenant.siup_number ? { key: 'siup_number', label: 'SIUP (Arsip Legacy)', value: tenant.siup_number, icon: 'document', mono: true, copyable: true } : null,
            tenant.nib ? { key: 'nib', label: 'NIB (Arsip Legacy)', value: tenant.nib, icon: 'document', mono: true, copyable: true } : null,
            tenant.tdp_number ? { key: 'tdp_number', label: 'TDP (Arsip Legacy)', value: tenant.tdp_number, icon: 'document', mono: true, copyable: true } : null,
        ].filter(Boolean)
        : [];

    const profileFields = [
        { key: 'legal_entity_name', label: 'Nama Badan Hukum', value: tenant.legal_entity_name, icon: 'building', copyable: true },
        ...(tenant.entity_type ? [{ key: 'entity_type', label: 'Jenis Badan Hukum', value: tenant.entity_type, icon: 'building' }] : []),
        ...(tenant.trade_name ? [{ key: 'trade_name', label: 'Nama Dagang / Merk', value: tenant.trade_name, icon: 'building', copyable: true }] : []),
        ...(tenant.business_category ? [{ key: 'business_category', label: 'Kategori Bisnis', value: tenant.business_category, icon: 'document' }] : []),
        ...(operatingHours ? [{ key: 'operating_hours', label: 'Jam Operasional', value: operatingHours, icon: 'clock', mono: true }] : []),
        ...(tenant.opening_target_date ? [{ key: 'opening_target_date', label: 'Target Opening', value: formatDateID(tenant.opening_target_date), icon: 'calendar' }] : []),
        { key: 'company_phone', label: 'Telepon Perusahaan', value: tenant.company_phone, icon: 'phone', isTel: true, copyable: true },
        { key: 'company_email', label: 'Email Perusahaan', value: tenant.company_email, icon: 'mail', isMail: true, copyable: true },
        { key: 'branch_value', label: 'Cabang', value: tenant.branch?.name, icon: 'building' },
        { key: 'company_address', label: 'Alamat Korespondensi', value: tenant.company_address, icon: 'mapPin', copyable: true, fullWidth: true },
        ...(tenant.description ? [{ key: 'description', label: 'Catatan Operasional', value: tenant.description, icon: 'document', fullWidth: true }] : []),
        ...legacyArchiveFields,
    ];
    const uploadedLegalCount = legalDocs.filter((d) => d.has_file).length;

    const filteredInspections = useMemo(() => {
        return inspections.filter((i) => {
            if (sidakFilter === 'flagged' && !i.is_flagged) return false;
            if (sidakFilter === 'completed' && i.status !== 'completed') return false;
            if (sidakSearch.trim()) {
                const q = sidakSearch.toLowerCase();
                const matchName = i.template_name?.toLowerCase().includes(q);
                const matchOfficer = i.session_officer?.toLowerCase().includes(q);
                const matchStatus = i.status?.toLowerCase().includes(q);
                if (!matchName && !matchOfficer && !matchStatus) return false;
            }
            return true;
        });
    }, [inspections, sidakFilter, sidakSearch]);

    const sidakTotalPages = Math.max(1, Math.ceil(filteredInspections.length / PAGE_SIZE));
    const paginatedInspections = useMemo(() => {
        const start = (sidakPage - 1) * PAGE_SIZE;
        return filteredInspections.slice(start, start + PAGE_SIZE);
    }, [filteredInspections, sidakPage]);

    const filteredPermits = useMemo(() => {
        return permits.filter((p) => {
            if (permitFilter === 'pending' && p.status !== 'pending') return false;
            if (permitFilter === 'completed' && p.status !== 'completed') return false;
            if (permitFilter === 'rejected' && p.status !== 'rejected') return false;
            if (permitSearch.trim()) {
                const q = permitSearch.toLowerCase();
                const matchNo = p.permit_number?.toLowerCase().includes(q);
                const matchJob = p.job_type?.toLowerCase().includes(q);
                const matchPic = p.pic_name?.toLowerCase().includes(q);
                const matchVendor = p.contractor_company?.toLowerCase().includes(q);
                if (!matchNo && !matchJob && !matchPic && !matchVendor) return false;
            }
            return true;
        });
    }, [permits, permitFilter, permitSearch]);

    const permitTotalPages = Math.max(1, Math.ceil(filteredPermits.length / PAGE_SIZE));
    const paginatedPermits = useMemo(() => {
        const start = (permitPage - 1) * PAGE_SIZE;
        return filteredPermits.slice(start, start + PAGE_SIZE);
    }, [filteredPermits, permitPage]);

    const leaseDays = activeTenancy?.days_remaining;
    const leaseExpiringSoon = leaseDays !== null && leaseDays !== undefined && leaseDays <= 90;
    const hasOperationalAlert = openCapaCount > 0 || pendingPermits > 0 || leaseExpiringSoon;

    const latestInspection = inspections[0] ?? null;
    const latestPermit = permits[0] ?? null;

    const printQr = () => {
        if (!unitQr) return;
        const printWindow = window.open('', '_blank');
        if (!printWindow) return;
        printWindow.document.write(`
            <html>
                <head>
                    <title>QR Code Unit ${unitCode} - ${tenant.name}</title>
                    <style>
                        body { font-family: "Inter", system-ui, -apple-system, sans-serif; display: flex; flex-direction: column; align-items: center; justify-content: center; height: 92vh; margin: 0; color: #1B365D; }
                        .card { border: 2px solid #1B365D; border-radius: 12px; padding: 36px 44px; text-align: center; max-width: 360px; }
                        h2 { margin: 0 0 6px; font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
                        p.unit { margin: 0 0 16px; font-family: ui-monospace, monospace; font-size: 16px; font-weight: 700; color: #475569; }
                        img { width: 220px; height: 220px; display: block; margin: 0 auto; }
                        p.sub { margin: 18px 0 0; font-size: 11px; color: #64748B; font-weight: 500; }
                    </style>
                </head>
                <body>
                    <div class="card">
                        <h2>${tenant.name}</h2>
                        <p class="unit">UNIT ${unitCode}</p>
                        <img src="${unitQr}" alt="QR Unit" />
                        <p class="sub">QR Code Verifikasi Resmi Operasional &amp; Sidak Unit</p>
                    </div>
                    <script>
                        window.onload = function() { window.print(); window.close(); };
                    </script>
                </body>
            </html>
        `);
        printWindow.document.close();
    };

    const leaseToneClass = (days) => {
        if (days === null || days === undefined) return 'text-slate-600';
        if (days < 0) return 'text-[#D64545] font-semibold';
        if (days <= 90) return 'text-amber-700 font-semibold';
        return 'text-slate-600';
    };

    const tabs = [
        { key: 'profile', label: 'Ringkasan & Profil' },
        { key: 'inspections', label: 'Riwayat Sidak', count: inspections.length },
        { key: 'capa', label: 'Temuan CAPA', count: findings.length, alertDot: openCapaCount > 0 ? 'bg-[#FF6B6B]' : null },
        { key: 'permits', label: 'Surat Izin Kerja', count: permits.length, alertDot: pendingPermits > 0 ? 'bg-amber-500' : null },
    ];

    const renderIcon = (name, className = 'w-4 h-4 text-slate-400 shrink-0') => {
        switch (name) {
            case 'building': return <IconBuilding className={className} />;
            case 'phone': return <IconPhone className={className} />;
            case 'mail': return <IconMail className={className} />;
            case 'document': return <IconDocument className={className} />;
            case 'mapPin': return <IconMapPin className={className} />;
            case 'clock': return <IconClock className={className} />;
            case 'calendar': return <IconCalendarEvent className={className} />;
            default: return <IconDocument className={className} />;
        }
    };

    return (
        <>
            <Head title={`${tenant.name} — Profil Tenant`} />

            <div className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-4 py-5 sm:px-6 sm:py-6 lg:px-8">
                {/* 1. CLEAN ENTERPRISE COMMAND HEADER */}
                <header>
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                        <div className="flex min-w-0 items-center gap-4">
                            {tenant.logo_url ? (
                                <img
                                    src={tenant.logo_url}
                                    alt={`Logo ${tenant.name}`}
                                    className="h-14 w-14 shrink-0 rounded-lg border border-slate-200 bg-white object-contain p-1.5 shadow-2xs"
                                />
                            ) : (
                                <span
                                    className="flex h-14 w-14 shrink-0 items-center justify-center rounded-lg bg-[#1B365D] text-lg font-bold tracking-wider text-white shadow-2xs"
                                    aria-hidden="true"
                                >
                                    {initials(tenant.name)}
                                </span>
                            )}

                            <div className="min-w-0">
                                <div className="flex flex-wrap items-center gap-2.5">
                                    <h1 className="truncate text-xl font-semibold tracking-tight text-slate-900 sm:text-2xl">
                                        {tenant.name}
                                    </h1>
                                    <Badge color={tenant.is_active ? 'green' : 'gray'} size="sm">
                                        {tenant.is_active ? 'Aktif' : 'Nonaktif'}
                                    </Badge>
                                    <span className="inline-flex items-center rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                        {hasLooOrigin ? 'Dari LOO' : 'Legacy'}
                                    </span>
                                    {looSource && (
                                        <Link
                                            href={looSource.url}
                                            className="inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold text-[#1B365D] hover:border-[#A1A1AA] hover:underline transition-colors"
                                        >
                                            <IconHandshake className="h-3 w-3 shrink-0" aria-hidden="true" />
                                            <span>{looSource.loo_number}</span>
                                        </Link>
                                    )}
                                    {looSources.length > 1 && (
                                        <span className="rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-500 tabular-nums">
                                            +{looSources.length - 1} LOO lain
                                        </span>
                                    )}
                                </div>

                                <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                                    {[
                                        tenant.branch?.name,
                                        tenant.tenant_category?.name,
                                        tenant.product_category?.name,
                                        tenant.legal_entity_name,
                                    ].filter(Boolean).map((item, idx) => (
                                        <span key={idx} className="inline-flex items-center gap-2">
                                            {idx > 0 && <span className="text-slate-300" aria-hidden="true">·</span>}
                                            <span className={idx === 0 ? 'font-medium text-slate-700' : ''}>{item}</span>
                                        </span>
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* Action Cluster */}
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {quickWa && (
                                <a
                                    href={quickWa}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800 transition-colors hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                    title="Hubungi via WhatsApp"
                                >
                                    <IconWhatsApp className="h-3.5 w-3.5" />
                                    <span>WhatsApp</span>
                                </a>
                            )}

                            {quickPhone && (
                                <a
                                    href={`tel:${quickPhone}`}
                                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                    title={`Telepon ${quickPhone}`}
                                >
                                    <IconPhone className="h-3.5 w-3.5 text-slate-500" />
                                    <span className="font-mono">{quickPhone}</span>
                                </a>
                            )}

                            {unitQr && (
                                <button
                                    type="button"
                                    onClick={() => setQrModalOpen(true)}
                                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 text-xs font-semibold text-slate-700 shadow-2xs transition-colors hover:border-slate-400 hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                >
                                    <IconQr className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                                    <span>QR Unit</span>
                                </button>
                            )}

                            {canEdit && (
                                <button
                                    type="button"
                                    onClick={() => setEditOpen(true)}
                                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#1B365D] px-3.5 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#142A4A] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1B365D]"
                                >
                                    <IconEdit className="h-3.5 w-3.5" aria-hidden="true" />
                                    <span>Edit Profil</span>
                                </button>
                            )}
                        </div>
                    </div>
                </header>

                {/* 2. EXECUTIVE KPI & HEALTH STRIP (SINGLE ARCHITECTURAL LEDGER) */}
                <section
                    aria-label="Ringkasan kesehatan tenant"
                    className="grid grid-cols-2 lg:grid-cols-4 gap-px surface-strip rounded-lg overflow-hidden"
                >
                    <div className="bg-white p-4 sm:p-5 flex flex-col justify-between">
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-500">
                                Unit &amp; Masa Sewa
                            </span>
                            <IconBuilding className="h-4 w-4 text-slate-400" aria-hidden="true" />
                        </div>
                        <div className="mt-2">
                            <p className="font-mono text-xl font-semibold tabular-nums text-slate-900">
                                {unitCode}
                            </p>
                            <p className={`mt-1 text-xs ${leaseToneClass(leaseDays)}`}>
                                {unitMeta ? `${unitMeta} · ` : ''}
                                {activeTenancy ? daysLabel(leaseDays) : 'Belum ada kontrak aktif'}
                            </p>
                        </div>
                    </div>

                    <button
                        type="button"
                        onClick={() => selectTab('inspections')}
                        className={`relative p-4 sm:p-5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1B365D] flex flex-col justify-between ${
                            activeTab === 'inspections' ? 'bg-[#FAFAFA]' : 'bg-white row-interactive'
                        }`}
                    >
                        {activeTab === 'inspections' && (
                            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1B365D]" />
                        )}
                        <div className="flex items-center justify-between gap-2">
                            <span className={`text-xs font-medium ${activeTab === 'inspections' ? 'text-[#1B365D] font-semibold' : 'text-slate-500'}`}>
                                Sidak Berkala
                            </span>
                            <IconClipboard className="h-4 w-4 text-slate-400" aria-hidden="true" />
                        </div>
                        <div className="mt-2">
                            <p className="font-mono text-2xl font-semibold tabular-nums text-slate-900 leading-none">
                                {completedSidak}
                                <span className="text-sm font-normal text-slate-400">/{inspections.length}</span>
                            </p>
                            <p className={`mt-1.5 text-xs ${flaggedSidak > 0 ? 'font-semibold text-[#D64545]' : 'text-slate-500'}`}>
                                {flaggedSidak > 0 ? `${flaggedSidak} sesi perlu perhatian` : 'Sesi selesai tercatat'}
                            </p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => selectTab('capa')}
                        className={`relative p-4 sm:p-5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1B365D] flex flex-col justify-between ${
                            activeTab === 'capa' ? 'bg-[#FAFAFA]' : 'bg-white row-interactive'
                        }`}
                    >
                        {activeTab === 'capa' && (
                            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1B365D]" />
                        )}
                        <div className="flex items-center justify-between gap-2">
                            <span className="flex items-center gap-1.5 text-xs font-medium text-slate-500">
                                {openCapaCount > 0 && <span className="h-1.5 w-1.5 rounded-full bg-[#D64545]" aria-hidden="true" />}
                                <span>Temuan CAPA</span>
                            </span>
                            <IconAlert className={`h-4 w-4 ${openCapaCount > 0 ? 'text-[#D64545]' : 'text-slate-400'}`} aria-hidden="true" />
                        </div>
                        <div className="mt-2">
                            <p className={`font-mono text-2xl font-semibold tabular-nums leading-none ${openCapaCount > 0 ? 'text-[#D64545]' : 'text-slate-900'}`}>
                                {openCapaCount}
                                <span className="ml-1.5 font-sans text-xs font-normal text-slate-500">terbuka</span>
                            </p>
                            <p className="mt-1.5 text-xs text-slate-500">
                                dari {findings.length} total temuan sidak
                            </p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => selectTab('permits')}
                        className={`relative p-4 sm:p-5 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1B365D] flex flex-col justify-between ${
                            activeTab === 'permits' ? 'bg-[#FAFAFA]' : 'bg-white row-interactive'
                        }`}
                    >
                        {activeTab === 'permits' && (
                            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1B365D]" />
                        )}
                        <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-medium text-slate-500">
                                Surat Izin Kerja
                            </span>
                            <IconCalendarEvent className={`h-4 w-4 ${pendingPermits > 0 ? 'text-amber-600' : 'text-slate-400'}`} aria-hidden="true" />
                        </div>
                        <div className="mt-2">
                            <p className={`font-mono text-2xl font-semibold tabular-nums leading-none ${pendingPermits > 0 ? 'text-amber-700' : 'text-slate-900'}`}>
                                {pendingPermits}
                                <span className="ml-1.5 font-sans text-xs font-normal text-slate-500">antre</span>
                            </p>
                            <p className="mt-1.5 text-xs text-slate-500">
                                dari {permits.length} total pengajuan izin
                            </p>
                        </div>
                    </button>
                </section>

                {/* 3. ENTERPRISE UNDERLINE TAB NAVIGATION */}
                <nav
                    role="tablist"
                    aria-label="Bagian profil tenant"
                    className="flex items-center gap-6 overflow-x-auto border-b border-slate-200"
                >
                    {tabs.map((tab) => {
                        const selected = activeTab === tab.key;
                        return (
                            <button
                                key={tab.key}
                                type="button"
                                role="tab"
                                id={`tab-${tab.key}`}
                                aria-selected={selected}
                                aria-controls={`panel-${tab.key}`}
                                onClick={() => selectTab(tab.key)}
                                className={`relative inline-flex shrink-0 items-center gap-2 py-3 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                    selected ? 'text-[#1B365D]' : 'text-slate-500 hover:text-slate-800'
                                }`}
                            >
                                <span>{tab.label}</span>
                                {tab.count !== undefined && (
                                    <span
                                        className={`rounded-full px-1.5 py-0.5 font-mono text-[10px] tabular-nums ${
                                            selected ? 'bg-[#1B365D]/10 text-[#1B365D]' : 'border border-[#E4E4E7] bg-white text-slate-600'
                                        }`}
                                    >
                                        {tab.count}
                                    </span>
                                )}
                                {tab.alertDot && <span className={`h-1.5 w-1.5 rounded-full ${tab.alertDot}`} aria-hidden="true" />}
                                {selected && <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1B365D]" />}
                            </button>
                        );
                    })}
                </nav>

                {/* 4. TAB PANELS */}
                {activeTab === 'profile' && (
                    <div role="tabpanel" id="panel-profile" aria-labelledby="tab-profile" className="space-y-5">
                        {/* Contextual Action Alert */}
                        {hasOperationalAlert && (
                            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs text-slate-800">
                                <div className="flex flex-wrap items-center gap-2">
                                    <IconAlert className="h-4 w-4 shrink-0 text-[#D64545]" aria-hidden="true" />
                                    <span className="font-semibold">Perhatian Operasional:</span>
                                    <span className="text-slate-700">
                                        {[
                                            openCapaCount > 0 ? `${openCapaCount} temuan CAPA terbuka` : null,
                                            pendingPermits > 0 ? `${pendingPermits} izin kerja menunggu persetujuan` : null,
                                            leaseExpiringSoon ? `masa kontrak ${daysLabel(leaseDays).toLowerCase()}` : null,
                                        ].filter(Boolean).join(' · ')}
                                    </span>
                                </div>
                                <div className="flex flex-wrap items-center gap-3">
                                    {openCapaCount > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => selectTab('capa')}
                                            className="font-semibold text-[#D64545] hover:underline focus-visible:outline-2 focus-visible:outline-[#1B365D] rounded"
                                        >
                                            Tinjau CAPA →
                                        </button>
                                    )}
                                    {pendingPermits > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => selectTab('permits')}
                                            className="font-semibold text-amber-800 hover:underline focus-visible:outline-2 focus-visible:outline-[#1B365D] rounded"
                                        >
                                            Tinjau Izin →
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}

                        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
                            {/* Left (General / Commercial & Legalitas): 8 col */}
                            <div className="min-w-0 space-y-5 lg:col-span-8">
                                {/* Section: Kontrak & Unit Sewa */}
                                <section className="overflow-hidden rounded-lg surface-card">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200/80 bg-white px-5 py-4">
                                        <div>
                                            <h2 className="text-sm font-bold text-slate-900 sm:text-base">Kontrak &amp; Unit Sewa</h2>
                                            <p className="mt-0.5 text-xs text-slate-500">
                                                Unit ditempati, masa berlaku sewa, serta ketentuan perjanjian.
                                            </p>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            {!canViewCommercial && tenancies.length > 0 && (
                                                <span className="inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                                    <IconLock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                                                    <span>Nominal terbatas sesuai role</span>
                                                </span>
                                            )}
                                            <span className="rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-slate-600">
                                                {tenancies.length} kontrak
                                            </span>
                                        </div>
                                    </div>

                                    <div className="divide-y divide-slate-100 p-5">
                                        {tenancies.length === 0 ? (
                                            <EmptyState
                                                variant="empty"
                                                size="sm"
                                                title="Belum Ada Kontrak"
                                                description="Tenant ini belum memiliki perjanjian sewa unit."
                                            />
                                        ) : (
                                            <div className="space-y-3">
                                                {tenancies.map((c) => (
                                                    <ContractCard
                                                        key={c.id}
                                                        contract={c}
                                                        canViewCommercial={canViewCommercial}
                                                        canManageTenancies={canManageTenancies}
                                                        onEditDates={(contract) => setLifecycleModal({ contract, mode: 'dates' })}
                                                        onEndTenancy={(contract) => setLifecycleModal({ contract, mode: 'end' })}
                                                    />
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </section>

                                {/* Section: Perjanjian Sewa Menyewa (PSM) — sesuai izin psm.view */}
                                {canViewPsm && (psmContracts.length > 0 || looSource) && (
                                    <section className="overflow-hidden rounded-lg surface-card">
                                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECECEF] bg-white px-5 py-4">
                                            <div>
                                                <h2 className="text-sm font-bold text-slate-900 sm:text-base">Perjanjian Sewa Menyewa (PSM)</h2>
                                                <p className="mt-0.5 text-xs text-slate-500">Kontrak induk &amp; riwayat adendum terkait tenant ini.</p>
                                            </div>
                                            <span className="rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-slate-600">
                                                {psmContracts.length} PSM
                                            </span>
                                        </div>

                                        {psmContracts.length === 0 ? (
                                            <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 text-xs text-slate-600">
                                                <span>Belum ada PSM yang dibuat dari LOO asal ({looSource?.loo_number}).</span>
                                                {looSource && (
                                                    <Link href={`${looSource.url}?tab=legalitas`} className="font-semibold text-[#1B365D] hover:underline">
                                                        Buka Tab Legal LOO →
                                                    </Link>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="divide-y divide-[#ECECEF]">
                                                {psmContracts.map((p) => (
                                                    <div key={p.id} className="px-5 py-3.5 space-y-2.5">
                                                        <div className="flex flex-wrap items-center justify-between gap-3">
                                                            <div className="min-w-0 space-y-0.5">
                                                                <div className="flex flex-wrap items-center gap-2">
                                                                    <IconFolderDoc className="h-4 w-4 text-slate-400 shrink-0" aria-hidden="true" />
                                                                    <span className="font-mono text-sm font-semibold text-slate-900">{p.psm_number}</span>
                                                                    <Badge color={psmStatusColor[p.status] ?? 'gray'} size="sm" dot>
                                                                        {psmStatusLabel[p.status] ?? p.status}
                                                                    </Badge>
                                                                    {p.addendums_count > 0 && (
                                                                        <span className="rounded border border-[#E4E4E7] bg-white px-1.5 py-0.5 text-[11px] font-medium text-slate-600 tabular-nums">
                                                                            {p.addendums_count} Adendum
                                                                        </span>
                                                                    )}
                                                                </div>
                                                                <p className="text-xs text-slate-500">
                                                                    {p.signed_date ? `TTD ${formatDateID(p.signed_date)}` : 'Belum TTD final'}
                                                                    {p.effective_end_date ? ` · Berlaku ${formatDateRange(p.effective_start_date, p.effective_end_date)}` : ''}
                                                                </p>
                                                            </div>
                                                            <Link
                                                                href={p.url}
                                                                className="inline-flex items-center gap-1 rounded-md border border-[#D4D4D8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#1B365D] hover:border-[#A1A1AA] hover:bg-zinc-50 transition-colors shrink-0"
                                                            >
                                                                <span>Detail PSM</span>
                                                                <IconArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                                            </Link>
                                                        </div>

                                                        {(p.addendums?.length ?? 0) > 0 && (
                                                            <div className="rounded-lg border border-[#ECECEF] bg-white divide-y divide-[#ECECEF]">
                                                                {p.addendums.map((add) => (
                                                                    <div key={add.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-xs">
                                                                        <div className="min-w-0">
                                                                            <div className="flex flex-wrap items-center gap-1.5">
                                                                                <span className="font-semibold text-slate-900">Adendum {add.roman_sequence}</span>
                                                                                <span className="text-slate-600">· {add.title}</span>
                                                                                <Badge color={psmStatusColor[add.status] ?? 'gray'} size="sm">
                                                                                    {add.status_label}
                                                                                </Badge>
                                                                                {add.profile_applied_at && (
                                                                                    <span className="rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                                                                        Profil diperbarui
                                                                                    </span>
                                                                                )}
                                                                            </div>
                                                                            <p className="mt-0.5 text-[11px] text-slate-500">
                                                                                {[add.addendum_number, add.change_type_label, add.signed_date ? `TTD ${formatDateID(add.signed_date)}` : null].filter(Boolean).join(' · ')}
                                                                            </p>
                                                                        </div>
                                                                    </div>
                                                                ))}
                                                            </div>
                                                        )}
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </section>
                                )}

                                {/* Section: Profil Operasional & Identitas Tenant */}
                                <section className="overflow-hidden rounded-lg surface-card">
                                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#ECECEF] bg-white px-5 py-4">
                                        <div>
                                            <h2 className="text-sm font-bold text-slate-900 sm:text-base">Profil Operasional &amp; Identitas</h2>
                                            <p className="mt-0.5 text-xs text-slate-500">Identitas usaha, jam buka, serta kanal korespondensi resmi tenant.</p>
                                        </div>
                                        {canEdit && (
                                            <button
                                                type="button"
                                                onClick={() => setEditOpen(true)}
                                                className="inline-flex items-center gap-1 rounded-md border border-[#D4D4D8] bg-white px-2.5 py-1 text-xs font-semibold text-[#1B365D] hover:border-[#A1A1AA] hover:bg-zinc-50 transition-colors"
                                            >
                                                <IconEdit className="h-3.5 w-3.5" aria-hidden="true" />
                                                <span>Edit Operasional</span>
                                            </button>
                                        )}
                                    </div>

                                    {lastLegalAddendum && (
                                        <div className="border-b border-[#ECECEF] bg-white px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-700">
                                            <span className="leading-relaxed">
                                                Identitas &amp; berkas legalitas terakhir diperbarui melalui{' '}
                                                <strong className="font-semibold text-slate-900">
                                                    Adendum {lastLegalAddendum.roman_sequence}
                                                </strong>
                                                {lastLegalAddendum.addendum_number ? ` (${lastLegalAddendum.addendum_number})` : ''}
                                                {lastLegalAddendum.signed_date ? ` · TTD ${formatDateID(lastLegalAddendum.signed_date)}` : ''}.
                                            </span>
                                            {lastLegalAddendum.psm_url && (
                                                <Link href={lastLegalAddendum.psm_url} className="font-semibold text-[#1B365D] hover:underline shrink-0">
                                                    Lihat PSM →
                                                </Link>
                                            )}
                                        </div>
                                    )}

                                    <dl className="grid grid-cols-1 divide-y divide-slate-100 md:grid-cols-2 md:divide-y-0">
                                        {profileFields.map((field) => {
                                            const value = field.value;
                                            const isCopied = copiedKey === field.key;

                                            return (
                                                <div
                                                    key={field.key}
                                                    className={`flex items-start justify-between gap-3 border-b border-slate-100 px-5 py-3.5 ${
                                                        field.fullWidth ? 'md:col-span-2 md:border-b-0' : 'md:odd:border-r md:odd:border-slate-100'
                                                    }`}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <dt className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                                            {renderIcon(field.icon, 'h-3.5 w-3.5 text-slate-400 shrink-0')}
                                                            <span>{field.label}</span>
                                                        </dt>
                                                        <dd className="mt-1">
                                                            {!value ? (
                                                                <span className="text-xs italic text-slate-400">Belum diisi</span>
                                                            ) : field.isTel ? (
                                                                <a
                                                                    href={`tel:${value}`}
                                                                    className="font-mono text-sm font-medium text-[#1B365D] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                                                >
                                                                    {value}
                                                                </a>
                                                            ) : field.isMail ? (
                                                                <a
                                                                    href={`mailto:${value}`}
                                                                    className="block truncate text-sm font-medium text-[#1B365D] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                                                >
                                                                    {value}
                                                                </a>
                                                            ) : (
                                                                <span className={`block text-sm font-medium text-slate-900 ${field.mono ? 'font-mono' : ''}`}>
                                                                    {value}
                                                                </span>
                                                            )}
                                                        </dd>
                                                    </div>

                                                    {value && field.copyable && (
                                                        <button
                                                            type="button"
                                                            onClick={() => copyText(value, field.key)}
                                                            className={`mt-1 shrink-0 rounded-lg p-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                                                isCopied
                                                                    ? 'bg-emerald-50 text-emerald-600'
                                                                    : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                                                            }`}
                                                            title={isCopied ? 'Tersalin!' : `Salin ${field.label}`}
                                                            aria-label={`Salin ${field.label}`}
                                                        >
                                                            {isCopied ? <IconCheck className="h-3.5 w-3.5" /> : <IconCopy className="h-3.5 w-3.5" />}
                                                        </button>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </dl>

                                    {looSources.length > 1 && (
                                        <div className="border-t border-[#ECECEF] px-5 py-3.5 space-y-2">
                                            <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                                Riwayat LOO Terkait ({looSources.length})
                                            </p>
                                            <div className="flex flex-wrap gap-2">
                                                {looSources.map((src) => (
                                                    <Link
                                                        key={src.id}
                                                        href={src.url}
                                                        className="inline-flex items-center gap-1.5 rounded-md border border-[#E4E4E7] bg-white px-2.5 py-1 font-mono text-xs font-medium text-[#1B365D] hover:border-[#A1A1AA] hover:underline transition-colors"
                                                    >
                                                        <span>{src.loo_number}</span>
                                                        {src.completed_at && (
                                                            <span className="font-sans text-[11px] text-slate-500">
                                                                ({formatDateID(src.completed_at)})
                                                            </span>
                                                        )}
                                                    </Link>
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </section>

                                {/* Section: Legalitas & Berkas Resmi (Read-Only selaras Tab Legal LOO) */}
                                {canViewLegalDocs && legalDocs.length > 0 && (
                                    <section className="overflow-hidden rounded-lg surface-card">
                                        <div className="flex flex-wrap items-start justify-between gap-2 border-b-[1.5px] border-[#D4D4D8] bg-white px-5 py-4">
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <h2 className="text-sm font-bold text-slate-900 sm:text-base">
                                                        Legalitas &amp; Berkas Resmi
                                                    </h2>
                                                    <span className="inline-flex items-center gap-1 rounded border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600">
                                                        <IconLock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                                                        <span>Read-Only · Dari LOO / Adendum</span>
                                                    </span>
                                                </div>
                                                <p className="mt-0.5 text-xs text-slate-500">
                                                    Berkas legalitas berasal dari LOO dan hanya dapat diperbarui melalui Adendum PSM yang ditandatangani.
                                                    {isRestrictedLegalView ? ' Menampilkan NPWP & NIB sesuai akses divisi.' : ''}
                                                </p>
                                            </div>
                                            <Badge color={uploadedLegalCount === legalDocs.length ? 'green' : uploadedLegalCount > 0 ? 'blue' : 'gray'} size="sm">
                                                <span className="font-mono tabular-nums">{uploadedLegalCount}/{legalDocs.length}</span> terunggah
                                            </Badge>
                                        </div>

                                        {!hasLooOrigin && uploadedLegalCount === 0 && (
                                            <div className="border-b border-[#ECECEF] bg-white px-5 py-3 text-xs text-slate-600">
                                                Tenant ini masih berstatus <strong className="font-semibold text-slate-800">Legacy</strong> (belum memiliki LOO selesai). Berkas legalitas &amp; tombol Preview akan tampil otomatis setelah LOO diselesaikan atau diperbarui lewat Adendum PSM.
                                            </div>
                                        )}

                                        {!isRestrictedLegalView && (tenant.akta_pendirian_date || tenant.akta_date || tenant.akta_perubahan_date || tenant.sk_akta_perubahan_date || tenant.legal_notes) && (
                                            <div className="border-b border-[#ECECEF] bg-white px-5 py-3.5 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                                                {tenant.akta_pendirian_date && (
                                                    <div>
                                                        <span className="text-slate-500">Tgl Akta Pendirian:</span>{' '}
                                                        <span className="font-medium text-slate-900">{formatDateID(tenant.akta_pendirian_date)}</span>
                                                    </div>
                                                )}
                                                {tenant.akta_date && (
                                                    <div>
                                                        <span className="text-slate-500">Tgl SK Pendirian:</span>{' '}
                                                        <span className="font-medium text-slate-900">{formatDateID(tenant.akta_date)}</span>
                                                    </div>
                                                )}
                                                {tenant.akta_perubahan_date && (
                                                    <div>
                                                        <span className="text-slate-500">Tgl Akta Perubahan Terakhir:</span>{' '}
                                                        <span className="font-medium text-slate-900">{formatDateID(tenant.akta_perubahan_date)}</span>
                                                    </div>
                                                )}
                                                {tenant.sk_akta_perubahan_date && (
                                                    <div>
                                                        <span className="text-slate-500">Tgl SK Akta Perubahan:</span>{' '}
                                                        <span className="font-medium text-slate-900">{formatDateID(tenant.sk_akta_perubahan_date)}</span>
                                                    </div>
                                                )}
                                                {tenant.legal_notes && (
                                                    <div className="sm:col-span-2">
                                                        <span className="text-slate-500">Catatan Legal:</span>{' '}
                                                        <span className="text-slate-800 whitespace-pre-line">{tenant.legal_notes}</span>
                                                    </div>
                                                )}
                                            </div>
                                        )}

                                        <div className="divide-y divide-slate-100 bg-white">
                                            {legalDocs.map((doc) => (
                                                <div key={doc.key} className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-xs">
                                                    <div className="min-w-0 space-y-0.5">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span
                                                                className={`h-2 w-2 rounded-full shrink-0 ${doc.has_file ? 'bg-emerald-500' : 'bg-slate-300'}`}
                                                                aria-hidden="true"
                                                            />
                                                            <span className="font-semibold text-slate-900">{doc.label}</span>
                                                            {doc.date && (
                                                                <span className="inline-flex items-center rounded border border-[#E4E4E7] bg-white px-2 py-0.5 text-[11px] text-slate-600 tabular-nums">
                                                                    Tgl {formatDateID(doc.date)}
                                                                </span>
                                                            )}
                                                            {doc.has_file && doc.source_label && (
                                                                <span className="rounded border border-[#E4E4E7] bg-white px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                                                                    {doc.source_label}
                                                                </span>
                                                            )}
                                                        </div>
                                                        {doc.has_file ? (
                                                            <p className="truncate pl-4 text-[11px] text-slate-500">
                                                                {doc.filename}
                                                            </p>
                                                        ) : (
                                                            <p className="pl-4 text-[11px] italic text-slate-400">
                                                                Belum diunggah
                                                            </p>
                                                        )}
                                                    </div>

                                                    {doc.has_file && (
                                                        <div className="flex items-center gap-1.5 shrink-0 pl-4 sm:pl-0">
                                                            <button
                                                                type="button"
                                                                onClick={() => setLegalPreview({
                                                                    label: `${doc.label} — ${tenant.name}`,
                                                                    subtitle: doc.filename,
                                                                    url: doc.url,
                                                                    downloadUrl: doc.download_url ?? doc.url,
                                                                    type: doc.is_pdf ? 'pdf' : 'image',
                                                                })}
                                                                className="inline-flex items-center gap-1 rounded-md border border-[#D4D4D8] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#A1A1AA] hover:text-[#1B365D] transition-colors"
                                                            >
                                                                <IconFileText className="h-3 w-3" aria-hidden="true" />
                                                                <span>Preview</span>
                                                            </button>
                                                            <a
                                                                href={doc.download_url ?? doc.url}
                                                                download={doc.filename}
                                                                className="inline-flex items-center gap-1 rounded-md border border-[#E4E4E7] bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 hover:border-[#A1A1AA] hover:text-slate-900 transition-colors"
                                                            >
                                                                <IconDownload className="h-3 w-3" aria-hidden="true" />
                                                                <span>Unduh</span>
                                                            </a>
                                                        </div>
                                                    )}
                                                </div>
                                            ))}
                                        </div>
                                    </section>
                                )}
                            </div>

                            {/* Right (Tactical Field Priority): 4 col sticky */}
                            <aside className="space-y-5 lg:sticky lg:top-20 lg:col-span-4">
                                {/* Narahubung Lapangan */}
                                <section className="overflow-hidden rounded-lg surface-card">
                                    <div className="flex items-center justify-between gap-2 border-b border-[#ECECEF] bg-white px-5 py-3.5">
                                        <div>
                                            <h2 className="text-sm font-bold text-slate-900">Narahubung Lapangan</h2>
                                            <p className="mt-0.5 text-xs text-slate-500">Kontak cepat koordinasi operasional &amp; insiden.</p>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <span className="rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums text-slate-600">
                                                {totalContacts > 0 ? totalContacts : (tenant.pic_name ? 1 : 0)}
                                            </span>
                                            {canEdit && (
                                                <button
                                                    type="button"
                                                    onClick={() => setEditOpen(true)}
                                                    className="text-xs font-semibold text-[#1B365D] hover:underline focus-visible:outline-2 focus-visible:outline-[#1B365D] rounded"
                                                >
                                                    Edit
                                                </button>
                                            )}
                                        </div>
                                    </div>

                                    <div className="p-4">
                                        {totalContacts === 0 ? (
                                            tenant.pic_name ? (
                                                <ContactCard
                                                    contact={{
                                                        name: tenant.pic_name,
                                                        position: tenant.pic_position || 'PIC Master Tenant',
                                                        phone: tenant.pic_phone,
                                                        email: tenant.company_email,
                                                    }}
                                                    isPrimary
                                                />
                                            ) : (
                                                <EmptyState
                                                    variant="empty"
                                                    size="sm"
                                                    title="Belum Ada Narahubung"
                                                    description="Belum ada kontak yang didaftarkan untuk tenant ini."
                                                />
                                            )
                                        ) : (
                                            <div className="space-y-4">
                                                {Object.entries(contactsByType).map(([type, list]) => (
                                                    <div key={type}>
                                                        <h3 className="mb-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                                                            {type}
                                                        </h3>
                                                        <div className="space-y-2.5">
                                                            {list.map((contact) => (
                                                                <ContactCard
                                                                    key={contact.id}
                                                                    contact={contact}
                                                                    isPrimary={primaryContact?.id === contact.id}
                                                                />
                                                            ))}
                                                        </div>
                                                    </div>
                                                ))}
                                            </div>
                                        )}

                                        {(tenant.legal_pic_name || tenant.fitout_pic_name) && (
                                            <div className="mt-4 border-t border-[#ECECEF] pt-3.5 space-y-2.5">
                                                <h3 className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-slate-500">
                                                    <IconLock className="h-3 w-3 text-slate-400" aria-hidden="true" />
                                                    <span>{lastLegalAddendum ? 'PIC Legal (Diperbarui Adendum)' : 'PIC Legal · Dari LOO'}</span>
                                                </h3>
                                                {tenant.legal_pic_name && (
                                                    <div className="rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs space-y-0.5">
                                                        <p className="font-semibold text-slate-900">
                                                            {tenant.legal_pic_name}{' '}
                                                            <span className="font-normal text-slate-500">· PIC Legal</span>
                                                        </p>
                                                        {tenant.legal_pic_phone && <p className="font-mono text-slate-600">{tenant.legal_pic_phone}</p>}
                                                        {tenant.legal_pic_email && <p className="truncate text-slate-500">{tenant.legal_pic_email}</p>}
                                                    </div>
                                                )}
                                                {tenant.fitout_pic_name && (
                                                    <div className="rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs space-y-0.5">
                                                        <p className="font-semibold text-slate-900">
                                                            {tenant.fitout_pic_name}{' '}
                                                            <span className="font-normal text-slate-500">· PIC Fit-Out</span>
                                                        </p>
                                                        {tenant.fitout_pic_phone && <p className="font-mono text-slate-600">{tenant.fitout_pic_phone}</p>}
                                                        {tenant.fitout_pic_email && <p className="truncate text-slate-500">{tenant.fitout_pic_email}</p>}
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </section>

                                {/* Aktivitas Operasional Terbaru */}
                                <section className="overflow-hidden rounded-lg surface-card">
                                    <div className="border-b border-slate-200/80 bg-white px-5 py-3.5">
                                        <h2 className="text-sm font-bold text-slate-900">Aktivitas Terbaru</h2>
                                        <p className="mt-0.5 text-xs text-slate-500">Sidak dan pengajuan izin terakhir tenant ini.</p>
                                    </div>

                                    <div className="divide-y divide-slate-100">
                                        <div className="p-4">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                                    Sidak Terakhir
                                                </span>
                                                {latestInspection && (
                                                    <Badge color={sidakColor[latestInspection.status] ?? 'gray'} size="sm">
                                                        {sidakLabel[latestInspection.status] ?? latestInspection.status}
                                                    </Badge>
                                                )}
                                            </div>
                                            {latestInspection ? (
                                                <button
                                                    type="button"
                                                    onClick={() => openSidakModal(latestInspection)}
                                                    className="mt-1.5 block w-full text-left group focus-visible:outline-2 focus-visible:outline-[#1B365D] rounded"
                                                >
                                                    <p className="truncate text-xs font-semibold text-slate-900 group-hover:text-[#1B365D]">
                                                        {latestInspection.template_name}
                                                    </p>
                                                    <p className="mt-0.5 text-[11px] text-slate-500">
                                                        {latestInspection.session_started_at ? formatDateID(latestInspection.session_started_at) : '—'}
                                                        {' · '}
                                                        <span className="font-mono">{latestInspection.answered}/{latestInspection.total}</span>
                                                    </p>
                                                </button>
                                            ) : (
                                                <p className="mt-1.5 text-xs text-slate-400">Belum ada riwayat sidak.</p>
                                            )}
                                        </div>

                                        <div className="p-4">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                                                    Izin Kerja Terakhir
                                                </span>
                                                {latestPermit && (
                                                    <Badge color={permitColor[latestPermit.status] ?? 'gray'} size="sm">
                                                        {permitLabel[latestPermit.status] ?? latestPermit.status}
                                                    </Badge>
                                                )}
                                            </div>
                                            {latestPermit ? (
                                                <button
                                                    type="button"
                                                    onClick={() => openPermitModal(latestPermit)}
                                                    className="mt-1.5 block w-full text-left group focus-visible:outline-2 focus-visible:outline-[#1B365D] rounded"
                                                >
                                                    <p className="truncate font-mono text-xs font-semibold text-slate-900 group-hover:text-[#1B365D]">
                                                        {latestPermit.permit_number}
                                                    </p>
                                                    <p className="mt-0.5 truncate text-[11px] text-slate-500">
                                                        {latestPermit.job_type || 'Pekerjaan Umum'} · {formatDateRange(latestPermit.work_start_date, latestPermit.work_end_date)}
                                                    </p>
                                                </button>
                                            ) : (
                                                <p className="mt-1.5 text-xs text-slate-400">Belum ada pengajuan izin.</p>
                                            )}
                                        </div>
                                    </div>
                                </section>
                            </aside>
                        </div>
                    </div>
                )}

                {/* TAB: SIDAK */}
                {activeTab === 'inspections' && (
                    <div role="tabpanel" id="panel-inspections" aria-labelledby="tab-inspections" className="overflow-hidden rounded-lg surface-card">
                        <div className="space-y-3 border-b border-slate-200/80 bg-white p-4 sm:px-5">
                            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                                <div>
                                    <h2 className="text-base font-bold text-slate-900">Riwayat Inspeksi Sidak</h2>
                                    <p className="mt-0.5 text-xs text-slate-500">Klik baris untuk membuka rincian hasil pemeriksaan.</p>
                                </div>

                                <div
                                    className="inline-flex w-fit shrink-0 items-center rounded-lg segmented-sapphire p-0.5"
                                    role="group"
                                    aria-label="Filter sidak"
                                >
                                    <button
                                        type="button"
                                        onClick={() => { setSidakFilter('all'); setSidakPage(1); }}
                                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                            sidakFilter === 'all' ? 'bg-white text-[#1B365D] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        Semua <span className="ml-1 font-mono text-[10px] text-slate-400">{inspections.length}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { setSidakFilter('flagged'); setSidakPage(1); }}
                                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                            sidakFilter === 'flagged' ? 'bg-white text-[#1B365D] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        {flaggedSidak > 0 && <span className="h-1.5 w-1.5 rounded-full bg-rose-500" aria-hidden="true" />}
                                        <span>Ada Temuan</span>
                                        <span className="font-mono text-[10px] text-slate-400">{flaggedSidak}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { setSidakFilter('completed'); setSidakPage(1); }}
                                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                            sidakFilter === 'completed' ? 'bg-white text-[#1B365D] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        Selesai <span className="ml-1 font-mono text-[10px] text-slate-400">{completedSidak}</span>
                                    </button>
                                </div>
                            </div>

                            <TextInput
                                leadingIcon={<IconSearch className="h-4 w-4" />}
                                clearable
                                onClear={() => { setSidakSearch(''); setSidakPage(1); }}
                                value={sidakSearch}
                                onChange={(e) => { setSidakSearch(e.target.value); setSidakPage(1); }}
                                placeholder="Cari nama template, petugas pemeriksa, atau status inspeksi…"
                                aria-label="Cari inspeksi sidak"
                            />
                        </div>

                        {filteredInspections.length === 0 ? (
                            <div className="p-8">
                                <EmptyState
                                    variant={sidakSearch || sidakFilter !== 'all' ? 'search' : 'empty'}
                                    size="sm"
                                    title="Tidak Ada Data Inspeksi"
                                    description={
                                        sidakSearch || sidakFilter !== 'all'
                                            ? 'Tidak ditemukan data inspeksi sidak dengan kriteria pencarian ini.'
                                            : 'Belum pernah dilakukan inspeksi sidak berkala pada unit tenant ini.'
                                    }
                                />
                            </div>
                        ) : (
                            <>
                                <div className="overflow-x-auto">
                                    <table className="w-full border-collapse text-left text-sm">
                                        <thead>
                                            <tr className="border-b-[1.5px] border-[#D4D4D8] bg-white">
                                                <th className="px-4 py-2.5 text-[11.5px] font-semibold tracking-[0.01em] text-slate-600">Tanggal</th>
                                                <th className="px-3.5 py-2.5 text-[11.5px] font-semibold tracking-[0.01em] text-slate-600">Template</th>
                                                <th className="px-3.5 py-2.5 text-[11.5px] font-semibold tracking-[0.01em] text-slate-600">Petugas</th>
                                                <th className="px-3.5 py-2.5 text-[11.5px] font-semibold tracking-[0.01em] text-slate-600">Hasil Checklist</th>
                                                <th className="px-3.5 py-2.5 text-[11.5px] font-semibold tracking-[0.01em] text-slate-600">Status</th>
                                                <th className="w-20 px-4 py-2.5 text-right"><span className="sr-only">Aksi</span></th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#EDF2F7] bg-white">
                                            {paginatedInspections.map((i) => (
                                                <tr
                                                    key={i.id}
                                                    onClick={() => openSidakModal(i)}
                                                    className={`row-interactive group ${i.is_flagged ? 'border-l-2 border-l-rose-400' : ''}`}
                                                    title="Klik baris untuk membuka rincian hasil sidak"
                                                >
                                                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-xs text-slate-600">
                                                        {i.session_started_at ? formatDateID(i.session_started_at) : '—'}
                                                    </td>
                                                    <td className="px-3.5 py-2.5">
                                                        <div className="flex items-center gap-2">
                                                            <span className="text-[13px] font-semibold text-slate-900 transition-colors group-hover:text-[#1B365D]">
                                                                {i.template_name}
                                                            </span>
                                                            {i.is_flagged && (
                                                                <span className="inline-flex items-center rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 text-[10px] font-bold text-rose-700">
                                                                    Temuan
                                                                </span>
                                                            )}
                                                            {((i.warning_letters && i.warning_letters.length > 0)
                                                                ? i.warning_letters
                                                                : (i.warning_letter ? [i.warning_letter] : [])
                                                            ).map((wl) => (
                                                                <a
                                                                    key={wl.id || wl.warning_level}
                                                                    href={`${wl.pdf_url}?preview=1`}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    onClick={(e) => e.stopPropagation()}
                                                                    title={`Buka PDF Surat Teguran Ke-${wl.warning_level_roman} No. ${wl.letter_number}`}
                                                                    className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[10px] font-bold ${
                                                                        Number(wl.warning_level) >= 2
                                                                            ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                                                                            : 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                                                    }`}
                                                                >
                                                                    Teguran Ke-{wl.warning_level_roman}
                                                                </a>
                                                            ))}
                                                        </div>
                                                    </td>
                                                    <td className="whitespace-nowrap px-3.5 py-2.5 text-[13px] text-slate-700">
                                                        {i.session_officer || '—'}
                                                    </td>
                                                    <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-xs text-slate-600">
                                                        <strong className="font-semibold text-slate-900">{i.answered}</strong>/{i.total} Terjawab
                                                    </td>
                                                    <td className="whitespace-nowrap px-3.5 py-2.5">
                                                        <Badge
                                                            color={i.session_status === 'in_progress' ? 'yellow' : sidakColor[i.status] ?? 'gray'}
                                                            size="sm"
                                                        >
                                                            {i.session_status === 'in_progress' ? 'Berlangsung' : sidakLabel[i.status] ?? i.status}
                                                        </Badge>
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                                                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 group-hover:text-[#1B365D]">
                                                            <span>Rincian</span>
                                                            <IconArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {filteredInspections.length > PAGE_SIZE && (
                                    <NumberedPagination
                                        page={sidakPage}
                                        totalPages={sidakTotalPages}
                                        totalItems={filteredInspections.length}
                                        pageSize={PAGE_SIZE}
                                        onPageChange={setSidakPage}
                                        itemName="inspeksi"
                                    />
                                )}
                            </>
                        )}
                    </div>
                )}

                {/* TAB: CAPA */}
                {activeTab === 'capa' && (
                    <div role="tabpanel" id="panel-capa" aria-labelledby="tab-capa" className="overflow-hidden rounded-lg surface-card">
                        <div className="flex flex-col justify-between gap-2 border-b border-slate-200/80 bg-white p-4 sm:flex-row sm:items-center sm:px-5">
                            <div>
                                <h2 className="text-base font-bold text-slate-900">Temuan &amp; Tindak Lanjut (CAPA)</h2>
                                <p className="mt-0.5 text-xs text-slate-500">
                                    {openCapaCount} temuan masih terbuka dari {findings.length} total temuan sidak
                                </p>
                            </div>
                            <Link href="/inspection-sessions?tab=capa" className="text-xs font-semibold text-[#1B365D] hover:underline">
                                Buka Hub CAPA →
                            </Link>
                        </div>
                        <CapaFindingsPanel
                            findings={findings}
                            canManage={can('sidak.manage')}
                            canAnswer={can('sidak.answer')}
                            emptyTitle="Belum Ada Temuan CAPA"
                            emptyDescription="Tenant ini belum memiliki temuan negatif yang perlu ditindaklanjuti."
                        />
                    </div>
                )}

                {/* TAB: PERMITS */}
                {activeTab === 'permits' && (
                    <div role="tabpanel" id="panel-permits" aria-labelledby="tab-permits" className="overflow-hidden rounded-lg surface-card">
                        <div className="space-y-3 border-b border-slate-200/80 bg-white p-4 sm:px-5">
                            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                                <div>
                                    <h2 className="text-base font-bold text-slate-900">Surat Izin Kerja</h2>
                                    <p className="mt-0.5 text-xs text-slate-500">Klik baris untuk melihat personel, material, dan jalur persetujuan.</p>
                                </div>

                                <div
                                    className="inline-flex w-fit shrink-0 flex-wrap items-center rounded-lg segmented-sapphire p-0.5"
                                    role="group"
                                    aria-label="Filter surat izin kerja"
                                >
                                    <button
                                        type="button"
                                        onClick={() => { setPermitFilter('all'); setPermitPage(1); }}
                                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                            permitFilter === 'all' ? 'bg-white text-[#1B365D] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        Semua <span className="ml-1 font-mono text-[10px] text-slate-400">{permits.length}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { setPermitFilter('pending'); setPermitPage(1); }}
                                        className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                            permitFilter === 'pending' ? 'bg-white text-[#1B365D] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        {pendingPermits > 0 && <span className="h-1.5 w-1.5 rounded-full bg-amber-500" aria-hidden="true" />}
                                        <span>Antre Approval</span>
                                        <span className="font-mono text-[10px] text-slate-400">{pendingPermits}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { setPermitFilter('completed'); setPermitPage(1); }}
                                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                            permitFilter === 'completed' ? 'bg-white text-[#1B365D] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        Disetujui
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => { setPermitFilter('rejected'); setPermitPage(1); }}
                                        className={`rounded-md px-3 py-1.5 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                            permitFilter === 'rejected' ? 'bg-white text-[#1B365D] shadow-2xs' : 'text-slate-600 hover:text-slate-900'
                                        }`}
                                    >
                                        Ditolak
                                    </button>
                                </div>
                            </div>

                            <TextInput
                                leadingIcon={<IconSearch className="h-4 w-4" />}
                                clearable
                                onClear={() => { setPermitSearch(''); setPermitPage(1); }}
                                value={permitSearch}
                                onChange={(e) => { setPermitSearch(e.target.value); setPermitPage(1); }}
                                placeholder="Cari nomor permit, jenis pekerjaan, PIC lapangan, atau vendor…"
                                aria-label="Cari surat izin kerja"
                            />
                        </div>

                        {filteredPermits.length === 0 ? (
                            <div className="p-8">
                                <EmptyState
                                    variant={permitSearch || permitFilter !== 'all' ? 'search' : 'empty'}
                                    size="sm"
                                    title="Tidak Ada Izin Kerja"
                                    description={
                                        permitSearch || permitFilter !== 'all'
                                            ? 'Tidak ditemukan surat izin kerja dengan filter pencarian ini.'
                                            : 'Belum ada surat izin kerja yang pernah diajukan untuk tenant ini.'
                                    }
                                />
                            </div>
                        ) : (
                            <>
                                <div className="overflow-x-auto">
                                    <table className="w-full border-collapse text-left text-sm">
                                        <thead>
                                            <tr className="border-b-[1.5px] border-[#D4D4D8] bg-white">
                                                <th className="px-4 py-2.5 text-[11.5px] font-semibold tracking-[0.01em] text-slate-600">No. Izin</th>
                                                <th className="px-3.5 py-2.5 text-[11.5px] font-semibold tracking-[0.01em] text-slate-600">Pekerjaan &amp; Vendor</th>
                                                <th className="px-3.5 py-2.5 text-[11.5px] font-semibold tracking-[0.01em] text-slate-600">Jadwal</th>
                                                <th className="px-3.5 py-2.5 text-[11.5px] font-semibold tracking-[0.01em] text-slate-600">Tenaga Kerja</th>
                                                <th className="px-3.5 py-2.5 text-[11.5px] font-semibold tracking-[0.01em] text-slate-600">Status</th>
                                                <th className="w-20 px-4 py-2.5 text-right"><span className="sr-only">Aksi</span></th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#EDF2F7] bg-white">
                                            {paginatedPermits.map((p) => (
                                                <tr
                                                    key={p.id}
                                                    onClick={() => openPermitModal(p)}
                                                    className={`row-interactive group ${p.status === 'pending' ? 'border-l-2 border-l-amber-400' : ''}`}
                                                    title="Klik baris untuk membuka rincian surat izin kerja"
                                                >
                                                    <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[13px] font-semibold text-slate-900 group-hover:text-[#1B365D]">
                                                        {p.permit_number}
                                                    </td>
                                                    <td className="px-3.5 py-2.5">
                                                        <div className="text-[13px] font-semibold text-slate-800">{p.job_type || 'Pekerjaan Umum'}</div>
                                                        <div className="mt-0.5 max-w-sm truncate text-[11px] text-slate-500">
                                                            {p.is_external ? `Vendor: ${p.contractor_company || 'Eksternal'}` : `PIC: ${p.pic_name || 'Internal'}`}
                                                        </div>
                                                    </td>
                                                    <td className="whitespace-nowrap px-3.5 py-2.5 text-xs text-slate-600">
                                                        {formatDateRange(p.work_start_date, p.work_end_date)}
                                                    </td>
                                                    <td className="whitespace-nowrap px-3.5 py-2.5 font-mono text-xs text-slate-700">
                                                        {p.workers_total ?? 0} Pekerja
                                                    </td>
                                                    <td className="whitespace-nowrap px-3.5 py-2.5">
                                                        <Badge color={permitColor[p.status] ?? 'gray'} size="sm">
                                                            {permitLabel[p.status] ?? p.status}
                                                        </Badge>
                                                    </td>
                                                    <td className="whitespace-nowrap px-4 py-2.5 text-right">
                                                        <span className="inline-flex items-center gap-1 text-xs font-medium text-slate-400 group-hover:text-[#1B365D]">
                                                            <span>Rincian</span>
                                                            <IconArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>

                                {filteredPermits.length > PAGE_SIZE && (
                                    <NumberedPagination
                                        page={permitPage}
                                        totalPages={permitTotalPages}
                                        totalItems={filteredPermits.length}
                                        pageSize={PAGE_SIZE}
                                        onPageChange={setPermitPage}
                                        itemName="surat izin"
                                    />
                                )}
                            </>
                        )}
                    </div>
                )}
            </div>

            {/* MODAL 1: Detail Hasil Inspeksi Sidak */}
            {modalSidak && (
                <Modal
                    open={!!modalSidak}
                    onClose={() => setModalSidak(null)}
                    title={`Hasil Sidak — ${modalSidak.template_name}`}
                    icon={<IconClipboard className="h-4 w-4 text-[#1B365D]" />}
                    maxWidth="max-w-3xl"
                >
                    <div className="space-y-4 p-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                            <div>
                                <p className="text-xs text-slate-500">
                                    Waktu Pemeriksaan:{' '}
                                    <span className="font-mono font-bold text-slate-800">
                                        {modalSidak.session_started_at ? formatDateID(modalSidak.session_started_at) : '—'}
                                    </span>
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                    Petugas: <span className="font-semibold text-slate-800">{modalSidak.session_officer || '—'}</span>
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <Badge
                                    color={modalSidak.session_status === 'in_progress' ? 'yellow' : sidakColor[modalSidak.status] ?? 'gray'}
                                    size="sm"
                                >
                                    {modalSidak.session_status === 'in_progress' ? 'Berlangsung' : sidakLabel[modalSidak.status] ?? modalSidak.status}
                                </Badge>
                                {can('sidak.view') && (
                                    <Link
                                        href={`/inspections/${modalSidak.id}`}
                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#1B365D] transition-colors hover:border-[#1B365D] hover:bg-[#1B365D] hover:text-white"
                                    >
                                        <span>Buka Halaman Penuh</span>
                                        <IconArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                    </Link>
                                )}
                            </div>
                        </div>

                        {sidakLoading && !sidakCache[modalSidak.id] ? (
                            <SkeletonLines rows={4} />
                        ) : sidakCache[modalSidak.id] ? (
                            <SidakBody cached={sidakCache[modalSidak.id]} />
                        ) : (
                            <p className="py-4 text-xs italic text-slate-500">Gagal memuat rincian inspeksi.</p>
                        )}
                    </div>
                </Modal>
            )}

            {/* MODAL 2: Detail Surat Izin Kerja */}
            {modalPermit && (
                <Modal
                    open={!!modalPermit}
                    onClose={() => setModalPermit(null)}
                    title={`Surat Izin Kerja — ${modalPermit.permit_number}`}
                    icon={
                        <svg className="h-4 w-4 text-[#1B365D]" fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true">
                            <path strokeLinecap="round" strokeLinejoin="round" d="M9 12.75L11.25 15 15 9.75m-3-7.036A11.959 11.959 0 013.598 6 11.99 11.99 0 003 9.749c0 5.592 3.824 10.29 9 11.623 5.176-1.332 9-6.03 9-11.622 0-1.31-.21-2.571-.598-3.751h-.152c-3.196 0-6.1-1.248-8.25-3.285z" />
                        </svg>
                    }
                    maxWidth="max-w-3xl"
                >
                    <div className="space-y-4 p-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 pb-3">
                            <div>
                                <p className="text-xs text-slate-500">
                                    Jenis Pekerjaan: <span className="font-semibold text-slate-800">{modalPermit.job_type || '—'}</span>
                                </p>
                                <p className="mt-0.5 text-xs text-slate-500">
                                    Tanggal Pengajuan:{' '}
                                    <span className="font-mono font-bold text-slate-800">
                                        {modalPermit.request_date ? formatDateID(modalPermit.request_date) : '—'}
                                    </span>
                                </p>
                            </div>
                            <div className="flex items-center gap-2">
                                <Badge color={permitColor[modalPermit.status] ?? 'gray'} size="sm">
                                    {permitLabel[modalPermit.status] ?? modalPermit.status}
                                </Badge>
                                {can('permits.view') && (
                                    <Link
                                        href={`/permit-requests/${modalPermit.id}`}
                                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-[#1B365D] transition-colors hover:border-[#1B365D] hover:bg-[#1B365D] hover:text-white"
                                    >
                                        <span>Buka Halaman Penuh</span>
                                        <IconArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                                    </Link>
                                )}
                            </div>
                        </div>

                        {permitLoading && !permitCache[modalPermit.id] ? (
                            <SkeletonLines rows={4} />
                        ) : permitCache[modalPermit.id] ? (
                            <PermitBody permit={permitCache[modalPermit.id]} />
                        ) : (
                            <p className="py-4 text-xs italic text-slate-500">Gagal memuat rincian perizinan kerja.</p>
                        )}
                    </div>
                </Modal>
            )}

            {/* MODAL 3: Perbesar & Cetak QR Code Unit */}
            {unitQr && (
                <Modal
                    open={qrModalOpen}
                    onClose={() => setQrModalOpen(false)}
                    title={`QR Code Verifikasi Unit — ${unitCode}`}
                    icon={<IconBuilding className="h-4 w-4 text-[#1B365D]" />}
                    maxWidth="max-w-md"
                >
                    <div className="flex flex-col items-center p-2 text-center">
                        <div className="rounded-lg border border-slate-200 bg-white p-4 shadow-2xs">
                            <img src={unitQr} alt={`QR Code ${unitCode}`} className="h-56 w-56" />
                        </div>

                        <h3 className="mt-4 text-lg font-bold text-slate-900">{tenant.name}</h3>
                        <p className="mt-0.5 font-mono text-sm font-bold text-slate-600">Unit {unitCode}</p>
                        <p className="mt-1 max-w-xs text-xs text-slate-500">
                            Gunakan QR Code ini untuk scan verifikasi petugas sidak berkala, absensi tenaga kerja, dan izin kerja di lapangan.
                        </p>

                        <div className="mt-6 flex w-full items-center gap-2.5">
                            <a
                                href={unitQr}
                                download={`QR-Unit-${unitCode}-${tenant.name}.png`}
                                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg bg-[#1B365D] py-2.5 text-xs font-semibold text-white transition-colors hover:bg-[#142A4A] focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                            >
                                <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4" />
                                </svg>
                                Unduh Gambar PNG
                            </a>

                            <button
                                type="button"
                                onClick={printQr}
                                className="flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#D4D4D8] bg-white py-2.5 text-xs font-semibold text-slate-700 transition-colors hover:bg-zinc-50 hover:border-[#A1A1AA] focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                            >
                                <svg className="h-4 w-4 text-slate-600" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 17h2a2 2 0 002-2v-4a2 2 0 00-2-2H5a2 2 0 00-2 2v4a2 2 0 002 2h2m2 4h6a2 2 0 002-2v-4a2 2 0 00-2-2H9a2 2 0 00-2 2v4a2 2 0 002 2zm8-12V5a2 2 0 00-2-2H9a2 2 0 00-2 2v4h10z" />
                                </svg>
                                Cetak Langsung
                            </button>
                        </div>
                    </div>
                </Modal>
            )}

            {canEdit && (
                <TenantEditSlideOver
                    open={editOpen}
                    onClose={() => setEditOpen(false)}
                    tenant={tenant}
                    tenantCategories={tenantCategories}
                    productCategories={productCategories}
                    branches={branches}
                    canPickBranch={canPickBranch}
                    canDelete={canDelete}
                    looUrl={looSource?.url ?? null}
                    onRequestDelete={() => setConfirmDeleteOpen(true)}
                />
            )}

            <ConfirmModal
                open={confirmDeleteOpen}
                onClose={() => setConfirmDeleteOpen(false)}
                onConfirm={handleDeleteTenant}
                loading={deleting}
                confirmVariant="danger"
                title={`Hapus Tenant ${tenant.name}?`}
                confirmLabel="Ya, Hapus"
                note="Hanya tenant legacy tanpa riwayat kontrak atau sidak yang dapat dihapus permanen."
            >
                <ConfirmRow label="Nama Tenant" value={tenant.name} />
                <ConfirmRow label="Badan Hukum" value={tenant.legal_entity_name} />
                <ConfirmRow label="Cabang" value={tenant.branch?.name} />
            </ConfirmModal>

            <FilePreviewModal
                open={Boolean(legalPreview)}
                onClose={() => setLegalPreview(null)}
                label={legalPreview?.label ?? ''}
                subtitle={legalPreview?.subtitle ?? null}
                url={legalPreview?.url ?? ''}
                downloadUrl={legalPreview?.downloadUrl ?? null}
                type={legalPreview?.type ?? 'image'}
            />

            <TenancyLifecycleModal
                open={Boolean(lifecycleModal)}
                mode={lifecycleModal?.mode ?? 'dates'}
                contract={lifecycleModal?.contract ?? null}
                tenantName={tenant.name}
                onClose={() => setLifecycleModal(null)}
            />
        </>
    );
}

function ContractCard({
    contract: c,
    canViewCommercial = false,
    canManageTenancies = false,
    onEditDates,
    onEndTenancy,
}) {
    const isActive = c.status === 'active';
    const progress = getTenancyProgress(c.start_date, c.end_date);
    const [open, setOpen] = useState(isActive);
    const location = [
        c.unit?.floor ? `Lantai ${c.unit.floor}` : null,
        c.unit?.block ? `Blok ${c.unit.block}` : null,
        c.unit?.size ? `${c.unit.size} m²` : null,
    ].filter(Boolean).join(' · ');

    const statusLabel = isActive ? 'Aktif' : c.status === 'draft' ? 'Draft' : c.status === 'terminated' ? 'Diakhiri' : 'Berakhir';
    const statusColor = isActive ? 'green' : c.status === 'draft' ? 'gray' : c.status === 'terminated' ? 'red' : 'yellow';

    const facts = [
        ['Masa sewa', formatDateRange(c.start_date, c.end_date)],
        ['Sisa waktu', daysLabel(c.days_remaining)],
        c.contract_number ? ['No. kontrak', c.contract_number] : null,
        canViewCommercial && c.rent_value ? ['Nilai sewa', `${rupiah(c.rent_value)}${c.rent_period ? ` / ${c.rent_period}` : ''}`] : null,
        canViewCommercial && c.service_charge ? ['Service charge', rupiah(c.service_charge)] : null,
        canViewCommercial && c.deposit_value ? ['Deposit', rupiah(c.deposit_value)] : null,
        canViewCommercial && c.percentage_rent_rate
            ? ['Bagi hasil', `${c.percentage_rent_rate}%${c.percentage_rent_breakpoint ? ` di atas ${rupiah(c.percentage_rent_breakpoint)}` : ''}`]
            : null,
        canViewCommercial && c.payment_term ? ['Termin', c.payment_term] : null,
        c.signed_date ? ['Tanggal TTD', formatDateID(c.signed_date)] : null,
    ].filter(Boolean);

    const leaseLeft = c.days_remaining;
    const leaseClass = leaseLeft !== null && leaseLeft !== undefined && leaseLeft < 0
        ? 'font-semibold text-[#D64545]'
        : leaseLeft !== null && leaseLeft !== undefined && leaseLeft <= 90
            ? 'font-semibold text-amber-700'
            : 'text-slate-600';

    const progressColor = progress >= 100 ? 'bg-rose-500' : progress >= 80 ? 'bg-amber-500' : 'bg-[#1B365D]';

    return (
        <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
            <button
                type="button"
                onClick={() => setOpen((v) => !v)}
                aria-expanded={open}
                className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-slate-50/70 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
            >
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <p className="font-mono text-base font-bold text-slate-900 sm:text-lg">{c.unit?.unit_code ?? '—'}</p>
                        {c.contract_number && (
                            <span className="font-mono text-xs text-slate-500">· {c.contract_number}</span>
                        )}
                    </div>
                    <p className="mt-0.5 text-xs text-slate-500">{location || '—'}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2.5">
                    <Badge color={statusColor} size="sm">{statusLabel}</Badge>
                    <IconChevronDown className={`h-4 w-4 text-slate-400 transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
                </div>
            </button>

            <div className="flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-slate-100 px-4 py-2.5 text-xs text-slate-600">
                <span>{formatDateRange(c.start_date, c.end_date)}</span>
                <span className={leaseClass}>{daysLabel(c.days_remaining)}</span>
                {canViewCommercial && c.rent_value && (
                    <span className="font-mono font-semibold text-slate-800">
                        {rupiah(c.rent_value)}
                        {c.rent_period && <span className="font-sans font-normal text-slate-400"> / {c.rent_period}</span>}
                    </span>
                )}
            </div>

            {open && (
                <div className="border-t border-[#ECECEF] bg-white px-4 py-4">
                    {isActive && progress !== null && (
                        <div className="mb-3.5">
                            <div className="mb-1 flex items-center justify-between text-xs">
                                <span className="text-slate-500">Progres masa sewa berjalan</span>
                                <span className="font-mono font-semibold tabular-nums text-slate-700">{progress}%</span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-slate-200/80">
                                <div className={`${progressColor} h-full rounded-full transition-all duration-300`} style={{ width: `${progress}%` }} />
                            </div>
                        </div>
                    )}

                    <dl className="grid grid-cols-1 gap-x-6 gap-y-2 sm:grid-cols-2">
                        {facts.map(([label, value]) => (
                            <div key={label} className="flex justify-between gap-4 border-b border-slate-200/60 py-1.5 last:border-b-0">
                                <dt className="shrink-0 text-xs text-slate-500">{label}</dt>
                                <dd className="text-right text-xs font-semibold text-slate-900">{value}</dd>
                            </div>
                        ))}
                    </dl>

                    {canViewCommercial && c.contract_document_path && (
                        <a
                            href={`/storage/${c.contract_document_path}`}
                            target="_blank"
                            rel="noreferrer"
                            className="mt-3.5 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1B365D] underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                        >
                            <IconExternalLink className="h-3.5 w-3.5" />
                            <span>Buka Dokumen Perjanjian</span>
                        </a>
                    )}

                    {canManageTenancies && (
                        <div className="mt-3.5 flex flex-wrap items-center justify-end gap-2 border-t border-[#ECECEF] pt-3">
                            <button
                                type="button"
                                onClick={() => onEditDates?.(c)}
                                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-[#D4D4D8] bg-white px-3 text-xs font-semibold text-slate-700 hover:border-[#A1A1AA] hover:bg-zinc-50 hover:text-slate-900 transition-colors focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                            >
                                <IconEdit className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                                <span>{isActive ? 'Ubah Masa Sewa' : 'Ubah Status / Catatan'}</span>
                            </button>
                            {isActive && (
                                <button
                                    type="button"
                                    onClick={() => onEndTenancy?.(c)}
                                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-3 text-xs font-semibold text-[#D64545] hover:border-rose-300 hover:bg-rose-50 transition-colors focus-visible:outline-2 focus-visible:outline-rose-600"
                                >
                                    <span>Akhiri Hunian</span>
                                </button>
                            )}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

function ContactCard({ contact: c, isPrimary = false }) {
    const waLink = formatWaLink(c.phone);

    return (
        <div
            className="rounded-lg border border-[#E4E4E7] bg-white p-3.5"
        >
            <div className="flex items-start justify-between gap-2.5">
                <div className="flex min-w-0 items-center gap-2.5">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1B365D] text-xs font-bold text-white">
                        {initials(c.name)}
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                            <p className="truncate text-sm font-semibold text-slate-900">{c.name}</p>
                            {isPrimary && (
                                <span className="shrink-0 rounded-full bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700">
                                    Utama
                                </span>
                            )}
                        </div>
                        <p className="truncate text-xs text-slate-500">{c.position || '—'}</p>
                    </div>
                </div>
            </div>

            {(c.phone || c.email) && (
                <div className="mt-2.5 space-y-1 text-xs text-slate-600">
                    {c.phone && <p className="font-mono text-slate-800">{c.phone}</p>}
                    {c.email && <p className="truncate text-slate-500">{c.email}</p>}
                </div>
            )}

            <div className="mt-3 flex flex-wrap gap-1.5">
                {c.phone && (
                    <a
                        href={`tel:${c.phone}`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-[#1B365D] focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                        title={`Telepon ${c.phone}`}
                    >
                        <IconPhone className="h-3.5 w-3.5" />
                        <span>Telepon</span>
                    </a>
                )}
                {waLink && (
                    <a
                        href={waLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-medium text-emerald-700 transition-colors hover:bg-emerald-100 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                        title="WhatsApp"
                    >
                        <IconWhatsApp className="h-3.5 w-3.5" />
                        <span>WhatsApp</span>
                    </a>
                )}
                {c.email && (
                    <a
                        href={`mailto:${c.email}`}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-[#1B365D] focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                        title={`Email ${c.email}`}
                    >
                        <IconMail className="h-3.5 w-3.5" />
                        <span>Email</span>
                    </a>
                )}
            </div>
        </div>
    );
}

function SkeletonLines({ rows = 4 }) {
    return (
        <div className="space-y-2.5 py-2" aria-label="Memuat…" role="status">
            {Array.from({ length: rows }).map((_, i) => (
                <div key={i} className="animate-pulse">
                    <div className={`h-3 rounded-lg bg-slate-200 ${i % 3 === 2 ? 'w-2/3' : 'w-full'}`} />
                    <div className="mt-1.5 h-3 w-1/3 rounded-lg bg-slate-100" />
                </div>
            ))}
        </div>
    );
}

function SidakBody({ cached }) {
    const [photoPreview, setPhotoPreview] = useState(null);
    const failed = cached.inspection?.failed_count ?? 0;
    const photos = cached.inspection?.photo_count ?? 0;
    const totalPhotos = cached.inspection?.total_photos_count ?? photos;
    const extraPhotos = cached.extraPhotos ?? [];
    const photosDownloadUrl = cached.inspection?.photos_download_url;

    return (
        <div className="space-y-3 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#E4E4E7] bg-white p-2.5 text-xs text-slate-600">
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                    {cached.inspection?.session_officer && (
                        <span>
                            Petugas Pemeriksa: <span className="font-semibold text-slate-900">{cached.inspection.session_officer}</span>
                        </span>
                    )}
                    {cached.inspection?.session_ended_at && cached.inspection?.session_started_at && (
                        <span>
                            Waktu Sesi: {cached.inspection.session_started_at} → {cached.inspection.session_ended_at}
                        </span>
                    )}
                    <span className={failed > 0 ? 'font-bold text-red-700' : 'text-slate-700'}>{failed} Item Temuan</span>
                    <span>{totalPhotos} Foto Bukti</span>
                </div>
                {photosDownloadUrl && totalPhotos > 0 && (
                    <a
                        href={photosDownloadUrl}
                        className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#D4D4D8] bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:border-[#A1A1AA] hover:text-[#1B365D] transition-colors"
                    >
                        <IconDownload className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>Unduh Semua Foto (.zip)</span>
                    </a>
                )}
            </div>

            {(cached.checklistSnapshot?.sections ?? []).map((section) => (
                <div key={section.id} className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs">
                    <h4 className="mb-2.5 border-b border-slate-100 pb-1.5 text-sm font-semibold text-slate-800">
                        {section.name}
                    </h4>
                    <div className="space-y-2.5">
                        {(section.items ?? []).map((item) => (
                            <div key={item.id} className="border-b border-slate-100 pb-2.5 last:border-0 last:pb-0">
                                <div className="flex items-start justify-between gap-2">
                                    <p className="text-xs font-medium text-slate-700">{item.label}</p>
                                    {item.answer?.value && (
                                        <Badge
                                            color={item.answer.value === item.option_negative ? 'red' : 'green'}
                                            size="sm"
                                        >
                                            {item.answer.value}
                                        </Badge>
                                    )}
                                </div>
                                {item.answer?.note && (
                                    <p className="mt-1.5 rounded-lg border border-[#E4E4E7] bg-white px-2.5 py-1.5 text-xs text-slate-600">
                                        {item.answer.note}
                                    </p>
                                )}
                                {(item.answer?.photos ?? []).length > 0 && (
                                    <div className="mt-1.5 flex flex-wrap gap-1.5">
                                        {item.answer.photos.map((photo, photoIdx) => (
                                            <button
                                                key={photo.id}
                                                type="button"
                                                onClick={() => setPhotoPreview({
                                                    photos: item.answer.photos.map((p) => ({
                                                        url: p.url,
                                                        downloadUrl: p.download_url,
                                                        caption: item.label,
                                                    })),
                                                    index: photoIdx,
                                                })}
                                                aria-label={`Lihat foto bukti sidak ${item.label}`}
                                                className="rounded-lg focus-visible:outline-2 focus-visible:outline-[#1B365D]"
                                            >
                                                <img
                                                    src={photo.url}
                                                    alt="Foto bukti sidak"
                                                    loading="lazy"
                                                    className="h-16 w-16 rounded-lg border border-slate-200 object-cover"
                                                />
                                            </button>
                                        ))}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            ))}

            {extraPhotos.length > 0 && (
                <div className="rounded-lg border border-slate-200 bg-white p-3.5 shadow-2xs">
                    <h4 className="mb-2.5 border-b border-slate-100 pb-1.5 text-sm font-semibold text-slate-800">
                        Foto Lain-lain ({extraPhotos.length})
                    </h4>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                        {extraPhotos.map((photo, photoIdx) => (
                            <figure key={photo.id} className="overflow-hidden rounded-lg border border-slate-200 bg-white">
                                <button
                                    type="button"
                                    onClick={() => setPhotoPreview({
                                        photos: extraPhotos.map((p) => ({
                                            url: p.url,
                                            downloadUrl: p.download_url,
                                            caption: p.description || 'Foto lain-lain',
                                        })),
                                        index: photoIdx,
                                    })}
                                    className="block w-full focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#1B365D]"
                                >
                                    <img
                                        src={photo.url}
                                        alt={photo.description || 'Foto lain-lain'}
                                        loading="lazy"
                                        className="w-full aspect-[4/3] object-cover"
                                    />
                                </button>
                                {photo.description && (
                                    <figcaption className="px-2 py-1 text-[11px] text-slate-600 leading-snug">
                                        {photo.description}
                                    </figcaption>
                                )}
                            </figure>
                        ))}
                    </div>
                </div>
            )}

            {photoPreview && (
                <PhotoPreviewModal
                    photos={photoPreview.photos}
                    index={photoPreview.index}
                    onClose={() => setPhotoPreview(null)}
                />
            )}

            {(cached.inspection?.other_notes || cached.inspection?.notes) && (
                <div className="space-y-1.5 rounded-lg border border-[#E4E4E7] bg-white p-3 text-xs">
                    <h4 className="font-bold text-slate-800">Catatan Khusus Petugas Pemeriksa:</h4>
                    {cached.inspection.other_notes && (
                        <p className="whitespace-pre-wrap text-slate-600">
                            <span className="font-semibold text-slate-700">Lain-lain: </span>
                            {cached.inspection.other_notes}
                        </p>
                    )}
                    {cached.inspection.notes && (
                        <p className="whitespace-pre-wrap text-slate-600">
                            <span className="font-semibold text-slate-700">Keluhan / Saran Tenant: </span>
                            {cached.inspection.notes}
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}

function PermitBody({ permit }) {
    return (
        <div className="space-y-3 pt-2 text-xs">
            {(permit.activity_types ?? []).length > 0 && (
                <div className="flex flex-wrap gap-1">
                    {permit.activity_types.map((a) => (
                        <Badge key={a} color="blue" size="sm">
                            {String(a).replaceAll('_', ' ')}
                        </Badge>
                    ))}
                </div>
            )}

            <div className="grid grid-cols-1 gap-2 rounded-lg border border-[#E4E4E7] bg-white p-3 sm:grid-cols-2">
                <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">Jadwal Pelaksanaan</span>
                    <span className="font-medium text-slate-800">
                        {formatDateRange(permit.work_start_date, permit.work_end_date)} · {formatTimeRange(permit.work_start_time, permit.work_end_time)}
                    </span>
                </div>
                <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">Lokasi Unit</span>
                    <span className="font-medium text-slate-800">
                        {permit.location_snapshot ??
                            [permit.floor_snapshot, permit.block_snapshot, permit.unit_number_snapshot].filter(Boolean).join(' / ')}
                    </span>
                </div>
                <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">PIC Lapangan</span>
                    <span className="font-medium text-slate-800">
                        {[permit.pic_name, permit.pic_phone].filter(Boolean).join(' · ')}
                    </span>
                </div>
                <div>
                    <span className="block text-[10px] font-bold uppercase text-slate-400">Rute Akses Gedung</span>
                    <span className="font-medium text-slate-800">{permit.access_route || '—'}</span>
                </div>
            </div>

            {permit.is_external && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5">
                    <p className="text-xs font-medium text-amber-800">Kontraktor eksternal</p>
                    <p className="mt-0.5 text-xs text-amber-950">
                        {[permit.contractor_company, permit.contractor_pic, permit.contractor_phone].filter(Boolean).join(' · ') || '—'}
                    </p>
                </div>
            )}

            {permit.notes && (
                <p className="whitespace-pre-wrap rounded-lg border border-[#E4E4E7] bg-white px-3 py-2 text-xs text-slate-600">
                    {permit.notes}
                </p>
            )}

            <div className="grid grid-cols-2 gap-2">
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-center shadow-2xs">
                    <p className="text-[10px] font-bold uppercase text-slate-400">Tenaga Kerja Terdaftar</p>
                    <p className="font-mono text-base font-bold text-slate-800">
                        {permit.workers_present ?? 0}/{permit.workers_total ?? 0}
                    </p>
                </div>
                <div className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-center shadow-2xs">
                    <p className="text-[10px] font-bold uppercase text-slate-400">Material Terverifikasi</p>
                    <p className="font-mono text-base font-bold text-slate-800">
                        {permit.goods_verified ?? 0}/{permit.goods_total ?? 0}
                    </p>
                </div>
            </div>

            {(permit.workers_detail ?? []).length > 0 && (
                <div>
                    <p className="mb-1.5 text-xs text-slate-500">Tenaga kerja</p>
                    <div className="space-y-1.5">
                        {permit.workers_detail.map((w) => (
                            <div
                                key={w.id}
                                className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2"
                            >
                                <p className="truncate text-xs text-slate-800">
                                    {w.name}
                                    {w.mismatch_note ? <span className="text-red-600"> · {w.mismatch_note}</span> : null}
                                </p>
                                <Badge color={w.is_present ? 'green' : 'gray'} size="sm">
                                    {w.is_present ? 'Hadir' : 'Absen'}
                                </Badge>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {(permit.goods_detail ?? []).length > 0 && (
                <div>
                    <p className="mb-1.5 text-xs text-slate-500">Material dan peralatan</p>
                    <div className="space-y-1.5">
                        {permit.goods_detail.map((g) => (
                            <div
                                key={g.id}
                                className="flex items-center gap-2.5 rounded-lg border border-slate-200 bg-white px-3 py-2"
                            >
                                {g.photo_url && (
                                    <img
                                        src={g.photo_url}
                                        alt={g.description}
                                        loading="lazy"
                                        className="h-10 w-10 shrink-0 rounded-lg border border-slate-200 object-cover"
                                    />
                                )}
                                <div className="min-w-0 flex-1">
                                    <p className="truncate text-xs text-slate-800">
                                        {g.description}
                                        {g.quantity_note ? <span className="text-slate-400"> · {g.quantity_note}</span> : null}
                                    </p>
                                    {g.mismatch_note && <p className="text-[11px] text-red-600">{g.mismatch_note}</p>}
                                </div>
                                <Badge color={g.is_verified ? 'green' : 'gray'} size="sm">
                                    {g.is_verified ? 'OK' : 'Cek'}
                                </Badge>
                            </div>
                        ))}
                    </div>
                </div>
            )}

            {(permit.approvals ?? []).length > 0 && (
                <ol className="relative space-y-2.5 pl-5">
                    <span className="absolute bottom-1 left-[7px] top-1 w-0.5 bg-slate-200" aria-hidden="true" />
                    {permit.approvals.map((a, idx) => (
                        <li key={idx} className="relative text-xs">
                            <span
                                className={`absolute -left-5 h-[14px] w-[14px] rounded-full ${
                                    a.status === 'approved'
                                        ? 'bg-[#1FA24C]'
                                        : a.status === 'rejected'
                                        ? 'bg-red-500'
                                        : 'bg-slate-300'
                                }`}
                                aria-hidden="true"
                            />
                            <p className="font-semibold text-slate-800">
                                {a.label} · <span className="capitalize">{a.status}</span>
                            </p>
                            {(a.approved_by || a.approved_at) && (
                                <p className="text-slate-500">{[a.approved_by, a.approved_at].filter(Boolean).join(' · ')}</p>
                            )}
                            {a.notes && <p className="mt-0.5 text-slate-500">{a.notes}</p>}
                        </li>
                    ))}
                </ol>
            )}
        </div>
    );
}

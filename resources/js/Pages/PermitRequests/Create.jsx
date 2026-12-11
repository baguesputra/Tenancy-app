import { Head, router, useForm } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ACTIVITY_TYPES, KEGIATAN_TYPES } from '@/Constants/permitActivityTypes';
import { PERMIT_CATEGORY_META } from '@/Constants/permitMeta';
import PageHeader from '@/Components/PageHeader';
import FormSection from '@/Components/Form/FormSection';
import FormField from '@/Components/Form/FormField';
import TextInput from '@/Components/Form/TextInput';
import Textarea from '@/Components/Form/Textarea';
import SearchableSelect from '@/Components/Form/SearchableSelect';
import DateInput from '@/Components/Form/DateInput';
import DateRangeInput, { buildDurationRangePresets, PERMIT_TIME_PRESETS } from '@/Components/Form/DateRangeInput';
import Checkbox from '@/Components/Form/Checkbox';
import MultiSelect from '@/Components/Form/MultiSelect';
import Button from '@/Components/Form/Button';
import Badge from '@/Components/Badge';
import StepIndicator from '@/Components/StepIndicator';
import StepPanel from '@/Components/StepPanel';
import ConfirmModal, { ConfirmRow } from '@/Components/ConfirmModal';
import {
    IconAlert,
    IconBriefcase,
    IconCalendarEvent,
    IconCar,
    IconCheck,
    IconChevronLeft,
    IconChevronRight,
    IconEdit,
    IconFileText,
    IconMinus,
    IconPlus,
    IconStorefront,
    IconTrash,
    IconWrench,
} from '@/Components/Icons';
import { defaultPermitEndDate, formatDateRange, formatTimeRange, getPermitDurationRule, maxPermitEndDate, todayISO } from '@/utils/format';

function formatCurrencyIDR(value) {
    if (value === '' || value === null || value === undefined) return null;
    const n = Number(value);
    if (Number.isNaN(n)) return String(value);
    return `Rp ${n.toLocaleString('id-ID')}`;
}

function buildInitialFormData(mode, prefillDate = '') {
    const today = todayISO();

    return {
        form_mode: mode,
        tenant_id: '',
        store_name_snapshot: '',
        stand_name: '',
        floor_snapshot: '',
        block_snapshot: '',
        unit_number_snapshot: '',
        activity_types: mode === 'pameran' ? ['pameran'] : mode === 'parkir' ? ['langganan_parkir'] : mode === 'customer' ? ['customer_form'] : [],
        kegiatan_type: '',
        event_name: '',
        event_area: '',
        request_date: today,
        pic_name: '',
        pic_phone: '',
        is_external: false,
        contractor_company: '',
        contractor_pic: '',
        contractor_address: '',
        contractor_phone: '',
        job_type: '',
        work_start_date: prefillDate,
        work_end_date: prefillDate,
        work_start_time: '',
        work_end_time: '',
        access_route: '',
        notes: '',
        worker_count: '',
        needs_manager_approval: false,
        vehicle_plate: '',
        vehicle_type: '',
        applicant_name: '',
        applicant_position: '',
        goods: [{ description: '', quantity_note: '', unit: '' }],
        goods_light: [{ description: '', quantity_note: '', unit: '' }],
        goods_heavy: [{ description: '', quantity_note: '', unit: '' }],
        accompanying_department_ids: [],
        customer_company_name: '',
        customer_invoice_address: '',
        customer_company_phone: '',
        customer_npwp_number: '',
        customer_npwp_name: '',
        customer_npwp_address: '',
        customer_pic_name: '',
        customer_pic_position: '',
        customer_pic_ktp: '',
        customer_pic_phone: '',
        customer_pic_email: '',
        customer_tenant_relation: '',
        customer_billing_description: '',
        customer_amount: '',
        customer_city: 'Banjarmasin',
        customer_notes: '',
        customer_request_date: today,
    };
}

function cloneFormData(d) {
    return {
        ...d,
        activity_types: [...(d.activity_types ?? [])],
        accompanying_department_ids: [...(d.accompanying_department_ids ?? [])],
        goods: (d.goods ?? []).map((g) => ({ ...g })),
        goods_light: (d.goods_light ?? []).map((g) => ({ ...g })),
        goods_heavy: (d.goods_heavy ?? []).map((g) => ({ ...g })),
    };
}

function hasDraftContent(mode, d) {
    const hasGoods = (arr) => (arr ?? []).some((g) => g.description?.trim() || g.quantity_note?.trim() || g.unit?.trim());

    if (d.tenant_id) return true;

    if (mode === 'pameran') {
        return Boolean(
            d.stand_name?.trim() || d.floor_snapshot?.trim() || d.block_snapshot?.trim() || d.unit_number_snapshot?.trim()
            || d.work_start_date || d.work_end_date || d.access_route?.trim() || d.pic_name?.trim() || d.pic_phone?.trim()
            || d.notes?.trim() || hasGoods(d.goods_light) || hasGoods(d.goods_heavy),
        );
    }

    if (mode === 'kegiatan') {
        return Boolean(
            d.kegiatan_type || d.event_name?.trim() || d.event_area?.trim() || d.work_start_date || d.work_end_date
            || d.pic_name?.trim() || d.notes?.trim(),
        );
    }

    if (mode === 'parkir') {
        return Boolean(
            d.vehicle_plate?.trim() || d.vehicle_type || d.pic_name?.trim()
            || d.applicant_name?.trim() || d.applicant_position?.trim(),
        );
    }

    if (mode === 'customer') {
        return Boolean(
            d.customer_company_name?.trim() || d.customer_invoice_address?.trim() || d.customer_company_phone?.trim()
            || d.customer_npwp_number?.trim() || d.customer_pic_name?.trim() || d.customer_pic_phone?.trim()
            || d.customer_pic_email?.trim() || d.customer_billing_description?.trim()
            || d.customer_amount !== '' || d.customer_notes?.trim(),
        );
    }

    return Boolean(
        d.contractor_company?.trim() || d.contractor_pic?.trim() || d.pic_name?.trim() || d.job_type?.trim()
        || d.work_start_date || d.work_end_date || d.worker_count || d.notes?.trim()
        || (d.activity_types ?? []).length > 0 || (d.accompanying_department_ids ?? []).length > 0
        || hasGoods(d.goods),
    );
}

const STEPS = ['Detail & Kategori', 'Jadwal', 'Pekerja & Barang', 'Pelengkap', 'Review'];
const KEGIATAN_STEPS = ['Tenant & Kegiatan', 'Jadwal', 'Review'];
const MARKETING_STEPS = ['Tenant & Stand', 'Jadwal Pameran', 'Barang Pameran', 'Penanggung Jawab', 'Review'];
const PARKIR_STEPS = ['Tenant & Kendaraan', 'Pemohon', 'Review'];
const CUSTOMER_STEPS = ['Identitas Customer', 'PIC & Tagihan', 'Review'];

const ACTIVITY_GROUPS = [
    { label: 'Pekerjaan', values: ['kerja', 'lembur'] },
    { label: 'Barang', values: ['masuk_barang', 'keluar_barang'] },
    { label: 'Alat Kerja / Properti', values: ['masuk_alat', 'keluar_alat'] },
    { label: 'Proyek', values: ['fit_out', 'pull_out', 'renovasi'] },
    { label: 'Event', values: ['pameran'] },
].map((g) => ({ label: g.label, items: ACTIVITY_TYPES.filter((t) => g.values.includes(t.value)) }));

const EXCLUSIVE_ACTIVITY_TYPES = ['fit_out', 'pull_out'];

export default function Create({ tenants, tenantPools = null, departments, isMarketingLocked = false, formMode = 'kerja', canChooseMode = false, canCreatePameran = false }) {
    const initialMode = isMarketingLocked ? 'pameran' : formMode;
    const [activeMode, setActiveMode] = useState(initialMode);
    const isPameran = activeMode === 'pameran';
    const isKegiatan = activeMode === 'kegiatan';
    const isParkir = activeMode === 'parkir';
    const isCustomer = activeMode === 'customer';

    const [step, setStep] = useState(1);
    const [unlocked, setUnlocked] = useState(isPameran);
    const [locationType, setLocationType] = useState(isPameran ? 'exhibition' : 'tenant');
    const [clientErrors, setClientErrors] = useState({});
    const [confirmOpen, setConfirmOpen] = useState(false);
    const draftsRef = useRef({});
    const endDateCustomizedRef = useRef(false);
    const [dirtyModes, setDirtyModes] = useState({});

    const activeTenants = useMemo(() => {
        if (!tenantPools) return tenants;
        if (formMode === 'pameran') return tenantPools.active ?? [];
        if (formMode === 'customer') {
            const inactiveSet = new Set(tenantPools.inactiveCustomerIds ?? []);
            return inactiveSet.size > 0 ? tenants.filter((t) => !inactiveSet.has(t.id)) : tenants;
        }
        return tenants;
    }, [tenants, tenantPools, formMode]);

    const customerTenants = useMemo(() => {
        if (!tenantPools) return tenants;
        if (formMode === 'customer') return tenants;
        const base = formMode === 'pameran' ? (tenantPools.active ?? []) : tenants;
        const extra = tenantPools.extraCustomer ?? [];
        if (extra.length === 0) return base;
        return [...base, ...extra].sort((a, b) => a.name.localeCompare(b.name, 'id'));
    }, [tenants, tenantPools, formMode]);

    const pameranTenants = useMemo(() => {
        if (formMode === 'pameran') return tenants;
        return tenantPools?.pameran ?? [];
    }, [tenants, tenantPools, formMode]);

    const currentTenants = useMemo(() => {
        if (isPameran) return pameranTenants;
        if (isCustomer) return customerTenants;
        return activeTenants;
    }, [isPameran, isCustomer, pameranTenants, customerTenants, activeTenants]);

    const tenantOptions = useMemo(() => currentTenants.map((t) => {
        const unit = [t.floor, t.block, t.unit_number].filter(Boolean).join(' / ');
        return { value: t.id, label: unit ? `${t.name} — ${unit}` : t.name };
    }), [currentTenants]);

    const activityGroups = canCreatePameran
        ? ACTIVITY_GROUPS
        : ACTIVITY_GROUPS
            .map((group) => ({ ...group, items: group.items.filter((type) => type.value !== 'pameran') }))
            .filter((group) => group.items.length > 0);

    const prefillDate = (() => {
        if (typeof window === 'undefined') return '';
        const raw = new URLSearchParams(window.location.search).get('date') ?? '';
        return /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : '';
    })();

    const today = todayISO();

    const { data, setData, post, processing, errors, clearErrors } = useForm(buildInitialFormData(initialMode, prefillDate));

    const durationRule = useMemo(() => getPermitDurationRule(data.activity_types), [data.activity_types]);
    const durationSig = `${activeMode}:${durationRule.defaultDays}:${durationRule.maxDays ?? 'open'}`;
    const prevDurationSigRef = useRef(durationSig);

    useEffect(() => {
        if (prevDurationSigRef.current === durationSig) return;
        const prevMode = prevDurationSigRef.current.split(':')[0];
        prevDurationSigRef.current = durationSig;

        // Jangan timpa draft saat hanya berpindah tab mode pengajuan.
        if (prevMode !== activeMode) return;
        if (isPameran || isKegiatan || isParkir || isCustomer) return;

        endDateCustomizedRef.current = false;
        setData((prev) => {
            const start = prev.work_start_date;
            if (!start) return prev;
            const nextEnd = defaultPermitEndDate(start, prev.activity_types);
            if (prev.work_end_date === nextEnd) return prev;
            return { ...prev, work_end_date: nextEnd };
        });
    }, [durationSig, activeMode, isPameran, isKegiatan, isParkir, isCustomer, setData]);

    const selectLocationType = (type) => {
        setLocationType(type);
        if (type === 'vendor') setData((prev) => ({ ...prev, tenant_id: '', is_external: true }));
        else setData((prev) => ({ ...prev, is_external: false }));
    };

    const toggleActivityType = (value) => {
        setData((prev) => {
            const current = prev.activity_types || [];
            const next = EXCLUSIVE_ACTIVITY_TYPES.includes(value)
                ? (current.includes(value)
                    ? current.filter((v) => v !== value)
                    : [...current.filter((v) => !EXCLUSIVE_ACTIVITY_TYPES.includes(v)), value])
                : (current.includes(value) ? current.filter((v) => v !== value) : [...current, value]);

            const prevRule = getPermitDurationRule(current);
            const nextRule = getPermitDurationRule(next);

            let workStart = prev.work_start_date;
            let workEnd = prev.work_end_date;

            if (prevRule.defaultDays !== nextRule.defaultDays || prevRule.maxDays !== nextRule.maxDays) {
                endDateCustomizedRef.current = false;
                if (!workStart && nextRule.defaultDays > 7) {
                    workStart = today;
                }
                if (workStart) {
                    workEnd = defaultPermitEndDate(workStart, next);
                }
            }

            return {
                ...prev,
                activity_types: next,
                work_start_date: workStart,
                work_end_date: workEnd,
            };
        });
        setClientErrors((prev) => ({ ...prev, activity_types: undefined, work_start_date: undefined, work_end_date: undefined }));
    };

    const updateGood = (idx, field, value) => {
        const next = [...data.goods];
        next[idx] = { ...next[idx], [field]: value };
        setData('goods', next);
    };
    const addGood = () => setData('goods', [...data.goods, { description: '', quantity_note: '', unit: '' }]);
    const removeGood = (idx) => setData('goods', data.goods.filter((_, i) => i !== idx));

    const updateExhibitionGood = (key, idx, field, value) => {
        const next = [...data[key]];
        next[idx] = { ...next[idx], [field]: value };
        setData(key, next);
    };
    const addExhibitionGood = (key) => setData(key, [...data[key], { description: '', quantity_note: '', unit: '' }]);
    const removeExhibitionGood = (key, idx) => setData(key, data[key].filter((_, i) => i !== idx));

    const getStepErrors = (s) => {
        const errs = {};
        if (isPameran) return getMarketingStepErrors(s, errs);
        if (isKegiatan) return getKegiatanStepErrors(s, errs);
        if (isParkir) return getParkirStepErrors(s, errs);
        if (isCustomer) {
            if (s === 1) {
                if (!data.customer_company_name.trim()) errs.customer_company_name = 'Nama perusahaan wajib diisi.';
                if (!data.customer_invoice_address.trim()) errs.customer_invoice_address = 'Alamat invoice wajib diisi.';
                if (!data.customer_company_phone.trim()) errs.customer_company_phone = 'Telepon perusahaan wajib diisi.';
            }
            if (s === 2) {
                for (const field of ['customer_pic_name', 'customer_pic_position', 'customer_pic_ktp', 'customer_pic_phone', 'customer_pic_email', 'customer_billing_description', 'customer_city', 'customer_request_date']) {
                    if (!String(data[field] ?? '').trim()) errs[field] = 'Wajib diisi.';
                }
                if (data.customer_pic_email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.customer_pic_email)) errs.customer_pic_email = 'Format email tidak valid.';
                if (data.customer_amount === '' || Number(data.customer_amount) < 0) errs.customer_amount = 'Nominal tagihan wajib diisi.';
            }
            return errs;
        }
        if (s === 1) {
            if (locationType === 'tenant' && !data.tenant_id) errs.tenant_id = 'Pilih tenant terlebih dahulu.';
            if (locationType === 'vendor') {
                if (!data.contractor_company) errs.contractor_company = 'Nama perusahaan wajib diisi.';
                if (!data.contractor_pic) errs.contractor_pic = 'Penanggung jawab wajib diisi.';
                if (!data.contractor_phone) errs.contractor_phone = 'Telepon wajib diisi.';
            }
        }
        if (s === 2) {
            const hasBothProjectTypes = EXCLUSIVE_ACTIVITY_TYPES.every((value) => data.activity_types.includes(value));
            const maxEnd = maxPermitEndDate(data.work_start_date, data.activity_types);
            if (data.activity_types.length === 0) errs.activity_types = 'Pilih minimal 1 jenis kegiatan.';
            else if (hasBothProjectTypes) errs.activity_types = 'Fit Out dan Pull Out hanya bisa dipilih salah satu.';
            if (!data.work_start_date) errs.work_start_date = 'Tanggal mulai wajib diisi.';
            if (!data.work_end_date) errs.work_end_date = 'Tanggal selesai wajib diisi.';
            else if (data.work_start_date && data.work_end_date < data.work_start_date) errs.work_end_date = 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
            else if (data.work_start_date && maxEnd && data.work_end_date > maxEnd) errs.work_end_date = 'Tanggal selesai maksimal 7 hari setelah tanggal mulai.';
        }
        if (s === 3) {
            const n = parseInt(data.worker_count, 10);
            if (!n || n < 1) errs.worker_count = 'Jumlah pekerja wajib diisi (minimal 1 orang).';
        }
        return errs;
    };

    const getMarketingStepErrors = (s, errs) => {
        if (s === 1) {
            if (!data.tenant_id) errs.tenant_id = 'Pilih tenant Open Counter terlebih dahulu.';
            if (!data.stand_name.trim()) errs.stand_name = 'Nama stand wajib diisi.';
        }
        if (s === 2) {
            if (!data.work_start_date) errs.work_start_date = 'Periode mulai wajib diisi.';
            if (!data.work_end_date) errs.work_end_date = 'Periode selesai wajib diisi.';
        }
        if (s === 4) {
            if (!data.pic_name.trim()) errs.pic_name = 'Nama penanggung jawab wajib diisi.';
            if (!data.pic_phone.trim()) errs.pic_phone = 'No telepon wajib diisi.';
        }
        return errs;
    };

    const getParkirStepErrors = (s, errs) => {
        if (s === 1) {
            if (!data.tenant_id) errs.tenant_id = 'Pilih tenant terlebih dahulu.';
            if (!data.vehicle_plate.trim()) errs.vehicle_plate = 'NOPOL wajib diisi.';
            if (!data.vehicle_type) errs.vehicle_type = 'Pilih jenis kendaraan.';
        }
        if (s === 2) {
            if (!data.pic_name.trim() || data.pic_name.trim().length < 3) errs.pic_name = 'Nama penanggung jawab wajib diisi (min. 3 karakter).';
            if (!data.applicant_name.trim() || data.applicant_name.trim().length < 3) errs.applicant_name = 'Nama pemohon wajib diisi (min. 3 karakter).';
            if (!data.applicant_position.trim() || data.applicant_position.trim().length < 3) errs.applicant_position = 'Jabatan pemohon wajib diisi (min. 3 karakter).';
            if (!data.request_date) errs.request_date = 'Tanggal pengajuan wajib diisi.';
        }
        return errs;
    };

    const getKegiatanStepErrors = (s, errs) => {
        if (s === 1) {
            if (!data.tenant_id) errs.tenant_id = 'Pilih tenant terlebih dahulu.';
            if (!data.kegiatan_type) errs.kegiatan_type = 'Pilih jenis kegiatan.';
            if (!data.event_name.trim() || data.event_name.trim().length < 3) errs.event_name = 'Nama kegiatan wajib diisi (min. 3 karakter).';
        }
        if (s === 2) {
            if (!data.work_start_date) errs.work_start_date = 'Tanggal mulai wajib diisi.';
            if (!data.work_end_date) errs.work_end_date = 'Tanggal selesai wajib diisi.';
            if (data.work_start_date && data.work_end_date && data.work_end_date < data.work_start_date) errs.work_end_date = 'Tanggal selesai tidak boleh sebelum tanggal mulai.';
            if (!data.event_area.trim()) errs.event_area = 'Area event wajib diisi.';
            if (!data.pic_name.trim() || data.pic_name.trim().length < 3) errs.pic_name = 'Penanggung jawab wajib diisi (min. 3 karakter).';
        }
        return errs;
    };

    const validateStep = (s) => {
        const errs = getStepErrors(s);
        setClientErrors(errs);
        return Object.keys(errs).length === 0;
    };

    const stepCount = (isPameran ? MARKETING_STEPS : isKegiatan ? KEGIATAN_STEPS : isParkir ? PARKIR_STEPS : isCustomer ? CUSTOMER_STEPS : STEPS).length;

    const validateAll = () => {
        const all = {};
        for (let s = 1; s < stepCount; s++) Object.assign(all, getStepErrors(s));
        setClientErrors(all);
        if (Object.keys(all).length === 0) return true;
        for (let s = 1; s < stepCount; s++) {
            if (Object.keys(getStepErrors(s)).length > 0) { setStep(s); break; }
        }
        return false;
    };

    const goNext = () => {
        if (!validateStep(step)) return;
        // Kunci wizard: navigasi bebas (maju-mundur) baru terbuka setelah step 1 valid.
        if (step === 1) setUnlocked(true);
        setStep((s) => Math.min(s + 1, stepCount));
    };
    const goBack = () => {
        setClientErrors({});
        setStep((s) => Math.max(s - 1, 1));
    };
    const goToStep = (s) => {
        if (!unlocked) return;
        setClientErrors({});
        setStep(s);
    };

    const switchMode = (nextMode) => {
        if (!canChooseMode || nextMode === activeMode || (nextMode === 'pameran' && !canCreatePameran)) {
            return;
        }

        draftsRef.current[activeMode] = {
            data: cloneFormData(data),
            step,
            unlocked,
            locationType,
        };

        const currentDirty = hasDraftContent(activeMode, data);
        setDirtyModes((prev) => ({
            ...prev,
            [activeMode]: currentDirty,
            [nextMode]: false,
        }));

        const saved = draftsRef.current[nextMode];
        const nextData = saved ? cloneFormData(saved.data) : buildInitialFormData(nextMode, prefillDate);

        setData(() => nextData);
        clearErrors();
        setClientErrors({});
        endDateCustomizedRef.current = false;
        setConfirmOpen(false);
        setStep(saved ? saved.step : 1);
        setUnlocked(saved ? saved.unlocked : nextMode === 'pameran');
        setLocationType(saved ? saved.locationType : nextMode === 'pameran' ? 'exhibition' : 'tenant');
        setActiveMode(nextMode);

        if (typeof window !== 'undefined') {
            const url = new URL(window.location.href);
            url.searchParams.set('mode', nextMode);
            window.history.replaceState(window.history.state, '', url.pathname + url.search);
        }
    };

    const submit = (e) => {
        e.preventDefault();
        goNext();
    };

    const handleAjukan = () => {
        if (!validateAll()) return;
        setConfirmOpen(true);
    };

    const confirmAjukan = () => {
        setConfirmOpen(false);
        post('/permit-requests');
    };

    const activityLabels = data.activity_types.map((v) => ACTIVITY_TYPES.find((t) => t.value === v)?.label ?? v);
    const selectedTenant = currentTenants.find((t) => t.id == data.tenant_id) ?? null;
    const tenantName = selectedTenant?.name ?? null;
    const tenantUnit = selectedTenant
        ? [selectedTenant.floor, selectedTenant.block, selectedTenant.unit_number].filter(Boolean).join(' / ') || null
        : null;
    const kegiatanMeta = KEGIATAN_TYPES.find((t) => t.value === data.kegiatan_type) ?? null;
    const categoryKey = isPameran
        ? 'pameran'
        : isKegiatan ? 'kegiatan' : isParkir ? 'parkir' : isCustomer ? 'customer' : locationType === 'tenant' ? 'tenant' : 'vendor';
    const categoryLabel = isPameran
        ? 'Pameran / Open Counter'
        : isKegiatan ? 'Kegiatan' : isParkir ? 'Parkir' : isCustomer ? 'Customer Isi Form' : locationType === 'tenant' ? 'Tenant' : 'Vendor';
    const categoryColor = PERMIT_CATEGORY_META[categoryKey].color;
    const locationDetail = isPameran
        ? [tenantName, data.stand_name].filter(Boolean).join(' — ') || '—'
        : (isKegiatan || isParkir || isCustomer)
        ? [tenantName, tenantUnit].filter(Boolean).join(' — ') || '—'
        : locationType === 'tenant'
        ? tenantName ?? '—'
        : data.contractor_company || '—';
    const nomorHint = isPameran
        ? 'kode E&P'
        : isKegiatan
        ? (kegiatanMeta ? `kode ${kegiatanMeta.code}` : 'kode EVT/MTG/STO/TRN')
        : isParkir
        ? 'kode PRK'
        : isCustomer
        ? 'kode CST'
        : (data.activity_types.includes('pameran') ? 'kode E&P' : 'kode TC');
    const workerCount = parseInt(data.worker_count, 10) || 0;
    const fmtGood = (g) => [(g.description ?? '').trim(), [(g.quantity_note ?? '').trim(), (g.unit ?? '').trim()].filter(Boolean).join(' ')].filter(Boolean).join(' — ');
    const lightNames = data.goods_light.map(fmtGood).filter(Boolean);
    const heavyNames = data.goods_heavy.map(fmtGood).filter(Boolean);
    const goodNames = isPameran ? [...lightNames, ...heavyNames] : data.goods.map(fmtGood).filter(Boolean);
    const deptNames = departments.filter((d) => data.accompanying_department_ids.includes(d.id)).map((d) => d.name);
    const approvalSteps = isPameran
        ? ['Marketing', 'Keuangan', 'Building Service', 'Security']
        : isCustomer
        ? ['Tenancy (Otomatis)']
        : isParkir
        ? ['Supervisor Tenant (Otomatis)', 'Manager Cabang']
        : isKegiatan
        ? ['Tenancy (Otomatis)', 'Manager Tenant']
        : ['Tenancy (Otomatis)', ...(data.needs_manager_approval ? ['Manager Tenant'] : []), 'Building Service', 'Security'];
    const approvalPath = approvalSteps.join(' › ');
    const modeOptions = [
        { value: 'kerja', code: 'TC', label: 'Kerja', desc: 'Tenant / vendor', Icon: IconWrench },
        { value: 'kegiatan', code: 'EVT', label: 'Kegiatan', desc: 'Event, meeting, stock, training', Icon: IconCalendarEvent },
        { value: 'pameran', code: 'E&P', label: 'Pameran', desc: 'Open counter', Icon: IconStorefront },
        { value: 'parkir', code: 'PRK', label: 'Parkir', desc: 'Langganan bulanan', Icon: IconCar },
        { value: 'customer', code: 'CST', label: 'Customer', desc: 'Tagihan customer', Icon: IconFileText },
    ].filter((opt) => opt.value !== 'pameran' || canCreatePameran);

    const steps = isPameran ? MARKETING_STEPS : isKegiatan ? KEGIATAN_STEPS : isParkir ? PARKIR_STEPS : isCustomer ? CUSTOMER_STEPS : STEPS;
    const formTitle = isPameran ? 'Ajukan Izin Pameran / Open Counter' : isKegiatan ? 'Ajukan Surat Izin Kegiatan' : isParkir ? 'Ajukan Surat Langganan Parkir' : isCustomer ? 'Customer Isi Form' : 'Ajukan Surat Izin Kerja';
    const formSubtitle = isPameran
        ? (canChooseMode ? 'Mode pameran — nomor E&P otomatis, approval Marketing › Keuangan › BS › Security' : 'Form khusus Marketing — nomor E&P otomatis, approval Marketing › Keuangan › BS › Security')
        : isKegiatan
        ? 'Mode kegiatan — nomor EVT/MTG/STO/TRN otomatis, Tenancy auto-approve › Manager Tenant'
        : isParkir
        ? 'Mode parkir — nomor PRK otomatis, Supervisor Tenant auto-approve › Manager Cabang'
        : isCustomer
        ? 'Mode Customer Isi Form — nomor CST otomatis, Tenancy auto-approve (langsung selesai)'
        : 'Mode kerja — nomor TC otomatis, Tenancy auto-approve › Building Service › Security';

    return (
        <>
            <Head title={formTitle} />
            <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-4 sm:px-8 sm:py-6">
                <PageHeader
                    eyebrow="Perizinan Operasional"
                    title={formTitle}
                    description={formSubtitle}
                    actions={
                        <Button type="button" variant="secondary" onClick={() => router.visit('/permit-requests')}>
                            Batal
                        </Button>
                    }
                />

                {canChooseMode && (
                    <div className="mb-5">
                        <p id="mode-switcher-label" className="mb-2 text-[11px] font-bold uppercase tracking-widest text-slate-500">
                            Jenis Pengajuan
                        </p>
                        <div
                            className={`surface-strip rounded-lg overflow-hidden grid grid-cols-2 ${
                                modeOptions.length === 5 ? 'sm:grid-cols-3 lg:grid-cols-5' : 'lg:grid-cols-4'
                            } divide-y divide-slate-100 sm:divide-y-0 sm:divide-x sm:divide-slate-200/80`}
                            role="group"
                            aria-labelledby="mode-switcher-label"
                        >
                            {modeOptions.map((opt) => {
                                const active = activeMode === opt.value;
                                const hasDraft = !active && Boolean(dirtyModes[opt.value]);
                                const ModeIcon = opt.Icon;
                                return (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        aria-pressed={active}
                                        onClick={() => switchMode(opt.value)}
                                        title={hasDraft ? 'Draft tersimpan sementara' : undefined}
                                        className={`group relative flex items-center gap-3 px-4 py-3 text-left transition-colors focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-[#1B365D] ${
                                            active
                                                ? 'bg-white'
                                                : 'bg-white hover:bg-zinc-50'
                                        }`}
                                    >
                                        <span
                                            aria-hidden="true"
                                            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors ${
                                                active
                                                    ? 'bg-[#1B365D] text-white'
                                                    : 'border border-[#E4E4E7] bg-white text-slate-500 group-hover:border-[#D4D4D8] group-hover:text-slate-700'
                                            }`}
                                        >
                                            <ModeIcon className="h-4.5 w-4.5" />
                                        </span>
                                        <span className="min-w-0 flex-1">
                                            <span className="flex items-center gap-1.5">
                                                <span className={`text-sm font-semibold truncate ${active ? 'text-slate-900' : 'text-slate-700'}`}>
                                                    {opt.label}
                                                </span>
                                                <span
                                                    className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wide ${
                                                        active
                                                            ? 'bg-[#1B365D]/10 text-[#1B365D]'
                                                            : 'border border-[#E4E4E7] bg-white text-slate-500'
                                                    }`}
                                                >
                                                    {opt.code}
                                                </span>
                                                {hasDraft && (
                                                    <span
                                                        className="ml-auto h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500"
                                                        aria-label="Draft tersimpan"
                                                    />
                                                )}
                                            </span>
                                            <span className="mt-0.5 block truncate text-[11px] text-slate-500">{opt.desc}</span>
                                        </span>
                                        {active && (
                                            <span aria-hidden="true" className="absolute inset-x-0 bottom-0 h-0.5 bg-[#1B365D]" />
                                        )}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                <form onSubmit={submit}>
                    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_320px]">
                        {/* Kolom kiri — stepper */}
                        <div className="min-w-0">
                            <StepIndicator
                                steps={steps}
                                currentStep={step}
                                onSelect={unlocked ? goToStep : null}
                                hint={!unlocked && !isPameran ? 'Lengkapi langkah 1 terlebih dahulu untuk membuka lompatan antar langkah.' : null}
                            />

                            {Object.keys(errors).length > 0 && (
                                <ErrorSummary errors={errors} onJump={goToStep} isMarketingLocked={isPameran} isKegiatan={isKegiatan} isParkir={isParkir} isCustomer={isCustomer} />
                            )}

                            <StepPanel stepKey={`${activeMode}-${step}`}>
                                {isPameran && step === 1 && (
                                    <FormSection title="Tenant & Stand" description="Khusus penyewa umum Open Counter">
                                        <div className="mb-4">
                                            <Badge color={PERMIT_CATEGORY_META.pameran.color}>Pameran / Open Counter — terkunci</Badge>
                                        </div>
                                        <FormField label="Pilih Tenant Open Counter" error={clientErrors.tenant_id || errors.tenant_id} required>
                                            <SearchableSelect
                                                value={data.tenant_id}
                                                onChange={(e) => setData('tenant_id', e.target.value)}
                                                options={tenantOptions}
                                                placeholder="Ketik untuk cari tenant Open Counter..."
                                                error={clientErrors.tenant_id || errors.tenant_id}
                                            />
                                        </FormField>
                                        <FormField label="Nama Stand" error={clientErrors.stand_name || errors.stand_name} required>
                                            <TextInput value={data.stand_name} onChange={(e) => setData('stand_name', e.target.value)} placeholder="cth. Stand UMKM Kopi" />
                                        </FormField>
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                            <FormField label="Lokasi Stand" error={errors.floor_snapshot}>
                                                <TextInput value={data.floor_snapshot} onChange={(e) => setData('floor_snapshot', e.target.value)} placeholder="Lantai / area" />
                                            </FormField>
                                            <FormField label="Blok" error={errors.block_snapshot}>
                                                <TextInput value={data.block_snapshot} onChange={(e) => setData('block_snapshot', e.target.value)} placeholder="Blok" />
                                            </FormField>
                                            <FormField label="No. Stand" error={errors.unit_number_snapshot}>
                                                <TextInput value={data.unit_number_snapshot} onChange={(e) => setData('unit_number_snapshot', e.target.value)} placeholder="No." />
                                            </FormField>
                                        </div>
                                    </FormSection>
                                )}
                                {isParkir && step === 1 && (
                                    <FormSection title="Tenant & Kendaraan" description="Unit terisi otomatis dari tenancy aktif">
                                        <div className="mb-4">
                                            <Badge color={PERMIT_CATEGORY_META.parkir.color}>Langganan Parkir</Badge>
                                        </div>
                                        <FormField label="Pilih Tenant" error={clientErrors.tenant_id || errors.tenant_id} required>
                                            <SearchableSelect
                                                value={data.tenant_id}
                                                onChange={(e) => setData('tenant_id', e.target.value)}
                                                options={tenantOptions}
                                                placeholder="Ketik untuk cari tenant..."
                                                error={clientErrors.tenant_id || errors.tenant_id}
                                            />
                                        </FormField>
                                        <FormField label="Unit (otomatis dari master)">
                                            <TextInput value={tenantUnit ?? ''} placeholder="Pilih tenant untuk melihat unit" readOnly disabled />
                                        </FormField>
                                        <FormField label="NOPOL" error={clientErrors.vehicle_plate || errors.vehicle_plate} required hint="cth. DA 1234 AB">
                                            <TextInput
                                                value={data.vehicle_plate}
                                                onChange={(e) => setData('vehicle_plate', e.target.value.toUpperCase())}
                                                placeholder="Nomor polisi kendaraan"
                                                className="uppercase font-mono"
                                            />
                                        </FormField>
                                        <FormField label="Jenis Kendaraan" error={clientErrors.vehicle_type || errors.vehicle_type} required>
                                            <div className="grid grid-cols-2 gap-2.5 mt-1">
                                                {[
                                                    { value: 'mobil', label: 'MOBIL (R4)' },
                                                    { value: 'motor', label: 'MOTOR (R2)' },
                                                ].map((type) => (
                                                    <button
                                                        key={type.value}
                                                        type="button"
                                                        onClick={() => setData('vehicle_type', type.value)}
                                                        aria-pressed={data.vehicle_type === type.value}
                                                        className={`px-4 py-3 rounded-lg border text-sm font-semibold transition-all focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                                            data.vehicle_type === type.value
                                                                ? 'border-[#1B365D] bg-[#1B365D]/[0.04] text-[#1B365D] ring-1 ring-[#1B365D]/15'
                                                                : 'border-slate-200 text-slate-600 hover:border-slate-300 hover:bg-slate-50'
                                                        }`}
                                                    >
                                                        {type.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </FormField>
                                    </FormSection>
                                )}
                                {isCustomer && step === 1 && (
                                    <FormSection title="Identitas Perusahaan" description="Isi sesuai data resmi perusahaan untuk kebutuhan invoice dan faktur pajak.">
                                        <FormField label="Nama Perusahaan PT/CV" error={clientErrors.customer_company_name || errors.customer_company_name} required>
                                            <TextInput value={data.customer_company_name} onChange={(e) => setData('customer_company_name', e.target.value)} placeholder="Nama perusahaan sesuai dokumen legal" />
                                        </FormField>
                                        <FormField label="Alamat Pengiriman Invoice" error={clientErrors.customer_invoice_address || errors.customer_invoice_address} required>
                                            <Textarea value={data.customer_invoice_address} onChange={(e) => setData('customer_invoice_address', e.target.value)} rows={3} />
                                        </FormField>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <FormField label="No. Telp/HP Perusahaan" error={clientErrors.customer_company_phone || errors.customer_company_phone} required>
                                                <TextInput value={data.customer_company_phone} onChange={(e) => setData('customer_company_phone', e.target.value)} />
                                            </FormField>
                                            <FormField label="Hubungan Tenant" error={errors.customer_tenant_relation}>
                                                <SearchableSelect
                                                    value={data.tenant_id}
                                                    onChange={(e) => {
                                                        const tenant = currentTenants.find((item) => String(item.id) === e.target.value);
                                                        setData((prev) => ({ ...prev, tenant_id: e.target.value, customer_tenant_relation: tenant?.name ?? '' }));
                                                    }}
                                                    options={tenantOptions}
                                                    placeholder="Opsional — pilih tenant terkait"
                                                />
                                            </FormField>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                            <FormField label="No. NPWP Perusahaan" error={errors.customer_npwp_number}>
                                                <TextInput value={data.customer_npwp_number} onChange={(e) => setData('customer_npwp_number', e.target.value)} />
                                            </FormField>
                                            <FormField label="Nama di NPWP" error={errors.customer_npwp_name}>
                                                <TextInput value={data.customer_npwp_name} onChange={(e) => setData('customer_npwp_name', e.target.value)} />
                                            </FormField>
                                            <FormField label="Alamat di NPWP" error={errors.customer_npwp_address}>
                                                <TextInput value={data.customer_npwp_address} onChange={(e) => setData('customer_npwp_address', e.target.value)} />
                                            </FormField>
                                        </div>
                                    </FormSection>
                                )}
                                {isCustomer && step === 2 && (
                                    <>
                                        <FormSection title="Data PIC" description="Penanggung jawab yang dapat dihubungi terkait tagihan.">
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                <FormField label="Nama PIC" error={clientErrors.customer_pic_name || errors.customer_pic_name} required>
                                                    <TextInput value={data.customer_pic_name} onChange={(e) => setData('customer_pic_name', e.target.value)} />
                                                </FormField>
                                                <FormField label="Jabatan" error={clientErrors.customer_pic_position || errors.customer_pic_position} required>
                                                    <TextInput value={data.customer_pic_position} onChange={(e) => setData('customer_pic_position', e.target.value)} />
                                                </FormField>
                                                <FormField label="No. KTP" error={clientErrors.customer_pic_ktp || errors.customer_pic_ktp} required>
                                                    <TextInput value={data.customer_pic_ktp} onChange={(e) => setData('customer_pic_ktp', e.target.value)} />
                                                </FormField>
                                                <FormField label="No. Telp/HP" error={clientErrors.customer_pic_phone || errors.customer_pic_phone} required>
                                                    <TextInput value={data.customer_pic_phone} onChange={(e) => setData('customer_pic_phone', e.target.value)} />
                                                </FormField>
                                                <FormField label="E-mail" error={clientErrors.customer_pic_email || errors.customer_pic_email} required>
                                                    <TextInput type="email" value={data.customer_pic_email} onChange={(e) => setData('customer_pic_email', e.target.value)} />
                                                </FormField>
                                            </div>
                                        </FormSection>
                                        <FormSection title="Rincian Tagihan & Administrasi">
                                            <FormField label="Keterangan Tagihan" error={clientErrors.customer_billing_description || errors.customer_billing_description} required>
                                                <Textarea value={data.customer_billing_description} onChange={(e) => setData('customer_billing_description', e.target.value)} rows={2} />
                                            </FormField>
                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                                <FormField label="Nominal (di luar PPN)" error={clientErrors.customer_amount || errors.customer_amount} required>
                                                    <TextInput type="number" min="0" step="0.01" value={data.customer_amount} onChange={(e) => setData('customer_amount', e.target.value)} />
                                                </FormField>
                                                <FormField label="Kota" error={clientErrors.customer_city || errors.customer_city} required>
                                                    <TextInput value={data.customer_city} onChange={(e) => setData('customer_city', e.target.value)} />
                                                </FormField>
                                                <FormField label="Tanggal" error={clientErrors.customer_request_date || errors.customer_request_date} required>
                                                    <DateInput value={data.customer_request_date} onChange={(e) => { setData('customer_request_date', e.target.value); setData('request_date', e.target.value); }} />
                                                </FormField>
                                            </div>
                                            <FormField label="Catatan" error={errors.customer_notes}>
                                                <Textarea value={data.customer_notes} onChange={(e) => setData('customer_notes', e.target.value)} rows={2} />
                                            </FormField>
                                        </FormSection>
                                    </>
                                )}
                                {isCustomer && step === 3 && (
                                    <>
                                        <FormSection title="Identitas Customer" description="Data legal & alamat penagihan" action={<UbahButton step={1} onJump={goToStep} />}>
                                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                                                <ReviewRow label="Kategori" value={<Badge color={PERMIT_CATEGORY_META.customer.color}>Customer Isi Form</Badge>} />
                                                <ReviewRow label="Perusahaan" value={data.customer_company_name || '—'} />
                                                <ReviewRow label="Alamat Invoice" value={data.customer_invoice_address || '—'} className="sm:col-span-2" />
                                                <ReviewRow label="No. Telp/HP Perusahaan" value={data.customer_company_phone || '—'} />
                                                <ReviewRow label="Tenant Terkait" value={tenantName || '—'} />
                                                {(data.customer_npwp_number || data.customer_npwp_name || data.customer_npwp_address) && (
                                                    <>
                                                        <ReviewRow label="No. NPWP" value={data.customer_npwp_number || '—'} />
                                                        <ReviewRow label="Nama di NPWP" value={data.customer_npwp_name || '—'} />
                                                        <ReviewRow label="Alamat di NPWP" value={data.customer_npwp_address || '—'} className="sm:col-span-2" />
                                                    </>
                                                )}
                                            </dl>
                                        </FormSection>
                                        <FormSection title="PIC & Rincian Tagihan" action={<UbahButton step={2} onJump={goToStep} />}>
                                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                                                <ReviewRow label="Nomor Surat" value={`Otomatis saat diajukan (${nomorHint})`} />
                                                <ReviewRow label="Nama PIC" value={data.customer_pic_name || '—'} />
                                                <ReviewRow label="Jabatan PIC" value={data.customer_pic_position || '—'} />
                                                <ReviewRow label="No. KTP PIC" value={data.customer_pic_ktp || '—'} />
                                                <ReviewRow label="No. Telp/HP PIC" value={data.customer_pic_phone || '—'} />
                                                <ReviewRow label="E-mail PIC" value={data.customer_pic_email || '—'} />
                                                <ReviewRow label="Keterangan Tagihan" value={data.customer_billing_description || '—'} className="sm:col-span-2" />
                                                <ReviewRow
                                                    label="Nominal di luar PPN"
                                                    value={<span className="font-mono tabular-nums">{formatCurrencyIDR(data.customer_amount) ?? '—'}</span>}
                                                />
                                                <ReviewRow label="Kota & Tanggal" value={[data.customer_city, data.customer_request_date].filter(Boolean).join(', ') || '—'} />
                                                <ReviewRow label="Catatan" value={data.customer_notes || '—'} className="sm:col-span-2" />
                                            </dl>
                                            <p className="text-xs text-slate-500 mt-5 pt-4 border-t border-slate-100 leading-relaxed">
                                                Periksa kembali data di atas. Setelah diajukan, formulir diproses melalui {approvalPath}.
                                            </p>
                                        </FormSection>
                                    </>
                                )}
                                {isParkir && step === 2 && (
                                    <FormSection title="Pemohon" description="Data pemohon dan penanggung jawab">
                                        <FormField label="Tanggal Pengajuan" error={clientErrors.request_date || errors.request_date} required>
                                            <DateInput value={data.request_date} onChange={(e) => setData('request_date', e.target.value)} />
                                        </FormField>
                                        <FormField label="Nama Penanggung Jawab" error={clientErrors.pic_name || errors.pic_name} required>
                                            <TextInput value={data.pic_name} onChange={(e) => setData('pic_name', e.target.value)} autoComplete="name" placeholder="Nama lengkap penanggung jawab" />
                                        </FormField>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <FormField label="Nama Pemohon" error={clientErrors.applicant_name || errors.applicant_name} required>
                                                <TextInput value={data.applicant_name} onChange={(e) => setData('applicant_name', e.target.value)} autoComplete="name" placeholder="Nama lengkap pemohon" />
                                            </FormField>
                                            <FormField label="Jabatan" error={clientErrors.applicant_position || errors.applicant_position} required>
                                                <TextInput value={data.applicant_position} onChange={(e) => setData('applicant_position', e.target.value)} placeholder="cth. Store Manager" />
                                            </FormField>
                                        </div>
                                        <p className="flex items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-xs text-slate-600">
                                            <span>
                                                Nomor surat dibuat otomatis saat diajukan (<span className="font-mono font-semibold text-slate-800">{nomorHint}</span>). Alur approval: {approvalPath}.
                                            </span>
                                        </p>
                                    </FormSection>
                                )}
                                {isParkir && step === 3 && (
                                    <>
                                        <FormSection title="Tenant & Kendaraan" action={<UbahButton step={1} onJump={goToStep} />}>
                                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                                                <ReviewRow label="Kategori" value={<Badge color={PERMIT_CATEGORY_META.parkir.color}>Parkir</Badge>} />
                                                <ReviewRow label="Tenant" value={tenantName ?? '—'} />
                                                <ReviewRow label="Unit" value={tenantUnit ?? '—'} />
                                                <ReviewRow label="NOPOL" value={<span className="font-mono">{data.vehicle_plate || '—'}</span>} />
                                                <ReviewRow label="Jenis Kendaraan" value={data.vehicle_type === 'motor' ? 'MOTOR (R2)' : data.vehicle_type === 'mobil' ? 'MOBIL (R4)' : '—'} />
                                            </dl>
                                        </FormSection>
                                        <FormSection title="Pemohon" action={<UbahButton step={2} onJump={goToStep} />}>
                                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                                                <ReviewRow label="Nomor Surat" value={`Otomatis saat diajukan (${nomorHint})`} />
                                                <ReviewRow label="Tanggal Pengajuan" value={data.request_date || '—'} />
                                                <ReviewRow label="Penanggung Jawab" value={data.pic_name || '—'} />
                                                <ReviewRow label="Nama Pemohon" value={data.applicant_name || '—'} />
                                                <ReviewRow label="Jabatan" value={data.applicant_position || '—'} />
                                            </dl>
                                            <p className="text-xs text-slate-500 mt-5 pt-4 border-t border-slate-100 leading-relaxed">
                                                Periksa kembali data di atas. Setelah diajukan, form parkir diproses melalui {approvalPath}.
                                            </p>
                                        </FormSection>
                                    </>
                                )}
                                {isKegiatan && step === 1 && (
                                    <FormSection title="Tenant & Kegiatan" description="Unit terisi otomatis dari master tenant">
                                        <div className="mb-4">
                                            <Badge color={PERMIT_CATEGORY_META.kegiatan.color}>Kegiatan — terkunci</Badge>
                                        </div>
                                        <FormField label="Pilih Tenant" error={clientErrors.tenant_id || errors.tenant_id} required>
                                            <SearchableSelect
                                                value={data.tenant_id}
                                                onChange={(e) => setData('tenant_id', e.target.value)}
                                                options={tenantOptions}
                                                placeholder="Ketik untuk cari tenant..."
                                                error={clientErrors.tenant_id || errors.tenant_id}
                                            />
                                        </FormField>
                                        <FormField label="Unit (otomatis dari master)">
                                            <TextInput value={tenantUnit ?? ''} placeholder="Pilih tenant untuk melihat unit" readOnly disabled />
                                        </FormField>
                                        <FormField label="Jenis Kegiatan" error={clientErrors.kegiatan_type || errors.kegiatan_type} required>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mt-1">
                                                {KEGIATAN_TYPES.map((type) => (
                                                    <button
                                                        key={type.value}
                                                        type="button"
                                                        onClick={() => setData('kegiatan_type', type.value)}
                                                        aria-pressed={data.kegiatan_type === type.value}
                                                        className={`flex flex-col items-start gap-1 px-4 py-3 rounded-lg border text-left transition-all focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                                            data.kegiatan_type === type.value
                                                                ? 'border-[#1B365D] bg-[#1B365D]/[0.04] ring-1 ring-[#1B365D]/15'
                                                                : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                                                        }`}
                                                    >
                                                        <span className={`text-sm font-semibold ${data.kegiatan_type === type.value ? 'text-[#1B365D]' : 'text-slate-700'}`}>{type.label}</span>
                                                        <span className="text-[11px] text-slate-500">Nomor otomatis <span className="font-mono font-semibold">{type.code}</span></span>
                                                    </button>
                                                ))}
                                            </div>
                                        </FormField>
                                        <FormField label={kegiatanMeta?.nameLabel ?? 'Nama Kegiatan'} error={clientErrors.event_name || errors.event_name} required>
                                            <TextInput value={data.event_name} onChange={(e) => setData('event_name', e.target.value)} placeholder={kegiatanMeta?.namePlaceholder ?? 'cth. Nama kegiatan'} />
                                        </FormField>
                                        <p className="flex items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-xs text-slate-600">
                                            <span>
                                                Nomor surat dibuat otomatis saat diajukan (<span className="font-mono font-semibold text-slate-800">{nomorHint}</span>).
                                            </span>
                                        </p>
                                    </FormSection>
                                )}
                                {isKegiatan && step === 2 && (
                                    <FormSection title="Jadwal & Area" description="Waktu dan lokasi pelaksanaan kegiatan">
                                        <FormField
                                            label="Periode & Jam Kegiatan"
                                            error={clientErrors.work_start_date || errors.work_start_date || clientErrors.work_end_date || errors.work_end_date || errors.work_start_time || errors.work_end_time}
                                            required
                                        >
                                            <DateRangeInput
                                                showTime
                                                startDate={data.work_start_date}
                                                endDate={data.work_end_date}
                                                startTime={data.work_start_time}
                                                endTime={data.work_end_time}
                                                timePresets={PERMIT_TIME_PRESETS}
                                                startPlaceholder="Tanggal mulai"
                                                endPlaceholder="Tanggal selesai"
                                                presets={buildDurationRangePresets([1, 2, 3, 7, 14])}
                                                error={Boolean(clientErrors.work_start_date || errors.work_start_date || clientErrors.work_end_date || errors.work_end_date || errors.work_start_time || errors.work_end_time)}
                                                onChange={({ start, end, startTime, endTime }) => {
                                                    setData((prev) => ({
                                                        ...prev,
                                                        work_start_date: start,
                                                        work_end_date: end,
                                                        work_start_time: startTime,
                                                        work_end_time: endTime,
                                                    }));
                                                    setClientErrors((prev) => ({
                                                        ...prev,
                                                        work_start_date: undefined,
                                                        work_end_date: undefined,
                                                        work_start_time: undefined,
                                                        work_end_time: undefined,
                                                    }));
                                                }}
                                            />
                                        </FormField>
                                        <FormField label="Area Event" error={clientErrors.event_area || errors.event_area} required hint="cth. Atrium utama lantai GF">
                                            <TextInput value={data.event_area} onChange={(e) => setData('event_area', e.target.value)} placeholder="cth. Atrium utama lantai GF" />
                                        </FormField>
                                        <FormField label="Penanggung Jawab" error={clientErrors.pic_name || errors.pic_name} required>
                                            <TextInput value={data.pic_name} onChange={(e) => setData('pic_name', e.target.value)} autoComplete="name" placeholder="Nama lengkap penanggung jawab" />
                                        </FormField>
                                        <FormField label="Keterangan" error={errors.notes}>
                                            <Textarea value={data.notes} onChange={(e) => setData('notes', e.target.value)} rows={2} />
                                        </FormField>
                                    </FormSection>
                                )}
                                {isKegiatan && step === 3 && (
                                    <>
                                        <FormSection title="Tenant & Kegiatan" description="Kategori: Kegiatan" action={<UbahButton step={1} onJump={goToStep} />}>
                                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                                                <ReviewRow label="Kategori" value={<Badge color={PERMIT_CATEGORY_META.kegiatan.color}>Kegiatan</Badge>} />
                                                <ReviewRow label="Jenis" value={kegiatanMeta ? `${kegiatanMeta.label} (${kegiatanMeta.code})` : '—'} />
                                                <ReviewRow label="Tenant" value={tenantName ?? '—'} />
                                                <ReviewRow label="Unit" value={tenantUnit ?? '—'} />
                                                <ReviewRow label={kegiatanMeta?.nameLabel ?? 'Nama Kegiatan'} value={data.event_name || '—'} className="sm:col-span-2" />
                                            </dl>
                                        </FormSection>
                                        <FormSection title="Jadwal & Area" action={<UbahButton step={2} onJump={goToStep} />}>
                                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                                                <ReviewRow label="Nomor Surat" value={`Otomatis saat diajukan (${nomorHint})`} />
                                                <ReviewRow label="Tanggal" value={formatDateRange(data.work_start_date, data.work_end_date)} />
                                                <ReviewRow label="Jam" value={formatTimeRange(data.work_start_time, data.work_end_time)} />
                                                <ReviewRow label="Area Event" value={data.event_area || '—'} />
                                                <ReviewRow label="Penanggung Jawab" value={data.pic_name || '—'} />
                                                <ReviewRow label="Keterangan" value={data.notes || '—'} className="sm:col-span-2" />
                                            </dl>
                                            <p className="text-xs text-slate-500 mt-5 pt-4 border-t border-slate-100 leading-relaxed">
                                                Periksa kembali data di atas. Setelah diajukan, surat izin kegiatan diproses melalui {approvalPath}.
                                            </p>
                                        </FormSection>
                                    </>
                                )}
                                {!isPameran && !isKegiatan && !isParkir && !isCustomer && step === 1 && (
                                    <>
                                    <FormSection title="Kategori">
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-4">
                                            {[
                                                {
                                                    value: 'tenant',
                                                    label: 'Tenant',
                                                    desc: 'Izin atas nama tenant terdaftar di mall',
                                                    Icon: IconStorefront,
                                                },
                                                {
                                                    value: 'vendor',
                                                    label: 'Vendor',
                                                    desc: 'Kontraktor / perusahaan eksternal',
                                                    Icon: IconBriefcase,
                                                },
                                            ].map((opt) => {
                                                const CategoryIcon = opt.Icon;
                                                const active = locationType === opt.value;
                                                return (
                                                    <button
                                                        key={opt.value}
                                                        type="button"
                                                        onClick={() => selectLocationType(opt.value)}
                                                        aria-pressed={active}
                                                        className={`flex items-center gap-3 px-4 py-3 rounded-lg border text-left transition-all focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                                            active
                                                                ? 'border-[#1B365D] bg-[#1B365D]/[0.04] ring-1 ring-[#1B365D]/15'
                                                                : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                                                        }`}
                                                    >
                                                        <span className={`w-10 h-10 shrink-0 rounded-lg flex items-center justify-center transition-colors ${active ? 'bg-[#1B365D] text-white' : 'border border-[#E4E4E7] bg-white text-slate-500'}`}>
                                                            <CategoryIcon className="w-5 h-5" aria-hidden="true" />
                                                        </span>
                                                        <span className="min-w-0">
                                                            <span className={`block text-sm font-semibold ${active ? 'text-[#1B365D]' : 'text-slate-700'}`}>{opt.label}</span>
                                                            <span className="block text-xs text-slate-500 truncate">{opt.desc}</span>
                                                        </span>
                                                        {active && (
                                                            <span className="ml-auto w-5 h-5 shrink-0 rounded-full bg-emerald-600 text-white flex items-center justify-center" aria-hidden="true">
                                                                <IconCheck className="w-3 h-3" />
                                                            </span>
                                                        )}
                                                    </button>
                                                );
                                            })}
                                        </div>

                                        {locationType === 'tenant' && (
                                            <FormField label="Pilih Tenant" error={clientErrors.tenant_id} required>
                                                <SearchableSelect
                                                    value={data.tenant_id}
                                                    onChange={(e) => setData('tenant_id', e.target.value)}
                                                    options={tenantOptions}
                                                    placeholder="Ketik untuk cari tenant..."
                                                    error={clientErrors.tenant_id}
                                                />
                                            </FormField>
                                        )}

                                        {locationType === 'vendor' && (
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                <FormField label="Nama Perusahaan" error={clientErrors.contractor_company} required>
                                                    <TextInput value={data.contractor_company} onChange={(e) => setData('contractor_company', e.target.value)} />
                                                </FormField>
                                                <FormField label="Penanggung Jawab" error={clientErrors.contractor_pic} required>
                                                    <TextInput value={data.contractor_pic} onChange={(e) => setData('contractor_pic', e.target.value)} />
                                                </FormField>
                                                <FormField label="Alamat" error={errors.contractor_address} className="sm:col-span-2">
                                                    <Textarea value={data.contractor_address} onChange={(e) => setData('contractor_address', e.target.value)} rows={2} />
                                                </FormField>
                                                <FormField label="Telp/HP/Fax" error={clientErrors.contractor_phone} required>
                                                    <TextInput value={data.contractor_phone} onChange={(e) => setData('contractor_phone', e.target.value)} />
                                                </FormField>
                                            </div>
                                        )}
                                    </FormSection>
                                    <FormSection title="Detail Permohonan">
                                        <p className="flex items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-xs text-slate-600 mb-4">
                                            <span>
                                                Nomor surat dibuat otomatis saat diajukan (<span className="font-mono font-semibold text-slate-800">{nomorHint}</span>).
                                            </span>
                                        </p>
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <FormField label="Nama Penanggung Jawab" error={errors.pic_name}>
                                                <TextInput value={data.pic_name} onChange={(e) => setData('pic_name', e.target.value)} autoComplete="name" placeholder="Nama lengkap PIC" />
                                            </FormField>
                                            <FormField label="Telepon PIC" error={errors.pic_phone}>
                                                <TextInput type="tel" value={data.pic_phone} onChange={(e) => setData('pic_phone', e.target.value)} autoComplete="tel" inputMode="tel" placeholder="cth. 0812xxxxxxx" />
                                            </FormField>
                                        </div>
                                    </FormSection>
                                    </>
                                )}

                                {isPameran && step === 2 && (
                                    <FormSection title="Jadwal Pameran" description="Periode pelaksanaan + jam bongkar muat">
                                        <FormField
                                            label="Periode & Jam Bongkar Muat"
                                            hint="Pilih rentang tanggal beserta jam masuk dan keluar barang."
                                            error={clientErrors.work_start_date || errors.work_start_date || clientErrors.work_end_date || errors.work_end_date || errors.work_start_time || errors.work_end_time}
                                            required
                                        >
                                            <DateRangeInput
                                                showTime
                                                timeRequired
                                                startDate={data.work_start_date}
                                                endDate={data.work_end_date}
                                                startTime={data.work_start_time}
                                                endTime={data.work_end_time}
                                                startTimeLabel="Jam masuk barang"
                                                endTimeLabel="Jam keluar barang"
                                                timePresets={PERMIT_TIME_PRESETS}
                                                startPlaceholder="Periode mulai"
                                                endPlaceholder="Periode selesai"
                                                presets={buildDurationRangePresets([3, 7, 14, 30])}
                                                error={Boolean(clientErrors.work_start_date || errors.work_start_date || clientErrors.work_end_date || errors.work_end_date || errors.work_start_time || errors.work_end_time)}
                                                onChange={({ start, end, startTime, endTime }) => {
                                                    setData((prev) => ({
                                                        ...prev,
                                                        work_start_date: start,
                                                        work_end_date: end,
                                                        work_start_time: startTime,
                                                        work_end_time: endTime,
                                                    }));
                                                    setClientErrors((prev) => ({
                                                        ...prev,
                                                        work_start_date: undefined,
                                                        work_end_date: undefined,
                                                        work_start_time: undefined,
                                                        work_end_time: undefined,
                                                    }));
                                                }}
                                            />
                                        </FormField>
                                        <FormField label="Akses Masuk / Keluar" error={errors.access_route} hint="cth. Loading dock barat via koridor LG">
                                            <Textarea value={data.access_route} onChange={(e) => setData('access_route', e.target.value)} rows={2} />
                                        </FormField>
                                    </FormSection>
                                )}
                                {/* STEP 2 — Jadwal & Kegiatan */}
                                {!isPameran && !isKegiatan && !isParkir && !isCustomer && step === 2 && (
                                    <FormSection title="Jadwal & Kegiatan">
                                        <FormField label="Jenis Kegiatan" error={clientErrors.activity_types} required>
                                            <div className="space-y-4 mt-1">
                                                {activityGroups.map((group) => {
                                                    const picked = group.items.filter((t) => data.activity_types.includes(t.value)).length;
                                                    return (
                                                        <div key={group.label}>
                                                            <div className="flex items-center gap-2 mb-2">
                                                                <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{group.label}</p>
                                                                {picked > 0 && (
                                                                    <span className="inline-flex items-center px-1.5 py-0.5 text-[10px] font-semibold rounded-full bg-[#1B365D]/10 text-[#1B365D] tabular-nums">
                                                                        {picked} dipilih
                                                                    </span>
                                                                )}
                                                            </div>
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                                                {group.items.map((type) => (
                                                                    <Checkbox
                                                                        key={type.value}
                                                                        label={type.label}
                                                                        checked={data.activity_types.includes(type.value)}
                                                                        onChange={() => toggleActivityType(type.value)}
                                                                    />
                                                                ))}
                                                            </div>
                                                            {group.label === 'Proyek' && (
                                                                <p className="text-[11px] text-slate-400 mt-2">Fit Out dan Pull Out hanya bisa dipilih salah satu.</p>
                                                            )}
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </FormField>

                                        <FormField label="Jenis Pekerjaan" error={errors.job_type}>
                                            <TextInput value={data.job_type} onChange={(e) => setData('job_type', e.target.value)} />
                                        </FormField>

                                        <FormField
                                            label="Periode & Jam Pekerjaan"
                                            error={clientErrors.work_start_date || errors.work_start_date || clientErrors.work_end_date || errors.work_end_date || errors.work_start_time || errors.work_end_time}
                                            hint={
                                                durationRule.defaultDays === 30
                                                    ? 'Otomatis 30 hari ke depan (Fit Out — tanggal sebelum mulai terkunci, ke depan bebas).'
                                                    : durationRule.defaultDays === 14
                                                        ? 'Otomatis 14 hari ke depan (Pull Out — tanggal sebelum mulai terkunci, ke depan bebas).'
                                                        : 'Otomatis 7 hari — maksimal 7 hari dari tanggal mulai.'
                                            }
                                            required
                                        >
                                            <DateRangeInput
                                                key={`work-range-${durationRule.maxDays ?? 'open'}`}
                                                showTime
                                                startDate={data.work_start_date}
                                                endDate={data.work_end_date}
                                                startTime={data.work_start_time}
                                                endTime={data.work_end_time}
                                                timePresets={PERMIT_TIME_PRESETS}
                                                startPlaceholder="Tanggal mulai"
                                                endPlaceholder="Tanggal selesai"
                                                minDate={prefillDate && prefillDate < today ? prefillDate : today}
                                                maxDays={durationRule.maxDays}
                                                presets={buildDurationRangePresets(
                                                    durationRule.maxDays === 7
                                                        ? [2, 3, 5, 7]
                                                        : durationRule.defaultDays === 30
                                                            ? [7, 14, 30]
                                                            : durationRule.defaultDays === 14
                                                                ? [3, 7, 14]
                                                                : [3, 7, 14, 30]
                                                )}
                                                error={Boolean(clientErrors.work_start_date || errors.work_start_date || clientErrors.work_end_date || errors.work_end_date || clientErrors.work_start_time || errors.work_end_time)}
                                                onChange={({ start, end, startTime, endTime }) => {
                                                    endDateCustomizedRef.current = Boolean(end);
                                                    setData((prev) => ({
                                                        ...prev,
                                                        work_start_date: start,
                                                        work_end_date: end,
                                                        work_start_time: startTime,
                                                        work_end_time: endTime,
                                                    }));
                                                    setClientErrors((prev) => ({
                                                        ...prev,
                                                        work_start_date: undefined,
                                                        work_end_date: undefined,
                                                        work_start_time: undefined,
                                                        work_end_time: undefined,
                                                    }));
                                                }}
                                            />
                                        </FormField>

                                        <FormField label="Akses Masuk/Keluar" error={errors.access_route}>
                                            <Textarea value={data.access_route} onChange={(e) => setData('access_route', e.target.value)} rows={2} />
                                        </FormField>
                                    </FormSection>
                                )}

                                {isPameran && step === 3 && (
                                    <FormSection title="Barang Pameran" description="Pisah berat untuk cek loading dock security">
                                        {[
                                            { key: 'goods_light', title: 'Barang di bawah 100 kg' },
                                            { key: 'goods_heavy', title: 'Barang di atas 100 kg' },
                                        ].map(({ key, title }) => (
                                            <div key={key} className="mb-5 last:mb-0">
                                                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-3">{title}</h3>
                                                {data[key].map((good, idx) => (
                                                    <div key={idx} className="flex flex-col sm:flex-row gap-2 mb-2.5">
                                                        <TextInput
                                                            value={good.description}
                                                            onChange={(e) => updateExhibitionGood(key, idx, 'description', e.target.value)}
                                                            placeholder="Nama barang"
                                                            className="flex-1"
                                                        />
                                                        <div className="flex gap-2">
                                                            <TextInput
                                                                value={good.quantity_note}
                                                                onChange={(e) => updateExhibitionGood(key, idx, 'quantity_note', e.target.value)}
                                                                placeholder="Jumlah"
                                                                className="w-24 flex-1 sm:w-28 sm:flex-none"
                                                            />
                                                            <TextInput
                                                                value={good.unit}
                                                                onChange={(e) => updateExhibitionGood(key, idx, 'unit', e.target.value)}
                                                                placeholder="Satuan"
                                                                className="w-24 flex-1 sm:w-28 sm:flex-none"
                                                            />
                                                            {data[key].length > 1 && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => removeExhibitionGood(key, idx)}
                                                                    aria-label={`Hapus barang ${idx + 1}`}
                                                                    className="w-11 shrink-0 rounded-lg border border-red-200 text-red-500 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-400 min-h-[44px] flex items-center justify-center transition-colors"
                                                                >
                                                                    <IconTrash className="w-4 h-4" aria-hidden="true" />
                                                                </button>
                                                            )}
                                                        </div>
                                                    </div>
                                                ))}
                                                <Button type="button" variant="secondary" onClick={() => addExhibitionGood(key)} className="text-xs mt-1 inline-flex items-center gap-1.5">
                                                    <IconPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                                    Tambah Barang
                                                </Button>
                                            </div>
                                        ))}
                                    </FormSection>
                                )}
                                {/* STEP 3 — Pekerja & Barang */}
                                {!isPameran && !isKegiatan && !isParkir && !isCustomer && step === 3 && (
                                    <>
                                        <FormSection title="Jumlah Pekerja" description="Daftar nama & foto KTP dilengkapi Security saat pengecekan fisik di lapangan.">
                                            <div className="max-w-[240px]">
                                                <FormField label="Jumlah Orang" error={clientErrors.worker_count} required>
                                                    <div className="flex items-stretch gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => setData('worker_count', String(Math.max(0, (parseInt(data.worker_count, 10) || 0) - 1) || ''))}
                                                            aria-label="Kurangi jumlah pekerja"
                                                            className="w-11 shrink-0 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-[#1B365D] min-h-[44px] flex items-center justify-center transition-colors"
                                                        >
                                                            <IconMinus className="w-4 h-4" aria-hidden="true" />
                                                        </button>
                                                        <TextInput
                                                            type="number"
                                                            min={1}
                                                            value={data.worker_count}
                                                            onChange={(e) => setData('worker_count', e.target.value)}
                                                            placeholder="cth. 5"
                                                            className="text-center font-mono tabular-nums"
                                                        />
                                                        <button
                                                            type="button"
                                                            onClick={() => setData('worker_count', String((parseInt(data.worker_count, 10) || 0) + 1))}
                                                            aria-label="Tambah jumlah pekerja"
                                                            className="w-11 shrink-0 rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-300 focus-visible:outline-2 focus-visible:outline-[#1B365D] min-h-[44px] flex items-center justify-center transition-colors"
                                                        >
                                                            <IconPlus className="w-4 h-4" aria-hidden="true" />
                                                        </button>
                                                    </div>
                                                </FormField>
                                            </div>
                                        </FormSection>

                                        <FormSection title="Daftar Barang / Peralatan" description="Opsional — cantumkan material atau alat kerja yang dibawa masuk/keluar.">
                                            {data.goods.map((good, idx) => (
                                                <div key={idx} className="flex flex-col sm:flex-row gap-2 mb-2.5">
                                                    <TextInput
                                                        value={good.description}
                                                        onChange={(e) => updateGood(idx, 'description', e.target.value)}
                                                        placeholder="Nama barang / peralatan"
                                                        className="flex-1"
                                                    />
                                                    <div className="flex gap-2">
                                                        <TextInput
                                                            value={good.quantity_note}
                                                            onChange={(e) => updateGood(idx, 'quantity_note', e.target.value)}
                                                            placeholder="Jumlah"
                                                            className="w-24 flex-1 sm:w-28 sm:flex-none"
                                                        />
                                                        <TextInput
                                                            value={good.unit}
                                                            onChange={(e) => updateGood(idx, 'unit', e.target.value)}
                                                            placeholder="Satuan"
                                                            className="w-24 flex-1 sm:w-28 sm:flex-none"
                                                        />
                                                        {data.goods.length > 1 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => removeGood(idx)}
                                                                aria-label={`Hapus barang ${idx + 1}`}
                                                                className="w-11 shrink-0 rounded-lg border border-red-200 text-red-500 hover:bg-red-50 focus-visible:outline-2 focus-visible:outline-red-400 min-h-[44px] flex items-center justify-center transition-colors"
                                                            >
                                                                <IconTrash className="w-4 h-4" aria-hidden="true" />
                                                            </button>
                                                        )}
                                                    </div>
                                                </div>
                                            ))}
                                            <Button type="button" variant="secondary" onClick={addGood} className="text-xs mt-1 inline-flex items-center gap-1.5">
                                                <IconPlus className="w-3.5 h-3.5" aria-hidden="true" />
                                                Tambah Barang
                                            </Button>
                                        </FormSection>
                                    </>
                                )}

                                {isPameran && step === 4 && (
                                    <>
                                        <FormSection title="Penanggung Jawab" description="PIC penyewa pameran">
                                            <p className="flex items-center gap-2 rounded-lg border border-[#E4E4E7] bg-white px-3.5 py-2.5 text-xs text-slate-600 mb-4">
                                                <span>
                                                    Nomor surat dibuat otomatis saat diajukan (<span className="font-mono font-semibold text-slate-800">kode E&P</span>).
                                                </span>
                                            </p>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                <FormField label="Nama Penanggung Jawab" error={clientErrors.pic_name || errors.pic_name} required>
                                                    <TextInput value={data.pic_name} onChange={(e) => setData('pic_name', e.target.value)} />
                                                </FormField>
                                                <FormField label="No. Telepon" error={clientErrors.pic_phone || errors.pic_phone} required>
                                                    <TextInput value={data.pic_phone} onChange={(e) => setData('pic_phone', e.target.value)} />
                                                </FormField>
                                            </div>
                                        </FormSection>
                                        <FormSection title="Keterangan">
                                            <FormField label="Keterangan Tambahan" error={errors.notes}>
                                                <Textarea value={data.notes} onChange={(e) => setData('notes', e.target.value)} rows={2} />
                                            </FormField>
                                        </FormSection>
                                    </>
                                )}
                                {isPameran && step === 5 && (
                                    <>
                                        <FormSection title="Tenant & Stand" description="Kategori: Pameran / Open Counter" action={<UbahButton step={1} onJump={goToStep} />}>
                                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                                                <ReviewRow label="Kategori" value={<Badge color={PERMIT_CATEGORY_META.pameran.color}>Pameran / Open Counter</Badge>} />
                                                <ReviewRow label="Tenant" value={tenantName ?? '—'} />
                                                <ReviewRow label="Nama Stand" value={data.stand_name || '—'} />
                                                <ReviewRow label="Lokasi Stand" value={[data.floor_snapshot, data.block_snapshot, data.unit_number_snapshot].filter(Boolean).join(' / ') || '—'} />
                                            </dl>
                                        </FormSection>
                                        <FormSection title="Jadwal Pameran" action={<UbahButton step={2} onJump={goToStep} />}>
                                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                                                <ReviewRow label="Periode Pelaksanaan" value={formatDateRange(data.work_start_date, data.work_end_date)} />
                                                <ReviewRow label="Jam Masuk — Keluar Barang" value={formatTimeRange(data.work_start_time, data.work_end_time)} />
                                                <ReviewRow label="Akses Masuk / Keluar" value={data.access_route || '—'} className="sm:col-span-2" />
                                            </dl>
                                        </FormSection>
                                        <FormSection title={`Barang (${goodNames.length})`} action={<UbahButton step={3} onJump={goToStep} />}>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
                                                <div>
                                                    <h3 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Di bawah 100 kg ({lightNames.length})</h3>
                                                    {lightNames.length > 0 ? (
                                                        <ul className="list-disc list-inside space-y-1 text-slate-900 font-medium">
                                                            {lightNames.map((n, i) => <li key={`${n}-${i}`} className="truncate">{n}</li>)}
                                                        </ul>
                                                    ) : <p className="text-slate-400">Tidak ada.</p>}
                                                </div>
                                                <div>
                                                    <h3 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Di atas 100 kg ({heavyNames.length})</h3>
                                                    {heavyNames.length > 0 ? (
                                                        <ul className="list-disc list-inside space-y-1 text-slate-900 font-medium">
                                                            {heavyNames.map((n, i) => <li key={`${n}-${i}`} className="truncate">{n}</li>)}
                                                        </ul>
                                                    ) : <p className="text-slate-400">Tidak ada.</p>}
                                                </div>
                                            </div>
                                        </FormSection>
                                        <FormSection title="Penanggung Jawab & Nomor" action={<UbahButton step={4} onJump={goToStep} />}>
                                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                                                <ReviewRow label="Nomor Surat" value="Otomatis saat diajukan (E&P)" />
                                                <ReviewRow label="Penanggung Jawab" value={[data.pic_name, data.pic_phone].filter(Boolean).join(' — ') || '—'} />
                                                <ReviewRow label="Keterangan" value={data.notes || '—'} className="sm:col-span-2" />
                                            </dl>
                                            <p className="text-xs text-slate-500 mt-5 pt-4 border-t border-slate-100 leading-relaxed">
                                                Periksa kembali data di atas. Setelah diajukan, izin pameran diproses melalui {approvalPath} (dengan pengecekan fisik Security).
                                            </p>
                                        </FormSection>
                                    </>
                                )}
                                {/* STEP 4 — Pelengkap */}
                                {!isPameran && !isKegiatan && !isParkir && !isCustomer && step === 4 && (
                                    <>
                                    {locationType !== 'vendor' && (
                                        <FormSection title="Vendor / Kontraktor Eksternal">
                                            <Checkbox
                                                label="Melibatkan vendor/kontraktor eksternal"
                                                checked={data.is_external}
                                                onChange={(e) => setData('is_external', e.target.checked)}
                                                className="mb-4"
                                            />
                                            {data.is_external && (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                                    <FormField label="Nama Perusahaan" error={errors.contractor_company}>
                                                        <TextInput value={data.contractor_company} onChange={(e) => setData('contractor_company', e.target.value)} />
                                                    </FormField>
                                                    <FormField label="Penanggung Jawab" error={errors.contractor_pic}>
                                                        <TextInput value={data.contractor_pic} onChange={(e) => setData('contractor_pic', e.target.value)} />
                                                    </FormField>
                                                    <FormField label="Alamat" error={errors.contractor_address} className="sm:col-span-2">
                                                        <Textarea value={data.contractor_address} onChange={(e) => setData('contractor_address', e.target.value)} rows={2} />
                                                    </FormField>
                                                    <FormField label="Telp/HP/Fax" error={errors.contractor_phone}>
                                                        <TextInput value={data.contractor_phone} onChange={(e) => setData('contractor_phone', e.target.value)} />
                                                    </FormField>
                                                </div>
                                            )}
                                        </FormSection>
                                    )}

                                    <FormSection title="Departemen Pendampingan" description="Pilih divisi yang perlu ikut mendampingi kegiatan ini">
                                        <MultiSelect
                                            value={data.accompanying_department_ids}
                                            onChange={(ids) => setData('accompanying_department_ids', ids)}
                                            options={departments.map((d) => ({ value: d.id, label: d.name }))}
                                            placeholder="Pilih departemen pendamping..."
                                        />
                                    </FormSection>

                                    <FormSection title="Persetujuan Manager Tenant">
                                        <button
                                            type="button"
                                            onClick={() => setData('needs_manager_approval', !data.needs_manager_approval)}
                                            aria-pressed={!!data.needs_manager_approval}
                                            className={`w-full flex items-start gap-3 rounded-lg border p-4 text-left transition-all focus-visible:outline-2 focus-visible:outline-[#1B365D] ${
                                                data.needs_manager_approval
                                                    ? 'border-[#1B365D] bg-[#1B365D]/[0.04] ring-1 ring-[#1B365D]/15'
                                                    : 'border-slate-200 hover:border-slate-300 hover:bg-slate-50'
                                            }`}
                                        >
                                            <span
                                                aria-hidden="true"
                                                className={`mt-0.5 w-5 h-5 shrink-0 rounded-md border flex items-center justify-center transition-colors
                                                    ${data.needs_manager_approval ? 'bg-[#1B365D] border-[#1B365D] text-white' : 'bg-white border-slate-300'}`}
                                            >
                                                {data.needs_manager_approval && (
                                                    <IconCheck className="w-3.5 h-3.5" />
                                                )}
                                            </span>
                                            <span className="min-w-0">
                                                <span className="block text-sm font-semibold text-slate-900">Butuh persetujuan Manager Tenant</span>
                                                <span className="block text-xs text-slate-500 mt-1 leading-relaxed">
                                                    {data.needs_manager_approval
                                                        ? 'Aktif — Tenancy otomatis disetujui › Manager Tenant › Building Service › Security.'
                                                        : 'Alur standar: Tenancy otomatis disetujui › Building Service › Security. Ketuk untuk mengaktifkan.'}
                                                </span>
                                            </span>
                                        </button>
                                    </FormSection>

                                    <FormSection title="Catatan">
                                        <FormField label="Keterangan Tambahan" error={errors.notes}>
                                            <Textarea value={data.notes} onChange={(e) => setData('notes', e.target.value)} rows={2} />
                                        </FormField>
                                    </FormSection>
                                    </>
                                )}

                                {/* STEP 5 — Review */}
                                {!isPameran && !isKegiatan && !isParkir && !isCustomer && step === 5 && (
                                    <>
                                        <FormSection title="Lokasi" description={`Kategori: ${categoryLabel}`} action={<UbahButton step={1} onJump={goToStep} />}>
                                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                                                <ReviewRow label="Kategori" value={<Badge color={categoryColor}>{categoryLabel}</Badge>} />
                                                <ReviewRow label="Lokasi / Nama" value={locationDetail} />
                                                {locationType === 'vendor' && (
                                                    <>
                                                        <ReviewRow label="Penanggung Jawab" value={data.contractor_pic || '—'} />
                                                        <ReviewRow label="Telepon" value={data.contractor_phone || '—'} />
                                                        <ReviewRow label="Alamat" value={data.contractor_address || '—'} className="sm:col-span-2" />
                                                    </>
                                                )}
                                            </dl>
                                        </FormSection>

                                        <FormSection title="Jadwal & Kegiatan" action={<UbahButton step={2} onJump={goToStep} />}>
                                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                                                <ReviewRow
                                                    label="Jenis Kegiatan"
                                                    value={activityLabels.length > 0
                                                        ? <span className="flex flex-wrap gap-1.5">{activityLabels.map((l) => <Badge key={l} color="blue">{l}</Badge>)}</span>
                                                        : '—'}
                                                    className="sm:col-span-2"
                                                />
                                                <ReviewRow label="Jenis Pekerjaan" value={data.job_type || '—'} className="sm:col-span-2" />
                                                <ReviewRow label="Tanggal" value={formatDateRange(data.work_start_date, data.work_end_date)} />
                                                <ReviewRow label="Jam" value={formatTimeRange(data.work_start_time, data.work_end_time)} />
                                                <ReviewRow label="Akses Masuk/Keluar" value={data.access_route || '—'} className="sm:col-span-2" />
                                            </dl>
                                        </FormSection>

                                        <FormSection title={`Pekerja & Barang (${goodNames.length})`} action={<UbahButton step={3} onJump={goToStep} />}>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 text-sm">
                                                <div>
                                                    <h3 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Pekerja</h3>
                                                    {workerCount > 0 ? (
                                                        <p className="text-slate-900 font-medium font-mono tabular-nums">{workerCount} orang</p>
                                                    ) : <p className="text-slate-400">Belum diisi.</p>}
                                                </div>
                                                <div>
                                                    <h3 className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">Barang</h3>
                                                    {goodNames.length > 0 ? (
                                                        <ul className="list-disc list-inside space-y-1 text-slate-900 font-medium">
                                                            {goodNames.map((n, i) => <li key={`${n}-${i}`} className="truncate">{n}</li>)}
                                                        </ul>
                                                    ) : <p className="text-slate-400">Tidak ada barang.</p>}
                                                </div>
                                            </div>
                                        </FormSection>

                                        <FormSection title="Detail Pengajuan" action={<UbahButton step={4} onJump={goToStep} />}>
                                            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4 text-sm">
                                                <ReviewRow label="Nomor Surat" value={`Otomatis saat diajukan (${nomorHint})`} />
                                                <ReviewRow label="Penanggung Jawab" value={[data.pic_name, data.pic_phone].filter(Boolean).join(' — ') || '—'} />
                                                <ReviewRow label="Persetujuan Manager" value={data.needs_manager_approval ? `Ya — ${approvalPath}` : 'Tidak'} />
                                                {locationType !== 'vendor' && data.is_external && (
                                                    <>
                                                        <ReviewRow label="Vendor Eksternal" value={data.contractor_company || 'Ya'} className="sm:col-span-2" />
                                                        <ReviewRow label="PIC Vendor" value={[data.contractor_pic, data.contractor_phone].filter(Boolean).join(' — ') || '—'} />
                                                        <ReviewRow label="Alamat Vendor" value={data.contractor_address || '—'} />
                                                    </>
                                                )}
                                                <ReviewRow
                                                    label="Pendampingan"
                                                    value={deptNames.length > 0
                                                        ? <span className="flex flex-wrap gap-1.5">{deptNames.map((n) => <Badge key={n} color="gray">{n}</Badge>)}</span>
                                                        : 'Tidak ada'}
                                                    className="sm:col-span-2"
                                                />
                                                <ReviewRow label="Catatan" value={data.notes || '—'} className="sm:col-span-2" />
                                            </dl>
                                            <p className="text-xs text-slate-500 mt-5 pt-4 border-t border-slate-100 leading-relaxed">
                                                Periksa kembali data di atas. Setelah diajukan, surat izin diproses melalui {approvalPath}.
                                            </p>
                                        </FormSection>
                                    </>
                                )}
                            </StepPanel>

                            {/* Navigasi step */}
                            <div className="sticky bottom-4 z-10 mt-4 rounded-lg border border-slate-200/90 bg-white/95 px-3.5 py-2.5 pb-[max(0.625rem,env(safe-area-inset-bottom))] shadow-lg shadow-slate-900/10 backdrop-blur lg:static lg:border-slate-200/80 lg:bg-white lg:px-5 lg:py-3 lg:shadow-[0_1px_2px_rgba(15,23,42,0.04),0_2px_6px_-1px_rgba(15,23,42,0.03)]">
                                <div className="flex items-center gap-2 sm:gap-3">
                                    <p className="font-mono text-xs tabular-nums text-slate-500">
                                        <span className="hidden sm:inline">Langkah </span>
                                        <span className="font-semibold text-slate-900">{step}</span>
                                        <span aria-hidden="true"> / </span>
                                        <span className="sr-only">dari</span>
                                        {steps.length}
                                    </p>
                                    <span aria-hidden="true" className="h-4 w-px bg-slate-200" />
                                    {step > 1 && (
                                        <Button type="button" variant="ghost" onClick={goBack} className="min-h-[40px] px-3.5">
                                            <IconChevronLeft className="w-4 h-4" aria-hidden="true" />
                                            <span className="hidden sm:inline">Kembali</span>
                                        </Button>
                                    )}
                                    <div className="flex-1" />
                                    {step < steps.length ? (
                                        <Button type="button" onClick={goNext} className="min-h-[40px] rounded-lg">
                                            Lanjut
                                            <IconChevronRight className="w-4 h-4" aria-hidden="true" />
                                        </Button>
                                    ) : (
                                        <Button type="button" disabled={processing} onClick={handleAjukan} className="min-h-[40px] rounded-lg">
                                            {processing ? 'Mengirim...' : 'Ajukan Surat Izin'}
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </div>

                        {/* Kolom kanan — ringkasan hidup, sticky */}
                        <div className="min-w-0 lg:sticky lg:top-20">
                            <LiveSummary
                                data={data}
                                locationType={locationType}
                                tenants={currentTenants}
                                currentStep={step}
                                totalSteps={steps.length}
                                isPameran={isPameran}
                                isKegiatan={isKegiatan}
                                isParkir={isParkir}
                                isCustomer={isCustomer}
                                nomorHint={nomorHint}
                                kegiatanMeta={kegiatanMeta}
                                approvalPath={approvalPath}
                            />
                        </div>
                    </div>
                </form>

                <ConfirmModal
                    open={confirmOpen}
                    onClose={() => setConfirmOpen(false)}
                    onConfirm={confirmAjukan}
                    loading={processing}
                >
                    <ConfirmRow label="Kategori" value={categoryLabel} />
                    <ConfirmRow label="Lokasi" value={locationDetail} />
                    {isKegiatan && <ConfirmRow label="Kegiatan" value={kegiatanMeta ? `${kegiatanMeta.label} — ${data.event_name}` : null} />}
                    <ConfirmRow label="Nomor" value={isPameran ? 'Otomatis (E&P)' : (isKegiatan || isParkir || isCustomer) ? `Otomatis (${nomorHint})` : 'Otomatis saat diajukan'} />
                    {isCustomer ? (
                        <>
                            <ConfirmRow label="Perusahaan" value={data.customer_company_name} />
                            <ConfirmRow label="PIC" value={data.customer_pic_name} />
                            <ConfirmRow label="Keterangan Tagihan" value={data.customer_billing_description} />
                            <ConfirmRow label="Nominal di luar PPN" value={formatCurrencyIDR(data.customer_amount)} />
                        </>
                    ) : isParkir ? (
                        <>
                            <ConfirmRow label="NOPOL" value={data.vehicle_plate || null} />
                            <ConfirmRow label="Kendaraan" value={data.vehicle_type === 'motor' ? 'Motor (R2)' : data.vehicle_type === 'mobil' ? 'Mobil (R4)' : null} />
                            <ConfirmRow label="Pemohon" value={data.applicant_name || null} />
                            <ConfirmRow label="Jabatan" value={data.applicant_position || null} />
                            <ConfirmRow label="Penanggung Jawab" value={data.pic_name || null} />
                            <ConfirmRow label="Tanggal" value={data.request_date || null} />
                        </>
                    ) : (
                        <>
                            <ConfirmRow label="Jadwal" value={formatDateRange(data.work_start_date, data.work_end_date)} />
                            <ConfirmRow label="Jam" value={formatTimeRange(data.work_start_time, data.work_end_time)} />
                            {!isPameran && !isKegiatan && <ConfirmRow label="Pekerja" value={workerCount > 0 ? `${workerCount} orang` : null} />}
                            {!isKegiatan && <ConfirmRow label="Barang" value={goodNames.length > 0 ? `${goodNames.length} item` : null} />}
                            {!isPameran && !isKegiatan && data.needs_manager_approval && <ConfirmRow label="Manager Tenant" value="Butuh persetujuan" />}
                            {isKegiatan && <ConfirmRow label="Area" value={data.event_area || null} />}
                            {isKegiatan && <ConfirmRow label="Penanggung Jawab" value={data.pic_name || null} />}
                        </>
                    )}
                    <ConfirmRow label="Alur Persetujuan" value={approvalPath} />
                </ConfirmModal>
            </div>
        </>
    );
}

function LiveSummary({ data, locationType, tenants, currentStep, totalSteps = 5, isPameran = false, isKegiatan = false, isParkir = false, isCustomer = false, nomorHint = 'Otomatis', kegiatanMeta = null, approvalPath = '' }) {
    const selected = tenants.find((t) => t.id == data.tenant_id) ?? null;
    const tenantName = selected?.name ?? null;
    const tenantUnit = selected
        ? [selected.floor, selected.block, selected.unit_number].filter(Boolean).join(' / ') || null
        : null;
    const locationLabel = isPameran
        ? [tenantName, data.stand_name].filter(Boolean).join(' — ') || null
        : (isKegiatan || isParkir || isCustomer)
        ? [tenantName, tenantUnit].filter(Boolean).join(' — ') || null
        : locationType === 'tenant'
        ? tenantName
        : data.contractor_company ? `Vendor — ${data.contractor_company}` : null;

    const activityCount = data.activity_types.length;
    const workerCount = parseInt(data.worker_count, 10) || 0;
    const goodsCount = isPameran
        ? [...data.goods_light, ...data.goods_heavy].filter((g) => g.description).length
        : data.goods.filter((g) => g.description).length;
    const deptCount = data.accompanying_department_ids.length;
    const customerAmountFormatted = formatCurrencyIDR(data.customer_amount);

    return (
        <div className="surface-card rounded-lg overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-4 py-3.5">
                <h2 className="text-sm font-semibold text-slate-900">Ringkasan Pengajuan</h2>
                <span className="rounded-md border border-[#E4E4E7] bg-white px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums text-slate-700">
                    Langkah {currentStep}/{totalSteps}
                </span>
            </div>

            <div className="space-y-2.5 px-4 py-3.5">
                <SummaryItem
                    label="Kategori"
                    value={isPameran ? 'Pameran / Open Counter' : isKegiatan ? 'Kegiatan' : isParkir ? 'Parkir' : isCustomer ? 'Customer Isi Form' : locationType === 'tenant' ? 'Tenant' : 'Vendor'}
                    filled
                />
                <SummaryItem label={isPameran ? 'Tenant / Stand' : (isKegiatan || isParkir || isCustomer) ? 'Tenant / Unit' : 'Lokasi / Nama'} value={locationLabel} filled={!!locationLabel} />
                {isKegiatan && (
                    <SummaryItem
                        label="Jenis"
                        value={kegiatanMeta ? `${kegiatanMeta.label} (${kegiatanMeta.code})` : null}
                        filled={!!kegiatanMeta}
                    />
                )}
                <SummaryItem
                    label="Nomor Surat"
                    value={isPameran ? 'Otomatis (E&P)' : (isKegiatan || isParkir || isCustomer) ? `Otomatis (${nomorHint})` : 'Otomatis'}
                    filled
                />
                {isParkir && (
                    <>
                        <SummaryItem label="NOPOL" value={data.vehicle_plate?.trim() || null} filled={!!data.vehicle_plate?.trim()} mono />
                        <SummaryItem
                            label="Kendaraan"
                            value={data.vehicle_type === 'motor' ? 'Motor (R2)' : data.vehicle_type === 'mobil' ? 'Mobil (R4)' : null}
                            filled={!!data.vehicle_type}
                            dim={currentStep < 1}
                        />
                        <SummaryItem label="Pemohon" value={data.applicant_name?.trim() || null} filled={!!data.applicant_name?.trim()} dim={currentStep < 2} />
                        <SummaryItem label="Jabatan" value={data.applicant_position?.trim() || null} filled={!!data.applicant_position?.trim()} dim={currentStep < 2} />
                    </>
                )}
                {isCustomer && (
                    <>
                        <SummaryItem label="Perusahaan" value={data.customer_company_name} filled={!!data.customer_company_name} dim={currentStep < 1} />
                        <SummaryItem label="PIC" value={data.customer_pic_name} filled={!!data.customer_pic_name} dim={currentStep < 2} />
                        <SummaryItem label="Nominal" value={customerAmountFormatted} filled={!!customerAmountFormatted} dim={currentStep < 2} mono />
                        <SummaryItem label="Tanggal" value={data.customer_request_date} filled={!!data.customer_request_date} dim={currentStep < 2} />
                    </>
                )}
                {!isPameran && !isKegiatan && !isParkir && !isCustomer && (
                    <SummaryItem
                        label="Jenis Kegiatan"
                        value={activityCount > 0 ? `${activityCount} dipilih` : null}
                        filled={activityCount > 0}
                        dim={currentStep < 2}
                    />
                )}
                {!isParkir && !isCustomer && (
                    <SummaryItem
                        label={isPameran ? 'Periode' : 'Jadwal'}
                        value={data.work_start_date ? formatDateRange(data.work_start_date, data.work_end_date || '') : null}
                        filled={!!data.work_start_date}
                        dim={currentStep < 2}
                    />
                )}
                {!isPameran && !isKegiatan && !isParkir && !isCustomer && (
                    <SummaryItem
                        label="Pekerja"
                        value={workerCount > 0 ? `${workerCount} orang` : null}
                        filled={workerCount > 0}
                        dim={currentStep < 3}
                    />
                )}
                {!isKegiatan && !isParkir && !isCustomer && (
                    <SummaryItem
                        label="Barang"
                        value={goodsCount > 0 ? `${goodsCount} item` : null}
                        filled={goodsCount > 0}
                        dim={currentStep < 3}
                    />
                )}
                {isKegiatan && (
                    <SummaryItem
                        label="Area"
                        value={data.event_area?.trim() || null}
                        filled={!!data.event_area?.trim()}
                        dim={currentStep < 2}
                    />
                )}
                {!isPameran && !isKegiatan && !isParkir && !isCustomer && (
                    <>
                        <SummaryItem
                            label="Pendampingan"
                            value={deptCount > 0 ? `${deptCount} departemen` : 'Tidak ada'}
                            filled
                            dim={currentStep < 4}
                        />
                        <SummaryItem
                            label="Manager Tenant"
                            value={data.needs_manager_approval ? 'Ya, butuh persetujuan' : 'Tidak perlu'}
                            filled={!!data.needs_manager_approval}
                            dim={currentStep < 4}
                        />
                    </>
                )}
                <SummaryItem label="Approval" value={approvalPath} filled />
            </div>

            <div className="border-t border-[#ECECEF] bg-white px-4 py-3">
                <p className="text-[11px] leading-relaxed text-slate-500">
                    Panel ini diperbarui otomatis mengikuti data yang Anda masukkan di setiap langkah.
                </p>
            </div>
        </div>
    );
}

function SummaryItem({ label, value, filled, dim = false, mono = false }) {
    return (
        <div className={`flex items-start justify-between gap-3 transition-opacity ${!filled && dim ? 'opacity-55' : ''}`}>
            <span className="flex shrink-0 items-center gap-1.5 text-xs text-slate-500">
                <span
                    aria-hidden="true"
                    className={`flex h-3.5 w-3.5 items-center justify-center rounded-full transition-colors ${filled ? 'bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200' : 'border border-[#D4D4D8] bg-white text-transparent'}`}
                >
                    <IconCheck className="h-2.5 w-2.5" />
                </span>
                {label}
            </span>
            <span className={`text-right text-xs ${mono ? 'font-mono tabular-nums' : ''} ${filled ? 'font-medium text-slate-900' : 'text-slate-400 italic'}`}>
                {value || 'Belum diisi'}
            </span>
        </div>
    );
}

const ERROR_STEP_UMUM = {
    tenant_id: 1, store_name_snapshot: 1, contractor_company: 1, contractor_pic: 1,
    contractor_address: 1, contractor_phone: 1, pic_name: 1, pic_phone: 1,
    activity_types: 2, job_type: 2, work_start_date: 2, work_end_date: 2,
    work_start_time: 2, work_end_time: 2, access_route: 2,
    worker_count: 3, workers: 3, goods: 3,
    is_external: 4, accompanying_department_ids: 4, notes: 4, needs_manager_approval: 4,
};

const ERROR_STEP_PAMERAN = {
    tenant_id: 1, stand_name: 1, floor_snapshot: 1, block_snapshot: 1, unit_number_snapshot: 1,
    work_start_date: 2, work_end_date: 2, work_start_time: 2, work_end_time: 2, access_route: 2,
    goods_light: 3, goods_heavy: 3,
    pic_name: 4, pic_phone: 4, notes: 4,
};

const ERROR_STEP_KEGIATAN = {
    tenant_id: 1, kegiatan_type: 1, event_name: 1,
    work_start_date: 2, work_end_date: 2,
    work_start_time: 2, work_end_time: 2, event_area: 2, pic_name: 2, notes: 2,
};

const ERROR_STEP_PARKIR = {
    tenant_id: 1, vehicle_plate: 1, vehicle_type: 1,
    request_date: 2, pic_name: 2, applicant_name: 2, applicant_position: 2,
};

const ERROR_STEP_CUSTOMER = {
    tenant_id: 1, customer_company_name: 1, customer_invoice_address: 1,
    customer_company_phone: 1, customer_tenant_relation: 1,
    customer_npwp_number: 1, customer_npwp_name: 1, customer_npwp_address: 1,
    customer_pic_name: 2, customer_pic_position: 2, customer_pic_ktp: 2,
    customer_pic_phone: 2, customer_pic_email: 2, customer_billing_description: 2,
    customer_amount: 2, customer_city: 2, customer_request_date: 2, customer_notes: 2,
};

const ERROR_LABEL = {
    tenant_id: 'Tenant', store_name_snapshot: 'Nama lokasi', contractor_company: 'Perusahaan vendor',
    contractor_pic: 'PJ vendor', contractor_address: 'Alamat vendor', contractor_phone: 'Telp vendor',
    pic_name: 'Penanggung jawab', pic_phone: 'Telepon PIC', activity_types: 'Jenis kegiatan',
    job_type: 'Jenis pekerjaan', work_start_date: 'Tanggal mulai', work_end_date: 'Tanggal selesai',
    work_start_time: 'Jam mulai', work_end_time: 'Jam selesai', access_route: 'Akses',
    worker_count: 'Jumlah pekerja', workers: 'Pekerja', goods: 'Barang',
    goods_light: 'Barang ringan', goods_heavy: 'Barang berat', is_external: 'Vendor eksternal',
    accompanying_department_ids: 'Dept pendamping', notes: 'Catatan',
    needs_manager_approval: 'Persetujuan manager', stand_name: 'Nama stand',
    floor_snapshot: 'Lantai', block_snapshot: 'Blok', unit_number_snapshot: 'No. stand',
    kegiatan_type: 'Jenis kegiatan', event_name: 'Nama kegiatan', event_area: 'Area event',
    vehicle_plate: 'NOPOL', vehicle_type: 'Jenis kendaraan', request_date: 'Tanggal pengajuan',
    applicant_name: 'Nama pemohon', applicant_position: 'Jabatan pemohon',
    customer_company_name: 'Nama perusahaan', customer_invoice_address: 'Alamat invoice',
    customer_company_phone: 'Telepon perusahaan', customer_tenant_relation: 'Hubungan tenant',
    customer_npwp_number: 'No. NPWP', customer_npwp_name: 'Nama di NPWP', customer_npwp_address: 'Alamat NPWP',
    customer_pic_name: 'Nama PIC', customer_pic_position: 'Jabatan PIC', customer_pic_ktp: 'No. KTP PIC',
    customer_pic_phone: 'Telepon PIC', customer_pic_email: 'E-mail PIC',
    customer_billing_description: 'Keterangan tagihan', customer_amount: 'Nominal tagihan',
    customer_city: 'Kota', customer_request_date: 'Tanggal pengajuan', customer_notes: 'Catatan customer',
};

function ErrorSummary({ errors, onJump, isMarketingLocked, isKegiatan = false, isParkir = false, isCustomer = false }) {
    const boxRef = useRef(null);

    useEffect(() => {
        boxRef.current?.focus();
        boxRef.current?.scrollIntoView({ block: 'nearest' });
    }, []);

    const map = isMarketingLocked
        ? ERROR_STEP_PAMERAN
        : isKegiatan
        ? ERROR_STEP_KEGIATAN
        : isParkir
        ? ERROR_STEP_PARKIR
        : isCustomer
        ? ERROR_STEP_CUSTOMER
        : ERROR_STEP_UMUM;
    const entries = Object.entries(errors);

    return (
        <div
            ref={boxRef}
            tabIndex={-1}
            role="alert"
            aria-label="Ringkasan kesalahan input"
            className="mb-5 flex items-start gap-3 rounded-lg border border-red-200 bg-red-50/90 p-4 text-sm text-red-800 focus:outline-none focus:ring-2 focus:ring-red-200"
        >
            <IconAlert className="h-5 w-5 shrink-0 text-red-600 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 flex-1">
                <p className="font-semibold text-red-900 mb-1">Ada {entries.length} kesalahan input — ketuk untuk melompat:</p>
                <ul className="list-disc list-inside space-y-0.5">
                    {entries.map(([key, message]) => {
                        const base = key.split('.')[0];
                        const step = map[base] ?? null;
                        const label = ERROR_LABEL[base] ?? base;
                        return (
                            <li key={key}>
                                {step ? (
                                    <button
                                        type="button"
                                        onClick={() => onJump(step)}
                                        className="underline underline-offset-2 hover:text-red-950 focus-visible:outline-2 focus-visible:outline-red-400 rounded text-left"
                                    >
                                        {label} (langkah {step}): {message}
                                    </button>
                                ) : (
                                    <span>{label}: {message}</span>
                                )}
                            </li>
                        );
                    })}
                </ul>
            </div>
        </div>
    );
}

function ReviewRow({ label, value, className = '' }) {
    return (
        <div className={`flex flex-col gap-1 border-b border-slate-100 pb-3 ${className}`}>
            <dt className="text-[11px] font-medium uppercase tracking-wider text-slate-400">{label}</dt>
            <dd className="text-sm font-medium text-slate-900 break-words">{value || '—'}</dd>
        </div>
    );
}

function UbahButton({ step, onJump }) {
    return (
        <button
            type="button"
            onClick={() => onJump(step)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 hover:bg-slate-50 focus-visible:outline-2 focus-visible:outline-[#1B365D]"
        >
            <IconEdit className="w-3.5 h-3.5" aria-hidden="true" />
            Ubah
        </button>
    );
}

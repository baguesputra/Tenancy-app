<?php

namespace App\Services;

use App\Models\PermitRequest;
use App\Models\PermitRevision;
use App\Models\PublicFormInvite;
use App\Models\ScannableCode;
use App\Models\Tenant;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class PermitRequestService
{
    public function __construct(
        private ApprovalService $approvalService,
        private NotificationService $notificationService,
        private PermitNumberService $numberService,
        private DepartmentResolver $departmentResolver,
    ) {}

    public function create(array $data, User $requestedBy): PermitRequest
    {
        return \DB::transaction(function () use ($data, $requestedBy) {
            return $this->createOnce($data, $requestedBy);
        }, 3);
    }

    public function createFromPublic(array $data, array $meta): PermitRequest
    {
        return \DB::transaction(function () use ($data, $meta) {
            $lockedInvite = null;

            if (($meta['invite'] ?? null) instanceof PublicFormInvite) {
                $lockedInvite = PublicFormInvite::query()
                    ->whereKey($meta['invite']->id)
                    ->lockForUpdate()
                    ->first();

                if (! $lockedInvite || ! $lockedInvite->isUsable()) {
                    throw ValidationException::withMessages([
                        'form' => 'Tautan undangan formulir sudah kedaluwarsa, dicabut, atau mencapai batas pengisian.',
                    ]);
                }
            }

            $formType = $data['form_type'] ?? $lockedInvite?->form_type;
            $isParkir = $formType === 'parkir';
            $isCustomer = $formType === 'customer';

            $branchId = (int) ($lockedInvite?->branch_id ?? $meta['branch_id']);
            $tenantId = $lockedInvite?->tenant_id;
            $tenant = $tenantId ? Tenant::with('activeTenancy.unit')->find($tenantId) : null;

            if ($tenant && ! $tenant->activeTenancy && $isParkir) {
                throw ValidationException::withMessages([
                    'form' => 'Tenancy tenant belum aktif, formulir parkir tidak dapat diajukan.',
                ]);
            }

            if ($isParkir) {
                $normalizedPlate = preg_replace('/\s+/', '', strtoupper((string) ($data['vehicle_plate'] ?? '')));
                $recentPendingParkir = PermitRequest::query()
                    ->where('branch_id', $branchId)
                    ->where('status', 'pending')
                    ->where('created_at', '>=', now()->subHours(24))
                    ->whereNotNull('vehicle_plate')
                    ->get(['id', 'activity_types', 'vehicle_plate']);

                $duplicatePlate = $recentPendingParkir->first(function (PermitRequest $existing) use ($normalizedPlate) {
                    return in_array('langganan_parkir', $existing->activity_types ?? [], true)
                        && preg_replace('/\s+/', '', strtoupper((string) $existing->vehicle_plate)) === $normalizedPlate;
                });

                if ($duplicatePlate) {
                    throw ValidationException::withMessages([
                        'vehicle_plate' => 'Nomor polisi tersebut sudah memiliki pengajuan parkir yang sedang diproses dalam 24 jam terakhir.',
                    ]);
                }
            } elseif ($isCustomer) {
                $companyKey = mb_strtolower(trim((string) ($data['customer_company_name'] ?? '')));
                $emailKey = mb_strtolower(trim((string) ($data['customer_pic_email'] ?? '')));
                $recentPendingCustomer = PermitRequest::query()
                    ->where('branch_id', $branchId)
                    ->where('status', 'pending')
                    ->where('created_at', '>=', now()->subMinutes(15))
                    ->get(['id', 'activity_types', 'customer_form_data']);

                $duplicateCustomer = $recentPendingCustomer->first(function (PermitRequest $existing) use ($companyKey, $emailKey) {
                    if (! in_array('customer_form', $existing->activity_types ?? [], true)) {
                        return false;
                    }
                    $existingData = $existing->customer_form_data ?? [];
                    $existingCompany = mb_strtolower(trim((string) ($existingData['customer_company_name'] ?? '')));
                    $existingEmail = mb_strtolower(trim((string) ($existingData['customer_pic_email'] ?? '')));

                    return $existingCompany === $companyKey && $existingEmail === $emailKey;
                });

                if ($duplicateCustomer) {
                    throw ValidationException::withMessages([
                        'customer_company_name' => 'Formulir customer yang sama baru saja dikirim. Mohon tunggu proses verifikasi Tenancy.',
                    ]);
                }
            }

            if ($tenant) {
                $unit = $tenant->activeTenancy?->unit;
                $locationSnapshot = [
                    'store_name_snapshot' => $tenant->name,
                    'floor_snapshot' => $unit?->floor,
                    'block_snapshot' => $unit?->block,
                    'unit_number_snapshot' => $unit?->unit_number,
                ];
            } elseif ($isCustomer) {
                $locationSnapshot = [
                    'store_name_snapshot' => $data['customer_company_name'],
                    'floor_snapshot' => null,
                    'block_snapshot' => null,
                    'unit_number_snapshot' => null,
                ];
            } else {
                $locationSnapshot = [
                    'store_name_snapshot' => $data['store_name_snapshot'],
                    'floor_snapshot' => $data['floor_snapshot'] ?? null,
                    'block_snapshot' => $data['block_snapshot'] ?? null,
                    'unit_number_snapshot' => $data['unit_number_snapshot'] ?? null,
                ];
            }

            $activityTypes = $isParkir ? ['langganan_parkir'] : ['customer_form'];
            $requestDate = $isCustomer
                ? ($data['customer_request_date'] ?? now('Asia/Makassar')->toDateString())
                : ($data['request_date'] ?? now('Asia/Makassar')->toDateString());

            $customerFormData = null;
            if ($isCustomer) {
                $customerFormData = collect($data)
                    ->filter(fn ($value, $key) => str_starts_with($key, 'customer_'))
                    ->all();
                if ($tenant && empty($customerFormData['customer_tenant_relation'])) {
                    $customerFormData['customer_tenant_relation'] = $tenant->name;
                }
            }

            $permit = PermitRequest::create([
                'permit_number' => $this->numberService->next($activityTypes),
                'activity_types' => $activityTypes,
                'request_date' => $requestDate,
                'tenant_id' => $tenant?->id,
                'branch_id' => $branchId,
                ...$locationSnapshot,
                'pic_name' => $isCustomer ? ($data['customer_pic_name'] ?? null) : ($data['pic_name'] ?? null),
                'pic_phone' => $isCustomer ? ($data['customer_pic_phone'] ?? null) : null,
                'is_external' => false,
                'vehicle_plate' => $isParkir ? ($data['vehicle_plate'] ?? null) : null,
                'vehicle_type' => $isParkir ? ($data['vehicle_type'] ?? null) : null,
                'applicant_name' => $isParkir ? ($data['applicant_name'] ?? null) : null,
                'applicant_position' => $isParkir ? ($data['applicant_position'] ?? null) : null,
                'customer_form_data' => $customerFormData,
                'requested_by_type' => null,
                'requested_by_id' => null,
                'submission_source' => $meta['source'] ?? 'public_invite',
                'public_invite_id' => $lockedInvite?->id,
                'submitted_ip' => isset($meta['ip']) ? mb_substr((string) $meta['ip'], 0, 45) : null,
                'submitted_user_agent' => isset($meta['user_agent']) ? mb_substr((string) $meta['user_agent'], 0, 255) : null,
                'status' => 'pending',
                'barcode_token' => (string) Str::uuid(),
            ]);

            if ($lockedInvite) {
                $lockedInvite->update([
                    'used_count' => $lockedInvite->used_count + 1,
                    'last_used_at' => now(),
                ]);
            }

            $this->setupApprovalSteps($permit);

            $tenancyDeptId = $this->departmentResolver->id('tenancy', $permit->branch_id);
            if ($tenancyDeptId) {
                $jenisLabel = $isParkir ? 'Langganan Parkir' : 'Customer Isi Form';
                $this->notificationService->notifyDepartment(
                    $tenancyDeptId,
                    'Pengajuan Publik Menunggu Verifikasi',
                    "{$permit->permit_number} ({$jenisLabel}) — {$permit->store_name_snapshot} dikirim melalui QR Publik dan menunggu persetujuan Tenancy.",
                    "/permit-requests/{$permit->id}",
                    'document'
                );
            }

            ScannableCode::create([
                'token' => (string) Str::uuid(),
                'scannable_type' => PermitRequest::class,
                'scannable_id' => $permit->id,
            ]);

            return $permit;
        }, 3);
    }

    private function createOnce(array $data, User $requestedBy): PermitRequest
    {
        $tenant = isset($data['tenant_id']) ? Tenant::with('activeTenancy.unit')->find($data['tenant_id']) : null;

        // Tenant tanpa tenancy aktif belum boleh ajukan izin — kontrak belum aktif.
        if ($tenant && ! $tenant->activeTenancy && ! in_array('customer_form', $data['activity_types'] ?? [], true)) {
            throw ValidationException::withMessages([
                'tenant_id' => 'Tenancy tenant belum aktif, izin belum bisa dibuat.',
            ]);
        }

        $locationSnapshot = $this->resolveLocationSnapshot($tenant, $data);

        $branchId = $tenant?->branch_id ?? $requestedBy->branch_id;

        $permit = PermitRequest::create([
            'permit_number' => $this->numberService->next($data['activity_types'] ?? []),
            'activity_types' => $data['activity_types'],
            'request_date' => $data['request_date'],
            'tenant_id' => $tenant?->id,
            'branch_id' => $branchId,
            ...$locationSnapshot,
            'pic_name' => $data['pic_name'] ?? null,
            'pic_phone' => $data['pic_phone'] ?? null,
            'is_external' => $data['is_external'] ?? false,
            'contractor_company' => $data['contractor_company'] ?? null,
            'contractor_pic' => $data['contractor_pic'] ?? null,
            'contractor_address' => $data['contractor_address'] ?? null,
            'contractor_phone' => $data['contractor_phone'] ?? null,
            'job_type' => $data['job_type'] ?? null,
            'work_start_date' => $data['work_start_date'] ?? null,
            'work_end_date' => $data['work_end_date'] ?? null,
            'work_start_time' => $data['work_start_time'] ?? null,
            'work_end_time' => $data['work_end_time'] ?? null,
            'access_route' => $data['access_route'] ?? null,
            'notes' => $data['notes'] ?? null,
            'worker_count' => $data['worker_count'] ?? null,
            'needs_manager_approval' => (bool) ($data['needs_manager_approval'] ?? in_array($data['activity_types'][0] ?? null, ['event', 'meeting_internal', 'stock_opname', 'training'], true)),
            'event_name' => $data['event_name'] ?? null,
            'event_area' => $data['event_area'] ?? null,
            'vehicle_plate' => $data['vehicle_plate'] ?? null,
            'vehicle_type' => $data['vehicle_type'] ?? null,
            'applicant_name' => $data['applicant_name'] ?? null,
            'applicant_position' => $data['applicant_position'] ?? null,
            'customer_form_data' => isset($data['customer_company_name']) ? collect($data)
                ->filter(fn ($value, $key) => str_starts_with($key, 'customer_'))
                ->all() : null,
            'requested_by_type' => get_class($requestedBy),
            'requested_by_id' => $requestedBy->id,
            'status' => 'pending',
            'barcode_token' => (string) Str::uuid(),
        ]);

        foreach ($data['goods'] ?? [] as $good) {
            if (empty($good['description'])) {
                continue;
            }
            $permit->goods()->create([
                'description' => $good['description'],
                'quantity_note' => $good['quantity_note'] ?? null,
                'unit' => $good['unit'] ?? null,
            ]);
        }

        foreach ($data['goods_light'] ?? [] as $good) {
            if (empty($good['description'])) {
                continue;
            }
            $permit->goods()->create([
                'description' => $good['description'],
                'quantity_note' => $good['quantity_note'] ?? null,
                'unit' => $good['unit'] ?? null,
                'weight_class' => 'light',
            ]);
        }

        foreach ($data['goods_heavy'] ?? [] as $good) {
            if (empty($good['description'])) {
                continue;
            }
            $permit->goods()->create([
                'description' => $good['description'],
                'quantity_note' => $good['quantity_note'] ?? null,
                'unit' => $good['unit'] ?? null,
                'weight_class' => 'heavy',
            ]);
        }

        if (! empty($data['accompanying_department_ids'])) {
            $permit->accompanyingDepartments()->sync($data['accompanying_department_ids']);
        }

        $this->setupApprovalSteps($permit);

        $tenancyStep = $permit->approvals()->where('step_key', 'tenancy')->first();
        if ($tenancyStep) {
            $tenancyStep->update([
                'status' => 'approved',
                'approved_by' => $requestedBy->id,
                'approved_at' => now(),
                'notes' => 'Disetujui otomatis oleh pembuat surat (Tenancy).',
            ]);
            $this->syncStatus($permit);
        }

        $nextStep = $permit->approvals()
            ->where('status', 'pending')
            ->orderBy('order')
            ->first();

        if ($nextStep) {
            $title = 'Surat Izin Menunggu Persetujuan';
            $message = "{$permit->permit_number} — {$permit->store_name_snapshot} menunggu: {$nextStep->label}";
            $url = "/permit-requests/{$permit->id}";

            if ($nextStep->step_key === 'branch_manager') {
                if ($permit->branch_id) {
                    $this->notificationService->notifyBranchManagers((int) $permit->branch_id, $title, $message, $url, 'document');
                }
            } elseif ($nextStep->department_id) {
                $this->notificationService->notifyDepartment($nextStep->department_id, $title, $message, $url, 'document');
            }
        }

        ScannableCode::create([
            'token' => (string) Str::uuid(),
            'scannable_type' => PermitRequest::class,
            'scannable_id' => $permit->id,
        ]);

        return $permit;
    }

    private function resolveLocationSnapshot(?Tenant $tenant, array $data): array
    {
        if ($tenant) {
            $unit = $tenant->activeTenancy?->unit;
            $standName = trim($data['stand_name'] ?? '');
            $floor = trim($data['floor_snapshot'] ?? '');
            $block = trim($data['block_snapshot'] ?? '');
            $unitNo = trim($data['unit_number_snapshot'] ?? '');

            return [
                'store_name_snapshot' => $standName !== '' ? "{$tenant->name} — {$standName}" : $tenant->name,
                'floor_snapshot' => $floor !== '' ? $floor : $unit?->floor,
                'block_snapshot' => $block !== '' ? $block : $unit?->block,
                'unit_number_snapshot' => $unitNo !== '' ? $unitNo : $unit?->unit_number,
            ];
        }

        // Vendor murni (tanpa tenant) — jangan fallback Area Umum Mall
        if (! $tenant && empty($data['store_name_snapshot'])) {
            return [
                'store_name_snapshot' => $data['contractor_company'] ?? 'Vendor',
                'floor_snapshot' => null,
                'block_snapshot' => null,
                'unit_number_snapshot' => null,
            ];
        }

        // Lokasi manual (baris legacy pra-penghapusan kategori Area)
        return [
            'store_name_snapshot' => $data['store_name_snapshot'] ?? $data['contractor_company'] ?? 'Vendor',
            'floor_snapshot' => $data['floor_snapshot'] ?? null,
            'block_snapshot' => $data['block_snapshot'] ?? null,
            'unit_number_snapshot' => $data['unit_number_snapshot'] ?? null,
        ];
    }

    private function setupApprovalSteps(PermitRequest $permit): void
    {
        $tenancyDeptId = $this->departmentResolver->id('tenancy', $permit->branch_id);

        if (in_array('langganan_parkir', $permit->activity_types ?? [], true)) {
            $this->approvalService->setupSteps($permit, [
                ['step_key' => 'tenancy', 'label' => 'Approval Supervisor Tenant', 'department_id' => $tenancyDeptId],
                ['step_key' => 'branch_manager', 'label' => 'Approval Manager Cabang', 'department_id' => null],
            ]);

            return;
        }

        if (in_array('customer_form', $permit->activity_types ?? [], true)) {
            $this->approvalService->setupSteps($permit, [
                ['step_key' => 'tenancy', 'label' => 'Approval Tenancy', 'department_id' => $tenancyDeptId],
            ]);

            return;
        }

        $bsDeptId = $this->departmentResolver->id('bs', $permit->branch_id);
        $securityDeptId = $this->departmentResolver->id('security', $permit->branch_id);

        // Surat ijin kegiatan: approval Tenancy → Manager Tenant saja.
        if (! empty(array_intersect(['event', 'meeting_internal', 'stock_opname', 'training'], $permit->activity_types ?? []))) {
            $this->approvalService->setupSteps($permit, [
                ['step_key' => 'tenancy', 'label' => 'Approval Tenancy', 'department_id' => $tenancyDeptId],
                ['step_key' => 'tenant_manager', 'label' => 'Approval Manager Tenant', 'department_id' => $tenancyDeptId],
            ]);

            return;
        }

        if (in_array('pameran', $permit->activity_types ?? [])) {
            $marketingDeptId = $this->departmentResolver->id('marketing', $permit->branch_id);
            $financeDeptId = $this->departmentResolver->id('finance', $permit->branch_id);

            $this->approvalService->setupSteps($permit, [
                ['step_key' => 'marketing', 'label' => 'Approval Marketing', 'department_id' => $marketingDeptId],
                ['step_key' => 'finance', 'label' => 'Approval Keuangan', 'department_id' => $financeDeptId],
                ['step_key' => 'bs', 'label' => 'Approval Building Service', 'department_id' => $bsDeptId],
                ['step_key' => 'security', 'label' => 'Cek Fisik Security', 'department_id' => $securityDeptId],
            ]);

            return;
        }

        $steps = [
            ['step_key' => 'tenancy', 'label' => 'Approval Tenancy', 'department_id' => $tenancyDeptId],
        ];

        if ($permit->needs_manager_approval) {
            $steps[] = ['step_key' => 'tenant_manager', 'label' => 'Approval Manager Tenant', 'department_id' => $tenancyDeptId];
        }

        $steps[] = ['step_key' => 'bs', 'label' => 'Approval Building Service', 'department_id' => $bsDeptId];
        $steps[] = ['step_key' => 'security', 'label' => 'Cek Fisik Security', 'department_id' => $securityDeptId];

        $this->approvalService->setupSteps($permit, $steps);
    }

    public function syncStatus(PermitRequest $permit): void
    {
        if (in_array($permit->status, ['cancelled', 'expired', 'closed'], true)) {
            return;
        }
        if ($this->approvalService->hasRejection($permit)) {
            $permit->update(['status' => 'rejected']);
        } elseif ($this->approvalService->isFullyApproved($permit)) {
            $permit->update(['status' => 'completed']);
        } else {
            $permit->update(['status' => 'pending']);
        }
    }

    /**
     * Tandai otomatis surat izin pending yang telah melewati jadwal sebelum tahap Security
     * menjadi `expired`. Surat yang sudah berada di tahap `security` dibiarkan `pending`
     * agar dapat ditindaklanjuti (Perpanjang / Tutup Surat).
     */
    public function expireOverdue(?int $branchId = null): int
    {
        $candidates = PermitRequest::query()
            ->where('status', 'pending')
            ->whereNotNull('work_end_date')
            ->whereDate('work_end_date', '<=', now()->toDateString())
            ->when($branchId !== null, fn ($q) => $q->where('branch_id', $branchId))
            ->with(['approvals' => fn ($q) => $q->orderBy('order')])
            ->get();

        $expiredCount = 0;

        foreach ($candidates as $permit) {
            if (! $permit->is_expired) {
                continue;
            }

            $currentStep = $permit->approvals->firstWhere('status', 'pending');
            if (! $currentStep || $currentStep->step_key === 'security') {
                continue;
            }

            $permit->update([
                'status' => 'expired',
                'expired_at' => now(),
            ]);
            $expiredCount++;
        }

        return $expiredCount;
    }

    public function close(PermitRequest $permit, User $actor, string $reason): PermitRequest
    {
        return DB::transaction(function () use ($permit, $actor, $reason) {
            $locked = PermitRequest::whereKey($permit->id)
                ->lockForUpdate()
                ->with(['approvals' => fn ($q) => $q->orderBy('order'), 'requestedBy'])
                ->firstOrFail();

            if (! $locked->isAwaitingSecurityOnly()) {
                throw ValidationException::withMessages([
                    'permit' => 'Hanya surat izin yang sedang menunggu cek fisik Security yang bisa ditutup.',
                ]);
            }

            $trimmedReason = trim($reason);

            $locked->update([
                'status' => 'closed',
                'closed_by' => $actor->id,
                'closed_at' => now(),
                'closed_reason' => $trimmedReason,
            ]);

            $requester = $locked->requestedBy;
            if ($requester instanceof User && (int) $requester->id !== (int) $actor->id) {
                $this->notificationService->notify(
                    $requester,
                    'Surat Izin Ditutup',
                    "{$locked->permit_number} ditutup oleh {$actor->name}: {$trimmedReason}",
                    "/permit-requests/{$locked->id}",
                    'document'
                );
            }

            return $locked->fresh();
        }, 3);
    }

    public function defaultExtensionDates(PermitRequest $permit): array
    {
        $tz = config('permit.timezone', 'Asia/Makassar');
        $today = Carbon::now($tz)->startOfDay();
        $afterOld = $permit->work_end_date
            ? Carbon::parse($permit->work_end_date->format('Y-m-d'), $tz)->addDay()->startOfDay()
            : $today->copy();

        $start = $afterOld->greaterThan($today) ? $afterOld : $today;
        $rule = $permit->durationRule();
        $defaultDays = $rule['default_days'];
        $end = $start->copy()->addDays($defaultDays - 1);

        return [
            'work_start_date' => $start->toDateString(),
            'work_end_date' => $end->toDateString(),
            'work_start_time' => $permit->work_start_time?->format('H:i') ?? '',
            'work_end_time' => $permit->work_end_time?->format('H:i') ?? '',
            'default_days' => $defaultDays,
            'max_days' => $rule['max_days'],
        ];
    }

    public function extend(PermitRequest $parent, array $data, User $actor): PermitRequest
    {
        $copiedFiles = [];

        try {
            return DB::transaction(function () use ($parent, $data, $actor, &$copiedFiles) {
                $locked = PermitRequest::whereKey($parent->id)
                    ->lockForUpdate()
                    ->with([
                        'ktpPhotos',
                        'goods',
                        'workers',
                        'accompanyingDepartments',
                        'approvals' => fn ($q) => $q->orderBy('order'),
                    ])
                    ->firstOrFail();

                if (! $locked->isExtendableType()) {
                    throw ValidationException::withMessages([
                        'permit' => 'Jenis surat izin ini tidak mendukung perpanjangan.',
                    ]);
                }

                if ($locked->childExtensions()->exists()) {
                    throw ValidationException::withMessages([
                        'permit' => 'Surat izin ini sudah pernah diperpanjang. Lanjutkan perpanjangan dari surat terbaru dalam rangkaian.',
                    ]);
                }

                if (! ($locked->status === 'completed' || $locked->isAwaitingSecurityOnly())) {
                    throw ValidationException::withMessages([
                        'permit' => 'Perpanjangan hanya dapat dilakukan setelah persetujuan selesai (tahap Security atau Selesai).',
                    ]);
                }

                $start = Carbon::parse($data['work_start_date'])->startOfDay();
                $end = Carbon::parse($data['work_end_date'])->startOfDay();
                $isPameran = in_array('pameran', $locked->activity_types ?? [], true);
                $durationRule = $locked->durationRule();

                if ($end->lt($start)) {
                    throw ValidationException::withMessages([
                        'work_end_date' => 'Tanggal selesai tidak boleh sebelum tanggal mulai.',
                    ]);
                }

                if ($durationRule['max_days'] !== null && $end->gt($start->copy()->addDays($durationRule['max_days'] - 1))) {
                    throw ValidationException::withMessages([
                        'work_end_date' => "Durasi perpanjangan surat izin maksimal {$durationRule['max_days']} hari (1 minggu).",
                    ]);
                }

                $extNo = ((int) $locked->extension_number) + 1;
                $rootId = $locked->root_permit_id ?? $locked->id;
                $extNote = trim($data['extension_note']);

                $header = "[Perpanjangan ke-{$extNo} dari {$locked->permit_number}] {$extNote}";
                $existingNotes = trim((string) ($locked->notes ?? ''));
                $composedNotes = $existingNotes !== '' ? "{$header}\n\n{$existingNotes}" : $header;

                $todayWita = Carbon::now(config('permit.timezone', 'Asia/Makassar'))->toDateString();

                $child = PermitRequest::create([
                    'permit_number' => $this->numberService->next($locked->activity_types ?? []),
                    'parent_permit_id' => $locked->id,
                    'root_permit_id' => $rootId,
                    'extension_number' => $extNo,
                    'extension_note' => $extNote,
                    'activity_types' => $locked->activity_types,
                    'request_date' => $todayWita,
                    'tenant_id' => $locked->tenant_id,
                    'branch_id' => $locked->branch_id,
                    'store_name_snapshot' => $locked->store_name_snapshot,
                    'floor_snapshot' => $locked->floor_snapshot,
                    'block_snapshot' => $locked->block_snapshot,
                    'unit_number_snapshot' => $locked->unit_number_snapshot,
                    'pic_name' => $locked->pic_name,
                    'pic_phone' => $locked->pic_phone,
                    'is_external' => $locked->is_external,
                    'contractor_company' => $locked->contractor_company,
                    'contractor_pic' => $locked->contractor_pic,
                    'contractor_address' => $locked->contractor_address,
                    'contractor_phone' => $locked->contractor_phone,
                    'job_type' => $locked->job_type,
                    'work_start_date' => $start->toDateString(),
                    'work_end_date' => $end->toDateString(),
                    'work_start_time' => ($data['work_start_time'] ?? null) ?: $locked->work_start_time?->format('H:i'),
                    'work_end_time' => ($data['work_end_time'] ?? null) ?: $locked->work_end_time?->format('H:i'),
                    'access_route' => $locked->access_route,
                    'notes' => $composedNotes,
                    'worker_count' => $locked->worker_count,
                    'needs_manager_approval' => (bool) $locked->needs_manager_approval,
                    'event_name' => $locked->event_name,
                    'event_area' => $locked->event_area,
                    'requested_by_type' => User::class,
                    'requested_by_id' => $actor->id,
                    'status' => 'pending',
                    'barcode_token' => (string) Str::uuid(),
                    'is_flagged' => false,
                ]);

                $deptIds = $locked->accompanyingDepartments->pluck('id')->all();
                if ($deptIds !== []) {
                    $child->accompanyingDepartments()->sync($deptIds);
                }

                foreach ($locked->ktpPhotos as $photo) {
                    $copiedPath = $this->copyPublicFile($photo->photo_path, 'permit-ktp', $copiedFiles);
                    if (! $copiedPath) {
                        continue;
                    }
                    $child->ktpPhotos()->create([
                        'carried_from_permit_id' => $locked->id,
                        'photo_path' => $copiedPath,
                        'mismatch_note' => $photo->mismatch_note,
                        'checked_at' => $photo->checked_at,
                    ]);
                }

                foreach ($locked->goods as $good) {
                    $copiedGoodPhoto = $this->copyPublicFile($good->photo_path, 'permit-goods', $copiedFiles);
                    $isCarried = $good->is_verified || $copiedGoodPhoto !== null || $good->mismatch_note !== null;

                    $child->goods()->create([
                        'carried_from_permit_id' => $isCarried ? $locked->id : null,
                        'description' => $good->description,
                        'quantity_note' => $good->quantity_note,
                        'unit' => $good->unit,
                        'weight_class' => $good->weight_class,
                        'is_verified' => (bool) $good->is_verified,
                        'checked_at' => $good->checked_at,
                        'photo_path' => $copiedGoodPhoto,
                        'mismatch_note' => $good->mismatch_note,
                    ]);
                }

                foreach ($locked->workers as $worker) {
                    $isCarried = (bool) ($worker->is_present || $worker->checked_at);

                    $child->workers()->create([
                        'carried_from_permit_id' => $isCarried ? $locked->id : null,
                        'name' => $worker->name,
                        'order' => $worker->order,
                        'is_present' => (bool) $worker->is_present,
                        'checked_at' => $worker->checked_at,
                        'mismatch_note' => $worker->mismatch_note,
                    ]);
                }

                $this->setupApprovalSteps($child);

                $autoNote = "Disetujui otomatis saat penerbitan perpanjangan ke-{$extNo} dari {$locked->permit_number}.";

                if (! $isPameran) {
                    $child->approvals()->where('step_key', 'tenancy')->update([
                        'status' => 'approved',
                        'approved_by' => $actor->id,
                        'approved_at' => now(),
                        'notes' => $autoNote,
                    ]);
                } else {
                    $actor->loadMissing(['department:id,name', 'position:id,name']);
                    $canAutoMarketing = strtolower($actor->department?->name ?? '') === 'marketing'
                        && strtolower($actor->position?->name ?? '') === 'manager'
                        && $actor->hasRole('manager');

                    if ($canAutoMarketing) {
                        $child->approvals()->where('step_key', 'marketing')->update([
                            'status' => 'approved',
                            'approved_by' => $actor->id,
                            'approved_at' => now(),
                            'notes' => $autoNote,
                        ]);
                    }
                }

                $nextStep = $child->approvals()
                    ->where('status', 'pending')
                    ->orderBy('order')
                    ->first();

                if ($nextStep && $nextStep->department_id) {
                    $this->notificationService->notifyDepartment(
                        $nextStep->department_id,
                        'Perpanjangan Surat Izin Menunggu Persetujuan',
                        "{$child->permit_number} (Perpanjangan #{$extNo} dari {$locked->permit_number}) — {$child->store_name_snapshot} menunggu: {$nextStep->label}",
                        "/permit-requests/{$child->id}",
                        'document'
                    );
                }

                if ($locked->status === 'pending') {
                    $locked->update([
                        'status' => 'closed',
                        'closed_by' => $actor->id,
                        'closed_at' => now(),
                        'closed_reason' => "Diperpanjang ke surat {$child->permit_number}",
                    ]);
                }

                return $child;
            }, 3);
        } catch (\Throwable $e) {
            foreach ($copiedFiles as $path) {
                Storage::disk('public')->delete($path);
            }

            throw $e;
        }
    }

    private function copyPublicFile(?string $sourcePath, string $directory, array &$copiedFiles): ?string
    {
        if (! $sourcePath) {
            return null;
        }

        $disk = Storage::disk('public');
        if (! $disk->exists($sourcePath)) {
            return null;
        }

        $ext = pathinfo($sourcePath, PATHINFO_EXTENSION);
        $targetPath = trim($directory, '/').'/'.Str::uuid().($ext !== '' ? '.'.strtolower($ext) : '.jpg');

        if (! $disk->copy($sourcePath, $targetPath)) {
            throw new \RuntimeException("Gagal menyalin berkas lampiran ({$sourcePath}).");
        }

        $copiedFiles[] = $targetPath;

        return $targetPath;
    }

    public const REVISABLE = ['work_start_date', 'work_end_date', 'work_end_time', 'access_route'];

    public function cancel(PermitRequest $permit): void
    {
        abort_unless($permit->status === 'pending', 422, 'Hanya izin pending yang bisa dibatalkan.');
        $permit->update(['status' => 'cancelled']);
    }

    private const RESET_ON_REVISE = ['marketing', 'finance', 'tenant_manager', 'bs', 'security'];

    public function revise(PermitRequest $permit, array $data, User $revisedBy): PermitRevision
    {
        if (in_array('customer_form', $permit->activity_types ?? [], true)) {
            return $this->reviseCustomerForm($permit, $data, $revisedBy);
        }

        return \DB::transaction(function () use ($permit, $data, $revisedBy) {
            $changes = [];
            foreach (self::REVISABLE as $field) {
                if (! array_key_exists($field, $data)) {
                    continue;
                }
                $old = $permit->getAttribute($field);
                $oldStr = $old instanceof \DateTimeInterface ? $old->format(in_array($field, ['work_start_date', 'work_end_date'], true) ? 'Y-m-d' : 'H:i') : (string) ($old ?? '');
                $newStr = (string) ($data[$field] ?? '');
                if ($oldStr !== $newStr) {
                    $changes[$field] = ['old' => $oldStr !== '' ? $oldStr : null, 'new' => $newStr !== '' ? $newStr : null];
                }
            }

            $permit->update([
                'work_start_date' => $data['work_start_date'] ?? $permit->work_start_date,
                'work_end_date' => $data['work_end_date'] ?? $permit->work_end_date,
                'work_end_time' => array_key_exists('work_end_time', $data) ? ($data['work_end_time'] ?: null) : $permit->work_end_time,
                'access_route' => array_key_exists('access_route', $data) ? ($data['access_route'] ?: null) : $permit->access_route,
            ]);

            $revision = $permit->revisions()->create([
                'revised_by_type' => get_class($revisedBy),
                'revised_by_id' => $revisedBy->id,
                'changes' => $changes,
                'reason' => $data['reason'],
                'revision_no' => ($permit->revisions()->max('revision_no') ?? 0) + 1,
            ]);

            $permit->approvals()->whereIn('step_key', self::RESET_ON_REVISE)->update([
                'status' => 'pending', 'approved_by' => null, 'approved_at' => null, 'notes' => null,
            ]);
            $this->syncStatus($permit->fresh());

            $summary = collect($changes)->map(fn ($c, $f) => $this->revisionLabel($f).': '.($c['old'] ?? '—').' → '.($c['new'] ?? '—'))->values()->join('; ');
            $bsDeptId = $this->departmentResolver->id('bs', $permit->branch_id);
            if ($bsDeptId) {
                $this->notificationService->notifyDepartment(
                    $bsDeptId,
                    'Revisi Surat Izin',
                    "{$permit->permit_number} direvisi: {$summary}. Alasan: {$data['reason']}",
                    "/permit-requests/{$permit->id}",
                    'document'
                );
            }

            return $revision;
        }, 3);
    }

    private function reviseCustomerForm(PermitRequest $permit, array $data, User $revisedBy): PermitRevision
    {
        return \DB::transaction(function () use ($permit, $data, $revisedBy) {
            $current = $permit->customer_form_data ?? [];
            $oldRequestDate = $permit->request_date?->format('Y-m-d');
            $changes = [];
            foreach ($data as $field => $value) {
                if (in_array($field, ['reason', 'customer_request_date'], true)) continue;
                $old = $current[$field] ?? null;
                $new = $value === '' ? null : $value;
                if ((string) ($old ?? '') !== (string) ($new ?? '')) {
                    $changes[$field] = ['old' => $old, 'new' => $new];
                    $current[$field] = $new;
                }
            }

            if ($oldRequestDate !== $data['customer_request_date']) {
                $changes['customer_request_date'] = [
                    'old' => $oldRequestDate,
                    'new' => $data['customer_request_date'],
                ];
            }
            $current['customer_request_date'] = $data['customer_request_date'];

            $permit->update([
                'customer_form_data' => $current,
                'request_date' => $data['customer_request_date'],
                'pic_name' => $data['customer_pic_name'],
                'pic_phone' => $data['customer_pic_phone'],
                'store_name_snapshot' => $permit->tenant_id ? $permit->store_name_snapshot : ($current['customer_company_name'] ?? $permit->store_name_snapshot),
            ]);
            $revision = $permit->revisions()->create([
                'revised_by_type' => get_class($revisedBy),
                'revised_by_id' => $revisedBy->id,
                'changes' => $changes,
                'reason' => $data['reason'],
                'revision_no' => ($permit->revisions()->max('revision_no') ?? 0) + 1,
            ]);

            $permit->approvals()->where('step_key', 'tenancy')->update([
                'status' => 'approved',
                'approved_by' => $revisedBy->id,
                'approved_at' => now(),
                'notes' => 'Disetujui otomatis setelah revisi oleh Tenancy.',
            ]);
            $this->syncStatus($permit->fresh());

            $tenancyDeptId = $this->departmentResolver->id('tenancy', $permit->branch_id);
            if ($tenancyDeptId) {
                $this->notificationService->notifyDepartment(
                    $tenancyDeptId,
                    'Revisi Form Data Customer',
                    "{$permit->permit_number} direvisi oleh {$revisedBy->name}. Alasan: {$data['reason']}",
                    "/permit-requests/{$permit->id}",
                    'document'
                );
            }

            return $revision;
        }, 3);
    }

    private function revisionLabel(string $field): string
    {
        return match ($field) {
            'work_start_date' => 'Tgl mulai',
            'work_end_date' => 'Tgl selesai',
            'work_end_time' => 'Jam selesai',
            'access_route' => 'Akses',
            'customer_company_name' => 'Nama perusahaan',
            'customer_invoice_address' => 'Alamat invoice',
            'customer_company_phone' => 'Telepon perusahaan',
            'customer_npwp_number' => 'NPWP',
            'customer_npwp_name' => 'Nama di NPWP',
            'customer_npwp_address' => 'Alamat NPWP',
            'customer_pic_name' => 'Nama PIC',
            'customer_pic_position' => 'Jabatan PIC',
            'customer_pic_ktp' => 'No. KTP PIC',
            'customer_pic_phone' => 'Telepon PIC',
            'customer_pic_email' => 'Email PIC',
            'customer_tenant_relation' => 'Hubungan tenant',
            'customer_billing_description' => 'Keterangan tagihan',
            'customer_amount' => 'Nominal (di luar PPN)',
            'customer_city' => 'Kota',
            'customer_notes' => 'Catatan',
            'customer_request_date' => 'Tanggal pengajuan',
            default => $field,
        };
    }
}

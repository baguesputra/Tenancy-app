<?php

namespace App\Http\Controllers;

use App\Models\PermitGood;
use App\Models\PermitKtpPhoto;
use App\Models\PermitRequest;
use App\Models\PermitWorker;
use App\Services\ApprovalService;
use App\Services\DepartmentResolver;
use App\Services\NotificationService;
use App\Services\PermitRequestService;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

class PermitCheckController extends Controller
{
    public function __construct(
        private ApprovalService $approvalService,
        private PermitRequestService $permitService,
        private NotificationService $notificationService,
        private DepartmentResolver $departments,
    ) {}

    public function toggleWorker(PermitWorker $worker, Request $request)
    {
        $this->authorizeSecurityAction($worker->permitRequest, $request);

        $worker->update([
            'is_present' => ! $worker->is_present,
            'checked_at' => now(),
        ]);

        return back();
    }

    public function updateWorkerNote(PermitWorker $worker, Request $request)
    {
        $this->authorizeSecurityAction($worker->permitRequest, $request);

        $request->validate(['mismatch_note' => 'nullable|string']);

        $worker->update(['mismatch_note' => $request->mismatch_note]);

        return back();
    }

    public function verifyGood(PermitGood $good, Request $request)
    {
        $this->authorizeSecurityAction($good->permitRequest, $request);

        if ($good->is_verified) {
            $request->validate(['mismatch_note' => 'nullable|string']);
            $good->update(['mismatch_note' => $request->mismatch_note]);

            if ($request->hasFile('photo')) {
                throw ValidationException::withMessages([
                    'photo' => 'Foto sudah terkunci dan tidak dapat diganti.',
                ]);
            }

            return back();
        }

        $request->validate([
            'photo' => 'required|image|max:5120',
            'mismatch_note' => 'nullable|string',
        ]);

        $good->update([
            'is_verified' => true,
            'checked_at' => now(),
            'photo_path' => $request->file('photo')->store('permit-goods', 'public'),
            'mismatch_note' => $request->mismatch_note,
        ]);

        return back();
    }

    /**
     * Upload foto KTP pekerja saat cek fisik Security.
     * Jumlah foto minimal = worker_count (boleh lebih, tidak boleh kurang).
     */
    public function uploadKtp(PermitRequest $permitRequest, Request $request)
    {
        $this->authorizeSecurityAction($permitRequest, $request);

        $request->validate([
            'photo' => 'required|image|max:5120',
            'mismatch_note' => 'nullable|string',
        ]);

        $permitRequest->ktpPhotos()->create([
            'photo_path' => $request->file('photo')->store('permit-ktp', 'public'),
            'mismatch_note' => $request->mismatch_note,
            'checked_at' => now(),
        ]);

        return back()->with('success', 'Foto KTP tersimpan.');
    }

    public function deleteKtp(PermitKtpPhoto $photo, Request $request)
    {
        $this->authorizeSecurityAction($photo->permitRequest, $request);

        \Storage::disk('public')->delete($photo->photo_path);
        $photo->delete();

        return back();
    }

    /**
     * Selesaikan tahap cek fisik Security — wajib semua pekerja & barang
     * sudah dicek dulu. Kalau ada mismatch_note yang terisi, permit
     * ditandai is_flagged (soft-warning), bukan ditolak.
     *
     * Izin baru (tanpa baris pekerja): jumlah foto KTP minimal = worker_count.
     * Izin lama (masih punya baris pekerja): pakai aturan toggle per nama.
     */
    public function completeSecurityCheck(PermitRequest $permitRequest, Request $request)
    {
        $securityStep = $this->authorizeSecurityAction($permitRequest, $request);

        if ($permitRequest->workers()->exists()) {
            $allWorkersChecked = $permitRequest->workers()->where('is_present', false)->doesntExist();
        } else {
            $allWorkersChecked = $permitRequest->worker_count
                ? $permitRequest->ktpPhotos()->count() >= $permitRequest->worker_count
                : true;
        }
        $allGoodsVerified = $permitRequest->goods()->where('is_verified', false)->doesntExist();

        if (! $allWorkersChecked || ! $allGoodsVerified) {
            throw ValidationException::withMessages([
                'security' => $allWorkersChecked
                    ? 'Semua barang harus dicek dulu sebelum menyelesaikan pemeriksaan.'
                    : 'Foto KTP kurang — jumlah foto minimal sama dengan jumlah pekerja.',
            ]);
        }

        $hasMismatch = $permitRequest->workers()->whereNotNull('mismatch_note')->exists()
            || $permitRequest->goods()->whereNotNull('mismatch_note')->exists()
            || $permitRequest->ktpPhotos()->whereNotNull('mismatch_note')->exists();

        $securityStep = $permitRequest->approvals()->where('step_key', 'security')->first();
        abort_if(! $securityStep, 422, 'Tahap Security tidak ditemukan untuk izin ini.');
        $this->approvalService->approve($securityStep, $request->user());

        if ($hasMismatch) {
            $permitRequest->update(['is_flagged' => true]);
        }

        $this->permitService->syncStatus($permitRequest);

        $requester = $permitRequest->requestedBy;
        if ($requester instanceof \App\Models\User) {
            $this->notificationService->notify(
                $requester,
                'Surat Izin Selesai',
                "{$permitRequest->permit_number} — {$permitRequest->store_name_snapshot} telah selesai diproses.",
                "/permit-requests/{$permitRequest->id}",
                'check'
            );
        }

        $isExhibition = in_array('pameran', $permitRequest->activity_types ?? []);
        $firstDeptId = $this->departments->id($isExhibition ? 'marketing' : 'tenancy', $permitRequest->branch_id);
        $bsDeptId = $this->departments->id('bs', $permitRequest->branch_id);

        foreach ([$firstDeptId, $bsDeptId] as $deptId) {
            if ($deptId) {
                $this->notificationService->notifyDepartment(
                    $deptId,
                    'Surat Izin Selesai',
                    "{$permitRequest->permit_number} telah selesai diproses Security.",
                    "/permit-requests/{$permitRequest->id}",
                    'check'
                );
            }
        }

        return redirect()->route('permit-requests.show', $permitRequest->id)
            ->with('success', 'Pemeriksaan fisik selesai.' . ($hasMismatch ? ' Ada catatan ketidaksesuaian yang ditandai.' : ''));
    }

    private function authorizeSecurityAction(PermitRequest $permit, Request $request)
    {
        $user = $request->user();
        $securityDeptId = $this->departments->id('security', $user->branch_id ?? $permit->branch_id);

        abort_unless(
            $securityDeptId && (int) $user->department_id === (int) $securityDeptId,
            403,
            'Hanya staff Security yang bisa melakukan aksi ini.'
        );

        abort_unless(
            (int) $permit->branch_id === (int) $user->branch_id || $user->canViewAllBranches(),
            403,
            'Anda tidak memiliki akses ke cabang permohonan ini.'
        );

        abort_if(
            in_array($permit->status, ['rejected', 'cancelled', 'expired', 'closed'], true),
            403,
            'Permohonan ini sudah tidak aktif (ditolak/dibatalkan/kedaluwarsa/ditutup).'
        );

        abort_if(
            $permit->is_expired,
            422,
            'Jadwal surat izin sudah melewati batas waktu. Hubungi Tenancy/Marketing untuk perpanjangan atau penutupan surat.'
        );

        $securityStep = $permit->approvals()->where('step_key', 'security')->first();

        abort_unless(
            $securityStep && $securityStep->status === 'pending',
            403,
            'Belum waktunya cek fisik — approval sebelumnya belum selesai, atau tahap ini sudah diproses.'
        );

        return $securityStep;
    }
}
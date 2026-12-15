<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\PublicFormCounter;
use App\Models\PublicFormInvite;
use App\Models\Tenant;
use App\Services\PermitRequestVisibilityService;
use App\Services\QrCodeService;
use App\Support\PublicInputSanitizer;
use Barryvdh\DomPDF\Facade\Pdf;
use Illuminate\Http\Request;
use Inertia\Inertia;

class PermitPublicFormController extends Controller
{
    public function __construct(
        private PermitRequestVisibilityService $visibility,
        private QrCodeService $qrCode,
    ) {}

    public function index(Request $request)
    {
        $user = $request->user();
        abort_if($this->visibility->isMarketingLocked($user), 403, 'Akses QR Form Publik khusus untuk staf Tenancy / Operasional.');

        $branches = $this->allowedBranches($user);
        abort_if($branches->isEmpty(), 403, 'Cabang tidak ditemukan untuk akun Anda.');

        $requestedBranchId = (int) $request->query('branch_id');
        $activeBranch = $branches->firstWhere('id', $requestedBranchId) ?? $branches->first();

        $counter = PublicFormCounter::forBranch((int) $activeBranch->id);
        $counter->loadMissing('rotatedBy:id,name');

        $parkirUrl = url("/formulir/konter/{$counter->public_token}/parkir");
        $customerUrl = url("/formulir/konter/{$counter->public_token}/customer");

        $invites = PublicFormInvite::with(['tenant:id,name,logo_path', 'createdBy:id,name'])
            ->where('branch_id', $activeBranch->id)
            ->latest('created_at')
            ->limit(25)
            ->get()
            ->map(function (PublicFormInvite $invite) {
                $inviteUrl = url("/formulir/undangan/{$invite->token}");
                $qrDataUri = $invite->tenant
                    ? $this->qrCode->forTenant($inviteUrl, $invite->tenant, 440)
                    : $this->qrCode->publicForm($inviteUrl, 440);

                return [
                    'id' => $invite->id,
                    'form_type' => $invite->form_type,
                    'form_label' => $invite->form_type === 'parkir' ? 'Langganan Parkir' : 'Customer Isi Form',
                    'tenant_name' => $invite->tenant?->name,
                    'label' => $invite->label,
                    'max_uses' => $invite->max_uses,
                    'used_count' => $invite->used_count,
                    'status' => $invite->statusKey(),
                    'expires_at' => $invite->expires_at?->toIso8601String(),
                    'created_at' => $invite->created_at?->toIso8601String(),
                    'created_by_name' => $invite->createdBy?->name ?? '—',
                    'url' => $inviteUrl,
                    'qr_svg' => $qrDataUri,
                ];
            })
            ->values();

        $tenants = Tenant::query()
            ->where('branch_id', $activeBranch->id)
            ->where('is_active', true)
            ->whereHas('activeTenancy')
            ->with('activeTenancy.unit:id,floor,block,unit_number')
            ->orderBy('name')
            ->get(['id', 'name', 'branch_id'])
            ->map(function (Tenant $tenant) {
                $unit = $tenant->activeTenancy?->unit;
                $unitLabel = $unit
                    ? collect([$unit->floor, $unit->block, $unit->unit_number])->filter()->join(' / ')
                    : '';

                return [
                    'id' => $tenant->id,
                    'name' => $tenant->name,
                    'unit_label' => $unitLabel,
                ];
            })
            ->values();

        return Inertia::render('PermitRequests/PublicForms', [
            'branches' => $branches->map(fn (Branch $b) => ['id' => $b->id, 'name' => $b->name, 'code' => $b->code])->values(),
            'activeBranch' => [
                'id' => $activeBranch->id,
                'name' => $activeBranch->name,
                'code' => $activeBranch->code,
            ],
            'counter' => [
                'id' => $counter->id,
                'counter_code' => $counter->counter_code,
                'code_date' => $counter->code_date?->toDateString(),
                'is_enabled' => (bool) $counter->is_enabled,
                'rotated_by_name' => $counter->rotatedBy?->name,
                'rotated_at' => $counter->rotated_at?->toIso8601String(),
                'parkir_url' => $parkirUrl,
                'parkir_qr' => $this->qrCode->publicForm($parkirUrl, 440),
                'customer_url' => $customerUrl,
                'customer_qr' => $this->qrCode->publicForm($customerUrl, 440),
            ],
            'invites' => $invites,
            'tenants' => $tenants,
            'createdInviteId' => $request->session()->get('created_invite_id'),
        ]);
    }

    public function rotateCounter(Request $request)
    {
        $user = $request->user();
        abort_if($this->visibility->isMarketingLocked($user), 403);

        $branch = $this->resolveTargetBranch($user, $request->input('branch_id'));
        $counter = PublicFormCounter::forBranch((int) $branch->id);
        $counter->rotate($user->id);

        return back()->with('success', "Kode konter {$branch->name} berhasil diganti ke {$counter->counter_code}.");
    }

    public function toggleCounter(Request $request)
    {
        $user = $request->user();
        abort_if($this->visibility->isMarketingLocked($user), 403);

        $validated = $request->validate([
            'branch_id' => 'nullable|integer',
            'is_enabled' => 'required|boolean',
        ]);

        $branch = $this->resolveTargetBranch($user, $validated['branch_id'] ?? null);
        $counter = PublicFormCounter::forBranch((int) $branch->id);
        $counter->update([
            'is_enabled' => (bool) $validated['is_enabled'],
        ]);

        return back()->with('success', $counter->is_enabled
            ? "Formulir QR publik untuk {$branch->name} diaktifkan kembali."
            : "Formulir QR publik untuk {$branch->name} dinonaktifkan (Kill Switch).");
    }

    public function posterPdf(string $type, Request $request)
    {
        if (! in_array($type, ['all', 'parkir', 'customer'], true)) {
            abort(404);
        }

        $user = $request->user();
        abort_if($this->visibility->isMarketingLocked($user), 403);

        $branch = $this->resolveTargetBranch($user, $request->query('branch_id'));
        $counter = PublicFormCounter::forBranch((int) $branch->id);

        $logoPath = public_path('images/logo.png');
        $logoData = is_file($logoPath)
            ? 'data:image/png;base64,'.base64_encode((string) file_get_contents($logoPath))
            : null;
        $printedAt = now('Asia/Makassar')->locale('id')->translatedFormat('d F Y, H:i').' WITA';
        $safeBranch = preg_replace('/[^A-Za-z0-9\-]+/', '-', (string) $branch->code) ?: 'DM';

        if ($type === 'all') {
            $parkirUrl = url("/formulir/konter/{$counter->public_token}/parkir");
            $customerUrl = url("/formulir/konter/{$counter->public_token}/customer");

            $pdf = Pdf::loadView('pdf.public-form-poster-combined', [
                'branchName' => strtoupper($branch->name),
                'parkirQr' => $this->qrCode->publicForm($parkirUrl, 520),
                'customerQr' => $this->qrCode->publicForm($customerUrl, 520),
                'logoData' => $logoData,
                'printedAt' => $printedAt,
            ])->setPaper('a4', 'portrait');

            $filename = "Poster-QR-Form-Publik-{$safeBranch}.pdf";
        } else {
            $url = url("/formulir/konter/{$counter->public_token}/{$type}");
            $qrDataUri = $this->qrCode->publicForm($url, 520);

            $title = $type === 'parkir' ? 'FORMULIR LANGGANAN PARKIR' : 'FORMULIR DATA CUSTOMER';
            $subtitle = $type === 'parkir'
                ? 'Pendaftaran & Pengajuan Langganan Parkir Tenant'
                : 'Pengisian Data Administrasi Customer / Penagihan';

            $pdf = Pdf::loadView('pdf.public-form-poster', [
                'branchName' => strtoupper($branch->name),
                'title' => $title,
                'subtitle' => $subtitle,
                'qrDataUri' => $qrDataUri,
                'logoData' => $logoData,
                'printedAt' => $printedAt,
            ])->setPaper('a4', 'portrait');

            $filename = 'Poster-QR-'.ucfirst($type)."-{$safeBranch}.pdf";
        }

        if ($request->boolean('preview')) {
            return $pdf->stream($filename)
                ->header('Cache-Control', 'private, no-store, no-cache, must-revalidate');
        }

        return $pdf->download($filename);
    }

    public function storeInvite(Request $request)
    {
        $user = $request->user();
        abort_if($this->visibility->isMarketingLocked($user), 403);

        $validated = $request->validate([
            'branch_id' => 'nullable|integer',
            'form_type' => 'required|in:parkir,customer',
            'tenant_id' => 'nullable|integer|exists:tenants,id',
            'max_uses' => 'required|integer|min:1|max:20',
            'expires_hours' => 'required|integer|in:24,72,168',
            'label' => 'nullable|string|max:120',
        ]);

        $branch = $this->resolveTargetBranch($user, $validated['branch_id'] ?? null);

        if ($validated['form_type'] === 'parkir' && empty($validated['tenant_id'])) {
            return back()->withErrors([
                'tenant_id' => 'Pilih tenant aktif untuk undangan Formulir Langganan Parkir.',
            ]);
        }

        if (! empty($validated['tenant_id'])) {
            $tenant = Tenant::with('activeTenancy')->findOrFail($validated['tenant_id']);
            abort_unless((int) $tenant->branch_id === (int) $branch->id, 403, 'Tenant tidak berada pada cabang terpilih.');

            if ($validated['form_type'] === 'parkir' && ! $tenant->activeTenancy) {
                return back()->withErrors([
                    'tenant_id' => 'Tenant belum memiliki kontrak/tenancy aktif.',
                ]);
            }
        }

        $invite = PublicFormInvite::create([
            'token' => PublicFormInvite::generateToken(),
            'branch_id' => $branch->id,
            'form_type' => $validated['form_type'],
            'tenant_id' => $validated['tenant_id'] ?? null,
            'label' => PublicInputSanitizer::cleanText($validated['label'] ?? null, 120),
            'max_uses' => (int) $validated['max_uses'],
            'used_count' => 0,
            'expires_at' => now()->addHours((int) $validated['expires_hours']),
            'created_by' => $user->id,
        ]);

        return back()
            ->with('success', 'Tautan & QR undangan berhasil dibuat.')
            ->with('created_invite_id', $invite->id);
    }

    public function revokeInvite(PublicFormInvite $invite, Request $request)
    {
        $user = $request->user();
        abort_if($this->visibility->isMarketingLocked($user), 403);

        $allowedBranchIds = $this->allowedBranches($user)->pluck('id')->all();
        abort_unless(in_array((int) $invite->branch_id, $allowedBranchIds, true), 403);

        if ($invite->revoked_at === null) {
            $invite->update(['revoked_at' => now()]);
        }

        return back()->with('success', 'Tautan undangan berhasil dicabut dan tidak bisa dipakai lagi.');
    }

    private function allowedBranches($user)
    {
        if ($user->canViewAllBranches()) {
            return Branch::query()->orderBy('name')->get(['id', 'name', 'code']);
        }

        return Branch::query()
            ->where('id', $user->branch_id)
            ->get(['id', 'name', 'code']);
    }

    private function resolveTargetBranch($user, mixed $branchId): Branch
    {
        $branches = $this->allowedBranches($user);
        abort_if($branches->isEmpty(), 403, 'Cabang tidak ditemukan.');

        if ($branchId) {
            $selected = $branches->firstWhere('id', (int) $branchId);
            abort_unless($selected !== null, 403, 'Anda tidak memiliki akses ke cabang tersebut.');

            return $selected;
        }

        return $branches->first();
    }
}

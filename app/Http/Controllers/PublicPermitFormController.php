<?php

namespace App\Http\Controllers;

use App\Models\PublicFormCounter;
use App\Models\PublicFormInvite;
use App\Services\PermitRequestService;
use App\Services\PublicFormChallengeService;
use App\Support\PublicInputSanitizer;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class PublicPermitFormController extends Controller
{
    public function __construct(
        private PermitRequestService $permitService,
        private PublicFormChallengeService $challengeService,
    ) {}

    public function showInvite(string $token, Request $request)
    {
        $invite = PublicFormInvite::with(['branch', 'tenant.activeTenancy.unit'])
            ->where('token', $token)
            ->first();

        if (! $invite) {
            return $this->unavailable($request, 404, 'not_found', 'Tautan Formulir Tidak Ditemukan', 'Tautan atau QR yang Anda pindai tidak terdaftar. Silakan minta tautan baru ke petugas Tenancy.');
        }

        $counter = PublicFormCounter::forBranch((int) $invite->branch_id);
        if (! $counter->is_enabled) {
            return $this->unavailable(
                $request,
                403,
                'disabled',
                'Formulir Publik Sedang Dinonaktifkan',
                'Akses pengisian formulir mandiri untuk cabang ini sementara ditutup oleh petugas Tenancy.',
                $invite->branch?->name
            );
        }

        if (! $invite->isUsable()) {
            $status = $invite->statusKey();
            $message = match ($status) {
                'revoked' => 'Tautan undangan ini telah dicabut oleh petugas Tenancy.',
                'exhausted' => 'Tautan undangan ini sudah mencapai batas jumlah pengisian.',
                default => 'Masa berlaku tautan undangan ini telah berakhir.',
            };

            return $this->unavailable($request, 410, $status, 'Tautan Tidak Dapat Digunakan', $message, $invite->branch?->name);
        }

        $unit = $invite->tenant?->activeTenancy?->unit;
        $unitLabel = $unit
            ? collect([$unit->floor, $unit->block, $unit->unit_number])->filter()->join(' / ')
            : null;

        $challenge = $this->challengeService->issue("invite:{$invite->token}");

        return Inertia::render('PublicForm/Submit', [
            'accessMode' => 'invite',
            'formType' => $invite->form_type,
            'actionUrl' => route('public-forms.invite.submit', ['token' => $invite->token], false),
            'branchName' => $invite->branch?->name ?? 'Duta Mall',
            'inviteInfo' => [
                'tenantName' => $invite->tenant?->name,
                'unitLabel' => $unitLabel ?: null,
                'label' => $invite->label,
                'remainingUses' => max(0, $invite->max_uses - $invite->used_count),
                'expiresAt' => $invite->expires_at?->timezone('Asia/Makassar')->translatedFormat('d M Y, H:i').' WITA',
            ],
            'todayDate' => now('Asia/Makassar')->toDateString(),
            'challenge' => $challenge,
        ]);
    }

    public function submitInvite(string $token, Request $request)
    {
        $invite = PublicFormInvite::with(['branch', 'tenant.activeTenancy.unit'])
            ->where('token', $token)
            ->first();

        if (! $invite) {
            return $this->unavailable($request, 404, 'not_found', 'Tautan Formulir Tidak Ditemukan', 'Tautan atau QR yang Anda pindai tidak terdaftar.');
        }

        $counter = PublicFormCounter::forBranch((int) $invite->branch_id);
        if (! $counter->is_enabled) {
            return $this->unavailable($request, 403, 'disabled', 'Formulir Publik Sedang Dinonaktifkan', 'Akses pengisian formulir mandiri untuk cabang ini sementara ditutup oleh petugas Tenancy.', $invite->branch?->name);
        }

        if (! $invite->isUsable()) {
            return $this->unavailable($request, 410, $invite->statusKey(), 'Tautan Tidak Dapat Digunakan', 'Tautan undangan ini sudah kedaluwarsa, dicabut, atau habis kuotanya.', $invite->branch?->name);
        }

        $this->challengeService->verify(
            "invite:{$invite->token}",
            $request->input('_form_guard'),
            $request->input('challenge_answer'),
            $request->input('website_url')
        );

        $cleanData = $this->validateAndSanitize($request, $invite->form_type, 'invite', $invite);

        $this->permitService->createFromPublic($cleanData, [
            'source' => 'public_invite',
            'invite' => $invite,
            'branch_id' => $invite->branch_id,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return redirect()
            ->route('public-forms.submitted')
            ->with('public_form_receipt', [
                'formType' => $invite->form_type,
                'formLabel' => $invite->form_type === 'parkir' ? 'Formulir Langganan Parkir' : 'Customer Isi Form',
                'branchName' => $invite->branch?->name ?? 'Duta Mall',
                'submittedAt' => now('Asia/Makassar')->translatedFormat('d F Y, H:i').' WITA',
                'summaryName' => $invite->form_type === 'parkir'
                    ? ($invite->tenant?->name ?? $cleanData['applicant_name'])
                    : $cleanData['customer_company_name'],
            ]);
    }

    public function showCounter(string $publicToken, string $type, Request $request)
    {
        if (! in_array($type, ['parkir', 'customer'], true)) {
            abort(404);
        }

        $counter = PublicFormCounter::with('branch')
            ->where('public_token', $publicToken)
            ->firstOrFail();

        $counter->ensureFreshDailyCode();

        if (! $counter->is_enabled) {
            return $this->unavailable(
                $request,
                403,
                'disabled',
                'Formulir Konter Sedang Dinonaktifkan',
                'Formulir QR meja konter untuk cabang ini sedang ditutup sementara. Silakan hubungi petugas Tenancy.',
                $counter->branch?->name
            );
        }

        $challenge = $this->challengeService->issue("counter:{$counter->public_token}:{$type}");

        return Inertia::render('PublicForm/Submit', [
            'accessMode' => 'counter',
            'formType' => $type,
            'actionUrl' => route('public-forms.counter.submit', ['publicToken' => $counter->public_token, 'type' => $type], false),
            'branchName' => $counter->branch?->name ?? 'Duta Mall',
            'inviteInfo' => null,
            'todayDate' => now('Asia/Makassar')->toDateString(),
            'challenge' => $challenge,
        ]);
    }

    public function submitCounter(string $publicToken, string $type, Request $request)
    {
        if (! in_array($type, ['parkir', 'customer'], true)) {
            abort(404);
        }

        $counter = PublicFormCounter::with('branch')
            ->where('public_token', $publicToken)
            ->firstOrFail();

        $counter->ensureFreshDailyCode();

        if (! $counter->is_enabled) {
            return $this->unavailable(
                $request,
                403,
                'disabled',
                'Formulir Konter Sedang Dinonaktifkan',
                'Formulir QR meja konter untuk cabang ini sedang ditutup sementara.',
                $counter->branch?->name
            );
        }

        $failKey = 'pf-counter-fail:'.$counter->branch_id.':'.$request->ip();
        if (RateLimiter::tooManyAttempts($failKey, 5)) {
            $seconds = RateLimiter::availableIn($failKey);

            throw ValidationException::withMessages([
                'counter_code' => "Terlalu banyak percobaan kode konter salah. Coba lagi dalam {$seconds} detik.",
            ]);
        }

        $codeInput = (string) $request->input('counter_code', '');
        if (! $counter->verifyCode($codeInput)) {
            RateLimiter::hit($failKey, 600);

            throw ValidationException::withMessages([
                'counter_code' => 'Kode konter harian tidak cocok. Silakan lihat kode terbaru pada layar konter Tenancy.',
            ]);
        }

        RateLimiter::clear($failKey);

        $this->challengeService->verify(
            "counter:{$counter->public_token}:{$type}",
            $request->input('_form_guard'),
            $request->input('challenge_answer'),
            $request->input('website_url')
        );

        $cleanData = $this->validateAndSanitize($request, $type, 'counter');

        $this->permitService->createFromPublic($cleanData, [
            'source' => 'public_counter',
            'branch_id' => $counter->branch_id,
            'ip' => $request->ip(),
            'user_agent' => $request->userAgent(),
        ]);

        return redirect()
            ->route('public-forms.submitted')
            ->with('public_form_receipt', [
                'formType' => $type,
                'formLabel' => $type === 'parkir' ? 'Formulir Langganan Parkir' : 'Customer Isi Form',
                'branchName' => $counter->branch?->name ?? 'Duta Mall',
                'submittedAt' => now('Asia/Makassar')->translatedFormat('d F Y, H:i').' WITA',
                'summaryName' => $type === 'parkir'
                    ? $cleanData['store_name_snapshot']
                    : $cleanData['customer_company_name'],
            ]);
    }

    public function submitted(Request $request)
    {
        return Inertia::render('PublicForm/Submitted', [
            'receipt' => $request->session()->get('public_form_receipt'),
        ]);
    }

    private function unavailable(
        Request $request,
        int $status,
        string $reason,
        string $title,
        string $message,
        ?string $branchName = null,
    ) {
        return Inertia::render('PublicForm/Unavailable', [
            'reason' => $reason,
            'title' => $title,
            'message' => $message,
            'branchName' => $branchName,
        ])->toResponse($request)->setStatusCode($status);
    }

    private function validateAndSanitize(Request $request, string $formType, string $mode, ?PublicFormInvite $invite = null): array
    {
        if ($formType === 'parkir') {
            $rules = [
                'request_date' => 'required|date',
                'vehicle_plate' => ['required', 'string', 'min:3', 'max:20', 'regex:/^[A-Za-z0-9\s\-]+$/'],
                'vehicle_type' => 'required|in:mobil,motor',
                'pic_name' => 'required|string|min:3|max:120',
                'applicant_name' => 'required|string|min:3|max:120',
                'applicant_position' => 'required|string|min:2|max:120',
            ];

            if ($mode === 'counter' || ! $invite?->tenant_id) {
                $rules['store_name_snapshot'] = 'required|string|min:2|max:150';
                $rules['floor_snapshot'] = 'nullable|string|max:50';
                $rules['block_snapshot'] = 'nullable|string|max:50';
                $rules['unit_number_snapshot'] = 'nullable|string|max:50';
            }

            $validated = $request->validate($rules, [
                'vehicle_plate.regex' => 'Nomor polisi hanya boleh berisi huruf, angka, spasi, dan tanda hubung.',
            ]);

            $textFields = ['store_name_snapshot', 'floor_snapshot', 'block_snapshot', 'unit_number_snapshot', 'pic_name', 'applicant_name', 'applicant_position'];
            $this->guardFormulaPrefix($validated, $textFields);

            $cleaned = [
                'form_type' => 'parkir',
                'request_date' => $validated['request_date'],
                'vehicle_plate' => PublicInputSanitizer::cleanPlate($validated['vehicle_plate']),
                'vehicle_type' => $validated['vehicle_type'],
                'pic_name' => PublicInputSanitizer::cleanText($validated['pic_name'], 120),
                'applicant_name' => PublicInputSanitizer::cleanText($validated['applicant_name'], 120),
                'applicant_position' => PublicInputSanitizer::cleanText($validated['applicant_position'], 120),
            ];

            if (isset($validated['store_name_snapshot'])) {
                $cleaned['store_name_snapshot'] = PublicInputSanitizer::cleanText($validated['store_name_snapshot'], 150);
                $cleaned['floor_snapshot'] = PublicInputSanitizer::cleanText($validated['floor_snapshot'] ?? null, 50);
                $cleaned['block_snapshot'] = PublicInputSanitizer::cleanText($validated['block_snapshot'] ?? null, 50);
                $cleaned['unit_number_snapshot'] = PublicInputSanitizer::cleanText($validated['unit_number_snapshot'] ?? null, 50);
            }

            return $cleaned;
        }

        $validated = $request->validate([
            'customer_company_name' => 'required|string|min:3|max:255',
            'customer_invoice_address' => 'required|string|min:5|max:1000',
            'customer_company_phone' => 'required|string|min:6|max:50',
            'customer_npwp_number' => 'nullable|string|max:50',
            'customer_npwp_name' => 'nullable|string|max:255',
            'customer_npwp_address' => 'nullable|string|max:1000',
            'customer_pic_name' => 'required|string|min:3|max:255',
            'customer_pic_position' => 'required|string|min:2|max:255',
            'customer_pic_ktp' => 'required|string|min:5|max:50',
            'customer_pic_phone' => 'required|string|min:6|max:50',
            'customer_pic_email' => 'required|email|max:255',
            'customer_tenant_relation' => 'nullable|string|max:255',
            'customer_billing_description' => 'required|string|min:3|max:1000',
            'customer_amount' => 'required|numeric|min:0|max:999999999999.99',
            'customer_city' => 'required|string|min:2|max:100',
            'customer_notes' => 'nullable|string|max:2000',
            'customer_request_date' => 'required|date',
        ]);

        $multilineFields = ['customer_invoice_address', 'customer_npwp_address', 'customer_billing_description', 'customer_notes'];
        $singleLineFields = [
            'customer_company_name', 'customer_company_phone', 'customer_npwp_number', 'customer_npwp_name',
            'customer_pic_name', 'customer_pic_position', 'customer_pic_ktp', 'customer_pic_phone',
            'customer_pic_email', 'customer_tenant_relation', 'customer_city',
        ];
        $this->guardFormulaPrefix($validated, [...$singleLineFields, ...$multilineFields]);

        $cleaned = [
            'form_type' => 'customer',
            'customer_amount' => $validated['customer_amount'],
            'customer_request_date' => $validated['customer_request_date'],
            'request_date' => $validated['customer_request_date'],
        ];

        foreach ($singleLineFields as $field) {
            $cleaned[$field] = PublicInputSanitizer::cleanText($validated[$field] ?? null, 255);
        }

        foreach ($multilineFields as $field) {
            $maxLen = $field === 'customer_notes' ? 2000 : 1000;
            $cleaned[$field] = PublicInputSanitizer::cleanMultiline($validated[$field] ?? null, $maxLen);
        }

        return $cleaned;
    }

    private function guardFormulaPrefix(array $validated, array $fields): void
    {
        $errors = [];

        foreach ($fields as $field) {
            if (array_key_exists($field, $validated) && PublicInputSanitizer::hasFormulaPrefix($validated[$field])) {
                $errors[$field] = 'Input tidak boleh diawali karakter formula (=, +, -, @).';
            }
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }
}

<?php

namespace App\Http\Controllers;

use App\Exports\PsmContractsExport;
use App\Models\Branch;
use App\Models\Loo;
use App\Models\LooHistory;
use App\Models\PsmAddendum;
use App\Models\PsmContract;
use App\Models\Tenant;
use App\Models\User;
use App\Services\BranchScopeService;
use App\Services\PsmDocumentService;
use App\Services\PsmService;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Maatwebsite\Excel\Facades\Excel;

class PsmContractController extends Controller
{
    public function __construct(
        private BranchScopeService $branchScope,
        private PsmService $psmService,
        private PsmDocumentService $documents,
    ) {}

    public function index(Request $request)
    {
        $user = $request->user();
        $baseQuery = $this->filteredContractQuery($request);

        $today = now()->timezone('Asia/Makassar')->toDateString();
        $in90Days = now()->timezone('Asia/Makassar')->addDays(90)->toDateString();

        $summary = [
            'total' => (clone $baseQuery)->count(),
            'in_progress' => (clone $baseQuery)->whereIn('status', ['draft', 'review'])->count(),
            'ready_to_sign' => (clone $baseQuery)->where('status', 'ready_to_sign')->count(),
            'signed' => (clone $baseQuery)->where('status', 'signed')->count(),
            'expiring_soon' => (clone $baseQuery)
                ->where('status', 'signed')
                ->whereNotNull('effective_end_date')
                ->whereBetween('effective_end_date', [$today, $in90Days])
                ->count(),
            'total_addendums' => PsmAddendum::query()
                ->whereIn('psm_contract_id', (clone $baseQuery)->select('psm_contracts.id'))
                ->count(),
        ];

        $tab = $request->input('tab') === 'addendums' ? 'addendums' : 'contracts';

        $contracts = (clone $baseQuery)
            ->with([
                'branch:id,name,code',
                'loo:id,loo_number,prospective_tenant_name,status',
                'tenant:id,name,legal_entity_name',
                'latestAddendum',
            ])
            ->withCount([
                'addendums',
                'addendums as signed_addendums_count' => fn ($q) => $q->where('status', 'signed'),
            ])
            ->latest('updated_at')
            ->paginate(15)
            ->withQueryString()
            ->through(fn (PsmContract $psm) => $this->indexRow($psm, $user));

        $contractIdsForAddendums = (clone $baseQuery)->select('psm_contracts.id');
        $addendumQuery = PsmAddendum::query()
            ->whereIn('psm_contract_id', $contractIdsForAddendums)
            ->with([
                'contract:id,branch_id,loo_id,tenant_id,psm_number,second_party_entity',
                'contract.branch:id,name,code',
                'contract.loo:id,loo_number,prospective_tenant_name',
                'contract.tenant:id,name',
            ])
            ->when($request->search, function (Builder $q, string $search) {
                $q->where(function (Builder $w) use ($search) {
                    $w->where('addendum_number', 'like', "%{$search}%")
                        ->orWhere('title', 'like', "%{$search}%")
                        ->orWhere('summary', 'like', "%{$search}%")
                        ->orWhereHas('contract', fn (Builder $c) => $c
                            ->where('psm_number', 'like', "%{$search}%")
                            ->orWhere('second_party_entity', 'like', "%{$search}%"));
                });
            })
            ->latest('updated_at');

        $addendums = $tab === 'addendums'
            ? $addendumQuery->paginate(15)->withQueryString()->through(function (PsmAddendum $addendum) use ($user) {
                $psm = $addendum->contract;
                $canDocs = $this->canViewDocuments($user);

                return [
                    'id' => $addendum->id,
                    'psm_contract_id' => $addendum->psm_contract_id,
                    'psm_number' => $psm?->psm_number ?? '—',
                    'loo_number' => $psm?->loo?->loo_number,
                    'branch_name' => $psm?->branch?->name ?? '—',
                    'tenant_name' => $psm?->tenant?->name ?? $psm?->loo?->prospective_tenant_name ?? $psm?->second_party_entity ?? '—',
                    'sequence_no' => $addendum->sequence_no,
                    'roman_sequence' => $addendum->roman_sequence,
                    'addendum_number' => $addendum->addendum_number,
                    'change_type' => $addendum->change_type,
                    'change_type_label' => $addendum->changeTypeLabel(),
                    'title' => $addendum->title,
                    'summary' => $canDocs ? $addendum->summary : null,
                    'status' => $addendum->status,
                    'status_label' => $addendum->statusLabel(),
                    'effective_date' => $addendum->effective_date?->toDateString(),
                    'signed_date' => $addendum->signed_date?->toDateString(),
                    'has_signed_file' => ! empty($addendum->signed_file_path),
                    'detail_url' => "/psm-contracts/{$addendum->psm_contract_id}",
                ];
            })
            : null;

        $canManage = $user->can('psm.manage');
        $eligibleLoos = $canManage ? $this->eligibleLoos($user) : [];
        $tenants = $canManage ? $this->branchTenants($user) : [];

        return Inertia::render('Psm/Index', [
            'contracts' => $contracts,
            'addendums' => $addendums,
            'summary' => $summary,
            'filters' => [
                'search' => $request->input('search', ''),
                'status' => $request->input('status', ''),
                'branch_id' => $request->input('branch_id', ''),
                'expiring_in_days' => $request->input('expiring_in_days', ''),
                'tab' => $tab,
            ],
            'branches' => Branch::orderBy('name')->get(['id', 'name', 'code']),
            'eligibleLoos' => $eligibleLoos,
            'tenants' => $tenants,
            'meta' => $this->psmMeta(true),
            'permissions' => $this->permissionsPayload($user),
        ]);
    }

    public function show(PsmContract $psmContract, Request $request)
    {
        $this->authorizePsmAccess($psmContract, $request);

        $user = $request->user();
        $psmContract->load([
            'branch',
            'loo.tenant',
            'loo.unit',
            'loo.sections',
            'tenant',
            'creator:id,name',
            'signedRecorder:id,name',
            'addendums.creator:id,name',
            'addendums.signedRecorder:id,name',
        ]);

        $history = [];
        if ($psmContract->loo_id) {
            $history = LooHistory::query()
                ->where('loo_id', $psmContract->loo_id)
                ->where('action', 'like', 'psm_%')
                ->with('user:id,name')
                ->latest()
                ->limit(30)
                ->get()
                ->map(fn (LooHistory $h) => [
                    'id' => $h->id,
                    'action' => $h->action,
                    'from_status' => $h->from_status,
                    'to_status' => $h->to_status,
                    'metadata' => $h->metadata,
                    'user_name' => $h->user?->name,
                    'created_at' => $h->created_at?->toISOString(),
                ])
                ->all();
        } else {
            $history = $this->buildStandaloneHistory($psmContract);
        }

        return Inertia::render('Psm/Show', [
            'contract' => $this->psmService->serializeForUser($psmContract, $user),
            'history' => $history,
            'meta' => $this->psmMeta(),
            'permissions' => $this->permissionsPayload($user),
        ]);
    }

    public function store(Request $request)
    {
        $user = $request->user();

        $validated = $this->validateContract($request);

        $loo = null;
        if (! empty($validated['loo_id'])) {
            $loo = Loo::findOrFail($validated['loo_id']);
            abort_unless($loo->branch_id === $user->branch_id || $user->canViewAllBranches(), 403);
            abort_if($loo->status === 'cancelled', 422, 'LOO yang dibatalkan tidak dapat dibuatkan PSM.');
            abort_if($loo->psmContract()->exists(), 422, 'LOO ini sudah memiliki PSM Induk.');

            $validated['branch_id'] = $loo->branch_id;
            $validated['tenant_id'] = ! empty($validated['tenant_id']) ? $validated['tenant_id'] : $loo->tenant_id;
        } else {
            if (! $user->canViewAllBranches()) {
                $validated['branch_id'] = $user->branch_id;
            }
            if (! empty($validated['tenant_id'])) {
                $tenant = Tenant::findOrFail($validated['tenant_id']);
                abort_unless(
                    (int) $tenant->branch_id === (int) $validated['branch_id'] || $user->canViewAllBranches(),
                    422,
                    'Tenant tidak berada di cabang yang dipilih.'
                );
            }
        }

        $psm = $this->psmService->createContract(
            $validated,
            $user,
            $request->file('draft_file'),
            $request->file('signed_file'),
        );

        if ($request->boolean('redirect_to_show')) {
            return redirect()->route('psm-contracts.show', $psm->id)->with('success', 'PSM berhasil dibuat.');
        }

        return back()->with('success', 'PSM berhasil dibuat.');
    }

    public function update(Request $request, PsmContract $psmContract)
    {
        $this->authorizePsmAccess($psmContract, $request);

        if ($psmContract->loo && $psmContract->loo->status === 'cancelled') {
            abort(422, 'LOO terkait sudah dibatalkan sehingga PSM tidak dapat diubah.');
        }

        if ($psmContract->isSubstanceLocked()) {
            $this->assertSignedSubstanceUnchanged($request, $psmContract);
        }

        $validated = $this->validateContract($request, $psmContract);

        $this->psmService->updateContract(
            $psmContract,
            $validated,
            $request->user(),
            $request->file('draft_file'),
            $request->file('signed_file'),
            $request->boolean('remove_draft_file'),
            $request->boolean('remove_signed_file'),
        );

        return back()->with('success', 'Data PSM berhasil diperbarui.');
    }

    public function destroy(Request $request, PsmContract $psmContract)
    {
        $this->authorizePsmAccess($psmContract, $request);

        $redirectToIndex = $request->boolean('redirect_to_index');
        $this->psmService->deleteContract($psmContract, $request->user());

        if ($redirectToIndex) {
            return redirect()->route('psm-contracts.index')->with('success', 'PSM berhasil dihapus.');
        }

        return back()->with('success', 'PSM berhasil dihapus.');
    }

    public function file(Request $request, PsmContract $psmContract, string $kind)
    {
        $this->authorizePsmAccess($psmContract, $request);
        $this->assertCanViewDocuments($request->user());
        abort_unless(in_array($kind, ['draft', 'signed'], true), 404);

        $pathColumn = "{$kind}_file_path";
        $nameColumn = "{$kind}_original_name";
        $mimeColumn = "{$kind}_mime";

        $path = $psmContract->{$pathColumn};
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        return $this->streamPrivateFile(
            $path,
            $psmContract->{$nameColumn} ?: basename($path),
            $psmContract->{$mimeColumn},
            $request->boolean('download')
        );
    }

    public function generateDraft(Request $request, PsmContract $psmContract, string $format)
    {
        $this->authorizePsmAccess($psmContract, $request);
        $this->assertCanViewDocuments($request->user());
        abort_unless(in_array($format, ['docx', 'pdf'], true), 404);

        $safeNo = Str::slug($psmContract->psm_number ?: "psm-{$psmContract->id}");

        if ($format === 'docx') {
            $path = $this->documents->generatePsmDocx($psmContract);

            return response()->download(
                $path,
                "Draft-PSM-{$safeNo}.docx",
                [
                    'Content-Type' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                    'Cache-Control' => 'no-store, no-cache, must-revalidate',
                    'X-Content-Type-Options' => 'nosniff',
                ]
            )->deleteFileAfterSend(true);
        }

        $pdf = $this->documents->generatePsmPdf($psmContract);
        $disposition = $request->boolean('download') ? 'attachment' : 'inline';

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "{$disposition}; filename=\"Draft-PSM-{$safeNo}.pdf\"",
            'Cache-Control' => 'no-store, no-cache, must-revalidate',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function storeAddendum(Request $request, PsmContract $psmContract)
    {
        $this->authorizePsmAccess($psmContract, $request);

        if ($psmContract->loo && $psmContract->loo->status === 'cancelled') {
            abort(422, 'LOO terkait sudah dibatalkan sehingga Adendum tidak dapat ditambahkan.');
        }

        abort_unless(
            $psmContract->canAcceptAddendum(),
            422,
            'Adendum hanya dapat dibuat setelah PSM Induk berstatus Ditandatangani. Untuk perubahan sebelum TTD, perbarui Draft PSM.'
        );

        $openAddendum = $psmContract->openAddendum();
        abort_if(
            $openAddendum !== null,
            422,
            "Masih ada Adendum {$openAddendum?->roman_sequence} ({$openAddendum?->statusLabel()}) yang belum selesai. Tandatangani atau batalkan terlebih dahulu sebelum membuat Adendum baru."
        );

        $validated = $this->validateAddendum($request, $psmContract);

        $this->psmService->createAddendum(
            $psmContract,
            $validated,
            $request->user(),
            $request->file('draft_file'),
            $request->file('signed_file'),
            $request->file('legal_doc_files', []),
            $request->input('remove_legal_docs', []),
        );

        return back()->with('success', 'Adendum PSM berhasil ditambahkan.');
    }

    public function updateAddendum(Request $request, PsmContract $psmContract, PsmAddendum $addendum)
    {
        $this->authorizeAddendum($psmContract, $addendum, $request);

        if ($psmContract->loo && $psmContract->loo->status === 'cancelled') {
            abort(422, 'LOO terkait sudah dibatalkan sehingga Adendum tidak dapat diubah.');
        }

        if ($addendum->isSubstanceLocked()) {
            $this->assertSignedAddendumSubstanceUnchanged($request, $addendum);
        }

        $validated = $this->validateAddendum($request, $psmContract, $addendum);

        $this->psmService->updateAddendum(
            $addendum,
            $validated,
            $request->user(),
            $request->file('draft_file'),
            $request->file('signed_file'),
            $request->boolean('remove_draft_file'),
            $request->boolean('remove_signed_file'),
            $request->file('legal_doc_files', []),
            $request->input('remove_legal_docs', []),
        );

        return back()->with('success', 'Adendum PSM berhasil diperbarui.');
    }

    public function destroyAddendum(Request $request, PsmContract $psmContract, PsmAddendum $addendum)
    {
        $this->authorizeAddendum($psmContract, $addendum, $request);

        $this->psmService->deleteAddendum($addendum, $request->user());

        return back()->with('success', 'Adendum PSM berhasil dihapus.');
    }

    public function addendumFile(Request $request, PsmContract $psmContract, PsmAddendum $addendum, string $kind)
    {
        $this->authorizeAddendum($psmContract, $addendum, $request);
        $this->assertCanViewDocuments($request->user());
        abort_unless(in_array($kind, ['draft', 'signed'], true), 404);

        $pathColumn = "{$kind}_file_path";
        $nameColumn = "{$kind}_original_name";
        $mimeColumn = "{$kind}_mime";

        $path = $addendum->{$pathColumn};
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        return $this->streamPrivateFile(
            $path,
            $addendum->{$nameColumn} ?: basename($path),
            $addendum->{$mimeColumn},
            $request->boolean('download')
        );
    }

    public function addendumLegalDoc(Request $request, PsmContract $psmContract, PsmAddendum $addendum, string $docKey)
    {
        $this->authorizeAddendum($psmContract, $addendum, $request);
        $this->assertCanViewDocuments($request->user());
        abort_unless(in_array($docKey, PsmAddendum::LEGAL_DOC_KEYS, true), 404);

        $meta = $addendum->profile_changes['legal_docs'][$docKey] ?? null;
        $path = is_array($meta) ? ($meta['path'] ?? null) : null;
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        return $this->streamPrivateFile(
            $path,
            $meta['original_name'] ?: basename($path),
            $meta['mime'] ?? null,
            $request->boolean('download')
        );
    }

    public function generateAddendumDraft(Request $request, PsmContract $psmContract, PsmAddendum $addendum, string $format)
    {
        $this->authorizeAddendum($psmContract, $addendum, $request);
        $this->assertCanViewDocuments($request->user());
        abort_unless(in_array($format, ['docx', 'pdf'], true), 404);

        $safeNo = Str::slug($addendum->addendum_number ?: "adendum-{$addendum->roman_sequence}-psm-{$psmContract->id}");

        if ($format === 'docx') {
            $path = $this->documents->generateAddendumDocx($addendum);

            return response()->download(
                $path,
                "Draft-Adendum-{$safeNo}.docx",
                [
                    'Content-Type' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
                    'Cache-Control' => 'no-store, no-cache, must-revalidate',
                    'X-Content-Type-Options' => 'nosniff',
                ]
            )->deleteFileAfterSend(true);
        }

        $pdf = $this->documents->generateAddendumPdf($addendum);
        $disposition = $request->boolean('download') ? 'attachment' : 'inline';

        return response($pdf->output(), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => "{$disposition}; filename=\"Draft-Adendum-{$safeNo}.pdf\"",
            'Cache-Control' => 'no-store, no-cache, must-revalidate',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    public function export(Request $request)
    {
        $this->assertCanViewDocuments($request->user());

        return Excel::download(
            new PsmContractsExport($this->filteredContractQuery($request)),
            'rekap-psm-adendum-'.now()->timezone('Asia/Makassar')->format('Y-m-d').'.xlsx'
        );
    }

    private function assertSignedSubstanceUnchanged(Request $request, PsmContract $psmContract): void
    {
        $requestedStatus = $request->input('status', $psmContract->status);
        abort_unless(
            in_array($requestedStatus, $psmContract->allowedNextStatuses(), true),
            422,
            'PSM yang sudah ditandatangani tidak dapat dikembalikan ke status pra-TTD atau dibatalkan.'
        );

        abort_if(
            $request->hasFile('draft_file') || $request->boolean('remove_draft_file'),
            422,
            'File draft PSM tidak dapat diubah setelah PSM ditandatangani.'
        );
        abort_if(
            $request->boolean('remove_signed_file'),
            422,
            'Scan TTD final tidak dapat dihapus setelah PSM ditandatangani.'
        );
        abort_if(
            $request->hasFile('signed_file') && ! empty($psmContract->signed_file_path),
            422,
            'Scan TTD final sudah tersimpan dan terkunci. Gunakan Adendum untuk dokumen perubahan.'
        );

        $lockedFields = [
            'psm_number',
            'title',
            'drafted_at',
            'sent_to_tenant_at',
            'signed_date',
            'effective_start_date',
            'effective_end_date',
            'signing_city',
            'first_party_company',
            'first_party_name',
            'first_party_position',
            'first_party_address',
            'second_party_entity',
            'second_party_name',
            'second_party_position',
            'second_party_address',
            'special_clauses',
        ];

        foreach ($lockedFields as $field) {
            if (! $request->exists($field)) {
                continue;
            }
            $incoming = trim((string) ($request->input($field) ?? ''));
            $current = $psmContract->{$field};
            $stored = trim((string) ($current instanceof \Carbon\CarbonInterface ? $current->toDateString() : ($current ?? '')));

            abort_if(
                $incoming !== $stored,
                422,
                'Substansi PSM yang sudah ditandatangani terkunci. Gunakan Adendum untuk perubahan klausul, masa berlaku, atau para pihak.'
            );
        }
    }

    private function validateContract(Request $request, ?PsmContract $existing = null): array
    {
        $statuses = array_keys(config('psm.statuses', []));

        $rules = [
            'branch_id' => $existing ? 'nullable|exists:branches,id' : 'required_without:loo_id|nullable|exists:branches,id',
            'loo_id' => $existing ? 'nullable' : 'nullable|exists:loos,id',
            'tenant_id' => 'nullable|exists:tenants,id',
            'psm_number' => [
                'nullable',
                'string',
                'max:120',
                Rule::unique('psm_contracts', 'psm_number')->ignore($existing?->id),
            ],
            'title' => 'nullable|string|max:255',
            'status' => ['required', Rule::in($statuses)],
            'drafted_at' => 'nullable|date',
            'sent_to_tenant_at' => 'nullable|date',
            'signed_date' => 'nullable|date',
            'effective_start_date' => 'nullable|date',
            'effective_end_date' => 'nullable|date|after_or_equal:effective_start_date',
            'signing_city' => 'nullable|string|max:100',
            'first_party_company' => 'nullable|string|max:255',
            'first_party_name' => 'nullable|string|max:255',
            'first_party_position' => 'nullable|string|max:255',
            'first_party_address' => 'nullable|string|max:500',
            'second_party_entity' => 'nullable|string|max:255',
            'second_party_name' => 'nullable|string|max:255',
            'second_party_position' => 'nullable|string|max:255',
            'second_party_address' => 'nullable|string|max:500',
            'archive_location' => 'nullable|string|max:255',
            'special_clauses' => 'nullable|string|max:5000',
            'notes' => 'nullable|string|max:3000',
            'draft_file' => 'nullable|file|mimes:pdf,doc,docx|max:15360',
            'signed_file' => 'nullable|file|mimes:pdf|max:15360',
        ];

        $validated = $request->validate($rules, [
            'psm_number.unique' => 'Nomor PSM sudah digunakan kontrak lain.',
            'effective_end_date.after_or_equal' => 'Tanggal berakhir harus sama atau setelah tanggal mulai berlaku.',
            'draft_file.mimes' => 'File draft PSM harus berupa PDF, DOC, atau DOCX.',
            'signed_file.mimes' => 'Scan TTD final PSM harus berupa PDF.',
        ]);

        if (! $existing && empty($validated['loo_id']) && empty($validated['tenant_id']) && empty($validated['second_party_entity'])) {
            throw ValidationException::withMessages([
                'second_party_entity' => 'Pilih LOO/Tenant atau isi nama badan hukum Pihak Kedua.',
            ]);
        }

        return $validated;
    }

    private function assertSignedAddendumSubstanceUnchanged(Request $request, PsmAddendum $addendum): void
    {
        $requestedStatus = $request->input('status', $addendum->status);
        abort_if(
            $requestedStatus !== 'signed',
            422,
            'Adendum yang sudah ditandatangani tidak dapat dikembalikan ke status pra-TTD atau dibatalkan.'
        );

        abort_if(
            $request->hasFile('draft_file') || $request->boolean('remove_draft_file'),
            422,
            'File draft Adendum tidak dapat diubah setelah Adendum ditandatangani.'
        );
        abort_if(
            $request->boolean('remove_signed_file'),
            422,
            'Scan TTD final Adendum tidak dapat dihapus setelah ditandatangani.'
        );
        abort_if(
            $request->hasFile('signed_file') && ! empty($addendum->signed_file_path),
            422,
            'Scan TTD final Adendum sudah tersimpan dan terkunci.'
        );

        $uploadedLegalDocs = array_filter(
            (array) $request->file('legal_doc_files', []),
            fn ($f) => $f !== null
        );
        abort_if(
            $uploadedLegalDocs !== [] || (array) $request->input('remove_legal_docs', []) !== [],
            422,
            'Berkas legalitas Adendum yang sudah ditandatangani terkunci dan tidak dapat diubah.'
        );

        $lockedFields = [
            'addendum_number',
            'change_type',
            'title',
            'summary',
            'clause_details',
            'effective_date',
            'signed_date',
        ];

        foreach ($lockedFields as $field) {
            if (! $request->exists($field)) {
                continue;
            }
            $incoming = trim((string) ($request->input($field) ?? ''));
            $current = $addendum->{$field};
            $stored = trim((string) ($current instanceof CarbonInterface ? $current->toDateString() : ($current ?? '')));

            abort_if(
                $incoming !== $stored,
                422,
                'Substansi Adendum yang sudah ditandatangani terkunci. Buat Adendum berikutnya jika terdapat perubahan baru.'
            );
        }

        if ($request->exists('change_payload')) {
            $incomingPayload = $this->normalizeAssocForComparison((array) $request->input('change_payload', []));
            $storedPayload = $this->normalizeAssocForComparison(is_array($addendum->change_payload) ? $addendum->change_payload : []);
            abort_if(
                $incomingPayload !== $storedPayload,
                422,
                'Rincian perubahan Adendum yang sudah ditandatangani terkunci.'
            );
        }

        if ($request->exists('profile_changes')) {
            $incomingProfile = $this->normalizeAssocForComparison(
                (array) $request->input('profile_changes', []),
                PsmAddendum::PROFILE_SCALAR_KEYS
            );
            $storedProfile = $this->normalizeAssocForComparison(
                is_array($addendum->profile_changes) ? $addendum->profile_changes : [],
                PsmAddendum::PROFILE_SCALAR_KEYS
            );
            abort_if(
                $incomingProfile !== $storedProfile,
                422,
                'Perubahan data PT / Pemilik pada Adendum yang sudah ditandatangani terkunci.'
            );
        }
    }

    /**
     * @param  array<string, mixed>  $raw
     * @param  array<int, string>|null  $onlyKeys
     * @return array<string, string>
     */
    private function normalizeAssocForComparison(array $raw, ?array $onlyKeys = null): array
    {
        $out = [];
        foreach ($raw as $key => $val) {
            if (! is_string($key)) {
                continue;
            }
            if ($onlyKeys !== null && ! in_array($key, $onlyKeys, true)) {
                continue;
            }
            if (is_array($val) || is_object($val)) {
                continue;
            }
            $trimmed = trim((string) ($val ?? ''));
            if ($trimmed !== '') {
                $out[$key] = $trimmed;
            }
        }
        ksort($out);

        return $out;
    }

    private function validateAddendum(Request $request, PsmContract $psmContract, ?PsmAddendum $existing = null): array
    {
        $statuses = array_keys(config('psm.addendum_statuses', []));
        $changeTypes = array_keys(config('psm.change_types', []));
        if ($existing && $existing->change_type && ! in_array($existing->change_type, $changeTypes, true)) {
            $changeTypes[] = $existing->change_type;
        }
        $transferTypes = array_keys(config('psm.transfer_types', []));
        $terminationReasons = array_keys(config('psm.termination_reasons', []));

        $isLocked = (bool) $existing?->isSubstanceLocked();
        $requiredRule = $isLocked ? 'sometimes|required' : 'required';

        $validated = $request->validate([
            'addendum_number' => 'nullable|string|max:120',
            'change_type' => [$isLocked ? 'sometimes' : 'required', Rule::in($changeTypes)],
            'title' => "{$requiredRule}|string|max:255",
            'summary' => "{$requiredRule}|string|max:3000",
            'clause_details' => 'nullable|string|max:8000',
            'change_payload' => 'nullable|array',
            'change_payload.new_end_date' => 'nullable|date',
            'change_payload.duration_label' => 'nullable|string|max:100',
            'change_payload.rent_notes' => 'nullable|string|max:1000',
            'change_payload.transfer_type' => ['nullable', Rule::in($transferTypes)],
            'change_payload.termination_reason' => ['nullable', Rule::in($terminationReasons)],
            'change_payload.handover_notes' => 'nullable|string|max:2000',
            'status' => [$isLocked ? 'sometimes' : 'required', Rule::in($statuses)],
            'effective_date' => 'nullable|date',
            'signed_date' => 'nullable|date',
            'archive_location' => 'nullable|string|max:255',
            'notes' => 'nullable|string|max:3000',
            'draft_file' => 'nullable|file|mimes:pdf,doc,docx|max:15360',
            'signed_file' => 'nullable|file|mimes:pdf|max:15360',
            'profile_changes' => 'nullable|array',
            'profile_changes.brand_name' => 'nullable|string|max:255',
            'profile_changes.trade_name' => 'nullable|string|max:255',
            'profile_changes.legal_entity_name' => 'nullable|string|max:255',
            'profile_changes.entity_type' => 'nullable|in:PT,CV,Perorangan',
            'profile_changes.akta_pendirian_date' => 'nullable|date',
            'profile_changes.akta_date' => 'nullable|date',
            'profile_changes.akta_perubahan_date' => 'nullable|date',
            'profile_changes.sk_akta_perubahan_date' => 'nullable|date',
            'profile_changes.legal_pic_name' => 'nullable|string|max:120',
            'profile_changes.legal_pic_phone' => 'nullable|string|max:30',
            'profile_changes.legal_pic_email' => 'nullable|email|max:255',
            'profile_changes.second_party_name' => 'nullable|string|max:255',
            'profile_changes.second_party_position' => 'nullable|string|max:255',
            'profile_changes.second_party_address' => 'nullable|string|max:500',
            'legal_doc_files' => 'nullable|array',
            'legal_doc_files.*' => 'nullable|file|mimes:pdf,jpg,jpeg,png|max:5120',
            'remove_legal_docs' => 'nullable|array',
            'remove_legal_docs.*' => ['string', Rule::in(PsmAddendum::LEGAL_DOC_KEYS)],
        ], [
            'title.required' => 'Perihal Adendum wajib diisi.',
            'summary.required' => 'Ringkasan perubahan Adendum wajib diisi.',
            'draft_file.mimes' => 'File draft Adendum harus berupa PDF, DOC, atau DOCX.',
            'signed_file.mimes' => 'Scan TTD final Adendum harus berupa PDF.',
            'legal_doc_files.*.mimes' => 'Berkas legalitas harus berupa PDF, JPG, JPEG, atau PNG.',
        ]);

        if (! $existing?->isSubstanceLocked()) {
            $effectiveType = $validated['change_type'];
            $effectiveStatus = $validated['status'];
            $effectiveNewEndDate = array_key_exists('change_payload', $validated)
                ? ($validated['change_payload']['new_end_date'] ?? null)
                : ($existing?->change_type === $effectiveType ? ($existing->change_payload['new_end_date'] ?? null) : null);
            $effectiveDate = array_key_exists('effective_date', $validated)
                ? ($validated['effective_date'] ?? null)
                : $existing?->effective_date?->toDateString();

            if ($effectiveType === 'perpanjangan_sewa') {
                if ($effectiveStatus === 'signed' && empty($effectiveNewEndDate)) {
                    throw ValidationException::withMessages([
                        'change_payload.new_end_date' => 'Tanggal berakhir baru wajib diisi sebelum Adendum Perpanjangan Sewa ditandatangani.',
                    ]);
                }
                if (! empty($effectiveNewEndDate)) {
                    $currentEnd = $psmContract->effective_end_date?->toDateString();
                    $currentStart = $psmContract->effective_start_date?->toDateString();
                    if ($currentEnd && $effectiveNewEndDate <= $currentEnd) {
                        throw ValidationException::withMessages([
                            'change_payload.new_end_date' => 'Tanggal berakhir baru harus lebih lambat dari tanggal berakhir kontrak saat ini.',
                        ]);
                    }
                    if (! $currentEnd && $currentStart && $effectiveNewEndDate < $currentStart) {
                        throw ValidationException::withMessages([
                            'change_payload.new_end_date' => 'Tanggal berakhir baru tidak boleh lebih awal dari tanggal mulai kontrak.',
                        ]);
                    }
                }
            }

            if ($effectiveType === 'pemberhentian_tenant' && $effectiveStatus === 'signed' && empty($effectiveDate)) {
                throw ValidationException::withMessages([
                    'effective_date' => 'Tanggal efektif pemberhentian wajib diisi sebelum Adendum ditandatangani.',
                ]);
            }
        }

        return $validated;
    }

    private function filteredContractQuery(Request $request): Builder
    {
        $query = PsmContract::query()
            ->when($request->search, function (Builder $q, string $search) {
                $q->where(function (Builder $w) use ($search) {
                    $w->where('psm_number', 'like', "%{$search}%")
                        ->orWhere('title', 'like', "%{$search}%")
                        ->orWhere('second_party_entity', 'like', "%{$search}%")
                        ->orWhereHas('loo', fn (Builder $l) => $l
                            ->where('loo_number', 'like', "%{$search}%")
                            ->orWhere('prospective_tenant_name', 'like', "%{$search}%"))
                        ->orWhereHas('tenant', fn (Builder $t) => $t->where('name', 'like', "%{$search}%"));
                });
            })
            ->when($request->status, function (Builder $q, string $status) {
                if ($status === 'in_progress') {
                    $q->whereIn('status', ['draft', 'review']);
                } else {
                    $q->where('status', $status);
                }
            })
            ->when($request->branch_id, fn (Builder $q, $branchId) => $q->where('branch_id', $branchId))
            ->when(is_numeric($request->expiring_in_days) && (int) $request->expiring_in_days > 0, function (Builder $q) use ($request) {
                $days = min(3650, (int) $request->expiring_in_days);
                $today = now()->timezone('Asia/Makassar')->toDateString();
                $until = now()->timezone('Asia/Makassar')->addDays($days)->toDateString();

                $q->where('status', 'signed')
                    ->whereNotNull('effective_end_date')
                    ->whereBetween('effective_end_date', [$today, $until]);
            });

        $this->branchScope->apply($query, $request->user());

        return $query;
    }

    private function indexRow(PsmContract $psm, User $user): array
    {
        $canDocs = $this->canViewDocuments($user);

        return [
            'id' => $psm->id,
            'branch_id' => $psm->branch_id,
            'branch_name' => $psm->branch?->name ?? '—',
            'loo_id' => $psm->loo_id,
            'loo_number' => $psm->loo?->loo_number,
            'loo_status' => $psm->loo?->status,
            'tenant_id' => $psm->tenant_id,
            'tenant_name' => $psm->tenant?->name ?? $psm->loo?->prospective_tenant_name ?? $psm->second_party_entity ?? '—',
            'second_party_entity' => $psm->second_party_entity,
            'psm_number' => $psm->psm_number,
            'title' => $psm->title,
            'status' => $psm->status,
            'status_label' => $psm->statusLabel(),
            'signed_date' => $psm->signed_date?->toDateString(),
            'effective_start_date' => $psm->effective_start_date?->toDateString(),
            'effective_end_date' => $psm->effective_end_date?->toDateString(),
            'addendums_count' => (int) ($psm->addendums_count ?? 0),
            'signed_addendums_count' => (int) ($psm->signed_addendums_count ?? 0),
            'latest_addendum' => $psm->latestAddendum ? [
                'roman_sequence' => $psm->latestAddendum->roman_sequence,
                'change_type' => $psm->latestAddendum->change_type,
                'change_type_label' => $psm->latestAddendum->changeTypeLabel(),
                'status' => $psm->latestAddendum->status,
                'status_label' => $psm->latestAddendum->statusLabel(),
            ] : null,
            'has_draft_file' => ! empty($psm->draft_file_path),
            'has_signed_file' => ! empty($psm->signed_file_path),
            'signed_preview_url' => $canDocs && $psm->signed_file_path ? "/psm-contracts/{$psm->id}/files/signed" : null,
            'archive_location' => $canDocs ? $psm->archive_location : null,
            'detail_url' => "/psm-contracts/{$psm->id}",
        ];
    }

    private function eligibleLoos(User $user): array
    {
        $query = Loo::query()
            ->where('status', '!=', 'cancelled')
            ->whereDoesntHave('psmContract')
            ->with(['branch:id,name,code', 'tenant:id,name,legal_entity_name', 'sections'])
            ->latest()
            ->limit(150);

        $this->branchScope->apply($query, $user);

        return $query->get()->map(fn (Loo $loo) => [
            'id' => $loo->id,
            'loo_number' => $loo->loo_number,
            'branch_id' => $loo->branch_id,
            'branch_name' => $loo->branch?->name ?? '—',
            'tenant_name' => $loo->tenant?->name ?? $loo->prospective_tenant_name ?? '—',
            'status' => $loo->status,
            'prefill' => $this->psmService->buildPrefillFromLoo($loo),
        ])->values()->all();
    }

    private function branchTenants(User $user): array
    {
        $query = Tenant::query()
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(250);

        $this->branchScope->apply($query, $user);

        return $query->get(['id', 'branch_id', 'name', 'legal_entity_name', 'pic_name', 'pic_position', 'company_address'])->all();
    }

    private function streamPrivateFile(string $path, string $filename, ?string $storedMime, bool $download)
    {
        $ext = strtolower(pathinfo($path, PATHINFO_EXTENSION));
        $mime = $storedMime ?: match ($ext) {
            'pdf' => 'application/pdf',
            'jpg', 'jpeg' => 'image/jpeg',
            'png' => 'image/png',
            'webp' => 'image/webp',
            'docx' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'doc' => 'application/msword',
            default => 'application/octet-stream',
        };

        $isInline = $mime === 'application/pdf' || $ext === 'pdf' || str_starts_with($mime, 'image/');
        $disposition = ($download || ! $isInline) ? 'attachment' : 'inline';
        $safeFilename = str_replace('"', '', $filename);

        return response(Storage::disk('local')->get($path), 200, [
            'Content-Type' => $mime,
            'Content-Disposition' => "{$disposition}; filename=\"{$safeFilename}\"",
            'Cache-Control' => 'no-store, no-cache, must-revalidate',
            'X-Content-Type-Options' => 'nosniff',
        ]);
    }

    private function authorizePsmAccess(PsmContract $psmContract, Request $request): void
    {
        $user = $request->user();
        abort_unless($psmContract->branch_id === $user->branch_id || $user->canViewAllBranches(), 403);
    }

    private function authorizeAddendum(PsmContract $psmContract, PsmAddendum $addendum, Request $request): void
    {
        $this->authorizePsmAccess($psmContract, $request);
        abort_unless((int) $addendum->psm_contract_id === (int) $psmContract->id, 404);
    }

    private function canViewDocuments(User $user): bool
    {
        return $user->can('psm.view_documents') || $user->can('psm.manage');
    }

    private function assertCanViewDocuments(User $user): void
    {
        abort_unless($this->canViewDocuments($user), 403, 'Anda tidak berwenang membuka dokumen kontrak PSM.');
    }

    private function psmMeta(bool $includeBranchDefaults = false): array
    {
        $meta = [
            'statuses' => config('psm.statuses'),
            'addendum_statuses' => config('psm.addendum_statuses'),
            'change_types' => config('psm.change_types'),
            'termination_reasons' => config('psm.termination_reasons'),
            'transfer_types' => config('psm.transfer_types'),
        ];

        if ($includeBranchDefaults) {
            $meta['branch_defaults'] = config('psm.branch_defaults');
        }

        return $meta;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function buildStandaloneHistory(PsmContract $psm): array
    {
        $items = [];
        $seq = 1;

        $items[] = [
            'id' => "psm-created-{$psm->id}",
            'action' => 'psm_created',
            'from_status' => null,
            'to_status' => $psm->status,
            'metadata' => ['psm_number' => $psm->psm_number],
            'user_name' => $psm->creator?->name,
            'created_at' => $psm->created_at?->toISOString(),
            '_sort' => ($psm->created_at?->getTimestamp() ?? 0).'-'.str_pad((string) $seq++, 4, '0', STR_PAD_LEFT),
        ];

        if ($psm->signed_date) {
            $signedAt = $psm->signed_uploaded_at ?? $psm->signed_date->copy()->startOfDay();
            $items[] = [
                'id' => "psm-signed-{$psm->id}",
                'action' => 'psm_signed',
                'from_status' => null,
                'to_status' => 'signed',
                'metadata' => ['psm_number' => $psm->psm_number],
                'user_name' => $psm->signedRecorder?->name ?? $psm->creator?->name,
                'created_at' => $signedAt->toISOString(),
                '_sort' => $signedAt->getTimestamp().'-'.str_pad((string) $seq++, 4, '0', STR_PAD_LEFT),
            ];
        }

        foreach ($psm->addendums as $addendum) {
            $items[] = [
                'id' => "add-created-{$addendum->id}",
                'action' => 'psm_addendum_created',
                'from_status' => null,
                'to_status' => $addendum->status,
                'metadata' => [
                    'sequence_roman' => $addendum->roman_sequence,
                    'addendum_number' => $addendum->addendum_number,
                ],
                'user_name' => $addendum->creator?->name,
                'created_at' => $addendum->created_at?->toISOString(),
                '_sort' => ($addendum->created_at?->getTimestamp() ?? 0).'-'.str_pad((string) $seq++, 4, '0', STR_PAD_LEFT),
            ];

            if ($addendum->status === 'signed') {
                $addSignedAt = $addendum->applied_at ?? $addendum->signed_date?->copy()->startOfDay() ?? $addendum->updated_at;
                $items[] = [
                    'id' => "add-signed-{$addendum->id}",
                    'action' => 'psm_addendum_signed',
                    'from_status' => null,
                    'to_status' => 'signed',
                    'metadata' => [
                        'sequence_roman' => $addendum->roman_sequence,
                        'addendum_number' => $addendum->addendum_number,
                    ],
                    'user_name' => $addendum->signedRecorder?->name,
                    'created_at' => $addSignedAt?->toISOString(),
                    '_sort' => ($addSignedAt?->getTimestamp() ?? 0).'-'.str_pad((string) $seq++, 4, '0', STR_PAD_LEFT),
                ];

                if ($addendum->applied_at) {
                    $appliedAction = match ($addendum->change_type) {
                        'perpanjangan_sewa' => 'psm_addendum_extended',
                        'perubahan_badan_hukum' => 'psm_addendum_profile_applied',
                        'pemberhentian_tenant' => 'psm_addendum_terminated',
                        default => null,
                    };
                    if ($appliedAction) {
                        $items[] = [
                            'id' => "add-applied-{$addendum->id}",
                            'action' => $appliedAction,
                            'from_status' => null,
                            'to_status' => null,
                            'metadata' => [
                                'sequence_roman' => $addendum->roman_sequence,
                                'addendum_number' => $addendum->addendum_number,
                            ],
                            'user_name' => $addendum->signedRecorder?->name,
                            'created_at' => $addendum->applied_at->toISOString(),
                            '_sort' => $addendum->applied_at->getTimestamp().'-'.str_pad((string) $seq++, 4, '0', STR_PAD_LEFT),
                        ];
                    }
                }
            }
        }

        usort($items, fn (array $a, array $b) => strcmp($b['_sort'], $a['_sort']));

        return array_map(function (array $item) {
            unset($item['_sort']);

            return $item;
        }, array_slice($items, 0, 30));
    }

    private function permissionsPayload(User $user): array
    {
        return [
            'canView' => $user->can('psm.view'),
            'canViewDocuments' => $this->canViewDocuments($user),
            'canManage' => $user->can('psm.manage'),
        ];
    }
}

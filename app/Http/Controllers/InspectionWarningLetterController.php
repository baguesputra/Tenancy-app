<?php

namespace App\Http\Controllers;

use App\Models\Inspection;
use App\Models\InspectionWarningLetter;
use App\Services\InspectionWarningLetterService;
use Illuminate\Http\Request;

class InspectionWarningLetterController extends Controller
{
    public function __construct(
        private InspectionWarningLetterService $service,
    ) {}

    public function upsert(Inspection $inspection, Request $request)
    {
        $this->authorizeAccess($inspection, $request);

        $validated = $request->validate([
            'letter_number' => 'nullable|string|max:100',
            'subject' => 'nullable|string|max:255',
            'warning_level' => 'required|integer|in:1,2',
            'issued_date' => 'required|date',
            'due_date' => 'required|date|after_or_equal:issued_date',
            'previous_letter_number' => 'required_if:warning_level,2|nullable|string|max:100',
            'previous_letter_date' => 'required_if:warning_level,2|nullable|date',
            'previous_letter_subject' => 'required_if:warning_level,2|nullable|string|max:255',
            'city' => 'required|string|max:100',
            'mall_name' => 'required|string|max:150',
            'tenant_name_snapshot' => 'required|string|max:200',
            'tenant_category_label' => 'nullable|string|max:150',
            'unit_location_snapshot' => 'nullable|string|max:255',
            'office_phone' => 'nullable|string|max:120',
            'signer_left_name' => 'required|string|max:150',
            'signer_left_position' => 'required|string|max:150',
            'signer_right_name' => 'required|string|max:150',
            'signer_right_position' => 'required|string|max:150',
            'cc_list' => 'nullable|array',
            'cc_list.*' => 'nullable|string|max:200',
            'letterhead_mode' => 'required|in:preprinted,digital',
            'sync_capa_due_date' => 'boolean',
            'items' => 'required_if:warning_level,1|array',
            'items.*.text' => 'required_if:warning_level,1|nullable|string|max:1000',
            'items.*.photo_title' => 'nullable|string|max:160',
            'items.*.source_type' => 'nullable|string|max:40',
            'items.*.source_id' => 'nullable|string|max:64',
            'items.*.photo_paths' => 'nullable|array',
            'items.*.photo_paths.*' => 'string|max:255',
        ]);

        $letter = $this->service->save($inspection, $validated, $request->user());
        $isLocked = $letter->warning_level === 1
            && InspectionWarningLetter::where('inspection_id', $inspection->id)->where('warning_level', 2)->exists();

        if ($request->wantsJson()) {
            return response()->json([
                'letter' => $this->service->serialize($letter, $isLocked),
            ]);
        }

        return back()->with('success', 'Surat teguran sidak berhasil disimpan.');
    }

    public function pdf(Inspection $inspection, Request $request)
    {
        $this->authorizeAccess($inspection, $request);

        $letter = $inspection->warningLetter;
        abort_if(! $letter, 404, 'Surat teguran sidak belum dibuat untuk inspeksi ini.');

        return $this->streamPdf($letter, $request);
    }

    public function pdfLetter(Inspection $inspection, InspectionWarningLetter $warningLetter, Request $request)
    {
        $this->authorizeAccess($inspection, $request);
        abort_unless($warningLetter->inspection_id === $inspection->id, 404);

        return $this->streamPdf($warningLetter, $request);
    }

    public function docx(Inspection $inspection, Request $request)
    {
        $this->authorizeAccess($inspection, $request);

        $letter = $inspection->warningLetter;
        abort_if(! $letter, 404, 'Surat teguran sidak belum dibuat untuk inspeksi ini.');

        return $this->downloadDocx($letter);
    }

    public function docxLetter(Inspection $inspection, InspectionWarningLetter $warningLetter, Request $request)
    {
        $this->authorizeAccess($inspection, $request);
        abort_unless($warningLetter->inspection_id === $inspection->id, 404);

        return $this->downloadDocx($warningLetter);
    }

    private function streamPdf(InspectionWarningLetter $letter, Request $request)
    {
        $pdf = $this->service->buildPdf($letter);
        $filename = $this->buildFilename($letter, 'pdf');

        if ($request->boolean('preview')) {
            return $pdf->stream($filename)
                ->header('Cache-Control', 'private, no-store, no-cache, must-revalidate');
        }

        return $pdf->download($filename)
            ->header('Cache-Control', 'private, no-store, no-cache, must-revalidate');
    }

    private function downloadDocx(InspectionWarningLetter $letter)
    {
        $tmpPath = $this->service->buildDocx($letter);
        $filename = $this->buildFilename($letter, 'docx');

        return response()->download($tmpPath, $filename, [
            'Content-Type' => 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
            'Cache-Control' => 'private, no-store, no-cache, must-revalidate',
        ])->deleteFileAfterSend(true);
    }

    private function buildFilename($letter, string $ext): string
    {
        $levelRoman = $letter->warning_level_roman;
        $safeTenant = preg_replace('/[^A-Za-z0-9\-]+/', '-', (string) $letter->tenant_name_snapshot) ?: 'Tenant';
        $safeNumber = preg_replace('/[^A-Za-z0-9\-]+/', '-', (string) $letter->letter_number) ?: 'Draft';

        return trim("Surat-Teguran-Sidak-Ke-{$levelRoman}-{$safeTenant}-{$safeNumber}", '-').".{$ext}";
    }

    private function authorizeAccess(Inspection $inspection, Request $request): void
    {
        $user = $request->user();
        $inspection->loadMissing('session');
        $isOwner = $inspection->session->user_id === $user->id;
        $isSameBranch = $user->branch_id && (int) $inspection->session->branch_id === (int) $user->branch_id;
        abort_unless($isOwner || $isSameBranch || $user->canViewAllBranches(), 403);
    }
}

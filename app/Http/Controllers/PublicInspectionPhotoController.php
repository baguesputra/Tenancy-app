<?php

namespace App\Http\Controllers;

use App\Models\Inspection;
use App\Models\InspectionExtraPhoto;
use App\Models\InspectionFinding;
use App\Models\InspectionPhoto;
use App\Models\ScannableCode;
use App\Services\InspectionPhotoDownloadService;

class PublicInspectionPhotoController extends Controller
{
    public function __construct(
        private InspectionPhotoDownloadService $photoDownloader,
    ) {}

    public function downloadAllPhotos(string $token)
    {
        $inspection = $this->resolveCompletedInspection($token);

        return $this->photoDownloader->downloadInspectionZip($inspection);
    }

    public function downloadAnswerPhoto(string $token, InspectionPhoto $photo)
    {
        $inspection = $this->resolveCompletedInspection($token);
        $photo->loadMissing('answer');
        abort_unless($photo->answer?->inspection_id === $inspection->id, 404);

        return $this->photoDownloader->downloadAnswerPhoto($photo);
    }

    public function downloadExtraPhoto(string $token, InspectionExtraPhoto $photo)
    {
        $inspection = $this->resolveCompletedInspection($token);
        abort_unless($photo->inspection_id === $inspection->id, 404);

        return $this->photoDownloader->downloadExtraPhoto($photo);
    }

    public function downloadFindingPhoto(string $token, InspectionFinding $finding)
    {
        $inspection = $this->resolveCompletedInspection($token);
        abort_unless($finding->inspection_id === $inspection->id, 404);

        return $this->photoDownloader->downloadFindingResolutionPhoto($finding);
    }

    private function resolveCompletedInspection(string $token): Inspection
    {
        $scannable = ScannableCode::with('scannable')
            ->where('token', $token)
            ->firstOrFail();

        $inspection = $scannable->scannable;
        abort_unless($inspection instanceof Inspection, 404);

        $inspection->loadMissing('session');
        $done = $inspection->status === 'completed'
            || ($inspection->session && $inspection->session->status === 'completed');
        abort_unless($done, 404);

        return $inspection;
    }
}

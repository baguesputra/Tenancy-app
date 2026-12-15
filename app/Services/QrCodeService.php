<?php

namespace App\Services;

use App\Models\Tenant;
use BaconQrCode\Common\ErrorCorrectionLevel;
use BaconQrCode\Encoder\Encoder;
use GdImage;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use SimpleSoftwareIO\QrCode\Facades\QrCode;

/**
 * Generates high error-correction (Level H) PNG QR codes with a centered
 * brand or tenant logo plate (falling back to a crisp monogram badge).
 */
class QrCodeService
{
    private const QUIET_MODULES = 2;

    private const CACHE_TTL_SECONDS = 86400;

    public function publicForm(string $url, int $size = 520): string
    {
        return $this->generatePngDataUri(
            url: $url,
            size: $size,
            logoAbsPath: $this->mallLogoPath(),
            initials: null,
        );
    }

    public function forTenant(string $url, ?Tenant $tenant, int $size = 480): string
    {
        if ($tenant === null) {
            return $this->publicForm($url, $size);
        }

        $logoAbsPath = $this->resolveTenantLogoPath($tenant);
        $initials = $this->extractInitials($tenant->name ?: $tenant->trade_name);

        return $this->generatePngDataUri(
            url: $url,
            size: $size,
            logoAbsPath: $logoAbsPath,
            initials: $initials,
        );
    }

    public function extractInitials(?string $name): string
    {
        $cleaned = trim((string) preg_replace('/[^\p{L}\p{N}\s]+/u', ' ', (string) $name));
        if ($cleaned === '') {
            return 'TN';
        }

        $words = preg_split('/\s+/u', $cleaned, -1, PREG_SPLIT_NO_EMPTY) ?: [];
        if (count($words) >= 2) {
            return mb_strtoupper(mb_substr($words[0], 0, 1).mb_substr($words[1], 0, 1), 'UTF-8');
        }

        $first = $words[0];

        return mb_strtoupper(mb_substr($first, 0, 2), 'UTF-8');
    }

    private function generatePngDataUri(
        string $url,
        int $size,
        ?string $logoAbsPath,
        ?string $initials,
    ): string {
        if (! extension_loaded('gd')) {
            $svg = (string) QrCode::size($size)->margin(1)->generate($url);

            return 'data:image/svg+xml;base64,'.base64_encode($svg);
        }

        $logoSig = '';
        if ($logoAbsPath !== null && is_file($logoAbsPath)) {
            clearstatcache(true, $logoAbsPath);
            $logoSig = (string) (@md5_file($logoAbsPath) ?: filemtime($logoAbsPath).':'.filesize($logoAbsPath));
        }

        $cacheKey = 'qr.v2.'.md5((string) json_encode([
            $url,
            $size,
            $logoAbsPath,
            $logoSig,
            $initials,
        ]));

        return Cache::remember($cacheKey, self::CACHE_TTL_SECONDS, function () use ($url, $size, $logoAbsPath, $initials) {
            return $this->renderPngDataUri($url, $size, $logoAbsPath, $initials);
        });
    }

    private function renderPngDataUri(
        string $url,
        int $size,
        ?string $logoAbsPath,
        ?string $initials,
    ): string {
        $qr = Encoder::encode($url, ErrorCorrectionLevel::H(), 'UTF-8');
        $matrix = $qr->getMatrix();
        $modules = $matrix->getWidth();
        $totalModules = $modules + (self::QUIET_MODULES * 2);
        $scale = max(4, (int) ceil($size / $totalModules));
        $canvasSize = $totalModules * $scale;
        $qrInnerSize = $modules * $scale;

        $canvas = imagecreatetruecolor($canvasSize, $canvasSize);
        imagealphablending($canvas, true);
        imagesavealpha($canvas, false);

        $white = imagecolorallocate($canvas, 255, 255, 255);
        $dark = imagecolorallocate($canvas, 15, 23, 42);
        imagefilledrectangle($canvas, 0, 0, $canvasSize - 1, $canvasSize - 1, $white);

        $offset = self::QUIET_MODULES * $scale;
        for ($y = 0; $y < $modules; $y++) {
            for ($x = 0; $x < $modules; $x++) {
                if ($matrix->get($x, $y) === 1) {
                    $px = $offset + ($x * $scale);
                    $py = $offset + ($y * $scale);
                    imagefilledrectangle($canvas, $px, $py, $px + $scale - 1, $py + $scale - 1, $dark);
                }
            }
        }

        $drewLogo = false;
        if ($logoAbsPath !== null && is_file($logoAbsPath)) {
            $drewLogo = $this->overlayLogoImage($canvas, $canvasSize, $qrInnerSize, $scale, $logoAbsPath);
        }

        if (! $drewLogo && $initials !== null) {
            $this->overlayMonogramBadge($canvas, $canvasSize, $qrInnerSize, $initials);
        }

        ob_start();
        imagepng($canvas, null, 6);
        $pngBytes = (string) ob_get_clean();
        imagedestroy($canvas);

        return 'data:image/png;base64,'.base64_encode($pngBytes);
    }

    private function overlayLogoImage(
        GdImage $canvas,
        int $canvasSize,
        int $qrInnerSize,
        int $scale,
        string $logoAbsPath,
    ): bool {
        $bytes = @file_get_contents($logoAbsPath);
        if ($bytes === false || $bytes === '') {
            return false;
        }

        $logo = @imagecreatefromstring($bytes);
        if (! $logo instanceof GdImage) {
            return false;
        }

        $srcW = imagesx($logo);
        $srcH = imagesy($logo);
        if ($srcW <= 0 || $srcH <= 0) {
            imagedestroy($logo);

            return false;
        }

        $ratio = $srcW / $srcH;
        // Landscape brand logos get a wider horizontal cap and shorter vertical cap
        // so they stay crisp inside Level H recovery (~6% QR area) away from corner finders.
        $maxW = $ratio > 1.35 ? $qrInnerSize * 0.26 : $qrInnerSize * 0.20;
        $maxH = $ratio > 1.35 ? $qrInnerSize * 0.145 : $qrInnerSize * 0.20;
        $fitScale = min($maxW / $srcW, $maxH / $srcH);

        $dstW = max(12, (int) round($srcW * $fitScale));
        $dstH = max(12, (int) round($srcH * $fitScale));

        $pad = max(8, (int) round($scale * 1.1));
        $plateW = $dstW + ($pad * 2);
        $plateH = $dstH + ($pad * 2);

        $plateX1 = (int) round(($canvasSize - $plateW) / 2);
        $plateY1 = (int) round(($canvasSize - $plateH) / 2);
        $plateX2 = $plateX1 + $plateW - 1;
        $plateY2 = $plateY1 + $plateH - 1;
        $radius = max(8, (int) round(min($plateW, $plateH) * 0.18));

        $this->drawWhitePlate($canvas, $plateX1, $plateY1, $plateX2, $plateY2, $radius);

        $dstX = (int) round(($canvasSize - $dstW) / 2);
        $dstY = (int) round(($canvasSize - $dstH) / 2);

        imagealphablending($canvas, true);
        imagealphablending($logo, true);
        imagecopyresampled($canvas, $logo, $dstX, $dstY, 0, 0, $dstW, $dstH, $srcW, $srcH);
        imagedestroy($logo);

        return true;
    }

    private function overlayMonogramBadge(
        GdImage $canvas,
        int $canvasSize,
        int $qrInnerSize,
        string $initials,
    ): void {
        $plateSize = max(56, (int) round($qrInnerSize * 0.24));
        $plateX1 = (int) round(($canvasSize - $plateSize) / 2);
        $plateY1 = (int) round(($canvasSize - $plateSize) / 2);
        $plateX2 = $plateX1 + $plateSize - 1;
        $plateY2 = $plateY1 + $plateSize - 1;
        $plateRadius = max(8, (int) round($plateSize * 0.22));

        $this->drawWhitePlate($canvas, $plateX1, $plateY1, $plateX2, $plateY2, $plateRadius);

        $inset = max(5, (int) round($plateSize * 0.10));
        $badgeX1 = $plateX1 + $inset;
        $badgeY1 = $plateY1 + $inset;
        $badgeX2 = $plateX2 - $inset;
        $badgeY2 = $plateY2 - $inset;
        $badgeRadius = max(6, (int) round(($badgeX2 - $badgeX1) * 0.20));

        $navy = imagecolorallocate($canvas, 27, 54, 93);
        $white = imagecolorallocate($canvas, 255, 255, 255);
        $this->drawFilledRoundedRect($canvas, $badgeX1, $badgeY1, $badgeX2, $badgeY2, $badgeRadius, $navy);

        $fontPath = base_path('vendor/dompdf/dompdf/lib/fonts/DejaVuSans-Bold.ttf');
        $badgeSize = $badgeX2 - $badgeX1 + 1;
        $centerX = ($badgeX1 + $badgeX2) / 2;
        $centerY = ($badgeY1 + $badgeY2) / 2;

        if (is_file($fontPath) && function_exists('imagettftext')) {
            $fontSize = max(11, round($badgeSize * 0.36, 1));
            $bbox = imagettfbbox($fontSize, 0, $fontPath, $initials);
            if ($bbox !== false) {
                $minX = min($bbox[0], $bbox[2], $bbox[4], $bbox[6]);
                $maxX = max($bbox[0], $bbox[2], $bbox[4], $bbox[6]);
                $minY = min($bbox[1], $bbox[3], $bbox[5], $bbox[7]);
                $maxY = max($bbox[1], $bbox[3], $bbox[5], $bbox[7]);

                $textX = (int) round($centerX - (($minX + $maxX) / 2));
                $textY = (int) round($centerY - (($minY + $maxY) / 2));
                imagettftext($canvas, $fontSize, 0, $textX, $textY, $white, $fontPath, $initials);

                return;
            }
        }

        $gdFont = 5;
        $textW = imagefontwidth($gdFont) * strlen($initials);
        $textH = imagefontheight($gdFont);
        imagestring(
            $canvas,
            $gdFont,
            (int) round($centerX - ($textW / 2)),
            (int) round($centerY - ($textH / 2)),
            $initials,
            $white
        );
    }

    private function drawWhitePlate(GdImage $canvas, int $x1, int $y1, int $x2, int $y2, int $radius): void
    {
        $borderColor = imagecolorallocate($canvas, 203, 215, 230);
        $white = imagecolorallocate($canvas, 255, 255, 255);

        $this->drawFilledRoundedRect($canvas, $x1, $y1, $x2, $y2, $radius, $borderColor);
        $this->drawFilledRoundedRect($canvas, $x1 + 2, $y1 + 2, $x2 - 2, $y2 - 2, max(4, $radius - 2), $white);
    }

    private function drawFilledRoundedRect(
        GdImage $canvas,
        int $x1,
        int $y1,
        int $x2,
        int $y2,
        int $radius,
        int $color,
    ): void {
        $radius = max(1, min($radius, (int) floor(($x2 - $x1) / 2), (int) floor(($y2 - $y1) / 2)));

        imagefilledrectangle($canvas, $x1 + $radius, $y1, $x2 - $radius, $y2, $color);
        imagefilledrectangle($canvas, $x1, $y1 + $radius, $x2, $y2 - $radius, $color);

        $diameter = $radius * 2;
        imagefilledellipse($canvas, $x1 + $radius, $y1 + $radius, $diameter, $diameter, $color);
        imagefilledellipse($canvas, $x2 - $radius, $y1 + $radius, $diameter, $diameter, $color);
        imagefilledellipse($canvas, $x1 + $radius, $y2 - $radius, $diameter, $diameter, $color);
        imagefilledellipse($canvas, $x2 - $radius, $y2 - $radius, $diameter, $diameter, $color);
    }

    private function resolveTenantLogoPath(Tenant $tenant): ?string
    {
        $logoPath = $tenant->logo_path;
        if (! $logoPath) {
            return null;
        }

        $disk = Storage::disk('public');
        if (! $disk->exists($logoPath)) {
            return null;
        }

        $absPath = $disk->path($logoPath);

        return is_file($absPath) ? $absPath : null;
    }

    private function mallLogoPath(): ?string
    {
        $path = public_path('images/logo.png');

        return is_file($path) ? $path : null;
    }
}

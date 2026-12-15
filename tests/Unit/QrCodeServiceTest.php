<?php

namespace Tests\Unit;

use App\Models\Tenant;
use App\Services\QrCodeService;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class QrCodeServiceTest extends TestCase
{
    private QrCodeService $service;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('public');
        Cache::flush();
        $this->service = app(QrCodeService::class);
    }

    public function test_extract_initials_formats_expected_monograms(): void
    {
        $this->assertSame('SC', $this->service->extractInitials('Starbucks Coffee'));
        $this->assertSame('UN', $this->service->extractInitials('Uniqlo'));
        $this->assertSame('HM', $this->service->extractInitials('H&M'));
        $this->assertSame('TN', $this->service->extractInitials('   '));
        $this->assertSame('TN', $this->service->extractInitials(null));
    }

    public function test_public_form_generates_valid_square_png_with_mall_logo(): void
    {
        $dataUri = $this->service->publicForm('https://tenancy.test/formulir/konter/abc/parkir', 520);

        $this->assertStringStartsWith('data:image/png;base64,', $dataUri);

        $raw = base64_decode(substr($dataUri, strlen('data:image/png;base64,')));
        $this->assertNotFalse($raw);
        $this->assertStringStartsWith("\x89PNG", $raw);

        $img = @imagecreatefromstring($raw);
        $this->assertNotFalse($img);
        $this->assertSame(imagesx($img), imagesy($img));
        $this->assertGreaterThanOrEqual(520, imagesx($img));
        imagedestroy($img);
    }

    public function test_for_tenant_embeds_logo_fallback_monogram_and_refreshes_cache(): void
    {
        $url = 'https://tenancy.test/scan/11111111-1111-1111-1111-111111111111';

        $noTenantQr = $this->service->forTenant($url, null, 440);
        $this->assertStringStartsWith('data:image/png;base64,', $noTenantQr);

        $tenantWithoutLogo = new Tenant([
            'name' => 'Starbucks Coffee',
            'logo_path' => null,
        ]);
        $monogramQr = $this->service->forTenant($url, $tenantWithoutLogo, 440);
        $this->assertStringStartsWith('data:image/png;base64,', $monogramQr);
        $this->assertNotSame($noTenantQr, $monogramQr);

        $logoV1 = $this->makePngBytes(96, 96, [220, 38, 38]);
        Storage::disk('public')->put('tenants/logos/starbucks.png', $logoV1);

        $tenantWithLogo = new Tenant([
            'name' => 'Starbucks Coffee',
            'logo_path' => 'tenants/logos/starbucks.png',
        ]);
        $logoQrV1 = $this->service->forTenant($url, $tenantWithLogo, 440);
        $this->assertStringStartsWith('data:image/png;base64,', $logoQrV1);
        $this->assertNotSame($monogramQr, $logoQrV1);

        // Replacing logo with different dimensions/bytes updates the cached QR output
        $logoV2 = $this->makePngBytes(140, 80, [16, 185, 129]);
        Storage::disk('public')->put('tenants/logos/starbucks.png', $logoV2);
        clearstatcache();

        $logoQrV2 = $this->service->forTenant($url, $tenantWithLogo, 440);
        $this->assertNotSame($logoQrV1, $logoQrV2);
    }

    private function makePngBytes(int $width, int $height, array $rgb): string
    {
        $img = imagecreatetruecolor($width, $height);
        $color = imagecolorallocate($img, $rgb[0], $rgb[1], $rgb[2]);
        imagefilledrectangle($img, 0, 0, $width - 1, $height - 1, $color);

        ob_start();
        imagepng($img);
        $bytes = (string) ob_get_clean();
        imagedestroy($img);

        return $bytes;
    }
}

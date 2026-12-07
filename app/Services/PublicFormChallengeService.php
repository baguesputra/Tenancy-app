<?php

namespace App\Services;

use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Validation\ValidationException;

class PublicFormChallengeService
{
    public function issue(string $contextKey): array
    {
        $a = random_int(2, 9);
        $b = random_int(1, 9);
        $issuedAt = now()->timestamp;
        $ttlSeconds = max(300, (int) config('permit.public_guard_ttl_minutes', 120) * 60);

        $payload = json_encode([
            'iat' => $issuedAt,
            'exp' => $issuedAt + $ttlSeconds,
            'ans' => (string) ($a + $b),
            'nonce' => bin2hex(random_bytes(16)),
            'ctx' => hash('sha256', $contextKey),
        ], JSON_THROW_ON_ERROR);

        return [
            'guard' => Crypt::encryptString($payload),
            'question' => "Berapa hasil {$a} + {$b}?",
        ];
    }

    public function verify(string $contextKey, ?string $guardToken, mixed $answer, ?string $honeypot): void
    {
        if (trim((string) $honeypot) !== '') {
            throw ValidationException::withMessages([
                'challenge_answer' => 'Permintaan ditolak oleh validasi keamanan formulir.',
            ]);
        }

        if (! $guardToken) {
            throw ValidationException::withMessages([
                'challenge_answer' => 'Sesi formulir tidak valid. Silakan muat ulang halaman dan coba lagi.',
            ]);
        }

        try {
            $decoded = json_decode(Crypt::decryptString($guardToken), true, 512, JSON_THROW_ON_ERROR);
        } catch (\Throwable) {
            throw ValidationException::withMessages([
                'challenge_answer' => 'Token keamanan formulir tidak valid. Silakan muat ulang halaman.',
            ]);
        }

        if (
            ! is_array($decoded)
            || ! isset($decoded['iat'], $decoded['exp'], $decoded['ans'], $decoded['nonce'], $decoded['ctx'])
        ) {
            throw ValidationException::withMessages([
                'challenge_answer' => 'Token keamanan formulir rusak. Silakan muat ulang halaman.',
            ]);
        }

        if (! hash_equals((string) $decoded['ctx'], hash('sha256', $contextKey))) {
            throw ValidationException::withMessages([
                'challenge_answer' => 'Token formulir tidak cocok dengan halaman ini. Silakan muat ulang.',
            ]);
        }

        $now = now()->timestamp;

        if ($now > (int) $decoded['exp']) {
            throw ValidationException::withMessages([
                'challenge_answer' => 'Formulir sudah terlalu lama dibuka. Silakan muat ulang halaman.',
            ]);
        }

        $minFillSeconds = max(0, (int) config('permit.public_min_fill_seconds', 3));
        if (($now - (int) $decoded['iat']) < $minFillSeconds) {
            throw ValidationException::withMessages([
                'challenge_answer' => 'Pengisian terdeteksi terlalu cepat. Mohon periksa kembali isian Anda lalu kirim ulang.',
            ]);
        }

        if (! hash_equals((string) $decoded['ans'], trim((string) $answer))) {
            throw ValidationException::withMessages([
                'challenge_answer' => 'Jawaban verifikasi angka tidak sesuai. Silakan hitung ulang.',
            ]);
        }

        $ttlMinutes = max(5, (int) config('permit.public_guard_ttl_minutes', 120));
        $accepted = Cache::add(
            'public_form_nonce:'.$decoded['nonce'],
            1,
            now()->addMinutes($ttlMinutes)
        );

        if (! $accepted) {
            throw ValidationException::withMessages([
                'challenge_answer' => 'Formulir ini sudah dikirim sebelumnya. Silakan muat ulang untuk pengajuan baru.',
            ]);
        }
    }
}

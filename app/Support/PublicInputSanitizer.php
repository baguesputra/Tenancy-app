<?php

namespace App\Support;

class PublicInputSanitizer
{
    public static function cleanText(?string $value, int $maxLength = 255): ?string
    {
        if ($value === null) {
            return null;
        }

        $text = strip_tags($value);
        $text = preg_replace('/[\x00-\x1F\x7F]/u', ' ', $text) ?? $text;
        $text = preg_replace('/\s+/u', ' ', $text) ?? $text;
        $text = trim($text);

        if ($text === '') {
            return null;
        }

        return mb_substr($text, 0, $maxLength);
    }

    public static function cleanMultiline(?string $value, int $maxLength = 2000): ?string
    {
        if ($value === null) {
            return null;
        }

        $text = strip_tags($value);
        $text = str_replace(["\r\n", "\r"], "\n", $text);
        $text = preg_replace('/[\x00-\x09\x0B\x0C\x0E-\x1F\x7F]/u', '', $text) ?? $text;
        $text = trim($text);

        if ($text === '') {
            return null;
        }

        return mb_substr($text, 0, $maxLength);
    }

    public static function cleanPlate(?string $value): ?string
    {
        $clean = self::cleanText($value, 20);

        return $clean !== null ? strtoupper($clean) : null;
    }

    public static function hasFormulaPrefix(?string $value): bool
    {
        if ($value === null) {
            return false;
        }

        $raw = (string) $value;
        if ($raw === '') {
            return false;
        }

        if (in_array($raw[0], ["\t", "\r"], true)) {
            return true;
        }

        $trimmed = ltrim($raw);
        if ($trimmed === '') {
            return false;
        }

        $first = $trimmed[0];
        if (in_array($first, ['=', '@'], true)) {
            return true;
        }

        if (in_array($first, ['+', '-'], true)) {
            // Nomor telepon atau angka negatif diperbolehkan; karakter lain mengindikasikan formula CSV/Excel.
            return ! preg_match('/^[+\-][0-9\s\-().,]+$/', $trimmed);
        }

        return false;
    }
}

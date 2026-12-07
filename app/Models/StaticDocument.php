<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Storage;

class StaticDocument extends Model
{
    public const KEYS = ['peraturan-fitout', 'tata-tertib-lembur', 'penitipan-barang'];

    protected $fillable = [
        'key', 'branch_id', 'file_path', 'original_name', 'mime', 'size', 'uploaded_by',
    ];

    public function branch()
    {
        return $this->belongsTo(Branch::class);
    }

    public function uploadedBy()
    {
        return $this->belongsTo(User::class, 'uploaded_by');
    }

    /**
     * Prioritas: file branch permit → file semua branch → null (pakai Blade bawaan).
     */
    public static function forPermit(string $key, mixed $branchId): ?self
    {
        return static::where('key', $key)->where('branch_id', $branchId)->first()
            ?? static::where('key', $key)->whereNull('branch_id')->first();
    }

    public function isPdf(): bool
    {
        return strtolower((string) $this->mime) === 'application/pdf'
            || strtolower(pathinfo((string) $this->original_name, PATHINFO_EXTENSION)) === 'pdf';
    }

    public function downloadResponse(bool $preview = false)
    {
        abort_unless(Storage::disk('local')->exists($this->file_path), 404, 'File dokumen tidak ditemukan.');

        if ($preview && $this->isPdf()) {
            return Storage::disk('local')->response($this->file_path, $this->original_name, [
                'Content-Type' => 'application/pdf',
                'Cache-Control' => 'private, no-store, no-cache, must-revalidate',
            ]);
        }

        return Storage::disk('local')->download($this->file_path, $this->original_name);
    }
}

<?php

namespace App\Services;

use App\Models\Loo;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

/**
 * Field bertipe `file` disimpan sebagai string path, `file_multiple` sebagai array path.
 */
class LooSectionService
{
    public const FILE_FIELDS = ['file', 'file_multiple'];

    public const FITOUT_CHECKLIST_KEYS = ['fitout_checklist_pre', 'fitout_checklist_post'];

    /**
     * Departemen checklist toko → permission pengisi.
     * Kontraktor dikoordinasi tim tenant management.
     */
    public const FITOUT_DEPARTMENT_PERMISSIONS = [
        'legal' => 'loos.legal_edit',
        'finance' => 'loos.accounting_edit',
        'tenancy' => 'loos.tenant_mgmt_edit',
        'engineering' => 'loos.engineering_edit',
        'kontraktor' => 'loos.tenant_mgmt_edit',
    ];

    public function collect(array $input, array $config, Loo $loo, array $existing): array
    {
        $data = [];

        foreach ($config['fields'] as $field) {
            $name = $field['name'];
            $type = $field['type'];

            if ($type === 'file') {
                $data[$name] = $this->storeOne($input, $name, $loo, $existing[$name] ?? null);
            } elseif ($type === 'file_multiple') {
                $data[$name] = $this->storeMany($input, $name, $loo, $existing[$name] ?? []);
            } elseif ($type === 'group' || $type === 'repeater') {
                $raw = $this->decode($input[$name] ?? []);
                $data[$name] = $type === 'group'
                    ? $this->collect($raw, ['fields' => $field['fields']], $loo, $existing[$name] ?? [])
                    : $this->collectRepeater($raw, $field['fields'], $loo, $existing[$name] ?? []);
            } elseif ($type === 'checklist_table') {
                $data[$name] = $this->collectChecklist($this->decode($input[$name] ?? []), $field);
            } elseif ($type === 'multiselect') {
                $data[$name] = self::decodeList($input[$name] ?? []);
            } else {
                $data[$name] = $input[$name] ?? null;
            }
        }

        return $data;
    }

    /**
     * Validasi upload baru berdasarkan `accept` + `max_kb` di config.
     * Hanya field yang benar-benar mengirim file yang divalidasi, sehingga
     * path lama yang dikirim balik frontend tidak dianggap upload.
     */
    public function validateUploads(Request $request, array $config, array $existing = []): void
    {
        $rules = [];
        $countErrors = [];

        foreach ($config['fields'] ?? [] as $field) {
            if (! in_array($field['type'], self::FILE_FIELDS, true)) {
                continue;
            }

            $name = $field['name'];

            if ($field['type'] === 'file_multiple' && isset($field['max_files'])) {
                $maxFiles = (int) $field['max_files'];
                $stored = array_values(array_filter(
                    is_array($existing[$name] ?? null) ? $existing[$name] : [],
                    fn ($p) => is_string($p) && $p !== ''
                ));
                $existingKey = "{$name}_existing";
                if ($request->has($existingKey)) {
                    $requested = array_map('strval', self::decodeList($request->input($existingKey)));
                    $retainedCount = count(array_intersect($stored, $requested));
                } else {
                    $retainedCount = count($stored);
                }

                $uploaded = $request->file($name);
                $newCount = is_array($uploaded)
                    ? count(array_filter($uploaded, fn ($f) => $f instanceof UploadedFile))
                    : ($uploaded instanceof UploadedFile ? 1 : 0);

                if (($retainedCount + $newCount) > $maxFiles) {
                    $countErrors[$name] = "{$field['label']} maksimal {$maxFiles} foto (terkirim ".($retainedCount + $newCount).' foto).';
                }
            }

            if (! isset($field['max_kb']) || ! $request->hasFile($name)) {
                continue;
            }

            $rule = ['file', 'max:'.$field['max_kb']];

            $extensions = array_filter(array_map(
                fn ($ext) => ltrim(trim($ext), '.'),
                explode(',', $field['accept'] ?? '')
            ));

            if ($extensions !== []) {
                $rule[] = 'mimes:'.implode(',', $extensions);
            }

            if ($field['type'] === 'file_multiple') {
                $uploaded = $request->file($name);
                if (is_array($uploaded)) {
                    $rules[$name] = ['array'];
                    $rules[$name.'.*'] = $rule;
                } else {
                    $rules[$name] = $rule;
                }
            } else {
                $rules[$name] = $rule;
            }
        }

        if ($countErrors !== []) {
            throw ValidationException::withMessages($countErrors);
        }

        if ($rules !== []) {
            $request->validate($rules);
        }
    }

    /**
     * Daftar departemen checklist yang boleh diisi user.
     * Semua role bisa MELIHAT (route `loos.view`); mengisi dibatasi per dept.
     */
    public function editableFitoutDepartments(User $user): array
    {
        if ($user->can('loos.dashboard')) {
            return array_keys(self::FITOUT_DEPARTMENT_PERMISSIONS);
        }

        $editable = [];
        foreach (self::FITOUT_DEPARTMENT_PERMISSIONS as $dept => $permission) {
            if ($user->can($permission)) {
                $editable[] = $dept;
            }
        }

        return $editable;
    }

    /**
     * Guard dept-level: upload TTD departemen atau isi dept di luar wewenang
     * yang berbeda dari data tersimpan → 403. Post ulang tak berubah lolos
     * (frontend selalu kirim seluruh state).
     */
    public function assertFitoutDepartmentsAllowed(array $input, array $config, array $current, array $editable): void
    {
        $field = collect($config['fields'])->firstWhere('type', 'checklist_table');
        if (! $field) {
            return;
        }

        foreach ($field['departments'] as $dept) {
            $key = $dept['key'];

            if (in_array($key, $editable, true)) {
                continue;
            }

            if (($input["signature_{$key}"] ?? null) instanceof UploadedFile) {
                abort(403, 'Tidak berwenang mengisi bagian '.$dept['label'].'.');
            }
        }

        $posted = $this->decode($input['checklist'] ?? []);
        $stored = $current['checklist'] ?? [];

        foreach ($field['departments'] as $dept) {
            $key = $dept['key'];
            if (in_array($key, $editable, true)) {
                continue;
            }

            $postedItems = $this->sanitizeFitoutDeptItems($posted[$key] ?? [], $dept);
            if ($this->fitoutDeptItemsEmpty($postedItems)) {
                continue;
            }

            $storedItems = $this->sanitizeFitoutDeptItems($stored[$key] ?? [], $dept);
            if ($postedItems != $storedItems) {
                abort(403, 'Tidak berwenang mengisi bagian '.$dept['label'].'.');
            }
        }
    }

    /**
     * Gabungkan hasil collect: dept di luar wewenang dikembalikan ke data
     * tersimpan, dan stempel pengesahan digital (`signoff`, `tenant_signed`,
     * `gm_approved`) selalu dipertahankan dari sisi server agar tidak dapat
     * dipalsukan atau terhapus saat simpan draft/submit biasa.
     */
    public function mergeFitoutDepartments(array $data, array $current, array $editable, array $config): array
    {
        $field = collect($config['fields'])->firstWhere('type', 'checklist_table');
        $departments = $field['departments'] ?? [];

        foreach ($departments as $dept) {
            $key = $dept['key'];
            $isDeptSigned = ! empty($current['checklist'][$key]['signoff']['signed']);

            if ((! in_array($key, $editable, true) || $isDeptSigned) && isset($current['checklist'][$key]['items'])) {
                $data['checklist'][$key]['items'] = $current['checklist'][$key]['items'];
            }

            // Pengesahan digital hanya diubah melalui endpoint sign-off khusus.
            if (isset($current['checklist'][$key]['signoff'])) {
                $data['checklist'][$key]['signoff'] = $current['checklist'][$key]['signoff'];
            }

            // Pertahankan file TTD legacy bila pernah ada di data lama.
            if (isset($current["signature_{$key}"])) {
                $data["signature_{$key}"] = $current["signature_{$key}"];
            }
        }

        if (($field['show_footer'] ?? true) !== false) {
            $currentFooter = $current['checklist']['footer'] ?? [];

            foreach (['date', 'tenant_name', 'gm_name'] as $key) {
                if (empty($data['checklist']['footer'][$key]) && ! empty($currentFooter[$key])) {
                    $data['checklist']['footer'][$key] = $currentFooter[$key];
                }
            }

            if (! empty($currentFooter['tenant_signed']) && ! empty($currentFooter['tenant_name'])) {
                $data['checklist']['footer']['tenant_name'] = $currentFooter['tenant_name'];
            }

            foreach ([
                'gm_approved', 'gm_approved_at', 'gm_approved_by', 'gm_position', 'gm_verification_code',
                'tenant_signed', 'tenant_signed_at', 'tenant_recorded_by', 'tenant_recorded_by_name', 'tenant_verification_code',
            ] as $key) {
                if (array_key_exists($key, $currentFooter)) {
                    $data['checklist']['footer'][$key] = $currentFooter[$key];
                }
            }
        }

        foreach (['notes', 'signature_tenant', 'signature_gm'] as $key) {
            if (empty($data[$key]) && ! empty($current[$key])) {
                $data[$key] = $current[$key];
            }
        }

        // Jika checklist Setelah Fitout sudah disetujui GM, foto dokumentasi terkunci.
        if (! empty($current['checklist']['footer']['gm_approved']) && array_key_exists('fitout_photos', $current)) {
            $data['fitout_photos'] = $current['fitout_photos'];
        }

        return $data;
    }

    private function sanitizeFitoutDeptItems(array $raw, array $dept): array
    {
        $items = [];
        foreach (array_keys($dept['items']) as $itemKey) {
            $posted = $raw['items'][$itemKey] ?? [];
            $status = $posted['status'] ?? null;
            $items[$itemKey] = [
                'status' => in_array($status, ['Ok', 'Tidak'], true) ? $status : null,
                'keterangan' => isset($posted['keterangan']) && $posted['keterangan'] !== '' ? (string) $posted['keterangan'] : null,
            ];
        }

        return $items;
    }

    private function fitoutDeptItemsEmpty(array $items): bool
    {
        foreach ($items as $item) {
            if (! empty($item['status']) || ! empty($item['keterangan'])) {
                return false;
            }
        }

        return true;
    }

    /**
     * Nilai multi-nilai bisa datang sebagai array (tes/pemanggil langsung) atau
     * string JSON (FormData). Data lama bisa berupa skalar tunggal.
     *
     * @return array<int, mixed>
     */
    public static function decodeList(mixed $raw): array
    {
        if (is_string($raw)) {
            $decoded = json_decode($raw, true);
            $raw = is_array($decoded) ? $decoded : ($decoded === null ? [] : [$decoded]);
        }

        if (! is_array($raw)) {
            return $raw === null || $raw === '' ? [] : [$raw];
        }

        return array_values(array_filter($raw, fn ($v) => $v !== null && $v !== ''));
    }

    /**
     * Objek/array dari frontend melewati FormData sebagai string JSON.
     */
    private function decode($raw): array
    {
        if (is_string($raw)) {
            $raw = json_decode($raw, true);
        }

        return is_array($raw) ? $raw : [];
    }

    /**
     * Item dikunci dari config; kunci tak dikenal dibuang, status hanya Ok/Tidak.
     */
    private function collectChecklist(array $input, array $field): array
    {
        $out = [];

        foreach ($field['departments'] as $dept) {
            $key = $dept['key'];
            $items = [];

            foreach (array_keys($dept['items']) as $itemKey) {
                $posted = $input[$key]['items'][$itemKey] ?? [];
                $status = $posted['status'] ?? null;
                $items[$itemKey] = [
                    'status' => in_array($status, ['Ok', 'Tidak'], true) ? $status : null,
                    'keterangan' => isset($posted['keterangan']) && $posted['keterangan'] !== '' ? (string) $posted['keterangan'] : null,
                ];
            }

            $out[$key] = [
                'items' => $items,
                'signoff' => [
                    'signed' => false,
                ],
            ];
        }

        if (($field['show_footer'] ?? true) !== false) {
            $footer = $input['footer'] ?? [];
            $out['footer'] = [
                'date' => $footer['date'] ?? null,
                'tenant_name' => $footer['tenant_name'] ?? null,
                'gm_name' => $footer['gm_name'] ?? null,
            ];
        }

        return $out;
    }

    private function storeOne(array $input, string $name, Loo $loo, ?string $current): ?string
    {
        if ($this->hasUpload($input, $name)) {
            if ($current) {
                Storage::disk('public')->delete($current);
            }

            return $input[$name]->store("loos/{$loo->id}/sections", 'public');
        }

        if (filter_var($input["{$name}_remove"] ?? false, FILTER_VALIDATE_BOOLEAN)) {
            if ($current) {
                Storage::disk('public')->delete($current);
            }

            return null;
        }

        return $current;
    }

    private function storeMany(array $input, string $name, Loo $loo, mixed $current): array
    {
        $existing = array_values(array_filter(
            is_array($current) ? $current : [],
            fn ($path) => is_string($path) && $path !== ''
        ));

        $existingKey = "{$name}_existing";
        if (array_key_exists($existingKey, $input)) {
            $requested = array_map('strval', self::decodeList($input[$existingKey]));
            $retained = array_values(array_intersect($existing, $requested));
            foreach (array_diff($existing, $retained) as $removed) {
                Storage::disk('public')->delete($removed);
            }
        } else {
            $retained = $existing;
        }

        $rawUpload = $input[$name] ?? null;
        $uploads = [];
        if ($rawUpload instanceof UploadedFile) {
            $uploads = [$rawUpload];
        } elseif (is_array($rawUpload)) {
            $uploads = array_values(array_filter(
                $rawUpload,
                fn ($f) => $f instanceof UploadedFile
            ));
        }

        foreach ($uploads as $file) {
            if ($file->isValid()) {
                $retained[] = $file->store("loos/{$loo->id}/sections", 'public');
            }
        }

        return array_values(array_unique($retained));
    }

    private function collectRepeater(array $rows, array $fields, Loo $loo, array $existing): array
    {
        $out = [];

        foreach ($rows as $i => $row) {
            $prior = $existing[$i] ?? [];
            $item = [];
            foreach ($fields as $field) {
                $name = $field['name'];
                $item[$name] = $field['type'] === 'file'
                    ? $this->storeOne($row, $name, $loo, $prior[$name] ?? null)
                    : ($row[$name] ?? null);
            }
            $out[] = $item;
        }

        return $out;
    }

    private function hasUpload(array $input, string $name): bool
    {
        return isset($input[$name]) && $input[$name] instanceof UploadedFile && $input[$name]->isValid();
    }

    /**
     * Prasyarat antar-field: field ber-`depends_on` tidak boleh diunggah
     * sebelum field prasyaratnya tersimpan (guard anti-spoof sisi client).
     */
    public function assertDependencies(array $config, array $input, array $existing): void
    {
        foreach ($config['fields'] ?? [] as $field) {
            $dep = $field['depends_on'] ?? null;
            if (! $dep || ! in_array($field['type'], self::FILE_FIELDS, true)) {
                continue;
            }

            $sentUpload = $field['type'] === 'file_multiple'
                ? collect($input[$field['name']] ?? [])->contains(fn ($f) => $f instanceof UploadedFile)
                : $this->hasUpload($input, $field['name']);

            if (! $sentUpload) {
                continue;
            }

            $prerequisite = $existing[$dep] ?? null;
            $prerequisiteFilled = is_array($prerequisite) ? $prerequisite !== [] : ! empty($prerequisite);

            $depLabel = collect($config['fields'])->firstWhere('name', $dep)['label'] ?? $dep;

            abort_unless(
                $prerequisiteFilled,
                422,
                "Unggah {$depLabel} dulu sebelum {$field['label']}."
            );
        }
    }

    /**
     * Field `required` wajib terisi sebelum section disubmit. Hanya dipanggil
     * saat submit: kalau dipakai untuk draft, field ber-`depends_on` jadi
     * mustahil dilengkapi (prasyaratnya baru tersimpan setelah draft disimpan).
     */
    public function assertRequired(array $config, array $data): void
    {
        $errors = [];

        foreach ($config['fields'] ?? [] as $field) {
            if (! ($field['required'] ?? false)) {
                continue;
            }

            $value = $data[$field['name']] ?? null;
            $filled = is_array($value) ? $value !== [] : ($value !== null && $value !== '');

            if (! $filled) {
                $errors[$field['name']] = "{$field['label']} wajib diisi sebelum submit.";
            } elseif (($field['min_positive'] ?? false) && (! is_numeric($value) || (float) $value <= 0)) {
                $errors[$field['name']] = "{$field['label']} harus lebih besar dari 0 sebelum submit.";
            }
        }

        if ($errors !== []) {
            throw ValidationException::withMessages($errors);
        }
    }
}

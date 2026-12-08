<?php

namespace App\Http\Controllers;

use App\Models\Tenant;
use App\Services\BranchScopeService;
use App\Services\TenantScopeService;
use Illuminate\Http\Request;

class TenantController extends Controller
{
    public function __construct(private BranchScopeService $branchScope, private TenantScopeService $tenantScope) {}

    public function index(Request $request)
    {
        return redirect()->route('tenant-profiles.index', $request->query());
    }

    /**
     * Tenant tidak bisa dibuat manual — hanya dari LOO `completed`
     * (lihat TenantSyncService). Route `create`/`store` sudah dihapus.
     */
    public function update($id, Request $request)
    {
        $tenant = Tenant::findOrFail($id);
        $this->authorizeAccess($tenant, $request);
        abort_unless($this->tenantScope->canEdit($request->user(), $tenant), 403, 'Tidak boleh mengubah tenant ini.');

        if ($tenant->isLooBacked()) {
            return $this->updatePicOnly($tenant, $request);
        }

        $validated = $this->validateTenant($request);
        abort_unless($this->tenantScope->canCreate($request->user(), (int) $validated['tenant_category_id']), 403, 'Tidak boleh memindah tenant ke kategori ini.');

        $tenant->update([
            ...$validated,
            ...$this->storeTenantFiles($request, $tenant),
            'branch_id' => $request->user()->canViewAllBranches() ? $validated['branch_id'] : $tenant->branch_id,
        ]);

        if ($request->has('contacts')) {
            $this->syncContacts($tenant, $request->input('contacts', []));
        }

        return back()->with('success', 'Data tenant berhasil diperbarui.');
    }

    /**
     * Tenant hasil LOO: master data terkunci. Hanya PIC/kontak yang boleh
     * berubah — sisanya milik LOO dan harus diubah lewat revisi LOO.
     */
    private function updatePicOnly(Tenant $tenant, Request $request)
    {
        $validated = $request->validate([
            'pic_name' => 'nullable|string|max:100',
            'pic_position' => 'nullable|string|max:100',
            'pic_phone' => 'nullable|string|max:30',
            'company_phone' => 'nullable|string|max:30',
            'company_email' => 'nullable|email|max:255',
            'company_address' => 'nullable|string',
            'operating_hours_start' => 'nullable|date_format:H:i',
            'operating_hours_end' => 'nullable|date_format:H:i',
            'description' => 'nullable|string|max:2000',
            'is_active' => 'boolean',
            'logo' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:2048',
            'contacts' => 'nullable|array|max:20',
            'contacts.*.id' => 'nullable|integer',
            'contacts.*.name' => 'required_with:contacts|string|max:255',
            'contacts.*.position' => 'nullable|string|max:100',
            'contacts.*.phone' => 'nullable|string|max:30',
            'contacts.*.email' => 'nullable|email|max:255',
            'contacts.*.type' => 'nullable|string|max:50',
        ]);

        $fields = array_intersect_key($validated, array_flip([
            'pic_name',
            'pic_position',
            'pic_phone',
            'company_phone',
            'company_email',
            'company_address',
            'operating_hours_start',
            'operating_hours_end',
            'description',
            'is_active',
        ]));

        if ($request->hasFile('logo')) {
            if ($tenant->logo_path) {
                \Storage::disk('public')->delete($tenant->logo_path);
            }
            $fields['logo_path'] = $request->file('logo')->store('tenant-logos', 'public');
        }

        // Field non-PIC yang ikut terkirim dari form diabaikan — whitelist
        // di atas adalah satu-satunya sumber field yang boleh ditulis.
        $tenant->fill($fields)->save();

        if ($request->has('contacts')) {
            $this->syncContacts($tenant, $request->input('contacts', []));
        }

        return back()->with('success', 'Data PIC tenant berhasil diperbarui.');
    }

    public function destroy($id, Request $request)
    {
        $tenant = Tenant::findOrFail($id);
        $this->authorizeAccess($tenant, $request);

        if ($tenant->isLooBacked()) {
            return back()->withErrors(['tenant' => 'Tenant hasil LOO tidak bisa dihapus. Nonaktifkan saja.']);
        }

        if ($tenant->tenancies()->exists() || $tenant->inspections()->exists()) {
            return back()->withErrors(['tenant' => 'Tenant tidak bisa dihapus karena masih punya riwayat kontrak/sidak. Nonaktifkan saja tenant ini.']);
        }

        $tenant->contacts()->delete();
        if ($tenant->logo_path) {
            \Storage::disk('public')->delete($tenant->logo_path);
        }
        $tenant->delete();

        return redirect()->route('tenant-profiles.index')->with('success', 'Tenant berhasil dihapus.');
    }

    private function validateTenant(Request $request): array
    {
        return $request->validate([
            'name' => 'required|string|max:255',
            'trade_name' => 'nullable|string|max:255',
            'business_category' => 'nullable|string|max:150',
            'legal_entity_name' => 'nullable|string|max:255',
            'entity_type' => 'nullable|string|max:50',
            'company_phone' => 'nullable|string|max:30',
            'company_email' => 'nullable|email|max:255',
            'company_address' => 'nullable|string',
            'operating_hours_start' => 'nullable|date_format:H:i',
            'operating_hours_end' => 'nullable|date_format:H:i',
            'description' => 'nullable|string|max:2000',
            'logo' => 'nullable|image|mimes:jpg,jpeg,png,webp|max:2048',
            'tenant_category_id' => 'required|exists:tenant_categories,id',
            'product_category_id' => 'required|exists:product_categories,id',
            'branch_id' => $request->user()->canViewAllBranches()
                ? 'required|exists:branches,id'
                : 'nullable',
            'is_active' => 'boolean',
            'contacts' => 'nullable|array|max:20',
            'contacts.*.id' => 'nullable|integer',
            'contacts.*.name' => 'required_with:contacts|string|max:255',
            'contacts.*.position' => 'nullable|string|max:100',
            'contacts.*.phone' => 'nullable|string|max:30',
            'contacts.*.email' => 'nullable|email|max:255',
            'contacts.*.type' => 'nullable|string|max:50',
        ]);
    }

    private function storeTenantFiles(Request $request, Tenant $tenant): array
    {
        if (! $request->hasFile('logo')) {
            return [];
        }

        if ($tenant->logo_path) {
            \Storage::disk('public')->delete($tenant->logo_path);
        }

        return ['logo_path' => $request->file('logo')->store('tenant-logos', 'public')];
    }

    private function syncContacts(Tenant $tenant, array $contacts): void
    {
        $keepIds = [];
        $ownedIds = $tenant->contacts()->pluck('id')->map(fn ($v) => (int) $v)->all();

        foreach ($contacts as $contact) {
            if (empty($contact['name'])) {
                continue;
            }

            $contactId = isset($contact['id']) ? (int) $contact['id'] : null;
            if ($contactId && ! in_array($contactId, $ownedIds, true)) {
                abort(403, 'Kontak bukan milik tenant ini.');
            }

            $saved = $tenant->contacts()->updateOrCreate(
                ['id' => $contactId, 'tenant_id' => $tenant->id],
                [
                    'name' => $contact['name'],
                    'position' => $contact['position'] ?? null,
                    'phone' => $contact['phone'] ?? null,
                    'email' => $contact['email'] ?? null,
                    'type' => $contact['type'] ?? null,
                ]
            );

            $keepIds[] = $saved->id;
        }

        // Hapus kontak yang tidak ada lagi di form (dihapus user dari UI)
        $tenant->contacts()->whereNotIn('id', $keepIds)->delete();

        $primary = $tenant->contacts()
            ->orderByRaw("CASE WHEN type = 'operasional' THEN 0 ELSE 1 END")
            ->orderBy('id')
            ->first();

        if ($primary) {
            $tenant->forceFill([
                'pic_name' => $primary->name,
                'pic_position' => $primary->position ?: 'PIC Operasional',
                'pic_phone' => $primary->phone,
            ])->saveQuietly();
        }
    }

    private function authorizeAccess(Tenant $tenant, Request $request): void
    {
        $user = $request->user();
        abort_unless($tenant->branch_id === $user->branch_id || $user->canViewAllBranches(), 403);
    }
}

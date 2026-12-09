<?php

namespace App\Http\Controllers;

use App\Exports\TenanciesExport;
use App\Models\Tenancy;
use App\Models\Unit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Maatwebsite\Excel\Facades\Excel;

class TenancyController extends Controller
{
    public function index(Request $request)
    {
        $user = $request->user();

        if ($user->can('tenants.view')) {
            $query = array_filter([
                'search' => $request->query('search'),
                'expiring_in_days' => $request->query('expiring_in_days'),
            ], fn ($v) => $v !== null && $v !== '');

            return redirect()->route('tenant-profiles.index', $query);
        }

        if ($user->can('psm.view')) {
            return redirect()->route('psm-contracts.index');
        }

        abort(403);
    }

    public function export(Request $request)
    {
        $query = $this->applyStatusAndExpiryFilters($this->filteredBaseQuery($request), $request)
            ->latest('start_date');

        return Excel::download(
            new TenanciesExport($query),
            'rekap-kontrak-tenancy-'.now()->format('Y-m-d').'.xlsx'
        );
    }

    private function filteredBaseQuery(Request $request): Builder
    {
        $base = Tenancy::with(['unit.branch', 'tenant'])
            ->when($request->search, fn ($q) => $q->where(function ($qq) use ($request) {
                $qq->whereHas('tenant', fn ($t) => $t->where('name', 'like', "%{$request->search}%"))
                    ->orWhereHas('unit', fn ($u) => $u->where('unit_code', 'like', "%{$request->search}%"))
                    ->orWhere('contract_number', 'like', "%{$request->search}%");
            }))
            ->when($request->tenant_category_id, fn ($q) => $q->whereHas('tenant', fn ($t) => $t->where('tenant_category_id', $request->tenant_category_id)))
            ->when($request->product_category_id, fn ($q) => $q->whereHas('tenant', fn ($t) => $t->where('product_category_id', $request->product_category_id)))
            ->when($request->source === 'loo', fn ($q) => $q->whereHas('tenant', fn ($t) => $t
                ->whereNotNull('loo_id')
                ->orWhereHas('loos', fn ($lq) => $lq->where('status', 'completed'))))
            ->when($request->source === 'legacy', fn ($q) => $q->whereHas('tenant', fn ($t) => $t
                ->whereNull('loo_id')
                ->whereDoesntHave('loos', fn ($lq) => $lq->where('status', 'completed'))));

        $this->applyBranchScope($base, $request->user());

        return $base;
    }

    private function applyStatusAndExpiryFilters(Builder $query, Request $request): Builder
    {
        $days = is_numeric($request->expiring_in_days) ? (int) $request->expiring_in_days : 0;

        return $query
            ->when($request->status, fn ($q) => $q->where('status', $request->status))
            ->when($days > 0 && $days <= 3650, function ($q) use ($days) {
                $today = now()->toDateString();
                $until = now()->addDays($days)->toDateString();
                $q->where('status', 'active')
                    ->whereNotNull('end_date')
                    ->whereBetween('end_date', [$today, $until]);
            });
    }

    /**
     * Kontrol siklus hunian terkendali dari Profil Tenant (khusus tanggal sewa, pengakhiran hunian, & catatan).
     * Nilai komersial, unit, tenant, dan berkas legalitas dikunci ke SSOT LOO / Adendum PSM.
     */
    public function update($id, Request $request)
    {
        $tenancy = Tenancy::with('unit')->findOrFail($id);
        $this->authorizeUnitAccess($tenancy->unit, $request);

        $validated = $request->validate([
            'status' => 'required|in:active,ended,terminated',
            'start_date' => 'nullable|date',
            'end_date' => 'nullable|date',
            'notes' => 'nullable|string|max:2000',
        ]);

        $startDate = ! empty($validated['start_date'])
            ? $validated['start_date']
            : $tenancy->start_date?->toDateString();

        $isEnding = in_array($validated['status'], ['ended', 'terminated'], true);
        if (array_key_exists('end_date', $validated)) {
            $endDate = ! empty($validated['end_date']) ? $validated['end_date'] : null;
        } else {
            $endDate = $tenancy->end_date?->toDateString();
        }

        if ($isEnding && $endDate === null) {
            $today = now()->timezone('Asia/Makassar')->toDateString();
            $endDate = ($startDate && $today < $startDate) ? $startDate : $today;
        }

        if ($startDate && $endDate && $endDate < $startDate) {
            throw ValidationException::withMessages([
                'end_date' => 'Tanggal berakhir harus sama atau setelah tanggal mulai.',
            ]);
        }

        $updates = [
            'status' => $validated['status'],
            'end_date' => $endDate,
        ];

        if (! empty($validated['start_date'])) {
            $updates['start_date'] = $validated['start_date'];
        }
        if (array_key_exists('notes', $validated)) {
            $updates['notes'] = $validated['notes'];
        }

        $tenancy->update($updates);

        if ($tenancy->status === 'active') {
            $this->endOtherActiveTenancies($tenancy->unit_id, $tenancy->id);
        }

        return back()->with(
            'success',
            $isEnding ? 'Hunian unit berhasil diakhiri.' : 'Masa sewa hunian berhasil diperbarui.'
        );
    }

    public function destroy($id, Request $request)
    {
        $tenancy = Tenancy::findOrFail($id);
        $this->authorizeUnitAccess($tenancy->unit, $request);

        if ($tenancy->status !== 'draft') {
            return back()->withErrors(['tenancy' => 'Tenancy yang sudah aktif/berakhir tidak bisa dihapus, hanya boleh diubah statusnya jadi "terminated".']);
        }

        $tenancy->delete();

        return back()->with('success', 'Tenancy berhasil dihapus.');
    }

    /**
     * Aturan bisnis inti: 1 unit hanya boleh punya 1 tenancy aktif.
     * Begitu tenancy diubah menjadi 'active', tenancy aktif lain di unit yang sama otomatis diakhiri.
     */
    private function endOtherActiveTenancies(int $unitId, int $exceptTenancyId): void
    {
        Tenancy::where('unit_id', $unitId)
            ->where('id', '!=', $exceptTenancyId)
            ->where('status', 'active')
            ->update([
                'status' => 'ended',
                'end_date' => now(),
            ]);
    }

    private function applyBranchScope($query, $user): void
    {
        if (! $user->canViewAllBranches()) {
            $query->whereHas('unit', fn ($q) => $q->where('branch_id', $user->branch_id));
        }
    }

    private function authorizeUnitAccess(Unit $unit, Request $request): void
    {
        $user = $request->user();
        abort_unless($unit->branch_id === $user->branch_id || $user->canViewAllBranches(), 403);
    }
}

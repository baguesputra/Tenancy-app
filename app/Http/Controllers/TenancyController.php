<?php

namespace App\Http\Controllers;

use App\Exports\TenanciesExport;
use App\Models\Tenancy;
use App\Models\Tenant;
use App\Models\Unit;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Maatwebsite\Excel\Facades\Excel;

class TenancyController extends Controller
{
    public function index(Request $request)
    {
        $base = $this->filteredBaseQuery($request);

        $agg = (clone $base)->toBase()->selectRaw("count(*) as total, sum(status = 'active') as active, sum(status = 'draft') as draft, sum(status = 'ended') as ended, sum(status = 'terminated') as `terminated`")->first();
        $total = (int) ($agg->total ?? 0);
        $active = (int) ($agg->active ?? 0);
        $draft = (int) ($agg->draft ?? 0);
        $ended = (int) ($agg->ended ?? 0);
        $terminated = (int) ($agg->terminated ?? 0);

        $query = $this->applyStatusAndExpiryFilters(clone $base, $request)->latest('start_date');

        $unitQuery = Unit::query()->where('is_active', true);
        $this->applyBranchScopeToUnits($unitQuery, $request->user());

        $tenantQuery = Tenant::query()->where('is_active', true);
        if (! $request->user()->canViewAllBranches()) {
            $tenantQuery->where('branch_id', $request->user()->branch_id);
        }

        return Inertia::render('Master/Tenancies/Index', [
            'tenancies' => $query->paginate(15)->withQueryString(),
            'summary' => [
                'total' => $total,
                'active' => $active,
                'draft' => $draft,
                'ended' => $ended,
                'terminated' => $terminated,
            ],
            'filters' => $request->only(['search', 'status', 'expiring_in_days']),
            // ponytail: cap 500, async select2 saat data besar
            'units' => $unitQuery->orderBy('unit_code')->limit(500)->get(['id', 'unit_code', 'branch_id']),
            'tenants' => $tenantQuery->orderBy('name')->limit(500)->get(['id', 'name']),
        ]);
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
            }));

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
     * Tenancy tidak bisa dibuat manual — hanya dari LOO `completed`
     * (lihat TenantSyncService). Route `create`/`store` sudah dihapus.
     */
    public function update($id, Request $request)
    {
        $tenancy = Tenancy::findOrFail($id);
        $this->authorizeUnitAccess($tenancy->unit, $request);

        $validated = $this->validateTenancy($request);

        foreach ([
            'contract_document' => ['dir' => 'tenancy-contracts', 'column' => 'contract_document_path'],
            'sp_file' => ['dir' => 'tenancy-sp', 'column' => 'sp_file_path'],
        ] as $input => $meta) {
            if ($request->hasFile($input)) {
                if ($tenancy->{$meta['column']}) {
                    \Storage::disk('public')->delete($tenancy->{$meta['column']});
                }
                $validated[$meta['column']] = $request->file($input)->store($meta['dir'], 'public');
            } else {
                unset($validated[$meta['column']]);
            }
            unset($validated[$input]);
        }

        $tenancy->update($validated);

        if ($tenancy->status === 'active') {
            $this->endOtherActiveTenancies($tenancy->unit_id, $tenancy->id);
        }

        return back()->with('success', 'Data tenancy berhasil diperbarui.');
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
     * Aturan bisnis inti: 1 unit cuma boleh punya 1 tenancy aktif.
     * Begitu tenancy baru/diedit jadi 'active', tenancy aktif lain
     * di unit yang sama otomatis diakhiri.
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

    private function validateTenancy(Request $request): array
    {
        $validated = $request->validate([
            'unit_id' => 'required|exists:units,id',
            'tenant_id' => 'required|exists:tenants,id',
            'contract_number' => 'nullable|string|max:100',
            'contract_document' => 'nullable|file|mimes:pdf,jpg,jpeg,png|max:10240',
            'start_date' => 'required|date',
            'end_date' => 'nullable|date|after_or_equal:start_date',
            'signed_date' => 'nullable|date',
            'status' => 'required|in:draft,active,ended,terminated',
            'rent_value' => 'nullable|numeric|min:0',
            'rent_period' => 'nullable|string|max:50',
            'service_charge' => 'nullable|numeric|min:0',
            'deposit_value' => 'nullable|numeric|min:0',
            'payment_term' => 'nullable|string|max:100',
            'percentage_rent_rate' => 'nullable|numeric|min:0|max:100',
            'percentage_rent_breakpoint' => 'nullable|numeric|min:0',
            'total_area_sqm' => 'nullable|numeric|min:0',
            'rent_per_sqm_indoor' => 'nullable|numeric|min:0',
            'area_sqm_indoor' => 'nullable|numeric|min:0',
            'rent_per_sqm_outdoor' => 'nullable|numeric|min:0',
            'area_sqm_outdoor' => 'nullable|numeric|min:0',
            'revenue_sharing' => 'nullable|numeric|min:0|max:100',
            'non_revenue_sharing' => 'nullable|numeric|min:0|max:100',
            'down_payment_percent' => 'nullable|numeric|min:0|max:100',
            'down_payment_installment_count' => 'nullable|integer|min:0',
            'installment_count' => 'nullable|integer|min:0',
            'remaining_payment' => 'nullable|numeric|min:0',
            'archive_location' => 'nullable|string|max:255',
            'sp_date' => 'nullable|date',
            'sp_number' => 'nullable|string|max:100',
            'sp_count' => 'nullable|integer|min:0',
            'sp_department' => 'nullable|string|max:255',
            'sp_action' => 'nullable|string|max:255',
            'sp_file' => 'nullable|file|mimes:pdf,jpg,jpeg,png|max:10240',
            'notes' => 'nullable|string',
        ]);

        $unit = Unit::find($validated['unit_id']);
        $tenant = Tenant::find($validated['tenant_id']);
        if ($unit && $tenant && (int) $unit->branch_id !== (int) $tenant->branch_id) {
            abort(422, 'Tenant dan unit harus berada di cabang yang sama.');
        }

        return $validated;
    }

    private function applyBranchScope($query, $user): void
    {
        if (! $user->canViewAllBranches()) {
            $query->whereHas('unit', fn ($q) => $q->where('branch_id', $user->branch_id));
        }
    }

    private function applyBranchScopeToUnits($query, $user): void
    {
        if (! $user->canViewAllBranches()) {
            $query->where('branch_id', $user->branch_id);
        }
    }

    private function authorizeUnitAccess(Unit $unit, Request $request): void
    {
        $user = $request->user();
        abort_unless($unit->branch_id === $user->branch_id || $user->canViewAllBranches(), 403);
    }
}

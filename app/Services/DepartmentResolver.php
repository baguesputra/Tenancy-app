<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Department;
use App\Models\User;
use Illuminate\Support\Collection;

class DepartmentResolver
{
    public const KEYS = [
        'tenancy' => 'Tenancy',
        'bs' => 'Building Service',
        'security' => 'Security',
        'marketing' => 'Marketing',
        'finance' => 'Keuangan',
        'engineering' => 'Engineering',
    ];

    /**
     * Daftar departemen untuk dropdown form: branch-scoped user hanya melihat
     * departemen milik perusahaannya (`company_gate_id`) atau lokal, sementara
     * user lintas cabang melihat suffix kode cabang saat nama bertabrakan.
     */
    public function optionsForUser(User $user): Collection
    {
        $branchesByGate = Branch::whereNotNull('gate_id')
            ->pluck('code', 'gate_id')
            ->all();

        $gateId = $user->branch_id
            ? Branch::whereKey($user->branch_id)->value('gate_id')
            : null;

        $query = Department::query()->orderBy('name');

        if (! $user->canViewAllBranches() && $gateId) {
            $query->where(fn ($q) => $q->where('company_gate_id', $gateId)->orWhereNull('company_gate_id'));
        }

        $departments = $query->get(['id', 'name', 'company_gate_id']);
        $duplicateNames = $departments->countBy('name')->filter(fn ($c) => $c > 1);

        return $departments->map(function (Department $d) use ($branchesByGate, $duplicateNames) {
            $suffix = $duplicateNames->has($d->name) && $d->company_gate_id && isset($branchesByGate[$d->company_gate_id])
                ? " ({$branchesByGate[$d->company_gate_id]})"
                : '';

            return [
                'id' => $d->id,
                'name' => $d->name.$suffix,
            ];
        })->values();
    }

    public function id(string $key, ?int $branchId = null): ?int
    {
        $name = self::KEYS[$key] ?? null;

        if (! $name) {
            return null;
        }

        if ($branchId) {
            $companyGateId = Branch::whereKey($branchId)->value('gate_id');

            if ($companyGateId) {
                $id = Department::where('company_gate_id', $companyGateId)
                    ->where('name', $name)
                    ->value('id');

                if ($id) {
                    return $id;
                }
            }
        }

        $lokal = Department::whereNull('company_gate_id')->where('name', $name)->value('id');

        if ($lokal) {
            return $lokal;
        }

        $kandidat = Department::where('name', $name)->get(['id']);

        return $kandidat->count() === 1 ? $kandidat->first()->id : null;
    }
}

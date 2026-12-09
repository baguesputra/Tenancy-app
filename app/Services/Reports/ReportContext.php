<?php

namespace App\Services\Reports;

use App\Models\Branch;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;

class ReportContext
{
    public const PRESETS = [
        'this_month' => 'Bulan Ini',
        'last_month' => 'Bulan Lalu',
        'this_quarter' => 'Kuartal Ini',
        'ytd' => 'Tahun Berjalan (YTD)',
        'custom' => 'Rentang Kustom',
    ];

    public const TABS = [
        ['key' => 'executive', 'label' => 'Ringkasan Eksekutif', 'group' => 'Manajemen'],
        ['key' => 'occupancy', 'label' => 'Okupansi & Tenant Mix', 'group' => 'Manajemen'],
        ['key' => 'commercial', 'label' => 'Komersial & Jatuh Tempo', 'group' => 'Manajemen'],
        ['key' => 'leasing', 'label' => 'Pipeline LOO', 'group' => 'Manajemen'],
        ['key' => 'legal', 'label' => 'Kepatuhan Hukum (PSM)', 'group' => 'Manajemen'],
        ['key' => 'sidak', 'label' => 'Sidak & CAPA', 'group' => 'Operasional'],
        ['key' => 'permits', 'label' => 'Surat Izin & SLA', 'group' => 'Operasional'],
    ];

    public const DOMAIN_PERMISSIONS = [
        'occupancy' => 'units.view',
        'commercial' => 'tenancies.view',
        'leasing' => 'loos.view',
        'legal' => 'psm.view',
        'sidak' => 'sidak.view',
        'permits' => 'permits.view',
    ];

    public function __construct(
        public readonly User $user,
        public readonly ?int $branchId,
        public readonly string $branchLabel,
        public readonly Carbon $from,
        public readonly Carbon $to,
        public readonly string $preset,
        public readonly string $periodLabel,
    ) {}

    public static function fromRequest(Request $request): self
    {
        $user = $request->user();
        $canSwitch = $user->canViewAllBranches();

        $branchId = null;
        $branchLabel = 'Semua Cabang';

        if (! $canSwitch) {
            $branchId = $user->branch_id ? (int) $user->branch_id : null;
            $branchLabel = $branchId
                ? (Branch::whereKey($branchId)->value('name') ?? 'Cabang Terdaftar')
                : 'Cabang Anda';
        } elseif ($request->filled('branch_id') && is_numeric($request->input('branch_id'))) {
            $branch = Branch::find((int) $request->input('branch_id'));
            if ($branch) {
                $branchId = (int) $branch->id;
                $branchLabel = $branch->name;
            }
        }

        $now = now()->timezone('Asia/Makassar');
        $preset = (string) $request->input('preset', 'this_month');
        if (! array_key_exists($preset, self::PRESETS)) {
            $preset = 'this_month';
        }

        [$from, $to] = match ($preset) {
            'last_month' => [
                $now->copy()->subMonthNoOverflow()->startOfMonth()->startOfDay(),
                $now->copy()->subMonthNoOverflow()->endOfMonth()->endOfDay(),
            ],
            'this_quarter' => [
                $now->copy()->firstOfQuarter()->startOfDay(),
                $now->copy()->lastOfQuarter()->endOfDay(),
            ],
            'ytd' => [
                $now->copy()->startOfYear()->startOfDay(),
                $now->copy()->endOfDay(),
            ],
            'custom' => self::parseCustomRange($request, $now),
            default => [
                $now->copy()->startOfMonth()->startOfDay(),
                $now->copy()->endOfMonth()->endOfDay(),
            ],
        };

        $periodLabel = $from->format('d M Y').' – '.$to->format('d M Y');

        return new self(
            user: $user,
            branchId: $branchId,
            branchLabel: $branchLabel,
            from: $from,
            to: $to,
            preset: $preset,
            periodLabel: $periodLabel,
        );
    }

    /**
     * @return array{0: Carbon, 1: Carbon}
     */
    private static function parseCustomRange(Request $request, Carbon $now): array
    {
        $rawFrom = $request->input('date_from');
        $rawTo = $request->input('date_to');

        try {
            $from = $rawFrom ? Carbon::parse((string) $rawFrom, 'Asia/Makassar')->startOfDay() : $now->copy()->startOfMonth()->startOfDay();
        } catch (\Throwable) {
            $from = $now->copy()->startOfMonth()->startOfDay();
        }

        try {
            $to = $rawTo ? Carbon::parse((string) $rawTo, 'Asia/Makassar')->endOfDay() : $now->copy()->endOfMonth()->endOfDay();
        } catch (\Throwable) {
            $to = $now->copy()->endOfMonth()->endOfDay();
        }

        if ($from->gt($to)) {
            [$from, $to] = [$to->copy()->startOfDay(), $from->copy()->endOfDay()];
        }

        return [$from, $to];
    }

    public function forBranch(?int $branchId, string $branchLabel): self
    {
        return new self(
            user: $this->user,
            branchId: $branchId,
            branchLabel: $branchLabel,
            from: $this->from->copy(),
            to: $this->to->copy(),
            preset: $this->preset,
            periodLabel: $this->periodLabel,
        );
    }

    public function canAccessTab(string $key): bool
    {
        if ($key === 'executive') {
            foreach (self::DOMAIN_PERMISSIONS as $perm) {
                if ($this->user->can($perm)) {
                    return true;
                }
            }

            return false;
        }

        $permission = self::DOMAIN_PERMISSIONS[$key] ?? null;

        return $permission !== null && $this->user->can($permission);
    }

    /**
     * @return array<int, array{key: string, label: string, group: string}>
     */
    public function accessibleTabs(): array
    {
        return array_values(array_filter(
            self::TABS,
            fn (array $tab) => $this->canAccessTab($tab['key'])
        ));
    }

    public function hideLooFinancial(): bool
    {
        return $this->user->hasAnyRole(['tenancy_staff', 'tenant_mgmt'])
            && ! $this->user->can('loos.accounting_edit');
    }

    public function canViewFullLegalDocs(): bool
    {
        return $this->user->hasAnyRole(['super_admin', 'admin', 'manager', 'legal', 'gm_approval'])
            || $this->user->can('loos.legal_edit')
            || $this->user->can('psm.view_documents');
    }

    public function toFilterArray(): array
    {
        return [
            'branch_id' => $this->branchId ? (string) $this->branchId : '',
            'branch_label' => $this->branchLabel,
            'preset' => $this->preset,
            'date_from' => $this->from->toDateString(),
            'date_to' => $this->to->toDateString(),
            'period_label' => $this->periodLabel,
        ];
    }
}

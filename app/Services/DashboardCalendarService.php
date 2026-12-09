<?php

namespace App\Services;

use App\Models\InspectionFinding;
use App\Models\InspectionSession;
use App\Models\Loo;
use App\Models\LooSection;
use App\Models\PermitRequest;
use App\Models\Tenancy;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

class DashboardCalendarService
{
    public function __construct(
        private BranchScopeService $branchScope,
        private PermitRequestVisibilityService $permitVisibility,
    ) {}

    /**
     * Data agenda kalender dashboard untuk satu bulan (`cal_month=YYYY-MM`).
     * Di-cache 60 detik per scope cabang, visibilitas permit, dan izin modul.
     */
    public function forRequest(Request $request): array
    {
        $user = $request->user();
        $effectiveBranchId = $this->resolveBranchId($request, $user);
        $branchScoped = $effectiveBranchId !== null;
        $monthInput = (string) $request->input('cal_month', now()->format('Y-m'));

        $key = implode('|', [
            'dashboard.calendar.v3',
            $branchScoped ? 'b'.$effectiveBranchId : 'all',
            $this->permitVisibility->cacheKey($user),
            $user->can('loos.view') ? 'loo' : 'noloo',
            $user->can('sidak.view') ? 'sidak' : 'nosidak',
            $monthInput,
        ]);

        return Cache::remember($key, 60, fn () => $this->build($request, $monthInput, $effectiveBranchId));
    }

    private function resolveBranchId(Request $request, $user): ?int
    {
        if (! $user->canViewAllBranches()) {
            return $user->branch_id ? (int) $user->branch_id : null;
        }

        if ($request->filled('branch_id')) {
            return (int) $request->input('branch_id');
        }

        return null;
    }

    private function build(Request $request, string $monthInput, ?int $effectiveBranchId): array
    {
        $user = $request->user();
        $branchScoped = $effectiveBranchId !== null;
        $isMarketingLocked = $this->permitVisibility->isMarketingLocked($user);
        $canViewLoo = $user->can('loos.view');

        try {
            // Prefix `!` wajib: tanpa itu hari diwarisi dari waktu sekarang
            // sehingga di tanggal 31 bulan pendek akan meluber ke bulan berikutnya.
            $month = Carbon::createFromFormat('!Y-m', $monthInput)->startOfMonth();
        } catch (\Throwable) {
            $month = now()->startOfMonth();
        }

        $start = $month->copy()->startOfMonth();
        $end = $month->copy()->endOfMonth();
        $startStr = $start->toDateString();
        $endStr = $end->toDateString();

        // Jendela "segera" 30 hari hanya aktif pada bulan berjalan agar kontrak
        // bulan mendatang tidak bocor saat user menelusuri bulan lain.
        $isCurrentMonth = $month->isSameMonth(now());
        $warnFrom = $isCurrentMonth ? now()->toDateString() : null;
        $warnTo = $isCurrentMonth ? now()->addDays(30)->toDateString() : null;

        $permitQuery = $this->permitVisibility->applyView(
            PermitRequest::query()
                ->select([
                    'id',
                    'permit_number',
                    'store_name_snapshot',
                    'activity_types',
                    'status',
                    'request_date',
                    'work_start_date',
                    'work_end_date',
                    'work_start_time',
                    'work_end_time',
                    'floor_snapshot',
                    'block_snapshot',
                    'unit_number_snapshot',
                    'branch_id',
                    'event_name',
                    'event_area',
                    'vehicle_plate',
                ])
                ->where(fn ($q) => $q
                    ->whereBetween('work_start_date', [$startStr, $endStr])
                    ->orWhereBetween('work_end_date', [$startStr, $endStr])
                    ->orWhere(fn ($w) => $w->where('work_start_date', '<=', $startStr)->where(fn ($x) => $x->whereNull('work_end_date')->orWhere('work_end_date', '>=', $endStr)))
                    // Form parkir & customer tidak punya rentang kerja; tanggal acaranya request_date.
                    ->orWhere(fn ($r) => $r->whereNull('work_start_date')->whereBetween('request_date', [$startStr, $endStr]))),
            $user
        )
            ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId))
            ->latest('work_start_date')
            ->limit(200);

        $events = $permitQuery->get()->map(function (PermitRequest $p) {
            $types = $p->activity_types ?? [];
            $store = $p->store_name_snapshot ?: 'Tenant';

            if (in_array('pameran', $types, true)) {
                $type = 'pameran';
                $title = "{$p->permit_number} — {$p->store_name_snapshot}";
                $displayTitle = $p->store_name_snapshot ?: ($p->event_name ?: $p->permit_number);
            } elseif (! empty(array_intersect(['event', 'meeting_internal', 'stock_opname', 'training'], $types))) {
                $type = 'kegiatan';
                $kind = in_array('event', $types, true)
                    ? 'Event'
                    : (in_array('meeting_internal', $types, true)
                        ? 'Meeting'
                        : (in_array('stock_opname', $types, true) ? 'Stock Opname' : 'Training'));
                $title = "{$kind}: {$p->store_name_snapshot}".($p->event_name ? " — {$p->event_name}" : '')." ({$p->permit_number})";
                $displayTitle = $p->event_name ? "{$store} · {$p->event_name}" : "{$kind} · {$store}";
            } elseif (in_array('langganan_parkir', $types, true)) {
                $type = 'parkir';
                $plate = $p->vehicle_plate ? " — {$p->vehicle_plate}" : '';
                $title = "Parkir: {$p->store_name_snapshot}{$plate} ({$p->permit_number})";
                $displayTitle = $store.($p->vehicle_plate ? " ({$p->vehicle_plate})" : '');
            } elseif (in_array('customer_form', $types, true)) {
                $type = 'customer';
                $title = "Customer: {$p->store_name_snapshot} ({$p->permit_number})";
                $displayTitle = $p->store_name_snapshot ?: $p->permit_number;
            } else {
                $type = 'permit';
                $title = "{$p->permit_number} — {$p->store_name_snapshot}";
                $displayTitle = $p->store_name_snapshot ?: $p->permit_number;
            }

            $unitParts = array_filter([
                $p->floor_snapshot ? "Lt. {$p->floor_snapshot}" : null,
                $p->block_snapshot ? "Blok {$p->block_snapshot}" : null,
                $p->unit_number_snapshot ? "No. {$p->unit_number_snapshot}" : null,
            ]);
            $unitLabel = $unitParts !== [] ? implode(' · ', $unitParts) : ($p->event_area ?: null);

            $startDate = ($p->work_start_date ?? $p->request_date)?->toDateString();
            $endDate = ($p->work_end_date ?? $p->work_start_date ?? $p->request_date)?->toDateString();

            return [
                'id' => "permit-{$p->id}",
                'type' => $type,
                'title' => $title,
                'display_title' => $displayTitle,
                'doc_number' => $p->permit_number,
                'unit_label' => $unitLabel,
                'time_range' => $this->formatTimeRange($p->work_start_time, $p->work_end_time),
                'start' => $startDate,
                'end' => $endDate,
                'status' => $p->status,
                'urgent' => false,
                'is_cancelled' => in_array($p->status, ['rejected', 'cancelled', 'expired'], true),
                'url' => "/permit-requests/{$p->id}",
            ];
        });

        if (! $isMarketingLocked) {
            $tenancies = Tenancy::select(['id', 'tenant_id', 'unit_id', 'unit_group_id', 'contract_number', 'start_date', 'end_date', 'status'])
                ->with(['tenant:id,name', 'unit:id,unit_code', 'unitGroup:id,name'])
                ->where(fn ($q) => $q
                    ->whereBetween('start_date', [$startStr, $endStr])
                    ->orWhereBetween('end_date', [$startStr, $endStr])
                    ->when($warnFrom !== null, fn ($w) => $w->orWhere(fn ($x) => $x->whereBetween('end_date', [$warnFrom, $warnTo]))))
                ->when($branchScoped, fn ($q) => $q->whereHas('unit', fn ($u) => $u->where('branch_id', $effectiveBranchId)))
                ->latest('end_date')
                ->limit(500)
                ->get();

            foreach ($tenancies as $t) {
                $tenantName = $t->tenant?->name ?? 'Tenant';
                $unitLabel = $t->unitGroup?->name ?? $t->unit?->unit_code;
                $startDateStr = $t->start_date?->toDateString();
                $endDateStr = $t->end_date?->toDateString();

                if ($startDateStr && $startDateStr >= $startStr && $startDateStr <= $endStr) {
                    $events->push([
                        'id' => "tenancy-start-{$t->id}",
                        'type' => 'contract_start',
                        'title' => "Mulai: {$tenantName}",
                        'display_title' => $tenantName,
                        'doc_number' => $t->contract_number,
                        'unit_label' => $unitLabel,
                        'time_range' => null,
                        'start' => $startDateStr,
                        'end' => $startDateStr,
                        'status' => $t->status,
                        'urgent' => false,
                        'is_cancelled' => $t->status === 'terminated',
                        'url' => $t->tenant_id ? "/tenant-profiles/{$t->tenant_id}/detail" : '/tenant-profiles',
                    ]);
                }

                $inEndMonth = $endDateStr && $endDateStr >= $startStr && $endDateStr <= $endStr;
                $inWarnWindow = $warnFrom !== null && $endDateStr && $endDateStr >= $warnFrom && $endDateStr <= $warnTo;

                if ($inEndMonth || $inWarnWindow) {
                    $events->push([
                        'id' => "tenancy-end-{$t->id}",
                        'type' => 'contract_end',
                        'title' => "Berakhir: {$tenantName}",
                        'display_title' => $tenantName,
                        'doc_number' => $t->contract_number,
                        'unit_label' => $unitLabel,
                        'time_range' => null,
                        'start' => $endDateStr,
                        'end' => $endDateStr,
                        'status' => $t->status,
                        'urgent' => $inWarnWindow,
                        'is_cancelled' => $t->status === 'terminated',
                        'url' => $t->tenant_id ? "/tenant-profiles/{$t->tenant_id}/detail" : '/tenant-profiles',
                    ]);
                }
            }

            if ($user->can('sidak.view')) {
                $sessions = InspectionSession::select(['id', 'user_id', 'branch_id', 'status', 'started_at', 'creator_name_snapshot'])
                    ->with('user:id,name')
                    ->where('started_at', '>=', $start->copy()->startOfDay())
                    ->where('started_at', '<=', $end->copy()->endOfDay())
                    ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId))
                    ->latest('started_at')
                    ->limit(50)
                    ->get();

                foreach ($sessions as $s) {
                    $creator = $s->creator_name_snapshot ?? $s->user?->name;
                    $events->push([
                        'id' => "sidak-{$s->id}",
                        'type' => 'sidak',
                        'title' => 'Sidak '.($creator ? '— '.$creator : ''),
                        'display_title' => 'Sidak · '.($creator ?: 'Tim Operasional'),
                        'doc_number' => null,
                        'unit_label' => null,
                        'time_range' => $s->started_at?->format('H:i'),
                        'start' => $s->started_at?->toDateString(),
                        'end' => $s->started_at?->toDateString(),
                        'status' => $s->status,
                        'urgent' => false,
                        'is_cancelled' => false,
                        'url' => "/inspection-sessions/{$s->id}",
                    ]);
                }

                $findingsQuery = InspectionFinding::select([
                    'id',
                    'inspection_id',
                    'tenant_id',
                    'branch_id',
                    'section_name',
                    'item_label',
                    'severity',
                    'status',
                    'due_date',
                ])
                    ->with('tenant:id,name')
                    ->whereNotNull('due_date')
                    ->whereBetween('due_date', [$startStr, $endStr])
                    ->where('status', '!=', 'verified')
                    ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId))
                    ->orderBy('due_date')
                    ->limit(100);
                if (! $branchScoped) {
                    $this->branchScope->apply($findingsQuery, $user);
                }

                foreach ($findingsQuery->get() as $f) {
                    $tenantName = $f->tenant?->name ?? 'Tenant';
                    $events->push([
                        'id' => "capa-{$f->id}",
                        'type' => 'capa',
                        'title' => "CAPA: {$f->item_label} — {$tenantName}",
                        'display_title' => "{$tenantName} · ".($f->item_label ?: 'Temuan CAPA'),
                        'doc_number' => $f->section_name,
                        'unit_label' => $f->severity ? ucfirst($f->severity) : null,
                        'time_range' => null,
                        'start' => $f->due_date->toDateString(),
                        'end' => $f->due_date->toDateString(),
                        'status' => $f->status,
                        'urgent' => $f->due_date->lte(now()->addDays(2)->endOfDay()),
                        'is_cancelled' => false,
                        'url' => "/inspections/{$f->inspection_id}",
                    ]);
                }
            }
        }

        if ($canViewLoo) {
            $looQuery = Loo::query()
                ->select(['id', 'loo_number', 'prospective_tenant_name', 'status', 'loo_received_date', 'submitted_at', 'completed_at', 'cancelled_at', 'branch_id'])
                ->when($branchScoped, fn ($q) => $q->where('branch_id', $effectiveBranchId))
                ->where(function ($q) use ($startStr, $endStr) {
                    $q->whereBetween('loo_received_date', [$startStr, $endStr])
                        ->orWhereBetween('submitted_at', [$startStr, $endStr])
                        ->orWhereBetween('completed_at', [$startStr, $endStr])
                        ->orWhereBetween('cancelled_at', [$startStr, $endStr]);
                })
                ->limit(200)
                ->get();

            foreach ($looQuery as $loo) {
                $tenantName = $loo->prospective_tenant_name ?? 'Tenant prospektif';
                $baseUrl = "/loos/{$loo->id}";

                $milestones = [
                    ['date' => $loo->loo_received_date?->toDateString(), 'type' => 'loo_received', 'suffix' => 'diterima'],
                    ['date' => $loo->submitted_at?->toDateString(), 'type' => 'loo_submitted', 'suffix' => 'disubmit'],
                    ['date' => $loo->completed_at?->toDateString(), 'type' => 'loo_completed', 'suffix' => 'selesai'],
                    ['date' => $loo->cancelled_at?->toDateString(), 'type' => 'loo_cancelled', 'suffix' => 'dibatalkan'],
                ];

                foreach ($milestones as $ms) {
                    if (! $ms['date'] || $ms['date'] < $startStr || $ms['date'] > $endStr) {
                        continue;
                    }
                    $events->push([
                        'id' => "{$ms['type']}-{$loo->id}",
                        'type' => $ms['type'],
                        'title' => "LOO {$loo->loo_number} {$ms['suffix']} — {$tenantName}",
                        'display_title' => $tenantName,
                        'doc_number' => $loo->loo_number,
                        'unit_label' => null,
                        'time_range' => null,
                        'start' => $ms['date'],
                        'end' => $ms['date'],
                        'status' => $loo->status,
                        'urgent' => false,
                        'is_cancelled' => $ms['type'] === 'loo_cancelled',
                        'url' => $baseUrl,
                    ]);
                }
            }

            $sectionKeys = ['legalitas', 'biaya_termin', 'manajemen_tenant', 'pre_handover', 'fitout_checklist_pre', 'fitout_checklist_post'];
            $sections = LooSection::whereIn('section_key', $sectionKeys)
                ->where(function ($q) use ($start, $end) {
                    $q->whereBetween('filled_at', [$start->copy()->startOfDay(), $end->copy()->endOfDay()])
                        ->orWhereBetween('submitted_at', [$start->copy()->startOfDay(), $end->copy()->endOfDay()]);
                })
                ->when($branchScoped, fn ($q) => $q->whereHas('loo', fn ($loo) => $loo->where('branch_id', $effectiveBranchId)))
                ->with(['loo:id,loo_number,prospective_tenant_name,status'])
                ->limit(300)
                ->get();

            foreach ($sections as $section) {
                $loo = $section->loo;
                if (! $loo) {
                    continue;
                }
                $tenantName = $loo->prospective_tenant_name ?? 'Tenant prospektif';
                $baseUrl = "/loos/{$loo->id}";
                $label = $section->section_label ?? $section->section_key;

                // Isi & submit di detik yang sama = satu agenda, bukan dua.
                $sameInstant = $section->filled_at && $section->submitted_at
                    && $section->filled_at->equalTo($section->submitted_at);

                if ($sameInstant) {
                    $dateStr = $section->submitted_at?->toDateString();
                    if ($dateStr && $dateStr >= $startStr && $dateStr <= $endStr) {
                        $events->push([
                            'id' => "loo-section-submitted-{$section->id}",
                            'type' => 'section_submitted',
                            'title' => "{$label} diisi & disubmit — LOO {$loo->loo_number} ({$tenantName})",
                            'display_title' => "{$label} · {$tenantName}",
                            'doc_number' => $loo->loo_number,
                            'unit_label' => null,
                            'time_range' => null,
                            'start' => $dateStr,
                            'end' => $dateStr,
                            'status' => $loo->status,
                            'urgent' => false,
                            'is_cancelled' => false,
                            'url' => $baseUrl,
                        ]);
                    }

                    continue;
                }

                $filledStr = $section->filled_at?->toDateString();
                if ($filledStr && $filledStr >= $startStr && $filledStr <= $endStr) {
                    $events->push([
                        'id' => "loo-section-filled-{$section->id}",
                        'type' => 'section_filled',
                        'title' => "{$label} diisi — LOO {$loo->loo_number} ({$tenantName})",
                        'display_title' => "{$label} · {$tenantName}",
                        'doc_number' => $loo->loo_number,
                        'unit_label' => null,
                        'time_range' => null,
                        'start' => $filledStr,
                        'end' => $filledStr,
                        'status' => $loo->status,
                        'urgent' => false,
                        'is_cancelled' => false,
                        'url' => $baseUrl,
                    ]);
                }

                $submittedStr = $section->submitted_at?->toDateString();
                if ($submittedStr && $submittedStr >= $startStr && $submittedStr <= $endStr) {
                    $events->push([
                        'id' => "loo-section-submitted-{$section->id}",
                        'type' => 'section_submitted',
                        'title' => "{$label} disubmit — LOO {$loo->loo_number} ({$tenantName})",
                        'display_title' => "{$label} · {$tenantName}",
                        'doc_number' => $loo->loo_number,
                        'unit_label' => null,
                        'time_range' => null,
                        'start' => $submittedStr,
                        'end' => $submittedStr,
                        'status' => $loo->status,
                        'urgent' => false,
                        'is_cancelled' => false,
                        'url' => $baseUrl,
                    ]);
                }
            }
        }

        return [
            'month' => $month->format('Y-m'),
            'events' => $events
                ->concat($this->holidayEvents($startStr, $endStr, $start->year))
                ->filter(fn ($e) => $e['start'])
                ->sortBy('start')
                ->values()
                ->all(),
        ];
    }

    /** Libur nasional & cuti bersama (`config/holidays.php`) pada rentang bulan. */
    private function holidayEvents(string $startStr, string $endStr, int $year): array
    {
        $events = [];

        foreach (config('holidays.'.$year, []) as $date => $holiday) {
            if ($date < $startStr || $date > $endStr) {
                continue;
            }

            $events[] = [
                'id' => "holiday-{$date}",
                'type' => $holiday['type'],
                'title' => $holiday['name'],
                'display_title' => $holiday['name'],
                'doc_number' => null,
                'unit_label' => null,
                'time_range' => null,
                'start' => $date,
                'end' => $date,
                'status' => null,
                'urgent' => false,
                'is_cancelled' => false,
                'url' => null,
            ];
        }

        return $events;
    }

    private function formatTimeRange(mixed $start, mixed $end): ?string
    {
        $fmt = static function (mixed $val): ?string {
            if (! $val) {
                return null;
            }
            if ($val instanceof Carbon || $val instanceof \DateTimeInterface) {
                return $val->format('H:i');
            }
            $str = (string) $val;

            return strlen($str) >= 5 ? substr($str, 0, 5) : $str;
        };

        $s = $fmt($start);
        $e = $fmt($end);

        if ($s && $e) {
            return "{$s}–{$e}";
        }

        return $s ?: $e;
    }
}

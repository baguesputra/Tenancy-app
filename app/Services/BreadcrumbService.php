<?php

namespace App\Services;

use Illuminate\Http\Request;

class BreadcrumbService
{
    public static function forRequest(Request $request): array
    {
        $route = $request->route();
        $name = $route?->getName();

        $webHome = ['label' => 'Beranda', 'href' => '/dashboard'];

        $crumbs = match ($name) {
            'dashboard' => [$webHome],
            'tenant-profiles.index' => [$webHome, self::item('Profil Tenant', '/tenant-profiles')],
            'tenant-profiles.show' => [$webHome, self::item('Profil Tenant', '/tenant-profiles'), self::item('Detail')],
            'tenant-profiles.detail' => [$webHome, self::item('Profil Tenant', '/tenant-profiles'), self::item(self::profileLabel($request))],
            'tenant-profiles.inspection' => [$webHome, self::item('Profil Tenant', '/tenant-profiles'), self::item('Detail Sidak')],
            'tenant-profiles.permit' => [$webHome, self::item('Profil Tenant', '/tenant-profiles'), self::item('Detail Izin')],
            'units.index' => [$webHome, self::item('Unit & Denah', '/units')],
            'units.create' => [$webHome, self::item('Unit & Denah', '/units'), self::item('Tambah Unit')],
            'units.qr', 'units.qr.bulk' => [$webHome, self::item('Unit & Denah', '/units'), self::item('QR Unit')],
            'unit-groups.index' => [$webHome, self::item('Unit & Denah', '/units'), self::item('Area Gabungan')],
            'floor-plans.index' => [$webHome, self::item('Unit & Denah', '/units'), self::item('Denah Lantai')],
            'floor-plans.editor' => [$webHome, self::item('Unit & Denah', '/units'), self::item('Denah Lantai', '/floor-plans'), self::item('Editor Denah')],
            'tenancies.index' => [$webHome, self::item('Kontrak Sewa', '/tenancies')],
            'loos.index' => [$webHome, self::item('LOO', '/loos')],
            'loos.create' => [$webHome, self::item('LOO', '/loos'), self::item('Tambah')],
            'loos.show' => [$webHome, self::item('LOO', '/loos'), self::item(self::looLabel($request))],
            'loos.fitout' => [$webHome, self::item('LOO', '/loos'), self::item(self::looLabel($request)), self::item('Checklist Operasional')],
            'fitout-checklists.index' => [$webHome, self::item('Checklist Operasional', '/fitout-checklists')],
            'psm-contracts.index' => [$webHome, self::item('PSM', '/psm-contracts')],
            'psm-contracts.show' => [$webHome, self::item('PSM', '/psm-contracts'), self::item(self::psmLabel($request))],
            'categories.index' => [$webHome, self::item('Pengaturan', '/settings'), self::item('Kategori')],
            'sessions.index' => [$webHome, self::item('Sesi Sidak', '/inspection-sessions')],
            'sessions.current' => [$webHome, self::item('Sesi Sidak', '/inspection-sessions'), self::item('Sesi Berjalan')],
            'sessions.show' => [$webHome, self::item('Sesi Sidak', '/inspection-sessions'), self::item(self::sessionLabel($request))],
            'inspections.show' => [$webHome, self::item('Sesi Sidak', '/inspection-sessions'), ...self::inspectionParents($request), self::item(self::inspectionLabel($request))],
            'permit-requests.index' => [$webHome, self::item('Surat Izin', '/permit-requests')],
            'permit-requests.create' => [$webHome, self::item('Surat Izin', '/permit-requests'), self::item('Tambah')],
            'permit-requests.public-forms.index' => [$webHome, self::item('Surat Izin', '/permit-requests'), self::item('QR Form Publik')],
            'permit-requests.show' => [$webHome, self::item('Surat Izin', '/permit-requests'), self::item(self::permitLabel($request, 'permitRequest'))],
            'settings.index' => [$webHome, self::item('Pengaturan')],
            'settings.users.index' => [$webHome, self::item('Pengaturan', '/settings'), self::item('Manajemen User')],
            'settings.access-control.index' => [$webHome, self::item('Pengaturan', '/settings'), self::item('Hak Akses')],
            'settings.gate.index' => [$webHome, self::item('Pengaturan', '/settings'), self::item('Sinkronisasi Gate')],
            'settings.permit-scan.index' => [$webHome, self::item('Pengaturan', '/settings'), self::item('Jam Akses QR')],
            'settings.inspection-templates.index' => [$webHome, self::item('Pengaturan', '/settings'), self::item('Template Inspeksi')],
            'settings.documents.index' => [$webHome, self::item('Pengaturan', '/settings'), self::item('Dokumen Statis')],
            'password.change.form' => [$webHome, self::item('Ubah Password')],
            default => [$webHome, ...self::fallback($request)],
        };

        return array_values($crumbs);
    }

    private static function item(string $label, ?string $href = null): array
    {
        return ['label' => $label, 'href' => $href];
    }

    private static function permitLabel(Request $request, string $param): string
    {
        $permit = $request->route()?->parameter($param);

        return is_object($permit) ? ($permit->permit_number ?? 'Detail') : 'Detail';
    }

    private static function looLabel(Request $request): string
    {
        $loo = $request->route()?->parameter('loo');

        return is_object($loo) ? ($loo->loo_number ?? 'Detail LOO') : 'Detail LOO';
    }

    private static function psmLabel(Request $request): string
    {
        $psm = $request->route()?->parameter('psmContract');

        return is_object($psm) ? ($psm->psm_number ?: 'Detail PSM') : 'Detail PSM';
    }

    private static function sessionLabel(Request $request): string
    {
        $session = $request->route()?->parameter('session');

        if (is_object($session) && $session->started_at) {
            return 'Sesi '.$session->started_at->format('d M Y');
        }

        return 'Detail Sesi';
    }

    private static function profileLabel(Request $request): string
    {
        $tenant = $request->route()?->parameter('tenant');

        return is_object($tenant) ? ($tenant->name ?? 'Detail Lengkap') : 'Detail Lengkap';
    }

    private static function inspectionLabel(Request $request): string
    {
        $inspection = $request->route()?->parameter('inspection');

        if (is_object($inspection)) {
            try {
                return $inspection->tenant?->name ?? 'Detail Inspeksi';
            } catch (\Throwable) {
                return 'Detail Inspeksi';
            }
        }

        return 'Detail Inspeksi';
    }

    private static function inspectionParents(Request $request): array
    {
        $inspection = $request->route()?->parameter('inspection');

        if (! is_object($inspection)) {
            return [];
        }

        try {
            $sessionId = $inspection->inspection_session_id;
            $startedAt = $inspection->session?->started_at;
            $label = $startedAt ? 'Sesi '.$startedAt->format('d M Y') : 'Sesi Berjalan';

            return $sessionId ? [self::item($label, '/inspection-sessions/'.$sessionId)] : [];
        } catch (\Throwable) {
            return [];
        }
    }

    private static function fallback(Request $request): array
    {
        $segments = collect(explode('/', trim($request->path(), '/')))
            ->reject(fn ($s) => $s === '' || is_numeric($s) || preg_match('/^[a-f0-9-]{36}$/', $s))
            ->map(fn ($s) => self::item(ucwords(str_replace(['-', '_'], ' ', $s))))
            ->values()
            ->all();

        return $segments === [] ? [] : $segments;
    }
}

<?php

namespace App\Http\Middleware;

use App\Services\BreadcrumbService;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    protected $rootView = 'app';

    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    public function share(Request $request): array
    {
        $webUser = $request->user('web');

        return [
            ...parent::share($request),
            'name' => config('app.name'),
            'auth' => [
                'user' => $webUser ? function () use ($webUser) {
                    $webUser->loadMissing(['branch:id,name', 'department:id,name']);

                    return [
                        'id' => $webUser->id,
                        'name' => $webUser->name,
                        'email' => $webUser->email,
                        'employee_number' => $webUser->employee_number,
                        'photo_url' => $webUser->photo_url,
                        'branch_id' => $webUser->branch_id,
                        'branch' => $webUser->branch ? ['id' => $webUser->branch->id, 'name' => $webUser->branch->name] : null,
                        'department' => $webUser->department ? ['id' => $webUser->department->id, 'name' => $webUser->department->name] : null,
                        'permissions' => $webUser->getAllPermissions()->pluck('name'),
                        'roles' => $webUser->getRoleNames(),
                    ];
                } : null,
            ],
            'notifications' => fn () => $webUser
                ? $webUser->notifications()->latest()->take(15)->get()->map(fn ($n) => [
                    'id' => $n->id,
                    'title' => $n->data['title'] ?? '',
                    'message' => $n->data['message'] ?? '',
                    'url' => $n->data['url'] ?? null,
                    'icon' => $n->data['icon'] ?? 'bell',
                    'read_at' => $n->read_at?->toISOString(),
                    'created_at' => $n->created_at->diffForHumans(),
                    'created_at_iso' => $n->created_at->toISOString(),
                ])
                : [],
            'unreadNotificationsCount' => fn () => $webUser?->unreadNotifications()->count() ?? 0,
            'flash' => [
                'success' => fn () => $request->session()->get('success'),
                'error' => fn () => $request->session()->get('error'),
                'answer' => fn () => $request->session()->get('answer'),
                'credl' => fn () => $request->session()->get('credl'),
            ],
            'breadcrumbs' => fn () => BreadcrumbService::forRequest($request),
            'navBadges' => fn () => $webUser ? app(\App\Services\NavBadgeService::class)->forUser($webUser) : [],
        ];
    }
}

<?php

use App\Http\Middleware\EnsureLocalLoginAllowed;
use App\Http\Middleware\EnsurePasswordIsChanged;
use App\Http\Middleware\EnsurePermitTimeLock;
use App\Http\Middleware\HandleInertiaRequests;
use App\Http\Middleware\PacuSinkronGate;
use App\Http\Middleware\PublicFormSecurityHeaders;
use Illuminate\Foundation\Application;
use Illuminate\Foundation\Configuration\Exceptions;
use Illuminate\Foundation\Configuration\Middleware;

return Application::configure(basePath: dirname(__DIR__))
    ->withRouting(
        web: __DIR__.'/../routes/web.php',
        api: __DIR__.'/../routes/api.php',
        commands: __DIR__.'/../routes/console.php',
        health: '/up',
    )
    ->withMiddleware(function (Middleware $middleware): void {
        $middleware->web(append: [
            HandleInertiaRequests::class,
            EnsurePasswordIsChanged::class,
            PacuSinkronGate::class,
        ]);
        $middleware->alias([
            'sso.local-guard' => EnsureLocalLoginAllowed::class,
            'permit.time-lock' => EnsurePermitTimeLock::class,
            'public.security-headers' => PublicFormSecurityHeaders::class,
        ]);
    })
    ->withExceptions(function (Exceptions $exceptions): void {
        //
    })->create();

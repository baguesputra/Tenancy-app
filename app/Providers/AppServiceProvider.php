<?php

namespace App\Providers;

use App\Services\SSO\PerusahaanProvider;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Foundation\Http\Middleware\PreventRequestForgery;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;
use SocialiteProviders\Manager\SocialiteWasCalled;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // N+1 ketahuan saat develop, bukan setelah data production membesar.
        Model::preventLazyLoading(! app()->isProduction());

        Gate::before(function ($user, $ability) {
            return $user->hasRole('super_admin') ? true : null;
        });

        Event::listen(SocialiteWasCalled::class, function (SocialiteWasCalled $event) {
            $event->extendSocialite('perusahaan', PerusahaanProvider::class);
        });

        RateLimiter::for('sso-callback', function (Request $request) {
            return Limit::perMinute(10)->by($request->ip())->response(function () use ($request) {
                if ($request->hasSession()) {
                    $request->session()->forget('mobile_sso_relay_state');
                }

                return redirect()->route('sso.gagal')->with('error', 'Terlalu banyak percobaan. Coba lagi nanti.');
            });
        });

        RateLimiter::for('password-change', function (Request $request) {
            return Limit::perMinute(5)->by($request->user()?->id ?: 'ip:'.$request->ip())->response(function () {
                return back()->withErrors(['current_password' => 'Terlalu banyak percobaan. Coba lagi beberapa menit lagi.']);
            });
        });

        RateLimiter::for('public-form-view', function (Request $request) {
            return Limit::perMinute(20)->by('pf-view:'.$request->ip());
        });

        RateLimiter::for('public-form-submit', function (Request $request) {
            return Limit::perMinutes(10, 12)->by('pf-submit:'.$request->ip())->response(function () {
                return back()->withErrors([
                    'rate_limit' => 'Terlalu banyak pengajuan dari koneksi Anda. Silakan tunggu beberapa menit sebelum mengirim lagi.',
                ]);
            });
        });

        PreventRequestForgery::except([
            '/auth/sso/callback',
            '/auth/sso/slo',
        ]);
    }
}

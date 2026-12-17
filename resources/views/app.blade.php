<!DOCTYPE html>
<html lang="id">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="csrf-token" content="{{ csrf_token() }}">
    <link rel="icon" href="/favicon.ico">
    <link rel="icon" type="image/png" href="/images/ikon.png">
    @php
        $rawAppTitle = trim((string) config('app.name', 'ISAT 2.0'));
        $appTitle = $rawAppTitle === '' || preg_match('/^(laravel|tenant(\s+app|\s+management(\s+system)?)?|tenancy|tms)$/i', $rawAppTitle)
            ? 'ISAT 2.0'
            : $rawAppTitle;
    @endphp
    <title inertia>{{ $appTitle }}</title>

    @viteReactRefresh
    @vite(['resources/css/app.css', 'resources/js/app.jsx'])
    @inertiaHead
</head>
<body class="antialiased font-sans">
    @inertia
</body>
</html>
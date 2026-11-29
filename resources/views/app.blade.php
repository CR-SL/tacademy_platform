<!DOCTYPE html>
@php($themePref = auth()->user()?->theme)
<html lang="{{ str_replace('_', '-', app()->getLocale()) }}" data-theme="{{ $themePref === 'dark' ? 'dark' : 'light' }}" data-theme-pref="{{ $themePref }}">
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">

        <title inertia>{{ config('app.name', 'Laravel') }}</title>

        {{-- Símbolo da escada, a tinta sobre âmbar (livro de marca t.academy, 2026-11-29) --}}
        <link rel="icon" type="image/svg+xml" href="/images/brand/novo/favicon.svg">
        <link rel="icon" type="image/png" sizes="32x32" href="/images/brand/novo/favicon-32.png">
        {{-- Ícone no ecrã inicial do telemóvel: o logótipo vertical sobre âmbar --}}
        <link rel="apple-touch-icon" href="/images/brand/novo/app-icon-180.png">
        <link rel="manifest" href="/site.webmanifest">

        <!-- Tema: o da conta (Definições) ou, sem sessão, o deste browser. Aplicado antes de pintar (evita o flash claro→escuro). -->
        <script nonce="{{ Vite::cspNonce() }}">
            try {
                var p = document.documentElement.getAttribute('data-theme-pref') || localStorage.getItem('ta-theme') || 'light';
                if (p === 'system') p = matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
                document.documentElement.setAttribute('data-theme', p === 'dark' ? 'dark' : 'light');
            } catch (e) {}
        </script>

        <!-- Letra da plataforma: Manrope, alojada na própria plataforma (importada em app.jsx; RGPD, sem pedidos à Google) -->

        <!-- Scripts -->
        @routes(nonce: Vite::cspNonce())
        @viteReactRefresh
        @vite(['resources/js/app.jsx', "resources/js/Pages/{$page['component']}.jsx"])
        @inertiaHead
    </head>
    <body class="font-sans antialiased">
        @inertia
    </body>
</html>

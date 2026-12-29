<?php

namespace App\Http\Controllers;

use App\Http\Middleware\SetLocale;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;

/** Botão PT · EN e Definições: guarda a língua na conta (e neste browser, para antes de entrar). */
class LocaleController extends Controller
{
    public function __invoke(Request $request): RedirectResponse
    {
        $data = $request->validate(['locale' => ['required', Rule::in(SetLocale::LOCALES)]]);
        if ($user = $request->user()) {
            $user->forceFill(['locale' => $data['locale']])->save();
        } else {
            $request->session()->put(SetLocale::CHOSEN, $data['locale']); // fica na conta ao entrar (SetLocale::adopt)
        }

        return back()->withCookie(cookie()->forever(SetLocale::COOKIE, $data['locale']));
    }
}

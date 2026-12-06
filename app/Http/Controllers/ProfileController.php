<?php

namespace App\Http\Controllers;

use App\Http\Requests\ProfileUpdateRequest;
use App\Models\User;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Redirect;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\Response as SymfonyResponse;

class ProfileController extends Controller
{
    /**
     * Display the user's profile form.
     */
    public function edit(Request $request): Response
    {
        return Inertia::render('Profile/Edit', [
            'mustVerifyEmail' => $request->user() instanceof MustVerifyEmail,
            'status' => session('status'),
            // Só quem pertence a uma equipa recebe lembretes do team leader
            'inTeam' => $request->user()->company_id !== null,
            'canErase' => $request->user()->canEraseOwnAccount(),
        ]);
    }

    /**
     * Update the user's profile information.
     */
    public function update(ProfileUpdateRequest $request): RedirectResponse
    {
        $data = $request->validated();
        $contact = array_intersect_key(User::contactValues($data), $data); // só o que veio no pedido
        $request->user()->fill([...$data, ...$contact]);

        if ($request->user()->isDirty('email')) {
            $request->user()->email_verified_at = null;
        }

        $request->user()->save();

        return Redirect::route('profile.edit');
    }

    /** Tema escolhido nas Definições ou no botão da navegação (claro, escuro ou automático). */
    public function theme(Request $request): SymfonyResponse
    {
        $data = $request->validate(['theme' => ['required', 'in:light,dark,system']]);
        $request->user()->forceFill(['theme' => $data['theme']])->save();

        return response()->noContent();
    }

    /** Notificações por email que a pessoa pode desligar (por agora, os lembretes do team leader). */
    public function notifications(Request $request): SymfonyResponse
    {
        $data = $request->validate(['reminders' => ['required', 'boolean']]);
        $request->user()->forceFill(['email_reminders' => $data['reminders']])->save();

        return response()->noContent();
    }

    /**
     * Apagar a própria conta (RGPD): apaga os dados pessoais de vez (ver AccountEraser). Só alunos; os outros
     * perfis pedem à administração.
     */
    public function destroy(Request $request): SymfonyResponse
    {
        abort_unless($request->user()->canEraseOwnAccount(), 403, __('Para apagar esta conta, fala com a administração.'));
        $request->validate([
            'password' => ['required', 'current_password'],
        ]);

        $user = $request->user();

        Auth::logout();

        \App\Support\AccountEraser::erase($user);

        $request->session()->invalidate();
        $request->session()->regenerateToken();

        // A landing é Blade: Inertia::location força uma navegação completa (sem abrir numa janela)
        return Inertia::location(route('home'));
    }
}

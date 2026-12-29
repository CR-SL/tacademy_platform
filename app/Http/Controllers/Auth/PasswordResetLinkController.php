<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class PasswordResetLinkController extends Controller
{
    /**
     * Display the password reset link request view.
     */
    public function create(Request $request): Response
    {
        return Inertia::render('Auth/ForgotPassword', [
            'status' => session('status'),
            // "Não recebi o email" de quem foi convidado pela empresa: o mesmo pedido, com um texto próprio
            'invite' => $request->boolean('convite'),
        ]);
    }

    /**
     * Handle an incoming password reset link request.
     *
     * @throws ValidationException
     */
    public function store(Request $request): RedirectResponse
    {
        $request->validate([
            'email' => 'required|email',
        ]);

        // We will send the password reset link to this user. Once we have attempted
        // to send the link, we will examine the response then see the message we
        // need to show to the user. Finally, we'll send out a proper response.
        // A resposta é sempre a mesma, exista ou não a conta (e mesmo que o link tenha sido pedido há pouco):
        // assim ninguém descobre por aqui que emails têm conta na plataforma.
        Password::sendResetLink($request->only('email'));

        return back()->with('status', __('Se existir uma conta com este email, enviámos-te um link para criares uma palavra-passe nova.'));
    }
}

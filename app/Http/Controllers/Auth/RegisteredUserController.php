<?php

namespace App\Http\Controllers\Auth;

use App\Http\Controllers\Controller;
use App\Models\Role;
use App\Models\User;
use Illuminate\Auth\Events\Registered;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rules;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class RegisteredUserController extends Controller
{
    /**
     * Display the registration view.
     */
    public function create(): Response
    {
        // O registo vive na mesma página da entrada, no separador Criar conta
        return Inertia::render('Auth/Entrada', ['mode' => 'criar', 'canResetPassword' => true]);
    }

    /**
     * Handle an incoming registration request.
     *
     * @throws ValidationException
     */
    public function store(Request $request): RedirectResponse
    {
        $request->validate([
            'name' => 'required|string|max:150', // users.name e users.email guardam 150
            'email' => 'required|string|lowercase|email|max:150|unique:'.User::class,
            'password' => ['required', Rules\Password::defaults()], // um só campo, com "Mostrar"
            'website' => ['prohibited'], // armadilha para robôs: campo escondido que as pessoas não preenchem
            ...User::contactRules(),
        ]);

        // Quem se regista publicamente é sempre aluno (o perfil é criado se ainda não existir).
        $user = User::create([
            'role_id' => Role::firstOrCreate(['name' => 'aluno'])->id,
            'name' => $request->name,
            'email' => $request->email,
            'password' => Hash::make($request->password),
            ...User::contactValues($request->only('phone', 'nif')),
        ]);

        event(new Registered($user));

        Auth::login($user);

        return redirect()->intended(route('dashboard', absolute: false));
    }
}

<?php

namespace Tests\Feature\Auth;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class RegistrationTest extends TestCase
{
    use RefreshDatabase;

    public function test_registration_screen_can_be_rendered(): void
    {
        $response = $this->get('/register');

        // O registo é o separador Criar conta da entrada
        $response->assertOk()->assertInertia(fn ($p) => $p->component('Auth/Entrada')->where('mode', 'criar'));
    }

    public function test_new_users_can_register(): void
    {
        $response = $this->post('/register', [
            'name' => 'Test User',
            'email' => 'test@example.com',
            'phone' => '912345678',
            'password' => 'palavra-nova-1234',
        ]);

        $this->assertAuthenticated();
        $response->assertRedirect(route('dashboard', absolute: false));
    }

    public function test_phone_and_nif_are_kept_tidy(): void
    {
        $this->post('/register', [
            'name' => 'Ana', 'email' => 'ana@exemplo.test', 'password' => 'palavra-nova-1234',
            'phone' => ' +351 912  345 678 ', 'nif' => 'PT 123 456 789',
        ])->assertSessionHasNoErrors();

        $user = \App\Models\User::where('email', 'ana@exemplo.test')->first();
        $this->assertSame('+351 912 345 678', $user->phone);
        $this->assertSame('123456789', $user->nif);

        // NIF de outro país, com o código do país
        $this->post('/logout');
        $this->post('/register', ['name' => 'Juan', 'email' => 'juan@exemplo.test', 'password' => 'palavra-nova-1234', 'phone' => '+34 612 345 678', 'nif' => 'es12345678z'])
            ->assertSessionHasNoErrors();
        $this->assertSame('ES12345678Z', \App\Models\User::where('email', 'juan@exemplo.test')->value('nif'));
    }

    public function test_phone_and_nif_are_optional(): void
    {
        $this->post('/register', ['name' => 'Ana', 'email' => 'ana@exemplo.test', 'password' => 'palavra-nova-1234'])
            ->assertSessionHasNoErrors();
        $this->assertAuthenticated();
        $this->assertNull(\App\Models\User::where('email', 'ana@exemplo.test')->value('phone'));
    }

    public function test_invalid_phone_and_nif_are_refused(): void
    {
        $this->post('/register', [
            'name' => 'Ana', 'email' => 'ana@exemplo.test', 'password' => 'palavra-nova-1234',
            'phone' => '12ab', 'nif' => '123456788', // dígito de controlo errado
        ])->assertSessionHasErrors(['phone', 'nif']);

        $this->assertGuest();
    }
}

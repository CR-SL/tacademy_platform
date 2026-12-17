<?php

namespace Tests\Feature;

use App\Mail\ErrorAlert;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Session\TokenMismatchException;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Route;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Erros (2026-12-17): páginas com a marca, sessão expirada sem a janela "Page Expired" e o email ao dev. */
class ErrorPagesTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        config(['app.debug' => false, 'tacademy.error_mail_to' => 'dev@exemplo.test']);
        Route::middleware('web')->group(function () {
            Route::get('/_teste/rebenta', fn () => throw new \RuntimeException('Falhou de propósito'));
            Route::get('/_teste/proibido', fn () => abort(403));
            Route::get('/_teste/manutencao', fn () => abort(503));
            Route::post('/_teste/expirou', fn () => throw new TokenMismatchException);
        });
    }

    private const PAGE = ['Accept' => 'text/html'];

    public function test_a_server_error_shows_the_branded_page_with_a_code_and_emails_the_dev_once(): void
    {
        Mail::fake();

        $this->get('/_teste/rebenta', self::PAGE)->assertStatus(500)
            ->assertInertia(fn (Assert $p) => $p->component('Error')->where('status', 500)
                ->where('code', fn ($code) => (bool) preg_match('/^ERR-[A-Z0-9]{6}$/', $code)));
        Mail::assertSent(ErrorAlert::class, fn ($m) => $m->hasTo('dev@exemplo.test')
            && $m->error['message'] === 'Falhou de propósito' && $m->error['request'] === 'GET '.url('/_teste/rebenta'));

        // O mesmo erro outra vez: a página aparece, mas não chega outro email na mesma hora
        $this->get('/_teste/rebenta', self::PAGE)->assertStatus(500);
        Mail::assertSentCount(1);

        // Pedidos JSON continuam com a resposta simples
        $this->getJson('/_teste/rebenta')->assertStatus(500)->assertJsonStructure(['message']);
    }

    public function test_without_an_address_no_email_is_sent_and_debug_keeps_the_laravel_detail(): void
    {
        Mail::fake();
        config(['tacademy.error_mail_to' => null]);
        $this->get('/_teste/rebenta', self::PAGE)->assertStatus(500);
        Mail::assertNothingSent();

        config(['app.debug' => true]);
        $this->get('/_teste/rebenta', self::PAGE)->assertStatus(500)->assertDontSee('"component":"Error"', false);
    }

    public function test_forbidden_and_maintenance_pages_are_branded_and_do_not_email(): void
    {
        Mail::fake();
        $this->get('/_teste/proibido', self::PAGE)->assertStatus(403)
            ->assertInertia(fn (Assert $p) => $p->component('Error')->where('status', 403)->where('code', null));
        $this->get('/_teste/manutencao', self::PAGE)->assertStatus(503)
            ->assertInertia(fn (Assert $p) => $p->component('Error')->where('status', 503));
        Mail::assertNothingSent();
    }

    public function test_an_expired_session_goes_back_with_a_notice_instead_of_page_expired(): void
    {
        $user = User::factory()->create(['role_id' => Role::firstOrCreate(['name' => 'aluno'])->id]);

        $this->actingAs($user)->from('/dashboard')->post('/_teste/expirou')
            ->assertRedirect('/dashboard')
            ->assertSessionHas('problem');
    }

    public function test_an_expired_session_on_a_page_that_needs_an_account_goes_to_login(): void
    {
        $this->from('/dashboard')->post('/_teste/expirou')
            ->assertRedirect(route('login'))
            ->assertSessionHas('status');

        // Numa página aberta (o login, o catálogo) volta à mesma página
        $this->from('/login')->post('/_teste/expirou')->assertRedirect('/login')->assertSessionHas('problem');
    }
}

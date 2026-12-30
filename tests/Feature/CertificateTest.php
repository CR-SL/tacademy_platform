<?php

namespace Tests\Feature;

use App\Mail\PlatformMail;
use App\Models\ActivityLog;
use App\Models\Category;
use App\Models\Certificate;
use App\Models\Company;
use App\Models\Course;
use App\Models\Role;
use App\Models\User;
use App\Services\CertificatePdf;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Certificado em PDF, página pública de confirmação, e o que acontece aos certificados ao apagar a conta (lote 12). */
class CertificateTest extends TestCase
{
    use RefreshDatabase;

    private Course $course;

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['aluno', 'formador', 'admin', 'team_leader', 'gestor_cursos'] as $r) {
            Role::firstOrCreate(['name' => $r]);
        }
        $cat = Category::create(['slug' => 'mecanica', 'name' => 'Mecânica', 'color_hex' => '#F8B101']);
        $this->course = Course::create(['category_id' => $cat->id, 'instructor_id' => $this->user('formador', ['name' => 'João Mendes'])->id,
            'title' => 'Redes CAN Bus', 'slug' => 'can', 'level' => 'iniciante', 'status' => 'published', 'price' => 10]);
    }

    private function user(string $role = 'aluno', array $attrs = []): User
    {
        return User::factory()->create(['role_id' => Role::where('name', $role)->value('id')] + $attrs);
    }

    private function certificate(User $u, string $number = 'TA-2026-ABC123', array $attrs = []): Certificate
    {
        return Certificate::create(['user_id' => $u->id, 'course_id' => $this->course->id, 'certificate_number' => $number,
            'status' => 'valid', 'issued_at' => '2026-12-18 10:00:00'] + $attrs);
    }

    public function test_names_do_not_change_after_the_certificate_is_issued(): void
    {
        $u = $this->user('aluno', ['name' => 'Rui Costa']);
        $this->certificate($u);
        $u->update(['name' => 'Outro Nome']);
        $this->course->update(['title' => 'Título novo']);

        $this->get('/certificado/TA-2026-ABC123')->assertOk()->assertHeader('X-Robots-Tag', 'noindex, nofollow')
            ->assertInertia(fn ($p) => $p->component('Certificate')->where('certificate', [
                'name' => 'Rui Costa', 'course' => 'Redes CAN Bus', 'date' => '18 de dezembro de 2026', 'number' => 'TA-2026-ABC123',
            ]));
        $this->actingAs($u)->get('/plataforma/certificados')->assertInertia(fn ($p) => $p->where('issued.0.title', 'Redes CAN Bus')
            ->where('issued.0.link', rtrim(config('app.url'), '/').'/certificado/TA-2026-ABC123'));

        // O curso foi apagado: o certificado continua na lista, sem o botão do curso
        $this->course->delete();
        $this->actingAs($u)->get('/plataforma/certificados')->assertInertia(fn ($p) => $p->has('issued', 1)->where('issued.0.url', null));
        $this->actingAs($u)->get('/plataforma/certificados/TA-2026-ABC123/pdf')->assertOk();
    }

    public function test_the_public_page_accepts_lower_case_and_hides_what_is_not_valid(): void
    {
        $c = $this->certificate($this->user());
        $this->get('/certificado')->assertOk()->assertInertia(fn ($p) => $p->where('code', null)->where('certificate', null));
        $this->get('/certificado/ta-2026-abc123')->assertInertia(fn ($p) => $p->where('certificate.number', 'TA-2026-ABC123'));
        $this->get('/certificado/TA-2026-ZZZZZZ')->assertInertia(fn ($p) => $p->where('certificate', null)->where('code', 'TA-2026-ZZZZZZ'));
        $c->update(['status' => 'revoked']);
        $this->get('/certificado/TA-2026-ABC123')->assertInertia(fn ($p) => $p->where('certificate', null));
    }

    public function test_the_pdf_is_only_for_the_person_the_team_leader_and_the_administration(): void
    {
        $company = Company::create(['name' => 'Oficina', 'packs' => 1]);
        $u = $this->user('aluno', ['company_id' => $company->id]);
        $this->certificate($u);
        $url = '/plataforma/certificados/TA-2026-ABC123/pdf';

        $this->get($url)->assertRedirect('/login');
        $this->actingAs($this->user())->get($url)->assertNotFound();
        $this->actingAs($this->user('gestor_cursos'))->get($url)->assertNotFound();
        $this->actingAs($this->user('admin'))->get($url)->assertOk();

        $response = $this->actingAs($u)->get($url)->assertOk()->assertHeader('Content-Type', 'application/pdf');
        $this->assertStringStartsWith('%PDF', $response->getContent());
        $this->assertStringContainsString('certificado-redes-can-bus-TA-2026-ABC123.pdf', $response->headers->get('Content-Disposition'));

        // O team leader só nos cursos da equipa (não nos que a pessoa comprou) e só na sua equipa
        $leader = $this->user('team_leader', ['company_id' => $company->id]);
        $this->actingAs($leader)->get($url)->assertNotFound();
        $company->courses()->attach($this->course->id);
        $this->actingAs($leader)->get($url)->assertOk();
        $this->actingAs($leader)->get('/equipa')->assertInertia(fn ($p) => $p->where('report.members', fn ($m) => collect($m)->firstWhere('id', $u->id)['courses'][$this->course->id]['certificate'] === 'TA-2026-ABC123'));
        $other = Company::create(['name' => 'Outra', 'packs' => 1]);
        $other->courses()->attach($this->course->id);
        $this->actingAs($this->user('team_leader', ['company_id' => $other->id]))->get($url)->assertNotFound();
    }

    public function test_the_pdf_fits_long_names_escapes_html_and_shows_the_signature_only_when_there_is_one(): void
    {
        Storage::fake('local');
        $pdf = app(CertificatePdf::class);
        $c = $this->certificate($this->user('aluno', ['name' => 'Ana <b>Sá</b>']));
        $html = $pdf->html($c);
        $this->assertStringContainsString('Ana &lt;b&gt;Sá&lt;/b&gt;', $html);
        $this->assertStringNotContainsString('image/jpeg', $html);

        Storage::disk('local')->put("certificados/assinatura-{$this->course->instructor_id}.jpg", 'x');
        Storage::disk('local')->put('certificados/carimbo.jpg', 'x');
        $this->assertSame(2, substr_count($pdf->html($c->fresh()), 'image/jpeg'));

        // O curso mudou de formador: a assinatura do novo não aparece por baixo do nome do antigo
        $this->course->update(['instructor_id' => $this->user('formador', ['name' => 'Outro'])->id]);
        Storage::disk('local')->put("certificados/assinatura-{$this->course->instructor_id}.jpg", 'x');
        $this->assertSame(1, substr_count($pdf->html($c->fresh()), 'image/jpeg'));

        $c->update(['person_name' => str_repeat('W', 150), 'course_title' => str_repeat('Diagnóstico ', 16)]);
        $this->assertStringContainsString('/Count 1', $this->pages($pdf->render(tap($c->fresh(), fn () => Storage::fake('local')))));
    }

    private function pages(string $pdf): string
    {
        return preg_match('#/Type /Pages.*?/Count \d+#s', $pdf, $m) ? $m[0] : '';
    }

    public function test_someone_with_certificates_chooses_what_happens_to_them_when_erasing_the_account(): void
    {
        $u = $this->user('aluno', ['name' => 'Rui Costa', 'email' => 'rui@oficina.pt']);
        $this->certificate($u);
        $this->actingAs($u)->get('/definicoes')->assertInertia(fn ($p) => $p->where('certificates', 1));
        $this->actingAs($u)->delete('/profile', ['password' => 'password'])->assertSessionHasErrors('certificates');
        $this->assertFalse($u->fresh()->trashed());

        $this->actingAs($u)->delete('/profile', ['password' => 'password', 'certificates' => 'keep'])->assertRedirect('/');
        $c = Certificate::sole();
        $this->assertSame('Rui Costa', $c->person_name);
        $this->assertTrue($c->isKept());
        $this->assertStringNotContainsString('rui', $c->email_hash);
        $this->get('/certificado/TA-2026-ABC123')->assertInertia(fn ($p) => $p->where('certificate.name', 'Rui Costa'));

        // Apagar tudo
        $v = $this->user();
        $this->certificate($v, 'TA-2026-DEF456');
        $this->actingAs($v)->delete('/profile', ['password' => 'password', 'certificates' => 'erase']);
        $this->assertNull(Certificate::findValid('TA-2026-DEF456'));
    }

    public function test_the_administration_finds_sends_corrects_and_erases_a_kept_certificate(): void
    {
        Mail::fake();
        $u = $this->user('aluno', ['name' => 'Rui Costa', 'email' => 'rui@oficina.pt']);
        $c = $this->certificate($u);
        $active = $this->certificate($this->user('aluno', ['email' => 'ana@oficina.pt']), 'TA-2026-DEF456');
        $this->actingAs($u)->delete('/profile', ['password' => 'password', 'certificates' => 'keep']);
        $base = '/administracao/certificados';

        $this->actingAs($this->user('gestor_cursos'))->postJson("$base/procurar", ['q' => 'rui@oficina.pt'])->assertForbidden();
        $this->actingAs($this->user('admin'));
        $this->get($base)->assertOk()->assertInertia(fn ($p) => $p->where('section', 'certificados'));
        $this->postJson("$base/procurar", ['q' => ' RUI@oficina.pt '])->assertJsonCount(1, 'certificates')->assertJsonPath('certificates.0.number', 'TA-2026-ABC123')
            ->assertJsonMissing(['email_hash' => $c->fresh()->email_hash]);
        $this->postJson("$base/procurar", ['q' => 'ta-2026-def456'])->assertJsonPath('certificates.0.erased', null)->assertJsonPath('email', null);
        $this->postJson("$base/procurar", ['q' => 'ninguem@oficina.pt'])->assertJsonCount(0, 'certificates');

        // Só para o email da pessoa
        $this->postJson("$base/{$c->ulid}/enviar", ['email' => 'outro@oficina.pt'])->assertJsonValidationErrors('email');
        Mail::assertNothingSent();
        $this->postJson("$base/{$c->ulid}/enviar", ['email' => 'rui@oficina.pt'])->assertOk();
        Mail::assertSent(PlatformMail::class, fn ($m) => $m->hasTo('rui@oficina.pt') && count($m->attachments()) === 1);

        $this->patchJson("$base/{$c->ulid}", ['name' => 'Rui da Costa'])->assertJsonPath('name', 'Rui da Costa');
        $this->deleteJson("$base/{$active->ulid}")->assertStatus(422);
        $this->deleteJson("$base/{$c->ulid}")->assertOk();
        $this->assertNull($c->fresh());
        $this->assertSame(3, ActivityLog::whereIn('action', ['certificado.enviado', 'certificado.nome_corrigido', 'certificado.apagado'])->count());
    }

    public function test_the_email_is_still_found_after_the_app_key_changes(): void
    {
        $u = $this->user('aluno', ['email' => 'rui@oficina.pt']);
        $this->certificate($u);
        $this->actingAs($u)->delete('/profile', ['password' => 'password', 'certificates' => 'keep']);
        config(['app.previous_keys' => [config('app.key')], 'app.key' => 'base64:'.base64_encode(random_bytes(32))]);
        $this->assertSame(1, Certificate::ofEmail('rui@oficina.pt')->count());
    }
}

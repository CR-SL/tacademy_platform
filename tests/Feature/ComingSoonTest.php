<?php

namespace Tests\Feature;

use App\Mail\PlatformMail;
use App\Models\Category;
use App\Models\Course;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Mail;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/** Cursos «Brevemente» (2026-12-17): cartão no catálogo, «Avisa-me quando abrir» e o email ao publicar. */
class ComingSoonTest extends TestCase
{
    use RefreshDatabase;

    private function user(string $role): User
    {
        return User::factory()->create(['role_id' => Role::firstOrCreate(['name' => $role])->id]);
    }

    /** Só o título, a área e a capa: ainda sem programa nem preço. */
    private function soonCourse(User $formador, array $over = []): Course
    {
        $area = Category::firstOrCreate(['slug' => 'eletronica-automovel'], ['name' => 'Eletrónica Automóvel', 'color_hex' => '#F8B101']);

        return Course::create(array_merge([
            'instructor_id' => $formador->id,
            'title' => 'Veículos Híbridos e Elétricos',
            'slug' => 'veiculos-hibridos-e-eletricos',
            'category_id' => $area->id,
            'level' => 'iniciante',
            'thumbnail_url' => '/images/cursos/hibridos-eletricos.jpg',
            'status' => 'draft',
            'currency' => 'EUR',
        ], $over));
    }

    public function test_the_coming_soon_button_needs_title_area_and_cover_and_the_month_is_optional(): void
    {
        $formador = $this->user('formador');
        $area = Category::firstOrCreate(['slug' => 'eletronica-automovel'], ['name' => 'Eletrónica Automóvel', 'color_hex' => '#F8B101']);

        $this->actingAs($formador)->post('/formador/cursos/brevemente', ['title' => 'Sem capa', 'category_id' => $area->id])
            ->assertSessionHasErrors('thumbnail_url');
        $this->actingAs($formador)->post('/formador/cursos/brevemente', ['title' => '', 'thumbnail_url' => '/images/cursos/adas.jpg'])
            ->assertSessionHasErrors(['title', 'category_id']);
        $this->assertSame(0, Course::count());

        $this->actingAs($formador)->post('/formador/cursos/brevemente', [
            'title' => 'Sistemas ADAS', 'category_id' => $area->id, 'thumbnail_url' => '/images/cursos/adas.jpg', 'expected_month' => '2027-03',
        ])->assertSessionHasNoErrors();
        $course = Course::firstOrFail();
        $this->assertSame('soon', $course->status);
        $this->assertSame($formador->id, $course->instructor_id);
        $this->assertSame('2027-03-01', $course->expected_on->toDateString());
        $this->assertNotNull($course->soon_at);

        // Sem o mês também serve; um aluno não cria cursos
        $this->actingAs($formador)->post('/formador/cursos/brevemente', ['title' => 'Pintura', 'category_id' => $area->id, 'thumbnail_url' => '/images/cursos/pintura.jpg'])
            ->assertSessionHasNoErrors();
        $this->actingAs($this->user('aluno'))->post('/formador/cursos/brevemente', ['title' => 'X', 'category_id' => $area->id, 'thumbnail_url' => '/images/cursos/pintura.jpg'])
            ->assertForbidden();
        $this->assertSame(2, Course::where('status', 'soon')->count());
    }

    public function test_the_catalogue_shows_it_without_price_and_it_cannot_be_bought(): void
    {
        $course = $this->soonCourse($this->user('formador'), ['status' => 'soon', 'expected_on' => now()->addMonths(3)->startOfMonth()]);
        $aluno = $this->user('aluno');

        $this->actingAs($aluno)->get('/plataforma/cursos')->assertInertia(fn (Assert $page) => $page
            ->where('courses.0.soon', true)
            ->where('courses.0.title', 'Veículos Híbridos e Elétricos')
            ->where('courses.0.notify', false)
            ->missing('courses.0.price')
            ->has('courses.0.expected')
            ->where('areas.0.slug', 'eletronica-automovel'));

        $this->actingAs($aluno)->post("/cursos/{$course->slug}/comprar")->assertNotFound();
    }

    public function test_students_ask_to_be_notified_and_get_one_email_when_it_opens(): void
    {
        Mail::fake();
        $formador = $this->user('formador');
        $course = $this->soonCourse($formador, ['status' => 'soon']);
        [$ana, $rui] = [$this->user('aluno'), $this->user('aluno')];

        $this->actingAs($ana)->post("/plataforma/cursos/{$course->slug}/aviso", ['on' => true])->assertRedirect();
        $this->actingAs($rui)->post("/plataforma/cursos/{$course->slug}/aviso", ['on' => true]);
        $this->actingAs($rui)->post("/plataforma/cursos/{$course->slug}/aviso", ['on' => false]); // mudou de ideias
        $this->assertSame([$ana->id], $course->waitlist()->pluck('users.id')->all());

        $this->actingAs($ana)->get('/plataforma/cursos')->assertInertia(fn (Assert $page) => $page->where('courses.0.notify', true));
        $this->actingAs($formador)->get('/formador/cursos')->assertInertia(fn (Assert $page) => $page->where('courses.0.waiting', 1));

        // Sem sessão não se pede aviso
        auth()->logout();
        $this->post("/plataforma/cursos/{$course->slug}/aviso", ['on' => true])->assertRedirect('/login');

        // Publicar avisa quem estava à espera, uma só vez
        app(\App\Services\ComingSoon::class)->notifyOpened($course);
        Mail::assertSent(PlatformMail::class, fn (PlatformMail $m) => $m->hasTo($ana->email) && str_contains($m->subjectLine, $course->title));
        Mail::assertSent(PlatformMail::class, 1);
        app(\App\Services\ComingSoon::class)->notifyOpened($course);
        Mail::assertSent(PlatformMail::class, 1);
    }

    public function test_only_coming_soon_courses_take_notification_requests_and_they_cannot_be_deleted(): void
    {
        $formador = $this->user('formador');
        $draft = $this->soonCourse($formador);
        $this->actingAs($this->user('aluno'))->post("/plataforma/cursos/{$draft->slug}/aviso", ['on' => true])->assertNotFound();

        $draft->update(['status' => 'soon']);
        $this->actingAs($formador)->delete("/formador/cursos/{$draft->ulid}")->assertStatus(422);

        // Tirar do catálogo: volta a rascunho
        $this->actingAs($formador)->post("/formador/cursos/{$draft->ulid}/rascunho");
        $this->assertSame('draft', $draft->fresh()->status);
    }

    public function test_a_coming_soon_course_keeps_its_address_and_publishing_emails_who_was_waiting(): void
    {
        Mail::fake();
        $formador = $this->user('formador');
        $area = Category::firstOrCreate(['slug' => 'eletronica-automovel'], ['name' => 'Eletrónica Automóvel', 'color_hex' => '#F8B101']);
        // Curso completo (pronto a publicar), posto como «Brevemente»
        $this->actingAs($formador)->postJson('/formador/cursos', [
            'title' => 'Veículos Híbridos', 'category_id' => $area->id, 'level' => 'iniciante',
            'thumbnail_url' => '/images/cursos/hibridos-eletricos.jpg', 'short_description' => 'Alta tensão em segurança.',
            'description' => 'Curso prático.', 'learning_outcomes' => ['Trabalhar em segurança'], 'is_free' => false, 'price' => '49',
            'modules' => [['key' => 'm1', 'id' => null, 'title' => 'Segurança', 'description' => '', 'lessons' => [
                ['key' => 'l1', 'id' => null, 'title' => 'Leitura', 'type' => 'text', 'url' => '', 'minutes' => 8, 'body' => 'Texto.', 'attachments' => [], 'quiz' => []],
            ]]],
        ])->assertCreated();
        $course = Course::firstOrFail();
        $course->update(['status' => 'soon', 'soon_at' => now()]);
        $ana = $this->user('aluno');
        $this->actingAs($ana)->post("/plataforma/cursos/{$course->slug}/aviso", ['on' => true]);

        // Mudar o título no editor não muda o endereço (o link já pode ter sido partilhado)
        $state = json_decode(json_encode(app(\App\Services\CourseBuilder::class)->toEditor($course->fresh())), true);
        unset($state['ulid'], $state['slug']);
        $state['title'] = 'Veículos Híbridos e Elétricos';
        $this->actingAs($formador)->putJson("/formador/cursos/{$course->ulid}", $state)->assertOk();
        $this->assertSame('veiculos-hibridos', $course->fresh()->slug);

        // Publicar: a mensagem diz quantos vão ser avisados e o email sai (depois de a página responder)
        $this->actingAs($formador)->post("/formador/cursos/{$course->ulid}/publicar")
            ->assertSessionHas('status', fn ($s) => str_contains($s, 'vamos avisar 1 pessoa'));
        $this->assertSame('published', $course->fresh()->status);
        Mail::assertSent(PlatformMail::class, fn (PlatformMail $m) => $m->hasTo($ana->email));
        $this->assertSame(0, app(\App\Services\ComingSoon::class)->waiting($course));
    }

    public function test_the_editor_keeps_the_expected_month(): void
    {
        $formador = $this->user('formador');
        $course = $this->soonCourse($formador, ['status' => 'soon']);
        $state = app(\App\Services\CourseBuilder::class)->toEditor($course->fresh());
        unset($state['ulid'], $state['slug']);
        $state = json_decode(json_encode($state), true);

        $state['expected_month'] = '2027-03';
        $this->actingAs($formador)->putJson("/formador/cursos/{$course->ulid}", $state)->assertOk();
        $this->assertSame('2027-03-01', $course->fresh()->expected_on->toDateString());

        $state['expected_month'] = 'março';
        $this->actingAs($formador)->putJson("/formador/cursos/{$course->ulid}", $state)->assertUnprocessable();
    }
}

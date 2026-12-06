<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Lesson;
use App\Models\LessonProgress;
use App\Models\Module;
use App\Models\Review;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Opiniões dos cursos (2026-12-05): no fim do curso, aprovadas pela equipa t.academy, com resposta do formador. */
class OpinionsTest extends TestCase
{
    use RefreshDatabase;

    private Course $course;

    private User $formador;

    /** @var Lesson[] */
    private array $l = [];

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['aluno', 'formador', 'admin', 'team_leader', 'gestor_cursos'] as $r) {
            Role::firstOrCreate(['name' => $r]);
        }
        $this->formador = $this->user('formador', ['name' => 'Rui Formador']);
        $cat = Category::firstOrCreate(['slug' => 'diagnostico-automovel'], ['name' => 'Diagnóstico Automóvel', 'color_hex' => '#F8B101']);
        $this->course = Course::create([
            'ulid' => (string) Str::ulid(), 'category_id' => $cat->id, 'instructor_id' => $this->formador->id, 'title' => 'Curso de opiniões',
            'slug' => 'curso-de-opinioes', 'level' => 'intermedio', 'status' => 'published', 'price' => 49,
        ]);
        $m = Module::create(['course_id' => $this->course->id, 'title' => 'Módulo 1', 'order_index' => 0]);
        foreach (['Aula 1', 'Aula 2'] as $i => $title) {
            $this->l[$i] = Lesson::create(['module_id' => $m->id, 'title' => $title, 'content_type' => 'text', 'body' => 'Olá', 'duration_seconds' => 60, 'order_index' => $i]);
        }
    }

    private function user(string $role, array $attrs = []): User
    {
        return User::factory()->create(['role_id' => Role::where('name', $role)->value('id'), ...$attrs]);
    }

    private function student(bool $finished = true, string $name = 'Ana Maria Silva'): User
    {
        $u = $this->user('aluno', ['name' => $name]);
        Enrollment::create(['user_id' => $u->id, 'course_id' => $this->course->id, 'source' => 'manual', 'enrolled_at' => now()]);
        foreach ($finished ? $this->l : [$this->l[0]] as $lesson) {
            LessonProgress::create(['user_id' => $u->id, 'lesson_id' => $lesson->id, 'status' => 'completed']);
        }

        return $u;
    }

    private function give(User $u, int $rating, ?string $comment = null)
    {
        return $this->actingAs($u)->from('/plataforma/meus-cursos?curso=curso-de-opinioes')
            ->post('/plataforma/cursos/curso-de-opinioes/opiniao', ['rating' => $rating, 'comment' => $comment]);
    }

    public function test_only_students_who_finished_the_course_can_give_an_opinion(): void
    {
        $half = $this->student(false);
        $this->actingAs($half)->get('/plataforma/meus-cursos?curso=curso-de-opinioes')->assertInertia(fn ($p) => $p->where('detail.opinion', null));
        $this->give($half, 5)->assertForbidden();

        $outsider = $this->user('aluno');
        $this->give($outsider, 5)->assertForbidden();

        $done = $this->student();
        $this->actingAs($done)->get('/plataforma/meus-cursos?curso=curso-de-opinioes')
            ->assertInertia(fn ($p) => $p->where('detail.opinion.canGive', true)->where('detail.opinion.mine', null));
        $this->give($done, 9)->assertSessionHasErrors('rating');
        $this->give($done, 4, '  Muito prático.  ')->assertRedirect('/plataforma/meus-cursos?curso=curso-de-opinioes');

        $r = Review::sole();
        $this->assertSame([4, 'Muito prático.', Review::PENDING], [$r->rating, $r->comment, $r->status]);
        $this->actingAs($done)->get('/plataforma/meus-cursos?curso=curso-de-opinioes')
            ->assertInertia(fn ($p) => $p->where('detail.opinion.mine.status', 'pending')->where('detail.opinion.mine.rating', 4));
    }

    public function test_opinions_only_reach_the_catalog_after_approval_and_editing_sends_them_back(): void
    {
        $gestor = $this->user('gestor_cursos');
        $ana = $this->student();
        $this->give($ana, 5, 'Excelente.');
        $review = Review::sole();

        $this->getJson('/plataforma/cursos/curso-de-opinioes/opinioes')->assertOk()->assertJson(['count' => 0, 'items' => []]);
        $this->actingAs($ana)->get('/dashboard')->assertInertia(fn ($p) => $p->missing('navCounts.opinions'));
        $this->actingAs($gestor)->get('/dashboard')->assertInertia(fn ($p) => $p->where('navCounts.opinions', 1));

        $this->actingAs($gestor)->get('/gestao/opinioes')->assertOk()->assertInertia(fn ($p) => $p->component('Staff/Opinions')->has('opinions', 1));
        $this->actingAs($gestor)->patch("/gestao/opinioes/{$review->id}", ['what' => 'opinion', 'approve' => true])->assertRedirect();

        auth()->logout();
        $this->getJson('/plataforma/cursos/curso-de-opinioes/opinioes')->assertOk()
            ->assertJson(['count' => 1, 'avg' => null, 'canReply' => false, 'items' => [['name' => 'Ana S.', 'rating' => 5, 'comment' => 'Excelente.']]]);

        // Mudar a opinião volta a pô-la por aprovar (e sai do catálogo até lá)
        $this->give($ana, 3, 'Afinal, razoável.');
        $this->assertSame(Review::PENDING, $review->fresh()->status);
        auth()->logout();
        $this->getJson('/plataforma/cursos/curso-de-opinioes/opinioes')->assertJson(['count' => 0]);
    }

    public function test_the_average_shows_from_three_approved_opinions(): void
    {
        foreach ([5, 4, 4] as $i => $stars) {
            $this->give($this->student(true, "Aluno $i"), $stars);
        }
        Review::query()->limit(2)->update(['status' => Review::APPROVED]);
        $this->get('/plataforma/cursos')->assertInertia(fn ($p) => $p->where('courses.0.rating', ['count' => 2, 'avg' => null]));

        Review::query()->update(['status' => Review::APPROVED]);
        $this->get('/plataforma/cursos')->assertInertia(fn ($p) => $p->where('courses.0.rating', ['count' => 3, 'avg' => 4.3]));
    }

    public function test_the_instructor_replies_and_the_reply_is_approved_before_it_shows(): void
    {
        $gestor = $this->user('gestor_cursos');
        $this->give($this->student(), 2, 'Faltavam exemplos.');
        $review = Review::sole();

        // Antes de a opinião estar publicada não há nada a que responder; outro formador nunca responde
        $this->actingAs($this->formador)->postJson("/formador/opinioes/{$review->id}/resposta", ['reply' => 'Obrigado'])->assertNotFound();
        $review->update(['status' => Review::APPROVED]);
        $this->actingAs($this->user('formador'))->postJson("/formador/opinioes/{$review->id}/resposta", ['reply' => 'Obrigado'])->assertForbidden();

        $this->actingAs($this->formador)->postJson("/formador/opinioes/{$review->id}/resposta", ['reply' => 'Vamos juntar exemplos no módulo 2.'])
            ->assertOk()->assertJson(['replyStatus' => 'pending']);

        // O formador vê a sua resposta por aprovar; os outros ainda não a veem
        $this->actingAs($this->formador)->getJson('/plataforma/cursos/curso-de-opinioes/opinioes')
            ->assertJson(['canReply' => true, 'items' => [['reply' => 'Vamos juntar exemplos no módulo 2.', 'replyStatus' => 'pending']]]);
        auth()->logout();
        $this->getJson('/plataforma/cursos/curso-de-opinioes/opinioes')->assertJson(['items' => [['reply' => null, 'replyStatus' => null]]]);

        $this->actingAs($gestor)->get('/gestao/opinioes')->assertInertia(fn ($p) => $p->has('replies', 1)->has('opinions', 0));
        $this->actingAs($gestor)->patch("/gestao/opinioes/{$review->id}", ['what' => 'reply', 'approve' => true])->assertRedirect();
        auth()->logout();
        $this->getJson('/plataforma/cursos/curso-de-opinioes/opinioes')->assertJson(['items' => [['reply' => 'Vamos juntar exemplos no módulo 2.']]]);
    }

    public function test_only_the_team_with_the_permission_moderates(): void
    {
        $this->give($this->student(), 5);
        $review = Review::sole();

        $this->actingAs($this->user('aluno'))->get('/gestao/opinioes')->assertForbidden();
        $this->actingAs($this->formador)->get('/gestao/opinioes')->assertForbidden();
        $this->actingAs($this->formador)->patch("/gestao/opinioes/{$review->id}", ['what' => 'opinion', 'approve' => true])->assertForbidden();
        $this->actingAs($this->user('admin'))->get('/gestao/opinioes')->assertOk();

        $this->actingAs($this->user('admin'))->patch("/gestao/opinioes/{$review->id}", ['what' => 'opinion', 'approve' => false])->assertRedirect();
        $this->assertSame(Review::REJECTED, $review->fresh()->status);
    }

    public function test_public_name_keeps_first_name_and_initial(): void
    {
        $this->assertSame('Ana S.', Review::publicName('Ana Maria Silva'));
        $this->assertSame('Rui', Review::publicName('Rui'));
        $this->assertSame('Élio Á.', Review::publicName(' Élio  Álvares '));
    }
}

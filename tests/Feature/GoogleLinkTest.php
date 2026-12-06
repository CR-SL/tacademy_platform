<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Course;
use App\Models\LessonAttachment;
use App\Models\Role;
use App\Models\User;
use App\Support\GoogleLink;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Tests\TestCase;

/** Google Slides e Forms como anexos das aulas (2026-12-05). */
class GoogleLinkTest extends TestCase
{
    use RefreshDatabase;

    private function formador(): User
    {
        return User::factory()->create(['role_id' => Role::firstOrCreate(['name' => 'formador'])->id]);
    }

    public function test_links_are_read_into_a_canonical_form(): void
    {
        $this->assertSame(
            ['kind' => 'slides', 'path' => 'https://docs.google.com/presentation/d/1AbCdEfGhIjKlMn'],
            GoogleLink::parse('https://docs.google.com/presentation/d/1AbCdEfGhIjKlMn/edit?usp=sharing#slide=id.p'),
        );
        $this->assertSame('https://docs.google.com/presentation/d/1AbCdEfGhIjKlMn', GoogleLink::parse('https://docs.google.com/presentation/u/1/d/1AbCdEfGhIjKlMn/view')['path']);
        $this->assertSame('https://docs.google.com/forms/d/e/1FAIpQLSfAbCdEf', GoogleLink::parse('https://docs.google.com/forms/d/e/1FAIpQLSfAbCdEf/viewform?usp=sf_link')['path']);

        foreach ([
            'https://docs.google.com/document/d/1AbCdEfGhIjKlMn/edit', // Docs: não
            'http://docs.google.com/presentation/d/1AbCdEfGhIjKlMn',   // sem https
            'https://docs.google.com.evil.pt/presentation/d/1AbCdEfGhIjKlMn',
            'https://evil.pt/?https://docs.google.com/presentation/d/1AbCdEfGhIjKlMn',
            'javascript:alert(1)',
        ] as $bad) {
            $this->assertNull(GoogleLink::parse($bad), $bad);
        }

        $slides = 'https://docs.google.com/presentation/d/1AbCdEfGhIjKlMn';
        $this->assertStringStartsWith("$slides/embed?", GoogleLink::embed($slides));
        $this->assertSame('https://docs.google.com/forms/d/e/1FAIpQLSfAbCdEf/viewform?embedded=true', GoogleLink::embed('https://docs.google.com/forms/d/e/1FAIpQLSfAbCdEf'));
    }

    public function test_the_editor_checks_whether_the_link_is_shared(): void
    {
        Http::fake([
            'docs.google.com/presentation/d/1Partilhado*' => Http::response('<html><head><title>Pressões e cargas - Google Slides</title></head></html>'),
            'docs.google.com/presentation/d/1Privado*' => Http::response('', 302, ['Location' => 'https://accounts.google.com/ServiceLogin?continue=x']),
        ]);
        $u = $this->formador();

        $this->actingAs($u)->postJson('/formador/links/google', ['url' => 'https://docs.google.com/presentation/d/1PartilhadoXYZ/edit'])
            ->assertOk()
            ->assertJson(['kind' => 'slides', 'status' => 'ok', 'title' => 'Pressões e cargas', 'path' => 'https://docs.google.com/presentation/d/1PartilhadoXYZ']);
        $this->actingAs($u)->postJson('/formador/links/google', ['url' => 'https://docs.google.com/presentation/d/1PrivadoXYZ12/edit'])
            ->assertOk()->assertJsonPath('status', 'private');
        // Outros sites: recusados sem o servidor pedir nada
        $this->actingAs($u)->postJson('/formador/links/google', ['url' => 'https://www.dropbox.com/s/abc/aula.pptx'])->assertStatus(422);
        Http::assertSentCount(2);

        $aluno = User::factory()->create(['role_id' => Role::firstOrCreate(['name' => 'aluno'])->id]);
        $this->actingAs($aluno)->postJson('/formador/links/google', ['url' => 'https://docs.google.com/presentation/d/1PartilhadoXYZ'])->assertForbidden();
    }

    public function test_google_links_are_saved_with_the_lesson_and_shown_to_the_student_page(): void
    {
        $u = $this->formador();
        $cat = Category::firstOrCreate(['slug' => 'avac'], ['name' => 'AVAC', 'color_hex' => '#F8B101']);
        $lesson = fn (array $attachments) => [
            'title' => 'Curso', 'category_id' => $cat->id, 'level' => 'iniciante', 'thumbnail_url' => '/images/cursos/climatizacao.jpg',
            'short_description' => 'x', 'description' => 'x', 'learning_outcomes' => [], 'prerequisites' => '', 'audience' => '',
            'is_free' => true, 'price' => null, 'access_months' => 12, 'certificate_enabled' => false,
            'modules' => [['key' => 'm', 'id' => null, 'title' => 'M1', 'description' => '', 'lessons' => [
                ['key' => 'l', 'id' => null, 'title' => 'Aula', 'type' => 'text', 'url' => '', 'minutes' => 5, 'body' => 'Texto', 'attachments' => $attachments, 'quiz' => []],
            ]]],
        ];
        $slides = 'https://docs.google.com/presentation/d/1AbCdEfGhIjKlMn';
        $this->actingAs($u)->postJson('/formador/cursos', $lesson([
            ['name' => 'Slides da aula', 'path' => $slides],
            // Fora da forma canónica ou de outro site: ignorado
            ['name' => 'x', 'path' => 'https://docs.google.com/presentation/d/1AbCdEfGhIjKlMn/edit'],
            ['name' => 'y', 'path' => 'https://evil.pt/a.pdf'],
        ]))->assertCreated();

        $a = LessonAttachment::sole();
        $this->assertSame(['Slides da aula', $slides, 'slides'], [$a->name, $a->path, $a->kind()]);
        $this->assertSame("$slides/edit?usp=sharing", $a->url());

        // Mudar o nome e tirar o link: apaga só o registo (não há ficheiro)
        $course = Course::firstOrFail();
        $state = $lesson([['name' => 'Novo nome', 'path' => $slides]]);
        $state['modules'][0]['id'] = $course->modules()->value('id');
        $state['modules'][0]['lessons'][0]['id'] = $course->lessons()->value('lessons.id');
        $this->actingAs($u)->putJson("/formador/cursos/{$course->ulid}", $state)->assertOk();
        $this->assertSame('Novo nome', LessonAttachment::sole()->name);
        $state['modules'][0]['lessons'][0]['attachments'] = [];
        $this->actingAs($u)->putJson("/formador/cursos/{$course->ulid}", $state)->assertOk();
        $this->assertSame(0, LessonAttachment::count());
    }

    public function test_the_lesson_page_may_frame_google(): void
    {
        $csp = $this->get('/login')->headers->get('Content-Security-Policy');
        $this->assertMatchesRegularExpression('#frame-src [^;]*https://docs\.google\.com#', $csp);
    }
}

<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Certificate;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Lesson;
use App\Models\LessonCaption;
use App\Models\Role;
use App\Models\User;
use App\Services\CourseBuilder;
use App\Support\Captions;
use App\Support\OrphanFiles;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

/** Lote 13: explicações e aulas a rever, legendas, tempo de estudo e alterações a cursos com inscritos. */
class CourseQualityTest extends TestCase
{
    use RefreshDatabase;

    private const SRT = "1\r\n00:00:01,000 --> 00:00:03,500\r\n<i>Mede a resist\xEAncia</i>\r\n\r\n2\r\n00:00:04,000 --> 00:00:06,000\r\ncom menos de 5 bar\r\n";

    private User $trainer;

    private Course $course;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Storage::fake('public');
        $this->trainer = $this->user('formador');
        $this->actingAs($this->trainer)->postJson('/formador/cursos', $this->payload())->assertCreated();
        $this->course = Course::firstOrFail();
    }

    private function user(string $role = 'aluno'): User
    {
        return User::factory()->create(['role_id' => Role::firstOrCreate(['name' => $role])->id]);
    }

    private function payload(): array
    {
        $q = fn ($text, $extra) => ['key' => $text, 'question' => $text, 'options' => ['Certa', 'Errada'], 'correct' => 0] + $extra;

        return [
            'title' => 'Redes CAN', 'category_id' => Category::firstOrCreate(['slug' => 'eletronica'], ['name' => 'Eletrónica', 'color_hex' => '#F8B101'])->id,
            'level' => 'iniciante', 'thumbnail_url' => '/images/cursos/cta-motor.jpg', 'short_description' => 'Medir redes.', 'prerequisites' => 'Usar o multímetro',
            'study_hours' => 6, 'is_free' => true, 'certificate_enabled' => true,
            'modules' => [['key' => 'm1', 'title' => 'Módulo', 'lessons' => [
                ['key' => 'n1', 'title' => 'Vídeo', 'kind' => 'aula', 'parts' => ['video'], 'evaluation' => 'none', 'url' => '/storage/cursos/videos/abc.mp4', 'minutes' => 10, 'attachments' => [], 'captions' => []],
                // A aula a rever da 2.ª pergunta é nova e vem depois do teste: só se liga quando já tem id
                ['key' => 'n2', 'title' => 'Teste', 'kind' => 'teste', 'parts' => [], 'evaluation' => 'quiz', 'minutes' => 5, 'attachments' => [], 'quiz' => [
                    $q('P1', ['explanation' => 'Porque sim.', 'review' => 'n1']), $q('P2', ['explanation' => '', 'review' => 'n3']),
                ]],
                ['key' => 'n3', 'title' => 'Leitura', 'kind' => 'aula', 'parts' => ['notas'], 'evaluation' => 'none', 'body' => 'Texto', 'minutes' => 5, 'attachments' => []],
            ]]],
        ];
    }

    private function state(): array
    {
        return app(CourseBuilder::class)->toEditor($this->course->fresh());
    }

    private function enrol(): User
    {
        $u = $this->user();
        Enrollment::create(['user_id' => $u->id, 'course_id' => $this->course->id, 'source' => 'manual', 'enrolled_at' => now()]);

        return $u;
    }

    private function captions(string $content = self::SRT, string $name = 'aula.srt')
    {
        return $this->actingAs($this->trainer)->post('/formador/legendas', ['file' => UploadedFile::fake()->createWithContent($name, $content)], ['Accept' => 'application/json']);
    }

    public function test_the_learner_sees_what_to_review_and_the_explanations_only_at_the_end(): void
    {
        $this->course->update(['status' => 'published']);
        $test = $this->course->lessons()->where('kind', 'teste')->first();
        [$p1, $p2] = $test->quiz->questions()->with('options')->get()->all();
        $u = $this->enrol();
        $page = "/plataforma/cursos/{$this->course->slug}/aulas/{$test->ulid}";
        $send = fn (int $a, int $b) => $this->actingAs($u)->post("/plataforma/aulas/{$test->ulid}/quiz", ['answers' => [$p1->id => $p1->options[$a]->id, $p2->id => $p2->options[$b]->id]])->assertSessionHasNoErrors();

        $this->actingAs($u)->get($page)->assertInertia(fn ($p) => $p->where('lesson.quiz.review', [])->where('lesson.quiz.questions.0.explanation', null));

        $send(0, 1);
        $this->actingAs($u)->get($page)->assertInertia(fn ($p) => $p
            ->has('lesson.quiz.review', 1)
            ->where('lesson.quiz.review.0.n', '1.3')->where('lesson.quiz.review.0.title', 'Leitura')
            ->where('lesson.quiz.questions.0.explanation', null)->where('lesson.quiz.questions.1.correct', null));

        $send(0, 0);
        $this->actingAs($u)->get($page)->assertInertia(fn ($p) => $p
            ->where('lesson.quiz.review', [])
            ->where('lesson.quiz.questions.0.explanation', 'Porque sim.')->where('lesson.quiz.questions.1.explanation', null));
    }

    public function test_a_deleted_lesson_leaves_the_question_without_review_and_an_old_editor_keeps_the_new_fields(): void
    {
        $data = $this->state();
        $this->assertSame('Porque sim.', $data['modules'][0]['lessons'][1]['quiz'][0]['explanation']);
        $this->assertSame($data['modules'][0]['lessons'][2]['key'], $data['modules'][0]['lessons'][1]['quiz'][1]['review']);

        // Separador aberto antes do lote 13: não envia os campos novos
        $old = $data;
        unset($old['study_hours'], $old['modules'][0]['lessons'][1]['quiz'][0]['explanation'], $old['modules'][0]['lessons'][1]['quiz'][0]['review']);
        $this->actingAs($this->trainer)->putJson("/formador/cursos/{$this->course->ulid}", $old)->assertOk();
        $this->assertSame($data['modules'][0]['lessons'][1]['quiz'][0], $this->state()['modules'][0]['lessons'][1]['quiz'][0]);
        $this->assertSame(6, $this->course->fresh()->study_hours);

        unset($data['modules'][0]['lessons'][2]);
        $this->actingAs($this->trainer)->putJson("/formador/cursos/{$this->course->ulid}", $data)->assertOk();
        $this->assertSame('', $this->state()['modules'][0]['lessons'][1]['quiz'][1]['review']);
    }

    public function test_captions_are_converted_and_only_open_for_who_can_open_the_lesson(): void
    {
        $file = $this->captions()->assertOk()->json();
        $this->assertStringEndsWith('.vtt', $file['path']);
        $vtt = Storage::disk('local')->get($file['path']);
        $this->assertSame("WEBVTT\n\n00:00:01.000 --> 00:00:03.500\nMede a resistência\n\n00:00:04.000 --> 00:00:06.000\ncom menos de 5 bar\n", $vtt);

        $data = $this->state();
        $data['modules'][0]['lessons'][0]['captions'] = [['lang' => 'pt'] + $file];
        $this->actingAs($this->trainer)->putJson("/formador/cursos/{$this->course->ulid}", $data)->assertOk();
        $this->course->update(['status' => 'published']);

        $this->actingAs($this->user())->get($file['url'])->assertNotFound();
        $res = $this->actingAs($this->enrol())->get($file['url'])->assertOk();
        $this->assertSame('text/vtt; charset=utf-8', $res->headers->get('Content-Type'));

        // Uma cópia do curso usa o mesmo ficheiro: ao tirar as legendas do original, a cópia fica com ele
        $copy = app(CourseBuilder::class)->duplicate($this->course->fresh());
        $data = $this->state();
        $data['modules'][0]['lessons'][0]['captions'] = [];
        $this->actingAs($this->trainer)->putJson("/formador/cursos/{$this->course->ulid}", $data)->assertOk();
        Storage::disk('local')->assertExists($file['path']);
        $data = app(CourseBuilder::class)->toEditor($copy->fresh());
        $this->assertSame('pt', $data['modules'][0]['lessons'][0]['captions'][0]['lang']);
        $data['modules'][0]['lessons'][0]['url'] = '';
        $this->actingAs($this->trainer)->putJson("/formador/cursos/{$copy->ulid}", $data)->assertOk();
        Storage::disk('local')->assertMissing($file['path']);
    }

    public function test_bad_caption_files_and_files_of_other_people_are_refused(): void
    {
        $this->captions('isto não são legendas')->assertStatus(422);
        $this->captions(self::SRT, 'aula.txt')->assertStatus(422);
        $this->actingAs($this->user())->post('/formador/legendas', [], ['Accept' => 'application/json'])->assertForbidden();
        $this->assertNull(Captions::toVtt("WEBVTT\n\nNOTE nada\n"));
        $this->assertStringContainsString("a &lt; 5 bar", Captions::toVtt("WEBVTT\n\nid\n00:01.000 --> 00:02.000 line:0\na < 5 bar"));

        $file = $this->captions()->json();
        $other = $this->user('formador');
        $this->actingAs($other)->postJson('/formador/cursos', array_replace_recursive($this->payload(), ['modules' => [['lessons' => [['captions' => [['lang' => 'pt'] + $file]]]]]]))->assertCreated();
        $this->assertSame(0, LessonCaption::count());
    }

    public function test_cleaning_unused_files_keeps_captions_in_use(): void
    {
        [$used, $unused] = [$this->captions()->json(), $this->captions()->json()];
        $lesson = Lesson::where('title', 'Vídeo')->first();
        $lesson->captions()->create(['lang' => 'pt', 'name' => 'a.srt', 'path' => $used['path']]);
        $this->travel(2)->days();
        $this->assertSame([$unused['path']], OrphanFiles::clean(true)['anexos']);
        Storage::disk('local')->assertExists($used['path']);
    }

    public function test_the_catalogue_shows_study_time_videos_and_prerequisites(): void
    {
        $this->course->update(['status' => 'published']);
        $this->get('/plataforma/cursos')->assertInertia(fn ($p) => $p
            ->where('courses.0.minutes', 360)->where('courses.0.studyHours', 6)->where('courses.0.videoMinutes', 10)->where('courses.0.prerequisites', 'Usar o multímetro'));
        $this->course->update(['study_hours' => null]);
        $this->get('/plataforma/cursos')->assertInertia(fn ($p) => $p->where('courses.0.minutes', 20)->where('courses.0.studyHours', null));
    }

    public function test_the_summary_counts_who_is_affected_and_is_only_for_the_trainer(): void
    {
        $this->course->update(['status' => 'published']);
        $test = $this->course->lessons()->where('kind', 'teste')->first();
        $answers = $test->quiz->questions()->with('options')->get()->mapWithKeys(fn ($q) => [$q->id => $q->options[0]->id])->all();
        $u = $this->enrol();
        $this->enrol();
        $this->actingAs($u)->post("/plataforma/aulas/{$test->ulid}/quiz", ['answers' => $answers])->assertSessionHasNoErrors();
        Certificate::create(['user_id' => $u->id, 'course_id' => $this->course->id, 'certificate_number' => 'TA-TESTE', 'status' => 'valid', 'issued_at' => now()]);

        $this->actingAs($this->trainer)->getJson("/formador/cursos/{$this->course->ulid}/impacto")->assertOk()
            ->assertExactJson(['students' => 2, 'certificates' => 1, 'done' => [$test->id => 1], 'tests' => [$test->id => 1], 'final' => 0]);
        $this->actingAs($this->user('formador'))->getJson("/formador/cursos/{$this->course->ulid}/impacto")->assertForbidden();
    }

    public function test_a_draft_with_learners_cannot_reach_them_incomplete(): void
    {
        $data = $this->state();
        $data['modules'][0]['lessons'][2]['body'] = '';
        $this->actingAs($this->trainer)->putJson("/formador/cursos/{$this->course->ulid}", $data)->assertOk(); // sem inscritos, grava como sempre
        $this->actingAs($this->trainer)->putJson("/formador/cursos/{$this->course->ulid}", array_replace_recursive($data, ['modules' => [['lessons' => [2 => ['body' => 'Texto']]]]]))->assertOk();

        $this->enrol();
        $this->actingAs($this->trainer)->putJson("/formador/cursos/{$this->course->ulid}", $data)->assertStatus(422)->assertJsonValidationErrors('course');
        $this->assertSame('Texto', Lesson::where('title', 'Leitura')->value('body'));
    }

    public function test_the_pdf_guide_opens_for_trainers(): void
    {
        $this->actingAs($this->trainer)->get('/formador/guia-pdf')->assertOk()->assertInertia(fn ($p) => $p->component('Instructor/PdfGuide'));
        $this->actingAs($this->user())->get('/formador/guia-pdf')->assertForbidden();
    }
}

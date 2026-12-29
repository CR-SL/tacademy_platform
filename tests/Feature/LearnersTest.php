<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Course;
use App\Models\CourseMessage;
use App\Models\Enrollment;
use App\Models\Lesson;
use App\Models\LessonAttachment;
use App\Models\LessonProgress;
use App\Models\Module;
use App\Models\Quiz;
use App\Models\QuizAttempt;
use App\Models\Role;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

/** Alunos do formador (lote 11): lista por curso, ficha, "Precisa de ti", e duplicar um curso. */
class LearnersTest extends TestCase
{
    use RefreshDatabase;

    private User $trainer;

    private Course $course;

    private Lesson $video;

    private Quiz $quiz;

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['aluno', 'formador', 'admin'] as $r) {
            Role::firstOrCreate(['name' => $r]);
        }
        $this->trainer = $this->user('formador');
        $cat = Category::create(['slug' => 'mecanica', 'name' => 'Mecânica', 'color_hex' => '#F8B101']);
        $this->course = Course::create(['title' => 'Climatização', 'slug' => 'climatizacao', 'category_id' => $cat->id, 'level' => 'iniciante', 'status' => 'published',
            'instructor_id' => $this->trainer->id, 'price' => 100, 'requires_attendance' => true, 'certificate_enabled' => true, 'certificate_min_progress' => 100, 'certificate_min_score' => 70]);
        $m = Module::create(['course_id' => $this->course->id, 'title' => 'Gases', 'order_index' => 0]);
        $this->video = Lesson::create(['module_id' => $m->id, 'kind' => 'aula', 'title' => 'O circuito', 'content_type' => 'video_link', 'parts' => ['video'], 'evaluation' => 'none', 'content_url' => '/storage/cursos/videos/a.mp4', 'duration_seconds' => 600, 'order_index' => 0]);
        $test = Lesson::create(['module_id' => $m->id, 'kind' => 'teste', 'title' => 'Teste dos gases', 'content_type' => 'quiz', 'parts' => [], 'evaluation' => 'quiz', 'order_index' => 1]);
        $this->quiz = Quiz::create(['lesson_id' => $test->id, 'title' => 'Teste dos gases', 'passing_score' => 70, 'max_attempts' => 3, 'graded' => true]);
        $q = $this->quiz->questions()->create(['question' => 'Que gás é?', 'order_index' => 0]);
        $q->options()->create(['option_text' => 'R134a', 'is_correct' => true]);
        $q->options()->create(['option_text' => 'Hélio', 'is_correct' => false]);
    }

    private function user(string $role, array $attrs = []): User
    {
        return User::factory()->create(['role_id' => Role::where('name', $role)->value('id'), ...$attrs]);
    }

    private function learner(string $name, int $enrolledDays = 1): User
    {
        $u = $this->user('aluno', ['name' => $name]);
        Enrollment::create(['user_id' => $u->id, 'course_id' => $this->course->id, 'enrolled_at' => now()->subDays($enrolledDays)]);

        return $u;
    }

    private function progress(User $u, Lesson $l, string $status, int $seconds = 0, int $days = 0): void
    {
        $p = LessonProgress::create(['user_id' => $u->id, 'lesson_id' => $l->id, 'status' => $status, 'watched_seconds' => $seconds]);
        DB::table('lesson_progress')->where('id', $p->id)->update(['updated_at' => now()->subDays($days)]);
    }

    private function attempt(User $u, int $score): void
    {
        QuizAttempt::create(['user_id' => $u->id, 'quiz_id' => $this->quiz->id, 'score' => $score, 'passed' => $score >= 70, 'attempted_at' => now()]);
    }

    /** Um aluno em cada estado. */
    private function everyone(): array
    {
        $fail = $this->learner('Rui');
        $this->progress($fail, $this->video, 'in_progress', 300);
        foreach ([40, 55, 60] as $s) $this->attempt($fail, $s);
        $stop = $this->learner('Marta', 40);
        $this->progress($stop, $this->video, 'completed', 580, 14);
        $zero = $this->learner('Carla', 16);
        $new = $this->learner('Bruno');
        $wait = $this->learner('Tiago');
        $this->progress($wait, $this->video, 'completed', 600);
        $this->progress($wait, $this->quiz->lesson, 'completed');
        $this->attempt($wait, 90);

        return compact('fail', 'stop', 'zero', 'new', 'wait');
    }

    private function url(string $rest = ''): string
    {
        return "/formador/cursos/{$this->course->ulid}/alunos{$rest}";
    }

    public function test_the_trainer_sees_who_needs_help_in_each_course(): void
    {
        $this->everyone();

        $this->actingAs($this->trainer)->get($this->url())->assertOk()->assertInertia(fn ($p) => $p->component('Instructor/Learners')
            ->has('students', 5)
            // Quem precisa de ajuda primeiro, por nome
            ->where('students.0.name', 'Carla')->where('students.0.state', 'zero')
            ->where('students.1.name', 'Marta')->where('students.1.state', 'stop')->where('students.1.progress', 50)
            ->where('students.2.name', 'Rui')->where('students.2.state', 'fail')->where('students.2.score', 60)->where('students.2.failed.left', 0)
            ->where('students.3.name', 'Bruno')->where('students.3.state', 'going')->where('students.3.score', null)
            ->where('students.4.name', 'Tiago')->where('students.4.state', 'wait')->where('students.4.waiting', true)
            ->missing('students.0.email'));

        $this->get('/formador/cursos')->assertInertia(fn ($p) => $p->where('courses.0.help', 3)->where('courses.0.students', 5)->where('people', 5));
    }

    public function test_only_the_trainer_of_the_course_and_the_staff_see_its_learners(): void
    {
        $u = $this->learner('Rui');
        foreach ([$this->user('formador'), $u] as $other) {
            $this->actingAs($other)->get($this->url())->assertForbidden();
            $this->actingAs($other)->getJson($this->url('/'.$u->ulid))->assertForbidden();
            $this->actingAs($other)->post("/formador/cursos/{$this->course->ulid}/duplicar")->assertForbidden();
        }
        $this->actingAs($this->user('admin'))->getJson($this->url('/'.$u->ulid))->assertOk()->assertJsonPath('canWrite', false);
        // Quem não está inscrito não tem ficha
        $this->actingAs($this->trainer)->getJson($this->url('/'.$this->user('aluno')->ulid))->assertNotFound();
    }

    public function test_the_sheet_shows_each_activity_the_attempts_and_what_is_missing(): void
    {
        ['fail' => $rui] = $this->everyone();

        $this->actingAs($this->trainer)->getJson($this->url('/'.$rui->ulid))->assertOk()
            ->assertJsonPath('video', 50)
            ->assertJsonPath('modules.0.items.0.video', 50)->assertJsonPath('modules.0.items.0.done', false)
            ->assertJsonPath('modules.0.items.1.test.scores', [40, 55, 60])->assertJsonPath('modules.0.items.1.test.passed', false)
            ->assertJsonCount(3, 'certificate.missing')
            ->assertJsonPath('canWrite', true)->assertJsonPath('thread', null);

        // O formador escreve primeiro, a partir da ficha
        $this->post('/plataforma/mensagens', ['course_id' => $this->course->id, 'student_id' => $rui->id, 'body' => 'Precisas de ajuda?'])->assertRedirect();
        $this->assertSame(1, CourseMessage::where('student_id', $rui->id)->where('sender_id', $this->trainer->id)->count());
        $this->getJson($this->url('/'.$rui->ulid))->assertJsonPath('thread', $this->course->id.'-'.$rui->id);
    }

    public function test_the_home_starts_with_what_needs_the_trainer(): void
    {
        ['fail' => $rui] = $this->everyone();

        $this->actingAs($this->trainer)->get('/dashboard')->assertInertia(fn ($p) => $p->has('pending', 3)
            ->where('pending.0.kind', 'Não passou')->where('pending.0.title', 'Rui')->where('pending.0.url', $this->url("?aluno={$rui->ulid}&teste={$this->quiz->id}"))
            ->where('pending.1.kind', 'Aula presencial')->where('pending.1.url', $this->url('?mostrar=presenca'))
            ->where('pending.2.kind', 'Parados')->where('pending.2.url', $this->url('?mostrar=ajuda'))
            ->where('teaching.0.progress', 30));
    }

    public function test_duplicating_a_course_copies_the_content_but_not_the_learners(): void
    {
        $this->learner('Rui');
        LessonAttachment::create(['lesson_id' => $this->video->id, 'name' => 'Esquema', 'path' => 'cursos/anexos/u1/esquema.pdf', 'size' => 10, 'order_index' => 0]);

        $this->actingAs($this->trainer)->post("/formador/cursos/{$this->course->ulid}/duplicar")->assertRedirect('/formador/cursos');

        $copy = Course::where('title', 'Cópia de Climatização')->firstOrFail();
        $this->assertSame('draft', $copy->status);
        $this->assertSame($this->trainer->id, $copy->instructor_id);
        $this->assertTrue($copy->requires_attendance);
        $this->assertSame(0, $copy->enrollments()->count());
        $lessons = $copy->modules()->with('lessons.attachments', 'lessons.quiz.questions.options')->first()->lessons;
        $this->assertSame(['O circuito', 'Teste dos gases'], $lessons->pluck('title')->all());
        $this->assertSame('cursos/anexos/u1/esquema.pdf', $lessons[0]->attachments->first()->path);
        $this->assertSame('/storage/cursos/videos/a.mp4', $lessons[0]->content_url);
        $this->assertTrue((bool) $lessons[1]->quiz->questions->first()->options->firstWhere('option_text', 'R134a')->is_correct);
        // O original fica como estava
        $this->assertSame(1, $this->video->attachments()->count());
        $this->assertSame(1, $this->quiz->questions()->count());
        $this->assertSame('published', $this->course->fresh()->status);
    }
}

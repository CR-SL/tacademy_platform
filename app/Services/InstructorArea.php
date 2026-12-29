<?php

namespace App\Services;

use App\Models\Course;
use App\Models\CourseMessage;
use App\Models\Quiz;
use App\Models\QuizAttempt;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Área do formador (opção D da navegação, 2026-11-09): o Início e as Avaliações de quem dá cursos.
 * Só os cursos de que a pessoa é formadora. Só dados reais.
 */
class InstructorArea
{
    public function __construct(private LearningService $learning, private Tasks $tasks, private CourseLearners $learners) {}

    /** Os alunos dos cursos do formador, por curso: pedidos pelo Início (tarefas e caixas), calculam-se uma vez por pedido. */
    public function learners(User $user): Collection
    {
        return $this->rows[$user->id] ??= $this->learners->forCourses(Course::where('instructor_id', $user->id)->get());
    }

    /** @var array<int, Collection> */
    private array $rows = [];

    /** Os cursos do formador, com o que cada um tem pendente (presenças, mensagens por ler, rascunho) e o progresso médio. */
    public function courses(User $user): array
    {
        $courses = Course::with('category')
            ->where('instructor_id', $user->id)->latest('updated_at')->get();
        $unread = CourseMessage::whereIn('course_id', $courses->pluck('id'))
            ->where('sender_id', '!=', $user->id)->whereNull('read_at')
            ->selectRaw('course_id, count(*) as n')->groupBy('course_id')->pluck('n', 'course_id');
        $waiting = collect($this->tasks->attendanceWaiting($user))->mapWithKeys(fn ($r) => [$r['course']->id => $r['count']]);

        $learners = $this->learners($user);

        return $courses->map(fn (Course $c) => [
            'ulid' => $c->ulid,
            'slug' => $c->slug,
            'title' => $c->title ?: __('Curso sem título'),
            'area' => $c->category?->name,
            'status' => $c->status,
            'image' => $c->thumbnail_url ?: (config('tacademy.course_images')[$c->slug] ?? null),
            'students' => $learners->get($c->id)?->count() ?? 0,
            'progress' => (int) round($learners->get($c->id)?->avg('progress') ?? 0),
            'updated' => $c->updated_at?->diffForHumans(),
            'attendance' => (int) ($waiting[$c->id] ?? 0),
            'unread' => (int) ($unread[$c->id] ?? 0),
        ])->values()->all();
    }

    /**
     * Resultados dos quizzes dos alunos dos cursos do formador: uma linha por aluno e quiz
     * (a melhor nota e as tentativas). Precisa de atenção = ainda não passou.
     */
    public function assessments(User $user): Collection
    {
        $quizzes = Quiz::with(['lesson.module.course', 'course'])->where('graded', true)
            ->where(fn ($w) => $w->whereHas('lesson.module.course', fn ($q) => $q->where('instructor_id', $user->id))
                ->orWhereHas('course', fn ($q) => $q->where('instructor_id', $user->id)))
            ->get()->keyBy('id');
        if ($quizzes->isEmpty()) {
            return collect();
        }
        $attempts = QuizAttempt::whereIn('quiz_id', $quizzes->keys())->orderBy('attempted_at')->get();
        $people = User::whereIn('id', $attempts->pluck('user_id')->unique())->get(['id', 'ulid', 'name'])->keyBy('id');

        return $attempts->groupBy(fn ($a) => $a->user_id.'-'.$a->quiz_id)->map(function ($list) use ($quizzes, $people) {
            $first = $list->first();
            $quiz = $quizzes[$first->quiz_id];
            $course = $quiz->lesson?->module?->course ?? $quiz->course; // a avaliação final não tem aula
            $last = $list->last();
            $passed = $list->contains('passed', true);
            $max = $this->learning->maxAttempts($quiz);

            return [
                'key' => $first->user_id.'-'.$first->quiz_id,
                'student' => $people->get($first->user_id)?->name ?? __('Aluno'),
                'studentUlid' => $people->get($first->user_id)?->ulid, // null: a conta já não existe
                'quizId' => $first->quiz_id,
                'studentId' => $first->user_id,
                'quiz' => $quiz->title,
                'course' => $course?->title,
                'courseUlid' => $course?->ulid,
                'best' => (int) $list->max('score'),
                'last' => (int) $last->score,
                'minimum' => (int) $quiz->passing_score,
                'attempts' => $list->count(),
                'max' => $max,
                'passed' => $passed,
                'out' => ! $passed && $list->count() >= $max, // sem tentativas
                'when' => $last->attempted_at?->diffForHumans(),
                'at' => $last->attempted_at?->getTimestamp(),
            ];
        })->sortByDesc('at')->values();
    }

    /**
     * "Precisa de ti" do Início: quem não passou num teste, quem só espera a presença e quem está parado.
     * Até GROUP alunos no mesmo curso, um cartão por aluno; a partir daí, um só com a lista.
     */
    public function tasks(User $user): array
    {
        $courses = Course::where('instructor_id', $user->id)->get(['id', 'ulid', 'title'])->keyBy('id');
        $failed = $waiting = $stalled = [];
        foreach ($this->learners($user) as $courseId => $rows) {
            $course = $courses[$courseId];
            $title = $course->title ?: __('Curso sem título');
            $list = "/formador/cursos/{$course->ulid}/alunos";
            $see = fn (Collection $people, string $filter) => $people->count() === 1
                ? ['cta' => __('Ver o aluno'), 'url' => $list.'?aluno='.$people->first()['ulid'].($people->first()['failed'] ? '&teste='.$people->first()['failed']['quiz'] : '')]
                : ['cta' => __('Ver os alunos'), 'url' => $list.'?mostrar='.$filter];

            $fail = $rows->where('state', 'fail')->values();
            if ($fail->count() > self::GROUP) {
                $failed[] = ['kind' => 'Não passou', 'title' => __(':count alunos não passaram', ['count' => $fail->count()]), 'course' => $title,
                    'text' => __('Têm testes em que ainda não chegaram à nota mínima.'), ...$see($fail, 'ajuda')];
            } else {
                foreach ($fail as $r) {
                    $failed[] = ['kind' => 'Não passou', 'title' => $r['name'], 'course' => $title,
                        'text' => $r['failed']['title'].' · '.($r['failed']['left'] ? __('melhor nota :n%', ['n' => $r['failed']['best']]) : __('melhor nota :n%, sem tentativas', ['n' => $r['failed']['best']])),
                        ...$see(collect([$r]), 'ajuda')];
                }
            }
            $stop = $rows->whereIn('state', ['stop', 'zero'])->values();
            if ($stop->isNotEmpty()) {
                $stalled[] = ['kind' => 'Parados', 'title' => $stop->count() === 1 ? $stop->first()['name'] : __(':count alunos parados', ['count' => $stop->count()]), 'course' => $title,
                    'text' => __('Sem atividade há mais de :days dias', ['days' => TeamService::STALLED_DAYS]), ...$see($stop, 'ajuda')];
            }
        }
        foreach ($this->tasks->attendanceWaiting($user) as $w) {
            $waiting[] = $this->tasks->attendanceTask($w);
        }

        return [...$failed, ...$waiting, ...$stalled];
    }

    private const GROUP = 3;

    /** Resumo por curso: quantos alunos fizeram quizzes, a média das melhores notas e quantos ainda não passaram. */
    public function byCourse(Collection $rows): array
    {
        return $rows->groupBy('courseUlid')->map(fn ($list) => [
            'ulid' => $list->first()['courseUlid'],
            'title' => $list->first()['course'],
            'students' => $list->pluck('studentId')->unique()->count(),
            'average' => (int) round($list->avg('best')),
            'notPassed' => $list->where('passed', false)->count(),
        ])->sortByDesc('notPassed')->values()->all();
    }

    /** Número da navegação: resultados que precisam de atenção. */
    public function attentionCount(User $user): int
    {
        return $this->assessments($user)->where('passed', false)->count();
    }
}

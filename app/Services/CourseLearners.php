<?php

namespace App\Services;

use App\Models\Certificate;
use App\Models\Course;
use App\Models\CourseMessage;
use App\Models\Enrollment;
use App\Models\Lesson;
use App\Models\LessonProgress;
use App\Models\Quiz;
use App\Models\QuizAttempt;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;

/**
 * Os alunos de cada curso, para o formador (lote 11, 2026-12-29): a lista de um curso, a ficha de um aluno, e quem
 * precisa de ajuda (Início e "Os meus cursos"). O formador vê o progresso, a % de vídeo, as notas e a última atividade,
 * só nos cursos dele (decisão D11). O tempo por aula não se guarda.
 */
class CourseLearners
{
    /** Estados em que o aluno precisa de ajuda. */
    public const HELP = ['fail', 'stop', 'zero'];

    public function __construct(private LearningService $learning) {}

    /**
     * Os alunos de vários cursos: [course_id => linhas]. Sempre as mesmas consultas, seja qual for o número de alunos.
     * Estados: fail (não passou num teste), stop (parado), zero (não começou), wait (só falta a presença na aula
     * presencial), done, expired (acesso terminado) e going (em curso).
     *
     * @param  Collection<int, Course>  $courses
     */
    public function forCourses(Collection $courses, ?int $onlyUser = null): Collection
    {
        if ($courses->isEmpty()) {
            return collect();
        }
        $courses = $courses->toBase()->keyBy('id');
        $enrollments = Enrollment::with(['user:id,ulid,name', 'company:id,name'])->whereIn('course_id', $courses->keys())
            ->when($onlyUser, fn ($q) => $q->where('user_id', $onlyUser))
            ->whereHas('user')->get();
        $userIds = $enrollments->pluck('user_id')->unique();
        $lessons = Lesson::join('modules', 'modules.id', '=', 'lessons.module_id')->whereNull('modules.deleted_at')
            ->whereIn('modules.course_id', $courses->keys())->orderBy('modules.order_index')->orderBy('lessons.order_index')
            ->toBase()->get(['lessons.id', 'modules.course_id'])->groupBy('course_id');
        $lessonIds = $lessons->flatten(1)->pluck('id');
        $quizzes = $this->gradedQuizzes($courses, $lessonIds);
        $progress = LessonProgress::whereIn('lesson_id', $lessonIds)->whereIn('user_id', $userIds)->toBase()
            ->get(['user_id', 'lesson_id', 'status', 'updated_at'])->groupBy('user_id');
        $attempts = QuizAttempt::whereIn('quiz_id', $quizzes->pluck('id'))->whereIn('user_id', $userIds)->toBase()
            ->get(['user_id', 'quiz_id', 'score', 'passed', 'attempted_at'])->groupBy('user_id');
        $certified = Certificate::whereIn('course_id', $courses->keys())->whereIn('user_id', $userIds)->where('status', 'valid')->toBase()
            ->get(['user_id', 'course_id'])->map(fn ($c) => $c->user_id.'-'.$c->course_id)->flip();

        return $enrollments->groupBy('course_id')->map(function (Collection $list, int $courseId) use ($courses, $lessons, $quizzes, $progress, $attempts, $certified) {
            $course = $courses[$courseId];
            $ids = $lessons->get($courseId, collect())->pluck('id');
            $order = $ids->flip();
            // Pela ordem do programa, com a avaliação final no fim
            $tests = $quizzes->filter(fn ($q) => $q->lesson_id ? $order->has($q->lesson_id) : $q->course_id === $courseId)
                ->sortBy(fn ($q) => $q->lesson_id ? $order[$q->lesson_id] : PHP_INT_MAX)->values();

            return $list->map(fn (Enrollment $e) => $this->row(
                $e->setRelation('course', $course), $ids, $tests,
                $progress->get($e->user_id, collect())->whereIn('lesson_id', $ids),
                $attempts->get($e->user_id, collect())->whereIn('quiz_id', $tests->pluck('id')),
                $certified->has($e->user_id.'-'.$courseId),
            ))->sortBy([fn ($a, $b) => $b['help'] <=> $a['help'], fn ($a, $b) => strnatcasecmp($a['name'], $b['name'])])->values();
        });
    }

    /** A linha de um aluno num curso (null se não estiver inscrito). */
    public function one(Course $course, User $student): ?array
    {
        return $this->forCourses(collect([$course]), $student->id)->get($course->id)?->first();
    }

    /** Testes com nota dos cursos: os das aulas e a avaliação final com perguntas. */
    private function gradedQuizzes(Collection $courses, Collection $lessonIds): Collection
    {
        $finals = $courses->filter(fn (Course $c) => $c->finalMode() === 'questions')->keys();

        return Quiz::where('graded', true)->where(fn ($w) => $w->whereIn('lesson_id', $lessonIds)
            ->orWhere(fn ($f) => $f->whereNull('lesson_id')->whereIn('course_id', $finals)))->get();
    }

    private function row(Enrollment $e, Collection $lessonIds, Collection $tests, Collection $progress, Collection $attempts, bool $certificate): array
    {
        $course = $e->course;
        $done = $progress->where('status', 'completed')->count();
        $finished = $certificate || ($lessonIds->isNotEmpty() && $done >= $lessonIds->count());
        $last = collect([$progress->max('updated_at'), $attempts->max('attempted_at')])->filter()->max();
        $last = $last ? Carbon::parse($last) : null;
        $byQuiz = $attempts->groupBy('quiz_id');
        $failed = $certificate ? null : $tests->first(fn ($q) => $byQuiz->has($q->id) && ! $byQuiz[$q->id]->contains(fn ($a) => (bool) $a->passed));
        $since = $e->assigned_at ?? $e->enrolled_at;
        $limit = now()->subDays(TeamService::STALLED_DAYS); // a mesma regra da equipa

        $state = match (true) {
            ! $finished && $e->isExpired() => 'expired',
            (bool) $failed => 'fail',
            // Fez tudo e só falta a presença (a regra de Tasks::attendanceWaiting)
            $finished && ! $certificate && $course->requires_attendance && ! $e->attended_at => 'wait',
            $finished => 'done',
            $last?->lt($limit) ?? false => 'stop',
            ! $last && $lessonIds->isNotEmpty() && ($since?->lt($limit) ?? false) => 'zero',
            default => 'going',
        };
        $best = $byQuiz->map(fn ($list) => (int) $list->max('score'));
        $final = $tests->first(fn ($q) => $q->lesson_id === null)?->id;

        return [
            'id' => $e->user->id,
            'ulid' => $e->user->ulid,
            'name' => $e->user->name,
            'company' => $e->company?->name,
            'state' => $state,
            'help' => in_array($state, self::HELP, true),
            'progress' => $lessonIds->count() ? (int) floor($done / $lessonIds->count() * 100) : 0,
            // Só os testes já feitos, como na página da equipa
            'score' => TeamService::doneScore($course, $best->except([$final])->values(), $final ? $best->get($final) : null),
            'last' => $last?->diffForHumans(),
            'days' => (int) ($last ?? $since)?->diffInDays(now(), true),
            'waiting' => $finished && ! $certificate && $course->requires_attendance && ! $e->attended_at,
            'attended' => $e->attended_at?->format('d/m/Y'),
            'certificate' => $certificate,
            'failed' => $failed ? $this->failure($failed, $byQuiz[$failed->id]) : null,
        ];
    }

    private function failure(Quiz $quiz, Collection $attempts): array
    {
        return [
            'quiz' => $quiz->id,
            'title' => $quiz->lesson_id ? $quiz->title : __('Avaliação final'),
            'best' => (int) $attempts->max('score'),
            'left' => max(0, $this->learning->maxAttempts($quiz) - $attempts->count()),
        ];
    }

    /** Ficha do aluno: a linha da lista, cada atividade, o que falta para o certificado e se se pode escrever-lhe. */
    public function sheet(Course $course, User $student, User $viewer): ?array
    {
        $row = $this->one($course, $student);
        if (! $row) {
            return null;
        }
        $lessons = $this->learning->lessons($course);
        $progress = LessonProgress::where('user_id', $student->id)->whereIn('lesson_id', $lessons->pluck('id'))
            ->get(['lesson_id', 'status', 'watched_seconds', 'video_duration_seconds'])->keyBy('lesson_id');
        $quizzes = $this->gradedQuizzes(collect([$course->id => $course]), $lessons->pluck('id'));
        $attempts = QuizAttempt::where('user_id', $student->id)->whereIn('quiz_id', $quizzes->modelKeys())->orderBy('attempted_at')->orderBy('id')->get()->groupBy('quiz_id');
        $byLesson = $quizzes->whereNotNull('lesson_id')->keyBy('lesson_id');
        $final = $quizzes->firstWhere('lesson_id', null);
        $test = function (?Quiz $q) use ($attempts) {
            $mine = $q ? $attempts->get($q->id, collect()) : collect();

            return $q ? [
                'id' => $q->id,
                'scores' => $mine->pluck('score')->map(fn ($s) => (int) $s)->values(),
                'best' => $mine->isEmpty() ? null : (int) $mine->max('score'),
                'passed' => $mine->contains('passed', true),
                'minimum' => (int) ($q->passing_score ?: 70),
            ] : null;
        };

        $videos = collect();
        $modules = $course->modules->map(fn ($m) => [
            'title' => $m->title,
            'items' => $m->lessons->map(function (Lesson $l) use ($progress, $byLesson, $test, $videos) {
                $p = $progress->get($l->id);
                $video = $this->learning->isVideo($l) && $this->learning->hasKnownDuration($l)
                    ? min(100, (int) floor(($p?->watched_seconds ?? 0) / max(1, $this->learning->videoDuration($l, $p)) * 100)) : null;
                if ($video !== null) $videos->push($video);

                return [
                    'id' => $l->id,
                    'title' => $l->title ?: __('Atividade sem título'),
                    'done' => $p?->status === 'completed',
                    'opened' => (bool) $p,
                    'video' => $video,
                    'test' => $l->evaluationKind() === 'quiz' ? $test($byLesson->get($l->id)) : null,
                    'avatar' => $l->usesAvatar(), // a nota fica na plataforma dos avatares
                ];
            })->values(),
        ])->values();

        $writes = $course->instructor_id === $viewer->id && $student->id !== $viewer->id;
        $thread = $writes && CourseMessage::where('course_id', $course->id)->where('student_id', $student->id)->exists();

        return [
            'student' => $row,
            'course' => ['id' => $course->id, 'ulid' => $course->ulid, 'title' => $course->title, 'attendance' => (bool) $course->requires_attendance],
            'video' => $videos->isEmpty() ? null : (int) round($videos->avg()),
            'modules' => $modules,
            'final' => $test($final),
            'certificate' => $course->certificate_enabled ? ['issued' => $row['certificate'], 'missing' => $this->missing($course, $student, $lessons)] : null,
            'avatarScore' => $course->finalMode() === 'avatar' || $lessons->contains(fn (Lesson $l) => $l->usesAvatar()),
            'canWrite' => $writes,
            'thread' => $thread ? $course->id.'-'.$student->id : null,
        ];
    }

    /** O que falta ao aluno para o certificado. */
    private function missing(Course $course, User $student, Collection $lessons): array
    {
        $s = $this->learning->certificateStatus($student, $course, $lessons, $this->learning->completedIds($student, $lessons));
        if ($s['certificate']) {
            return [];
        }

        return array_values(array_filter([
            $s['progress_ok'] ? null : __(':min% das atividades (tem :now%)', ['min' => $s['min_progress'], 'now' => $s['progress']]),
            $s['score_ok'] ? null : ($s['score_stuck']
                ? __('média de :min% nos testes (tem :now% e já não tem tentativas para lá chegar)', ['min' => $s['min_score'], 'now' => $s['score']])
                : __('média de :min% nos testes (tem :now%; os que faltam contam como 0)', ['min' => $s['min_score'], 'now' => $s['score']])),
            $s['attendance_ok'] ? null : __('presença na aula presencial'),
        ]));
    }
}

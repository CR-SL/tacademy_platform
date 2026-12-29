<?php

namespace App\Services;

use App\Models\Company;
use App\Models\Course;
use App\Models\CourseMessage;
use App\Models\Enrollment;
use App\Models\LessonProgress;
use App\Models\User;
use Illuminate\Support\Carbon;

/**
 * Notificações dentro da plataforma (opção B, decidida a 2026-11-08):
 * o que pede ação vai para a caixa "Pendentes" do Início (lista de tarefas de cada perfil)
 * e os números aparecem nos itens da navegação. O sino fica só para o gestor de cursos.
 * Só dados reais: nada aqui é inventado.
 */
class Tasks
{

    public function __construct(private TeamService $teams, private LearningService $learning) {}

    /**
     * Tarefas que se juntam aos prazos e testes do aluno.
     *
     * @param  array  $courses  StudentArea::courses()
     * @param  array  $messages  StudentArea::messages()
     * @param  array  $already  tarefas que já existem (para não repetir o mesmo curso)
     */
    public function forUser(User $user, array $courses, array $messages, array $already = []): array
    {
        $tasks = [];
        $taken = collect($already)->pluck('url');

        // Mensagens por ler (aluno ← formador, formador ← aluno)
        foreach ($messages['threads'] as $t) {
            if ($t['unread'] < 1) {
                continue;
            }
            $tasks[] = [
                'kind' => 'Mensagem',
                'title' => $t['name'],
                'course' => $t['context'],
                'text' => trans_choice('{1} 1 mensagem por ler, :when.|[2,*] :count mensagens por ler, :when.', $t['unread'], ['when' => $t['when']]),
                'cta' => __('Ler a mensagem'),
                'url' => '/dashboard?conversa='.$t['key'],
            ];
        }

        // Cursos atribuídos pela empresa que ainda não começou (se já houver um prazo, a tarefa do prazo chega)
        foreach ($courses as $c) {
            if ($c['state'] !== 'novo' || empty($c['assigned']) || $c['expired'] || $taken->contains($c['url'])) {
                continue;
            }
            $tasks[] = [
                'kind' => 'Curso atribuído',
                'title' => $c['title'],
                'course' => __('pela tua empresa'),
                'text' => __('Atribuído a :date. Ainda não começaste.', ['date' => $c['assigned']]),
                'cta' => __('Começar o curso'),
                'url' => $c['url'],
            ];
        }

        // Team leader: quem da equipa precisa de atenção
        if ($user->hasRole('team_leader') && $user->company) {
            $people = $this->attention($user->company);
            if ($people) {
                $names = collect($people)->take(3)->implode(', ').(count($people) > 3 ? ' '.__('e mais :n', ['n' => count($people) - 3]) : '');
                $tasks[] = [
                    'kind' => 'Equipa',
                    'title' => trans_choice('{1} 1 pessoa precisa de atenção|[2,*] :count pessoas precisam de atenção', count($people)),
                    'course' => $user->company->name,
                    'text' => __(':names: fora do prazo, parado ou por começar há mais de :days dias, ou ainda sem entrar.', ['names' => $names, 'days' => TeamService::STALLED_DAYS]),
                    'cta' => __('Ver a equipa'),
                    'url' => '/equipa',
                ];
            }
        }

        // Formador: quem não passou, quem espera a presença e quem está parado ("Precisa de ti", lote 11).
        // Quem gere todos os cursos vê só as presenças dos seus.
        if ($user->canDo('cursos.criar') && ! $user->canDo('cursos.todos')) {
            $tasks = [...$tasks, ...app(InstructorArea::class)->tasks($user)];
        } elseif ($user->canDo('cursos.todos')) {
            foreach ($this->attendanceWaiting($user) as $row) {
                $tasks[] = $this->attendanceTask($row);
            }
        }

        return $tasks;
    }

    /** Tarefa "Aula presencial": alunos que já fizeram tudo e só esperam a presença ($row vem de attendanceWaiting). */
    public function attendanceTask(array $row): array
    {
        return [
            'kind' => 'Aula presencial',
            'title' => trans_choice('{1} 1 aluno à espera|[2,*] :count alunos à espera', $row['count']),
            'course' => $row['course']->title,
            'text' => trans_choice('{1} Já fez tudo; só falta confirmares a presença na aula presencial|[2,*] Já fizeram tudo; só falta confirmares a presença na aula presencial', $row['count']),
            'cta' => __('Ver os alunos'),
            'url' => "/formador/cursos/{$row['course']->ulid}/alunos?mostrar=presenca",
        ];
    }

    /** Números da navegação. Só conta o que pede ação. */
    public function navCounts(User $user): array
    {
        $counts = [];

        $counts['home'] = CourseMessage::where('sender_id', '!=', $user->id)->whereNull('read_at')
            ->where(fn ($q) => $q->where('student_id', $user->id)
                ->orWhereIn('course_id', Course::where('instructor_id', $user->id)->select('id')))
            ->count();

        // Por começar = nenhuma aula concluída (a mesma regra de "Os meus cursos")
        $counts['mine'] = Enrollment::where('user_id', $user->id)->whereNotNull('assigned_at')
            ->whereDoesntHave('course.lessons', fn ($q) => $q->whereIn('lessons.id', LessonProgress::where('user_id', $user->id)->where('status', 'completed')->select('lesson_id')))
            ->count();

        if ($user->hasRole('team_leader') && $user->company) {
            $counts['team'] = count($this->attention($user->company));
        }
        if ($user->canDo('cursos.criar') || $user->canDo('cursos.todos')) {
            $counts['builder'] = collect($this->attendanceWaiting($user))->sum('count');
        }
        // Formador: resultados dos seus alunos que ainda não passaram (Avaliações do formador)
        if ($user->worksOnly() && $user->canDo('cursos.criar') && ! $user->canDo('cursos.todos')) {
            $counts['ftests'] = app(InstructorArea::class)->attentionCount($user);
        }

        // Equipa t.academy: opiniões e respostas dos formadores por aprovar
        if ($user->canDo('opinioes')) {
            $counts['opinions'] = app(Opinions::class)->pendingCount();
        }

        return array_filter($counts);
    }

    /** Nomes de quem precisa de atenção: a mesma regra da página da equipa (sem entrar, fora do prazo, parado ou por começar). */
    private function attention(Company $company): array
    {
        $report = $this->teams->report($company);

        return collect($report['members'])
            ->filter(fn ($m) => TeamService::attentionReason($m) !== null)
            ->pluck('name')->values()->all();
    }

    /** Cursos do formador que pedem presença, com quantos alunos já fizeram tudo e só falta a presença. */
    public function attendanceWaiting(User $user): array
    {
        // Pedido 3 vezes no Início do formador (números, Pendentes, caixa): conta-se uma vez por pedido
        return $this->waiting[$user->id] ??= $this->countWaiting($user);
    }

    /** Já calculado neste pedido, por pessoa (a classe é única por pedido: AppServiceProvider). */
    private array $waiting = [];

    private function countWaiting(User $user): array
    {
        $courses = Course::where('instructor_id', $user->id)->where('requires_attendance', true)->get();
        $out = [];
        foreach ($courses as $course) {
            $lessons = $this->learning->lessons($course);
            if ($lessons->isEmpty()) {
                continue;
            }
            // Uma consulta por curso: alunos (contas ativas) sem presença que já concluíram todas as aulas
            $waiting = Enrollment::where('course_id', $course->id)->whereNull('attended_at')
                ->whereHas('user')
                ->whereIn('user_id', LessonProgress::whereIn('lesson_id', $lessons->pluck('id'))->where('status', 'completed')
                    ->groupBy('user_id')->havingRaw('COUNT(DISTINCT lesson_id) >= ?', [$lessons->count()])->select('user_id'))
                ->count();
            if ($waiting) {
                $out[] = ['course' => $course, 'count' => $waiting];
            }
        }

        return $out;
    }
}

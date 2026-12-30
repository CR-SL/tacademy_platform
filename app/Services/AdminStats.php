<?php

namespace App\Services;

use App\Models\ActivityLog;
use App\Models\ContactRequest;
use App\Models\Course;
use App\Models\CourseView;
use App\Models\Enrollment;
use App\Models\LessonProgress;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Números da Administração, todos da base de dados:
 * - vendas: compras a título pessoal pagas ou autorizadas (o pagamento ainda é simulado) e compras de empresas;
 * - cliques: aberturas dos cursos no catálogo (course_views);
 * - conclusão: inscrições concluídas, a meio (com alguma aula começada) e por começar.
 */
class AdminStats
{
    public const DAYS = 30;

    private const PAID_PERSONAL = ['pago', 'concluido'];

    private const PAID_COMPANY = ['pago', 'equipa_criada', 'concluido'];

    private function since(): Carbon
    {
        return now()->subDays(self::DAYS)->startOfDay();
    }

    private function personalSales(?int $courseId = null, ?Carbon $since = null)
    {
        return ContactRequest::query()
            ->where('contact_requests.kind', 'compra')->where('contact_requests.type', 'particular')
            ->whereIn('contact_requests.status', self::PAID_PERSONAL)
            ->whereNotNull('contact_requests.course_id')
            ->where('contact_requests.is_test', false)
            ->when($courseId, fn ($q) => $q->where('contact_requests.course_id', $courseId))
            ->when($since, fn ($q) => $q->where('contact_requests.created_at', '>=', $since));
    }

    /** Contas já feitas neste pedido (a página Geral pedia as mesmas 2 ou 3 vezes; a classe é única por pedido). */
    private array $memo = [];

    /** Vendas e receita por curso, nos últimos 30 dias (com o ulid, para o link do curso sem outra consulta). */
    public function salesByCourse(): Collection
    {
        return $this->memo['sales'] ??= $this->personalSales(null, $this->since())
            ->join('courses', 'courses.id', '=', 'contact_requests.course_id')
            ->groupBy('contact_requests.course_id', 'courses.title', 'courses.ulid')
            // Receita = soma do preço pago em cada compra (sem preço guardado, o preço atual do curso)
            ->selectRaw('contact_requests.course_id, courses.title, courses.ulid, count(*) as n, SUM(COALESCE(contact_requests.amount, courses.price)) as total')
            ->get()
            ->map(fn ($r) => ['id' => $r->course_id, 'ulid' => $r->ulid, 'title' => $r->title, 'sales' => (int) $r->n, 'revenue' => round((float) $r->total, 2)])
            ->sortByDesc('revenue')->values();
    }

    /** Compras por mês (6 meses). */
    public function salesByMonth(?int $courseId = null): array
    {
        $start = now()->startOfMonth()->subMonths(5);
        $rows = $this->personalSales($courseId, $start)->get(['created_at']);

        return collect(range(0, 5))->map(function ($i) use ($start, $rows) {
            $m = $start->copy()->addMonths($i);

            return [
                'label' => $m->translatedFormat('M'),
                'value' => $rows->filter(fn ($r) => $r->created_at->isSameMonth($m))->count(),
            ];
        })->all();
    }

    /** Cliques por curso nos últimos 30 dias: [course_id => n]. */
    public function viewsByCourse(): Collection
    {
        return $this->memo['views'] ??= CourseView::where('created_at', '>=', $this->since())
            ->groupBy('course_id')->selectRaw('course_id, count(*) as n')->pluck('n', 'course_id');
    }

    /** Cliques por dia num curso (30 dias). */
    public function viewsByDay(int $courseId): array
    {
        $rows = CourseView::where('course_id', $courseId)->where('created_at', '>=', $this->since())->get(['created_at']);

        return collect(range(self::DAYS - 1, 0))->map(function ($ago) use ($rows) {
            $d = now()->subDays($ago);

            return ['label' => $d->format('j'), 'date' => $d->translatedFormat('j M'), 'value' => $rows->filter(fn ($r) => $r->created_at->isSameDay($d))->count()];
        })->all();
    }

    /** Conclusão por curso: inscritos, concluíram, começaram (com pelo menos uma aula tocada). */
    public function completion(?int $courseId = null): Collection
    {
        if ($courseId === null) {
            return $this->memo['completion'] ??= $this->computeCompletion(null);
        }

        return $this->computeCompletion($courseId);
    }

    private function computeCompletion(?int $courseId): Collection
    {
        $courses = Course::where('status', 'published')
            ->when($courseId, fn ($q) => $q->whereKey($courseId))
            ->withCount(['enrollments', 'enrollments as done_count' => fn ($q) => $q->where('status', 'completed')])
            ->orderBy('title')->get();

        // Inscritos que já tocaram em alguma aula do curso, de todos os cursos numa só consulta
        // (antes era uma por curso); as aulas e módulos apagados não contam, como em Course::lessons
        $startedByCourse = DB::table('enrollments')
            ->whereIn('enrollments.course_id', $courses->modelKeys())
            ->whereExists(fn ($q) => $q->from('lesson_progress')
                ->join('lessons', 'lessons.id', '=', 'lesson_progress.lesson_id')
                ->join('modules', 'modules.id', '=', 'lessons.module_id')
                ->whereColumn('lesson_progress.user_id', 'enrollments.user_id')
                ->whereColumn('modules.course_id', 'enrollments.course_id')
                ->whereNull('lessons.deleted_at')->whereNull('modules.deleted_at'))
            ->groupBy('enrollments.course_id')
            ->selectRaw('enrollments.course_id as course_id, count(*) as n')
            ->pluck('n', 'course_id');

        return $courses->map(function (Course $c) use ($startedByCourse) {
            $started = (int) ($startedByCourse[$c->id] ?? 0);

            return [
                'id' => $c->id,
                'ulid' => $c->ulid,
                'title' => $c->title,
                'enrolled' => $c->enrollments_count,
                'done' => $c->done_count,
                'started' => max($started, $c->done_count),
            ];
        });
    }

    /** Números do topo da Visão geral (30 dias). */
    public function overview(): array
    {
        $sales = $this->salesByCourse();
        $completion = $this->completion();
        $enrolled = $completion->sum('enrolled');

        return [
            'revenue' => round($sales->sum('revenue'), 2),
            'sales' => $sales->sum('sales'),
            'companySales' => ContactRequest::where('kind', 'compra')->where('type', 'empresa')->whereIn('status', self::PAID_COMPANY)
                ->where('created_at', '>=', $this->since())->count(),
            'views' => CourseView::where('created_at', '>=', $this->since())->count(),
            'done' => $completion->sum('done'),
            'enrolled' => $enrolled,
            'newUsers' => User::where('created_at', '>=', $this->since())->count(),
        ];
    }

    /**
     * "Esta semana" (últimos 7 dias): alunos e, só para o admin, as mudanças sensíveis do Registo de atividade.
     * O dinheiro entra com o pagamento pela plataforma (lote 14).
     */
    public function week(bool $security = false): array
    {
        $since = now()->subDays(7);
        $students = fn ($q) => $q->whereIn('name', ['aluno', 'team_leader']);

        // Aulas feitas no curso da inscrição (as apagadas não contam, como em Course::lessons)
        $progress = fn ($q) => $q->from('lesson_progress')
            ->join('lessons', 'lessons.id', '=', 'lesson_progress.lesson_id')
            ->join('modules', 'modules.id', '=', 'lessons.module_id')
            ->whereColumn('lesson_progress.user_id', 'enrollments.user_id')
            ->whereColumn('modules.course_id', 'enrollments.course_id')
            ->whereNull('lessons.deleted_at')->whereNull('modules.deleted_at');

        $out = [
            'active' => User::whereHas('role', $students)->where('last_active_at', '>=', $since)->count(),
            // Começaram um curso, não o acabaram e não lhe mexem há mais de STALLED_DAYS (a regra das equipas)
            'stalled' => User::whereHas('role', $students)->whereHas('enrollments', fn ($q) => $q
                ->where('enrollments.status', '!=', 'completed')
                ->whereExists($progress)
                ->whereNotExists(fn ($p) => $progress($p)->where('lesson_progress.updated_at', '>=', now()->subDays(TeamService::STALLED_DAYS))))->count(),
            'done' => Enrollment::where('status', 'completed')->where('completed_at', '>=', $since)->count(),
            'newUsers' => User::where('created_at', '>=', $since)->count(),
        ];
        if ($security) {
            $log = fn (string $action) => ActivityLog::where('action', $action)->where('created_at', '>=', $since)->count();
            $out['permissions'] = $log('permissoes.mudadas');
            $out['disabled'] = $log('pessoa.desativada');
        }

        return $out;
    }

    /**
     * O que pede atenção: cursos vistos sem compras, cursos com muita gente parada,
     * compras à espera de autorização e convites por aceitar.
     */
    public function attention(bool $purchases = true): array
    {
        $items = [];
        $views = $this->viewsByCourse();
        $sold = $this->salesByCourse()->keyBy('id');
        $titles = Course::whereIn('id', $views->keys())->pluck('title', 'id');
        $ulids = Course::whereIn('id', $views->keys())->pluck('ulid', 'id');
        foreach ($views as $courseId => $n) {
            if ($n >= 20 && ! $sold->has($courseId)) {
                $items[] = ['kind' => 'curso', 'title' => $titles[$courseId] ?? '', 'text' => __(':n cliques no catálogo e nenhuma compra nos últimos 30 dias. Rever o preço ou a apresentação?', ['n' => $n]), 'url' => '/administracao/cursos/'.($ulids[$courseId] ?? '')];
            }
        }
        foreach ($this->completion() as $c) {
            if ($c['enrolled'] >= 5 && $c['done'] / $c['enrolled'] < 0.2) {
                $items[] = ['kind' => 'curso', 'title' => $c['title'], 'text' => __(':enrolled inscritos e só :done concluíram.', ['enrolled' => $c['enrolled'], 'done' => $c['done']]), 'url' => '/administracao/cursos/'.$c['ulid']];
            }
        }
        // «Brevemente» há mais de 6 meses: uma promessa esquecida no catálogo
        foreach (Course::where('status', 'soon')->where('soon_at', '<=', now()->subMonths(6))->withCount('waitlist')->get() as $c) {
            $items[] = ['kind' => 'curso', 'title' => $c->title, 'text' => trans_choice('Está como Brevemente há :months meses, com 1 pessoa à espera. Publicar ou retirar do catálogo?|Está como Brevemente há :months meses, com :count pessoas à espera. Publicar ou retirar do catálogo?', $c->waitlist_count, ['months' => (int) $c->soon_at->diffInMonths(now())]), 'url' => '/formador/cursos/'.$c->ulid.'/editar'];
        }
        $waiting = ! $purchases ? 0 : ContactRequest::whereIn('kind', ['compra', 'minutos'])->where('type', 'particular')->whereIn('status', ContactRequest::AUTHORIZABLE)->where('created_at', '<=', now()->subDays(2))->count();
        if ($waiting) {
            $items[] = ['kind' => 'pedidos', 'title' => trans_choice('{1} 1 compra à espera de autorização|[2,*] :count compras à espera de autorização', $waiting), 'text' => __('Há mais de 2 dias. Os alunos ainda não têm acesso.'), 'url' => '/gestao/pedidos'];
        }
        $invited = User::whereNull('last_active_at')->where('created_at', '<=', now()->subDays(7))
            ->whereDoesntHave('role', fn ($q) => $q->where('name', 'admin'))
            ->whereNotIn('id', LessonProgress::select('user_id'))->count();
        if ($invited) {
            $items[] = ['kind' => 'pessoas', 'title' => trans_choice('{1} 1 pessoa nunca entrou|[2,*] :count pessoas nunca entraram', $invited), 'text' => __('Foram convidadas há mais de uma semana.'), 'url' => '/administracao/pessoas?filtro=nunca'];
        }

        return $items;
    }

    /** Alunos de um curso, com o progresso real. */
    public function students(Course $course): array
    {
        $lessonIds = $course->lessons()->pluck('lessons.id');

        return Enrollment::with(['user' => fn ($q) => $q->withTrashed(), 'company'])
            ->where('course_id', $course->id)->orderByDesc('enrolled_at')->limit(200)->get()
            ->filter(fn ($e) => $e->user)
            ->map(function (Enrollment $e) use ($lessonIds) {
                $progress = LessonProgress::where('user_id', $e->user_id)->whereIn('lesson_id', $lessonIds);
                $done = (clone $progress)->where('status', 'completed')->count();
                $last = $progress->max('updated_at');

                return [
                    'name' => $e->user->name,
                    'email' => $e->user->email,
                    'company' => $e->company?->name,
                    'progress' => $lessonIds->count() ? (int) floor($done / $lessonIds->count() * 100) : 0,
                    'last' => $last ? Carbon::parse($last)->diffForHumans() : null,
                    'enrolled' => $e->enrolled_at?->format('d/m/Y'),
                ];
            })->values()->all();
    }

    /** Uma linha por curso, para a lista do catálogo e a escolha de cursos. */
    public function catalog(): array
    {
        $views = $this->viewsByCourse();
        $sales = $this->salesByCourse()->keyBy('id');

        return Course::with(['category', 'instructor'])->withCount('enrollments')->orderByRaw("status = 'published' desc")->orderBy('title')->get()
            ->map(fn (Course $c) => [
                'id' => $c->id,
                'ulid' => $c->ulid,
                'slug' => $c->slug,
                'title' => $c->title ?: __('Curso sem título'),
                'area' => $c->category?->name,
                'instructor' => $c->instructor?->name,
                'status' => $c->status,
                'price' => (float) $c->price,
                'free' => (bool) $c->is_free,
                'image' => $c->thumbnail_url ?: (config('tacademy.course_images')[$c->slug] ?? config('tacademy.course_image_fallback')),
                'enrolled' => $c->enrollments_count,
                'views' => (int) ($views[$c->id] ?? 0),
                'sales' => $sales[$c->id]['sales'] ?? 0,
            ])->all();
    }

    /** Página de um curso: tudo junto. */
    public function course(Course $course): array
    {
        $c = $this->completion($course->id)->first() ?? ['enrolled' => 0, 'done' => 0, 'started' => 0];
        $sales = $this->personalSales($course->id, $this->since())->count();
        $views = CourseView::where('course_id', $course->id)->where('created_at', '>=', $this->since())->count();

        return [
            'views' => $views,
            'sales' => $sales,
            'revenue' => round((float) $this->personalSales($course->id, $this->since())
                ->join('courses', 'courses.id', '=', 'contact_requests.course_id')
                ->sum(DB::raw('COALESCE(contact_requests.amount, courses.price)')), 2),
            'allSales' => $this->personalSales($course->id)->count(),
            'enrolled' => $c['enrolled'],
            'started' => $c['started'],
            'done' => $c['done'],
            'byDay' => $this->viewsByDay($course->id),
            'byMonth' => $this->salesByMonth($course->id),
            'students' => $this->students($course),
        ];
    }
}

<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\ActivityLog;
use App\Models\AvatarConversation;
use App\Models\Course;
use App\Models\Role;
use App\Models\User;
use App\Services\AdminStats;
use App\Services\AvatarService;
use App\Support\Activity;
use App\Support\AvatarCost;
use App\Support\AvatarRules;
use App\Support\Csv;
use App\Support\Permissions;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

/**
 * Administração (substituiu o back office antigo): menu lateral com estatísticas, catálogo,
 * pessoas e permissões. Cada secção pede a sua permissão; o menu só mostra as que a pessoa tem.
 */
class AdminController extends Controller
{
    public const SECTIONS = ['geral', 'vendas', 'cliques', 'conclusao', 'catalogo', 'formador-ia', 'pessoas', 'certificados', 'permissoes', 'registo'];

    private const NEEDS = [
        'geral' => 'estatisticas', 'vendas' => 'estatisticas', 'cliques' => 'estatisticas', 'conclusao' => 'estatisticas',
        'catalogo' => 'cursos.todos', 'formador-ia' => 'cursos.avatar.gerir', 'pessoas' => 'pessoas', 'certificados' => 'pessoas',
        'permissoes' => null, // só o admin: quem muda permissões podia dar a si próprio todas as outras
        'registo' => null, // só o admin (decisão do utilizador): não é uma permissão que se dê a outros perfis
    ];

    /** Uma secção está aberta a esta pessoa? */
    private static function opens(User $user, string $section): bool
    {
        return self::NEEDS[$section] === null ? $user->isAdmin() : $user->canDo(self::NEEDS[$section]);
    }

    /** As secções do menu lateral desta pessoa. */
    private static function allowed(User $user): array
    {
        return array_values(array_filter(self::SECTIONS, fn ($s) => self::opens($user, $s)));
    }

    public function __construct(private AdminStats $stats) {}

    public function index(Request $request, ?string $section = null): Response|RedirectResponse
    {
        $user = $request->user();
        $allowed = self::allowed($user);
        abort_if($allowed === [], 403);
        $section ??= $allowed[0];
        if (! in_array($section, $allowed, true)) {
            return to_route('admin.index', ['section' => $allowed[0]]);
        }

        return Inertia::render('Admin/Index', [
            'section' => $section,
            'sections' => $allowed,
            'days' => AdminStats::DAYS,
            'data' => fn () => match ($section) {
                'geral' => [
                    'overview' => $this->stats->overview(),
                    'attention' => $this->stats->attention(),
                    'months' => $this->stats->salesByMonth(),
                    'catalog' => $this->stats->catalog(),
                    'completion' => $this->stats->completion()->values(),
                ],
                'vendas' => [
                    'overview' => $this->stats->overview(),
                    'months' => $this->stats->salesByMonth(),
                    'byCourse' => $this->stats->salesByCourse(), // já traz o ulid
                ],
                'cliques' => ['catalog' => $this->stats->catalog()],
                'catalogo' => [
                    'catalog' => $this->stats->catalog(),
                    'areas' => \App\Models\Category::withCount('courses')->orderBy('name')->get(['id', 'name', 'slug']),
                ],
                'conclusao' => ['completion' => $this->stats->completion()->values()],
                'formador-ia' => $this->avatarCourses($request),
                'pessoas' => $this->people($request),
                'certificados' => [], // procura-se na página (Admin\CertificateController)
                'permissoes' => $this->permissions(),
                'registo' => $this->activity($request),
            },
        ]);
    }

    /** Página de um curso: cliques, compras, percurso e alunos. */
    public function course(Request $request, Course $course): Response
    {
        $course->loadMissing(['category', 'instructor']);

        return Inertia::render('Admin/Course', [
            'course' => [
                'ulid' => $course->ulid,
                'slug' => $course->slug,
                'title' => $course->title ?: __('Curso sem título'),
                'area' => $course->category?->name,
                'instructor' => $course->instructor?->name,
                'status' => $course->status,
                'price' => (float) $course->price,
                'free' => (bool) $course->is_free,
                'image' => $course->thumbnail_url ?: (config('tacademy.course_images')[$course->slug] ?? config('tacademy.course_image_fallback')),
                'canEdit' => $request->user()->can('update', $course),
            ],
            'stats' => $this->stats->course($course),
            'sections' => self::allowed($request->user()),
            'days' => AdminStats::DAYS,
        ]);
    }

    /** Formador IA: cursos com o avatar ligado ou bloqueado, e as conversas dos últimos 30 dias. */
    private function avatarCourses(Request $request): array
    {
        $since = now()->subDays(30);
        $all = AvatarConversation::where('created_at', '>=', $since)
            ->whereIn('status', ['active', 'ended'])->get(['course_id', 'place', 'created_at', 'ended_at']);
        $talks = $all->whereNotNull('course_id')->groupBy('course_id');
        $plan = AvatarCost::plan();
        $used = AvatarCost::billedMinutes($all);
        $perMinute = AvatarCost::perMinute($plan, $used);
        $safe = AvatarCost::safeMinute($plan, $used);
        $avatarLesson = fn ($q) => $q->where(fn ($x) => $x->where('kind', 'roleplay')->orWhere(fn ($w) => $w->where('kind', 'teste')->where('evaluation', 'avatar')));
        $minutes = fn (Course $c, bool $tests) => AvatarCost::billedMinutes(($talks->get($c->id) ?? collect())->filter(fn ($t) => in_array($t->place, AvatarService::METERED, true) !== $tests));

        return [
            'cost' => [
                'plan' => $plan,
                'used' => (int) round($used),
                'total' => round(AvatarCost::total($plan, $used), 2),
                'canEdit' => $request->user()->can('estatisticas'),
            ],
            'rules' => AvatarRules::all() + ['minuteCost' => round($safe, 4)] + AvatarRules::FEES,
            // Também os cursos que só usam o avatar nos testes, nos roleplays ou na avaliação final: gastam na mesma
            'courses' => Course::with(['instructor', 'lessons' => $avatarLesson])
                ->where(fn ($q) => $q->where('avatar_enabled', true)->orWhere('avatar_blocked', true)->orWhere('final_mode', 'avatar')->orWhereHas('lessons', $avatarLesson))
                ->orderByDesc('avatar_enabled')->orderBy('title')->get()
                ->map(fn (Course $c) => [
                    'ulid' => $c->ulid,
                    'title' => $c->title ?: __('Curso sem título'),
                    'instructor' => $c->instructor?->name,
                    'status' => $c->status,
                    'enabled' => (bool) $c->avatar_enabled,
                    'blocked' => (bool) $c->avatar_blocked,
                    'ownPal' => (bool) $c->avatar_pal_id,
                    'talks' => $talks->get($c->id)?->count() ?? 0,
                    'minutes' => (int) round($minutes($c, false)),
                    'testMinutes' => (int) round($minutes($c, true)),
                    ...self::perStudent($c, $safe),
                    'cost' => round(AvatarCost::billedMinutes($talks->get($c->id) ?? collect()) * $perMinute, 2),
                    'canEdit' => $request->user()->can('update', $c),
                ])->sortBy([['enabled', 'desc'], ['cost', 'desc']])->values(), // os que custam mais primeiro
        ];
    }

    /**
     * O máximo que um aluno pode gastar de avatar neste curso, sem comprar minutos: os incluídos mais todas as tentativas
     * de cada teste e da avaliação final.
     */
    private static function perStudent(Course $c, float $minuteCost): array
    {
        $avatar = app(AvatarService::class);
        $rules = AvatarRules::all();
        // Cada teste com as suas tentativas (o formador pode escolhê-las no editor)
        $tests = $c->lessons->where('kind', 'teste')->map(fn ($l) => [$avatar->minutesFor('teste', $c, $l), AvatarService::attemptsFor($c, $l)])->values();
        if ($c->finalMode() === 'avatar') {
            $tests->push([$avatar->minutesFor('avaliacao', $c, null), AvatarService::attemptsFor($c)]);
        }
        $minutes = ($c->avatar_enabled || $c->lessons->contains('kind', 'roleplay') ? $rules['course_minutes'] : 0) + $tests->sum(fn ($x) => $x[0] * $x[1]);

        return ['maxMinutes' => $minutes, 'maxCost' => round($minutes * $minuteCost, 2)];
    }

    /** Formador IA: minutos incluídos, aviso, tentativas dos testes e pacotes de minutos à venda. */
    public function avatarRules(Request $request): RedirectResponse
    {
        $rules = $request->validate([
            'course_minutes' => ['required', 'integer', 'between:0,600'],
            'warn' => ['required', 'integer', 'between:0,60'],
            'attempts' => ['required', 'integer', 'between:1,'.AvatarRules::MAX_ATTEMPTS],
            'packs' => ['required', 'array', 'min:1', 'max:6'],
            'packs.*.minutes' => ['required', 'integer', 'between:1,600', 'distinct'],
            'packs.*.price' => ['required', 'numeric', 'between:0.5,1000', 'decimal:0,2'],
        ]);
        $before = AvatarRules::all();
        AvatarRules::save($rules);
        $after = AvatarRules::all();
        if ($before != $after) Activity::log('avatar.regras_mudadas', null, ['antes' => self::rulesText($before), 'depois' => self::rulesText($after)]);

        return back()->with('status', __('Limites e pacotes guardados.'));
    }

    private static function rulesText(array $r): string
    {
        return "{$r['course_minutes']} min · aviso {$r['warn']} min · {$r['attempts']} tentativas · ".collect($r['packs'])->map(fn ($p) => "{$p['minutes']} min {$p['price']} €")->implode(', ');
    }

    /** Formador IA: o plano do Tavus e o câmbio, para o custo estimado. */
    public function avatarCost(Request $request): RedirectResponse
    {
        $plan = $request->validate([
            'monthly' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'included' => ['required', 'integer', 'min:0', 'max:10000000'],
            'extra' => ['required', 'numeric', 'min:0', 'max:1000'],
            'rate' => ['required', 'numeric', 'min:0.01', 'max:100'],
        ]);
        $before = AvatarCost::plan();
        AvatarCost::save($plan);
        $changed = array_filter(AvatarCost::plan(), fn ($v, $k) => $v !== $before[$k], ARRAY_FILTER_USE_BOTH);
        if ($changed) Activity::log('avatar.preco_mudado', null, ['antes' => self::planText($before), 'depois' => self::planText($plan)]);

        return back()->with('status', __('Preço do avatar guardado.'));
    }

    private static function planText(array $p): string
    {
        return "{$p['monthly']} $ · {$p['included']} min · {$p['extra']} $/min · 1 $ = {$p['rate']} €";
    }

    /** Formador IA: desligar e bloquear o avatar num curso, ou desbloquear (fica desligado até o formador o ligar). */
    public function avatar(Request $request, Course $course): RedirectResponse
    {
        $blocked = $request->validate(['blocked' => ['required', 'boolean']])['blocked'];
        $course->forceFill($blocked ? ['avatar_enabled' => false, 'avatar_blocked' => true] : ['avatar_blocked' => false])->save();

        return back()->with('status', $blocked
            ? __('Avatar desligado em “:title”. O formador já não o pode ligar.', ['title' => $course->title ?: __('Curso sem título')])
            : __('“:title” desbloqueado. O formador pode voltar a ligar o avatar.', ['title' => $course->title ?: __('Curso sem título')]));
    }

    private function people(Request $request): array
    {
        $q = trim((string) $request->query('q', ''));
        $role = $request->query('perfil');
        $filter = $request->query('filtro');
        $sort = in_array($request->query('ordem'), ['perfil', 'atividade'], true) ? $request->query('ordem') : 'nome';
        $dir = $request->query('sentido') === 'desc' ? 'desc' : 'asc';
        $users = User::withTrashed()->with(['role', 'company'])->withCount('enrollments')
            ->when($q !== '', fn ($w) => $w->where(fn ($x) => $x->where('name', 'like', "%{$q}%")->orWhere('email', 'like', "%{$q}%")))
            ->when($role, fn ($w) => $w->whereHas('role', fn ($r) => $r->where('name', $role)))
            ->when($filter === 'desativadas', fn ($w) => $w->onlyTrashed())
            ->when($filter === 'nunca', fn ($w) => $w->whereNull('last_active_at'))
            ->orderByRaw('deleted_at is not null')
            ->when($sort === 'perfil', fn ($w) => $w->orderBy(Role::select('name')->whereColumn('roles.id', 'users.role_id'), $dir))
            // Quem nunca entrou fica sempre no fim
            ->when($sort === 'atividade', fn ($w) => $w->orderByRaw('last_active_at is null')->orderBy('last_active_at', $dir))
            ->orderBy('name', $sort === 'nome' ? $dir : 'asc')->orderBy('id')
            ->paginate(25)->withQueryString();

        return [
            'users' => $users->through(fn (User $u) => [
                'id' => $u->id,
                'ulid' => $u->ulid,
                'name' => $u->name,
                'email' => $u->email,
                'role' => $u->role?->name,
                'company' => $u->company?->name,
                'courses' => $u->enrollments_count,
                'last' => $u->last_active_at?->diffForHumans(),
                'disabled' => $u->trashed(),
                'erased' => $u->isErased(), // apagada pela própria pessoa (RGPD): não se reativa
                'me' => $u->id === $request->user()->id,
            ]),
            'counts' => Role::withCount('users')->pluck('users_count', 'name'),
            'roles' => $this->roles(),
            'filters' => ['q' => $q, 'perfil' => $role, 'filtro' => $filter, 'ordem' => $sort === 'nome' ? null : $sort, 'sentido' => $dir === 'desc' ? 'desc' : null],
        ];
    }

    private function permissions(): array
    {
        return [
            'roles' => $this->roles(),
            'permissions' => collect(Permissions::ALL)->map(fn ($label, $key) => ['key' => $key, 'label' => __($label)])->values(),
            // Quantas pessoas tem cada perfil: aparece antes de guardar
            'counts' => Role::withCount('users')->pluck('users_count', 'name'),
            'granted' => Role::all()->mapWithKeys(fn (Role $r) => [$r->name => $r->permissionKeys()]),
        ];
    }

    private function roles(): array
    {
        return collect(Permissions::ROLES)->map(fn ($r, $key) => ['key' => $key, 'name' => __($r[0]), 'about' => __($r[1])])->values()->all();
    }

    /* ---------- Registo de atividade (só o admin) ---------- */

    /** Períodos que se podem escolher, em dias. */
    public const LOG_PERIODS = [1, 7, 30, 365];

    /** Filtros do registo, iguais na página e na exportação. */
    private function activityFilters(Request $request): array
    {
        $period = (int) $request->query('periodo', 7);

        return [
            'q' => trim((string) $request->query('q', '')),
            'ip' => trim((string) $request->query('ip', '')),
            'grupo' => array_key_exists((string) $request->query('grupo'), Activity::GROUPS) || $request->query('grupo') === 'vigiar' ? $request->query('grupo') : null,
            'pessoa' => $request->integer('pessoa') ?: null,
            'periodo' => in_array($period, self::LOG_PERIODS, true) ? $period : 7,
        ];
    }

    private function activityQuery(array $f)
    {
        return ActivityLog::query()
            ->where('created_at', '>=', now()->subDays($f['periodo']))
            ->when($f['grupo'], fn ($w) => $w->whereIn('action', Activity::actionsIn($f['grupo'])))
            ->when($f['ip'] !== '', fn ($w) => $w->where('ip', 'like', $f['ip'].'%'))
            ->when($f['pessoa'], fn ($w) => $w->where(fn ($x) => $x->where('user_id', $f['pessoa'])->orWhere('related_user_id', $f['pessoa'])))
            ->when($f['q'] !== '', function ($w) use ($f) {
                $like = '%'.$f['q'].'%';
                $w->where(fn ($x) => $x->where('user_name', 'like', $like)->orWhere('subject_label', 'like', $like)
                    ->orWhere('ip', 'like', $like)->orWhere('properties', 'like', $like)
                    ->orWhereHas('relatedUser', fn ($u) => $u->where('name', 'like', $like)->orWhere('email', 'like', $like)));
            })
            ->with(['relatedUser:id,name,role_id', 'relatedUser.role:id,name'])
            ->latest('created_at')->latest('id');
    }

    /** Uma linha como a página a mostra: frase, grupo, o que mudou, IP e browser. */
    private function activityRow(ActivityLog $a): array
    {
        [$group, $verb, $alert] = Activity::ACTIONS[$a->action] + [null, null, false];
        $at = $a->created_at;

        return [
            'id' => $a->id,
            'time' => $at->format('H:i'),
            'day' => $at->isToday() ? __('Hoje') : ($at->isYesterday() ? __('Ontem') : $at->translatedFormat('j M Y')),
            'when' => $at->isoFormat('LL, HH:mm:ss'),
            'ago' => $at->diffForHumans(),
            'who' => $a->user_id || $a->user_name ? ['id' => $a->user_id, 'name' => $a->user_name ?? __('Conta apagada'), 'role' => $a->role] : null,
            'related' => $a->relatedUser ? ['id' => $a->relatedUser->id, 'name' => $a->relatedUser->name, 'role' => $a->relatedUser->role?->name] : null,
            'action' => $a->action,
            'group' => $group ? __(Activity::GROUPS[$group]) : null,
            'verb' => $verb ? __($verb) : $a->action,
            'alert' => (bool) $alert,
            'subject' => $a->subject_label ? ['type' => $a->subject_type, 'label' => $a->subject_label] : null,
            'props' => $a->properties,
            'ip' => $a->ip,
            'ua' => $a->user_agent,
            'keptLonger' => collect(Activity::KEEP_LONGER)->contains(fn ($p) => str_starts_with($a->action, $p)),
        ];
    }

    private function activity(Request $request): array
    {
        $f = $this->activityFilters($request);
        $rows = $this->activityQuery($f)->paginate(50)->withQueryString();

        // A vigiar: 3 ou mais entradas falhadas do mesmo IP na última hora
        $hot = ActivityLog::where('action', 'conta.entrada_falhou')->where('created_at', '>=', now()->subHour())
            ->whereNotNull('ip')->selectRaw('ip, count(*) as n')->groupBy('ip')->havingRaw('count(*) >= 3')->orderByDesc('n')->first();
        $watch = $hot ? [
            'ip' => $hot->ip,
            'n' => (int) $hot->n,
            'emails' => ActivityLog::where('action', 'conta.entrada_falhou')->where('ip', $hot->ip)->where('created_at', '>=', now()->subHour())
                ->get(['properties'])->pluck('properties.email')->filter()->unique()->values(),
        ] : null;

        return [
            'rows' => $rows->through(fn (ActivityLog $a) => $this->activityRow($a)),
            'filters' => $f,
            'person' => $f['pessoa'] ? User::withTrashed()->find($f['pessoa'], ['id', 'name'])?->only(['id', 'name']) : null,
            'groups' => collect(Activity::GROUPS)->map(fn ($label, $key) => ['key' => $key, 'label' => __($label)])->values(),
            'periods' => self::LOG_PERIODS,
            'watch' => $watch,
        ];
    }

    /** Exporta para Excel (CSV com ;) as linhas com os mesmos filtros da página, até 10 000. */
    public function exportActivity(Request $request): StreamedResponse
    {
        abort_unless($request->user()->isAdmin(), 403);
        $f = $this->activityFilters($request);
        Activity::log('registo.exportado', null, array_filter($f));

        return response()->streamDownload(function () use ($f) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\u{FEFF}");
            fputcsv($out, [__('Data'), __('Hora'), __('Quem'), __('Perfil'), __('Ação'), __('Grupo'), __('Sobre'), __('Afetado'), __('Detalhe'), 'IP', __('Browser')], ';');
            $this->activityQuery($f)->limit(10000)->get()->each(function (ActivityLog $a) use ($out) {
                $r = $this->activityRow($a);
                // Csv::row: nomes, títulos e o browser podem vir de quem usa a plataforma (ex.: "=HYPERLINK(...)")
                fputcsv($out, Csv::row([
                    $a->created_at->format('Y-m-d'), $a->created_at->format('H:i:s'), $r['who']['name'] ?? __('Sem sessão'), $r['who']['role'] ?? '',
                    $r['verb'], $r['group'], $r['subject']['label'] ?? '', $r['related']['name'] ?? '',
                    $a->properties ? json_encode($a->properties, JSON_UNESCAPED_UNICODE) : '', $a->ip, $a->user_agent,
                ]), ';');
            });
            fclose($out);
        }, 'registo-atividade-'.now()->format('Y-m-d').'.csv', ['Content-Type' => 'text/csv; charset=UTF-8']);
    }
}

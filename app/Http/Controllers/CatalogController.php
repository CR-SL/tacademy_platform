<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\ContactRequest;
use App\Models\Course;
use App\Models\Payment;
use App\Services\ComingSoon;
use App\Services\Opinions;
use App\Services\StudentArea;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Catálogo da plataforma (/plataforma/cursos): aberto a quem ainda não tem conta.
 * Comprar pede sessão (o botão leva a entrar e volta ao curso).
 */
class CatalogController extends Controller
{
    public function __invoke(Request $request): Response|RedirectResponse
    {
        // "Entrar para comprar" sem sessão: depois de entrar (ou criar conta) volta ao curso aberto
        if (! $request->user() && $request->boolean('entrar')) {
            $slug = (string) $request->query('curso', '');
            $request->session()->put('url.intended', route('catalog', $slug !== '' ? ['curso' => $slug] : []));

            return redirect()->route($request->query('conta') === 'nova' ? 'register' : 'login');
        }

        return Inertia::render('Catalog', self::catalog());
    }

    /** «Avisa-me quando abrir» num curso «Brevemente» (on = true pede, false cancela). */
    public function notify(Request $request, Course $course, ComingSoon $soon): RedirectResponse
    {
        abort_unless($course->status === 'soon', 404);
        $on = $soon->toggle($request->user(), $course, $request->boolean('on'));

        return back()->with('status', $on
            ? __('Vais receber um email quando «:title» abrir.', ['title' => $course->title])
            : __('Já não vais receber o aviso de «:title».', ['title' => $course->title]));
    }

    /** Cursos publicados e «Brevemente», áreas e, com sessão, os cursos que a pessoa já tem ou aguardam autorização. */
    public static function catalog(): array
    {
        $courses = Course::with([
            'category',
            'instructor',
            'modules' => fn ($q) => $q->orderBy('order_index')->with(['lessons' => fn ($l) => $l->orderBy('order_index')]),
        ])
            ->whereIn('status', ['published', 'soon']) // «Brevemente» também, com a fita e sem compra
            ->orderBy('title')
            ->get();

        $images = config('tacademy.course_images');
        $fallback = config('tacademy.course_image_fallback');

        // Opiniões aprovadas: média (com pelo menos 3) e número, para o cartão e a caixa do curso
        $ratings = app(Opinions::class)->summaries($courses->pluck('id'));

        // Com sessão: os «Brevemente» de que a pessoa pediu aviso
        $user = request()->user();
        $waiting = $user ? $user->waitingFor()->wherePivotNull('notified_at')->pluck('courses.id') : collect();

        $items = $courses->map(function (Course $c) use ($images, $fallback, $ratings, $waiting) {
            if ($c->status === 'soon') {
                return [
                    'id' => $c->id,
                    'slug' => $c->slug,
                    'soon' => true,
                    'title' => $c->title,
                    'area' => $c->category?->slug,
                    'areaName' => $c->category?->name,
                    'description' => $c->short_description,
                    'image' => $c->thumbnail_url ?: ($images[$c->slug] ?? $fallback),
                    'expected' => $c->expected_on && $c->expected_on->endOfMonth()->isFuture()
                        ? __(':month de :year', ['month' => $c->expected_on->locale(app()->getLocale())->translatedFormat('F'), 'year' => $c->expected_on->year])
                        : null,
                    'instructor' => $c->instructor?->name,
                    'notify' => $waiting->contains($c->id),
                ];
            }

            $lessons = $c->modules->flatMap->lessons;

            return [
                'id' => $c->id,
                'slug' => $c->slug,
                'title' => $c->title,
                'area' => $c->category?->slug,
                'areaName' => $c->category?->name,
                'level' => Course::LEVELS[$c->level] ?? $c->level,
                'minutes' => $c->shownMinutes(),
                'studyHours' => $c->study_hours,
                'videoMinutes' => (int) round($lessons->filter(fn ($l) => $l->hasPart('video'))->sum('duration_seconds') / 60),
                'prerequisites' => $c->prerequisites,
                'price' => $c->is_free ? 0.0 : (float) $c->price,
                'description' => $c->description,
                'image' => $c->thumbnail_url ?: ($images[$c->slug] ?? $fallback),
                'lessons' => $lessons->count(),
                'onlyLessons' => $lessons->every(fn ($l) => ($l->kind ?? 'aula') === 'aula'), // com testes pelo meio: "atividades"
                // Aula de amostra grátis (antes estava na página do curso, que saiu)
                'sample' => null, // sem aula de amostra (2026-11-26)
                'modules' => $c->modules->map(fn ($m) => [
                    'title' => $m->title,
                    'lessons' => $m->lessons->map(fn ($l) => [
                        'title' => $l->title,
                        'minutes' => (int) round($l->duration_seconds / 60),
                    ])->values(),
                ])->values(),
                'instructor' => $c->instructor?->name,
                'instructorId' => $c->instructor_id,
                'rating' => $ratings[$c->id] ?? ['count' => 0, 'avg' => null],
            ];
        })->values();

        $areas = Category::whereIn('id', $courses->pluck('category_id')->unique())
            ->orderBy('name')
            ->get(['slug', 'name']);

        // Quem tem sessão: que cursos já tem e que compras aguardam autorização
        // (um curso com o acesso expirado volta a aparecer com "Comprar")
        $owned = $user ? collect(app(StudentArea::class)->courses($user))->reject(fn ($c) => $c['expired'])->pluck('pct', 'id') : collect();
        $pending = $user
            ? ContactRequest::where('user_id', $user->id)->where('kind', 'compra')->whereIn('status', ContactRequest::OPEN)->pluck('course_id')
            : collect();

        return [
            'courses' => $items,
            'areas' => $areas,
            'owned' => (object) $owned->all(), // { id do curso: progresso em % }
            'pending' => $pending->filter()->values(),
            // Referências Multibanco por pagar: { id do curso: pagamento }
            'paying' => (object) ($user ? Payment::waiting($user->id, 'compra')->all() : []),
        ];
    }
}

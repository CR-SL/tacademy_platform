<?php

namespace App\Http\Controllers;

use App\Models\Category;
use App\Models\ContactRequest;
use App\Models\Course;
use App\Services\Opinions;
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

    /** Cursos publicados, áreas e, com sessão, os cursos que a pessoa já tem ou aguardam autorização. */
    public static function catalog(): array
    {
        $courses = Course::with([
            'category',
            'instructor',
            'modules' => fn ($q) => $q->orderBy('order_index')->with(['lessons' => fn ($l) => $l->orderBy('order_index')]),
        ])
            ->where('status', 'published')
            ->orderBy('title')
            ->get();

        $images = config('tacademy.course_images');
        $fallback = config('tacademy.course_image_fallback');

        // Opiniões aprovadas: média (com pelo menos 3) e número, para o cartão e a caixa do curso
        $ratings = app(Opinions::class)->summaries($courses->pluck('id'));

        $items = $courses->map(function (Course $c) use ($images, $fallback, $ratings) {
            $lessons = $c->modules->flatMap->lessons;

            return [
                'id' => $c->id,
                'slug' => $c->slug,
                'title' => $c->title,
                'area' => $c->category?->slug,
                'areaName' => $c->category?->name,
                'level' => Course::LEVELS[$c->level] ?? $c->level,
                'minutes' => (int) $c->duration_minutes,
                'price' => (float) $c->price,
                'description' => $c->description,
                'image' => $c->thumbnail_url ?: ($images[$c->slug] ?? $fallback),
                'lessons' => $lessons->count(),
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
        $user = request()->user();
        // (um curso com o acesso expirado volta a aparecer com "Comprar")
        $owned = $user ? $user->enrollments()->with('course:id,access_months')->get()->reject->isExpired()->pluck('course_id') : collect();
        $pending = $user
            ? ContactRequest::where('user_id', $user->id)->where('kind', 'compra')->whereIn('status', ContactRequest::OPEN)->pluck('course_id')
            : collect();

        return [
            'courses' => $items,
            'areas' => $areas,
            'owned' => $owned->values(),
            'pending' => $pending->filter()->values(),
        ];
    }
}

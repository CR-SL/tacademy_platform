<?php

namespace App\Http\Controllers;

use App\Models\Course;
use App\Models\Review;
use App\Services\LearningService;
use App\Services\Opinions;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Opiniões dos cursos (2026-12-05): o aluno dá-a no fim do curso, o formador responde no catálogo e a
 * equipa t.academy aprova as duas antes de aparecerem. Regras em App\Services\Opinions.
 */
class OpinionController extends Controller
{
    public function __construct(private Opinions $opinions, private LearningService $learning) {}

    /** Opiniões publicadas de um curso (caixa do curso no catálogo, aberta também sem sessão). */
    public function index(Request $request, Course $course): JsonResponse
    {
        abort_unless($course->status === 'published' || $request->user()?->can('update', $course), 404);

        return response()->json($this->opinions->forCatalog($course->loadMissing('instructor:id,name'), $request->user()));
    }

    /** O aluno dá (ou muda) a sua opinião: só quem tem o curso e o concluiu. */
    public function store(Request $request, Course $course): RedirectResponse
    {
        $data = $request->validate([
            'rating' => ['required', 'integer', 'between:1,5'],
            'comment' => ['nullable', 'string', 'max:'.Opinions::MAX_COMMENT],
        ], [
            'rating.required' => __('Escolhe de 1 a 5 estrelas.'),
            'comment.max' => __('O comentário pode ter até :max caracteres.', ['max' => Opinions::MAX_COMMENT]),
        ]);
        $user = $request->user();
        $access = $this->learning->access($user, $course);
        abort_unless($access['enrollment'], 403);
        $lessons = $this->learning->lessons($course);
        $done = $this->learning->completedIds($user, $lessons);
        abort_unless($lessons->isNotEmpty() && $done->count() === $lessons->count(), 403, __('Podes dar a tua opinião quando concluíres o curso.'));

        $this->opinions->save($user, $course, (int) $data['rating'], $data['comment'] ?? null);

        return back()->with('status', __('Obrigado! A tua opinião vai ser revista pela equipa t.academy.'));
    }

    /** O formador responde ao comentário de um aluno no seu curso (a resposta também é aprovada). */
    public function reply(Request $request, Review $review): JsonResponse
    {
        $review->loadMissing('course');
        abort_unless($review->course && $review->course->instructor_id === $request->user()->id, 403);
        abort_unless($review->status === Review::APPROVED, 404);
        $data = $request->validate(['reply' => ['nullable', 'string', 'max:'.Opinions::MAX_COMMENT]]);

        $review = $this->opinions->reply($request->user(), $review, $data['reply'] ?? null);

        return response()->json(['reply' => $review->reply, 'replyStatus' => $review->reply_status]);
    }

    /** Equipa t.academy: opiniões e respostas por aprovar, e as publicadas (para retirar alguma). */
    public function moderation(): Response
    {
        return Inertia::render('Staff/Opinions', $this->opinions->moderation());
    }

    public function decide(Request $request, Review $review): RedirectResponse
    {
        $data = $request->validate([
            'what' => ['required', Rule::in(['opinion', 'reply'])],
            'approve' => ['required', 'boolean'],
        ]);
        abort_if($data['what'] === 'reply' && ! $review->reply, 404);
        $this->opinions->decide($request->user(), $review, $data['what'], (bool) $data['approve']);

        return back()->with('status', match (true) {
            $data['what'] === 'reply' && $data['approve'] => __('Resposta publicada.'),
            $data['what'] === 'reply' => __('Resposta recusada.'),
            (bool) $data['approve'] => __('Opinião publicada.'),
            default => __('Opinião recusada.'),
        });
    }
}

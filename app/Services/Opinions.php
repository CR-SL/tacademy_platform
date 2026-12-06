<?php

namespace App\Services;

use App\Models\Course;
use App\Models\Review;
use App\Models\User;
use Illuminate\Support\Collection;

/**
 * Opiniões dos alunos sobre os cursos (2026-12-05).
 * - O aluno dá a opinião (estrelas + comentário opcional) só quando concluiu o curso, na caixa do curso.
 * - A equipa t.academy (permissão "opinioes") aprova antes de aparecer no catálogo; o mesmo para a resposta do formador.
 * - O formador responde no próprio comentário, na caixa do curso no catálogo (não há página nova).
 * - A média só aparece com pelo menos MIN_FOR_AVERAGE opiniões aprovadas (com menos, uma só nota pesava demasiado).
 */
class Opinions
{
    public const MIN_FOR_AVERAGE = 3;

    public const MAX_COMMENT = 1000;

    /** Média e número de opiniões aprovadas por curso (para os cartões do catálogo). */
    public function summaries(Collection $courseIds): array
    {
        return Review::whereIn('course_id', $courseIds)->where('status', Review::APPROVED)
            ->selectRaw('course_id, count(*) as n, avg(rating) as avg')->groupBy('course_id')->get()
            ->mapWithKeys(fn ($r) => [$r->course_id => $this->rating((int) $r->n, (float) $r->avg)])
            ->all();
    }

    private function rating(int $n, float $avg): array
    {
        return ['count' => $n, 'avg' => $n >= self::MIN_FOR_AVERAGE ? round($avg, 1) : null];
    }

    /**
     * Opiniões publicadas de um curso, para a caixa do catálogo. Ao formador do curso mostra também
     * a sua resposta ainda por aprovar (ou recusada) e deixa responder.
     */
    public function forCatalog(Course $course, ?User $viewer): array
    {
        $isAuthor = $viewer && $course->instructor_id === $viewer->id;
        $reviews = Review::with('user:id,name,deleted_at')->where('course_id', $course->id)
            ->where('status', Review::APPROVED)->latest('reviewed_at')->latest('id')->get();

        $dist = [];
        foreach ([5, 4, 3, 2, 1] as $s) {
            $dist[] = ['stars' => $s, 'count' => $reviews->where('rating', $s)->count()];
        }

        return [
            ...$this->rating($reviews->count(), (float) $reviews->avg('rating')),
            'dist' => $dist,
            'canReply' => $isAuthor,
            'instructor' => $course->instructor?->name,
            'items' => $reviews->map(fn (Review $r) => [
                'id' => $r->id,
                'name' => Review::publicName($r->user?->name),
                'rating' => $r->rating,
                'comment' => $r->comment,
                'date' => ($r->reviewed_at ?? $r->created_at)?->translatedFormat('j M Y'),
                'reply' => $r->reply && ($r->reply_status === Review::APPROVED || $isAuthor) ? $r->reply : null,
                // Só o formador vê o estado da sua resposta (pending | rejected); os outros só veem as aprovadas
                'replyStatus' => $isAuthor ? $r->reply_status : null,
            ])->values()->all(),
        ];
    }

    /** O cartão «Como correu o curso?» da caixa do curso em Os meus cursos. */
    public function forStudent(User $user, Course $course, bool $finished): ?array
    {
        $mine = Review::where('user_id', $user->id)->where('course_id', $course->id)->first();
        if (! $finished && ! $mine) {
            return null;
        }

        return [
            'canGive' => $finished,
            'publicName' => Review::publicName($user->name),
            'mine' => $mine ? ['rating' => $mine->rating, 'comment' => $mine->comment, 'status' => $mine->status] : null,
        ];
    }

    /** Dar ou mudar a opinião: volta sempre a ficar por aprovar. */
    public function save(User $user, Course $course, int $rating, ?string $comment): Review
    {
        $review = Review::firstOrNew(['user_id' => $user->id, 'course_id' => $course->id]);
        $review->fill([
            'rating' => $rating,
            'comment' => $this->clean($comment),
            'status' => Review::PENDING,
            'reviewed_by' => null,
            'reviewed_at' => null,
        ])->save();

        return $review;
    }

    /** Resposta do formador ao comentário: fica por aprovar; texto vazio apaga a resposta. */
    public function reply(User $instructor, Review $review, ?string $text): Review
    {
        $text = $this->clean($text);
        $review->forceFill([
            'reply' => $text,
            'reply_by' => $text ? $instructor->id : null,
            'reply_status' => $text ? Review::PENDING : null,
            'reply_at' => $text ? now() : null,
        ])->save();

        return $review;
    }

    /** O que a equipa t.academy tem por rever: opiniões e respostas por aprovar. */
    public function pendingCount(): int
    {
        return Review::where('status', Review::PENDING)->count()
            + Review::where('status', Review::APPROVED)->where('reply_status', Review::PENDING)->count();
    }

    /** Página da equipa t.academy: por rever (opiniões e respostas) e as já publicadas. */
    public function moderation(): array
    {
        $map = fn (Review $r) => [
            'id' => $r->id,
            'course' => $r->course?->title,
            'courseSlug' => $r->course?->slug,
            'instructor' => $r->course?->instructor?->name,
            'name' => $r->user?->name,
            'publicName' => Review::publicName($r->user?->name),
            'rating' => $r->rating,
            'comment' => $r->comment,
            'status' => $r->status,
            'date' => $r->updated_at?->format('d/m/Y H:i'),
            'reply' => $r->reply,
            'replyStatus' => $r->reply_status,
            'replyDate' => $r->reply_at?->format('d/m/Y H:i'),
        ];
        $with = ['user:id,name,deleted_at', 'course:id,title,slug,instructor_id', 'course.instructor:id,name'];

        return [
            'opinions' => Review::with($with)->where('status', Review::PENDING)->oldest('updated_at')->get()->map($map)->values(),
            'replies' => Review::with($with)->where('status', Review::APPROVED)->where('reply_status', Review::PENDING)->oldest('reply_at')->get()->map($map)->values(),
            'published' => Review::with($with)->where('status', Review::APPROVED)->latest('reviewed_at')->limit(50)->get()->map($map)->values(),
        ];
    }

    public function decide(User $staff, Review $review, string $what, bool $approve): void
    {
        $status = $approve ? Review::APPROVED : Review::REJECTED;
        if ($what === 'reply') {
            $review->forceFill(['reply_status' => $status])->save();

            return;
        }
        $review->forceFill(['status' => $status, 'reviewed_by' => $staff->id, 'reviewed_at' => now()])->save();
    }

    private function clean(?string $text): ?string
    {
        $text = trim(preg_replace("/\n{3,}/", "\n\n", str_replace("\r", '', (string) $text)));

        return $text === '' ? null : $text;
    }
}

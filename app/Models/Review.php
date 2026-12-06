<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Opinião de um aluno sobre um curso (2026-12-05): estrelas (1 a 5) e comentário opcional, dada no fim do curso.
 * Só aparece no catálogo depois de aprovada pela equipa t.academy; a resposta do formador também é aprovada.
 */
class Review extends Model
{
    public const PENDING = 'pending';

    public const APPROVED = 'approved';

    public const REJECTED = 'rejected';

    protected $fillable = ['user_id', 'course_id', 'rating', 'comment', 'status', 'reviewed_by', 'reviewed_at', 'reply', 'reply_by', 'reply_status', 'reply_at'];

    protected function casts(): array
    {
        return ['rating' => 'integer', 'reviewed_at' => 'datetime', 'reply_at' => 'datetime'];
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    /** «Ana Silva» → «Ana S.»: o nome que aparece no catálogo (nunca o email). */
    public static function publicName(?string $name): string
    {
        $parts = preg_split('/\s+/u', trim((string) $name), -1, PREG_SPLIT_NO_EMPTY);
        if (! $parts) {
            return __('Aluno');
        }
        $first = $parts[0];

        return count($parts) > 1 ? $first.' '.mb_strtoupper(mb_substr(end($parts), 0, 1)).'.' : $first;
    }
}

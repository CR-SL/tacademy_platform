<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Minutos de avatar comprados por um aluno para um curso (um registo por compra confirmada, ver Purchases). */
class AvatarMinute extends Model
{
    protected $fillable = ['user_id', 'course_id', 'minutes', 'contact_request_id'];

    protected function casts(): array
    {
        return ['minutes' => 'integer'];
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    /** Minutos comprados pelo aluno neste curso. */
    public static function bought(int $userId, int $courseId): int
    {
        return (int) static::where('user_id', $userId)->where('course_id', $courseId)->sum('minutes');
    }
}

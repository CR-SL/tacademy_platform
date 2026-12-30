<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class QuizQuestion extends Model
{
    public $timestamps = false;

    protected $fillable = ['quiz_id', 'question', 'points', 'order_index', 'explanation', 'review_lesson_id'];

    /** Aula que explica esta pergunta (opcional): o aluno que a errar vê-a em «Para rever». */
    public function reviewLesson(): BelongsTo
    {
        return $this->belongsTo(Lesson::class, 'review_lesson_id');
    }

    public function options(): HasMany
    {
        return $this->hasMany(QuizOption::class, 'question_id')->orderBy('id');
    }
}

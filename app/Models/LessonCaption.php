<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/** Legendas do vídeo de uma aula, uma por língua (ficheiro .vtt no disco privado, ao lado dos anexos). */
class LessonCaption extends Model
{
    /** Línguas aceites (as da plataforma). */
    public const LANGS = ['pt', 'en'];

    protected $fillable = ['lesson_id', 'lang', 'name', 'path'];

    public function lesson(): BelongsTo
    {
        return $this->belongsTo(Lesson::class);
    }

    public function url(): string
    {
        return '/storage/'.$this->path;
    }
}

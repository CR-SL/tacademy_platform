<?php

namespace App\Models;

use App\Models\Concerns\HasUlid;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Course extends Model
{
    use HasUlid, SoftDeletes;

    /** Níveis do curso e o nome de cada um (o editor de cursos tem os mesmos em levelLabels, format.js). */
    public const LEVELS = ['iniciante' => 'Iniciante', 'intermedio' => 'Intermédio', 'avancado' => 'Avançado'];

    protected $fillable = [
        'category_id',
        'instructor_id',
        'title',
        'slug',
        'description',
        'short_description',
        'learning_outcomes',
        'prerequisites',
        'audience',
        'level',
        'duration_minutes',
        'study_hours',
        'thumbnail_url',
        'status',
        'expected_on',
        'soon_at',
        'price',
        'is_free',
        'currency',
        'access_months',
        'deadline_days',
        'certificate_enabled',
        'certificate_min_progress',
        'certificate_min_score',
        'requires_attendance',
        'avatar_enabled',
        'final_mode',
        'final_pass',
        'final_minutes',
        'final_attempts',
        'final_prompt',
        'final_pal_id',
        'final_weight',
        'avatar_name',
        'avatar_pal_id',
        'avatar_face_id',
        'avatar_blocked',
    ];

    protected function casts(): array
    {
        return [
            'price' => 'decimal:2',
            'expected_on' => 'date',
            'soon_at' => 'datetime',
            'duration_minutes' => 'integer',
            'study_hours' => 'integer',
            'learning_outcomes' => 'array',
            'is_free' => 'boolean',
            'access_months' => 'integer',
            'deadline_days' => 'integer',
            'requires_attendance' => 'boolean',
            'avatar_enabled' => 'boolean',
            'avatar_blocked' => 'boolean',
            'certificate_enabled' => 'boolean',
            'certificate_min_progress' => 'integer',
            'certificate_min_score' => 'integer',
            'final_pass' => 'integer',
            'final_minutes' => 'integer',
            'final_attempts' => 'integer',
            'final_weight' => 'integer',
        ];
    }

    /** Tempo a mostrar nos cartões: o tempo de estudo indicado pelo formador ou, sem ele, a soma das atividades. */
    public function shownMinutes(): int
    {
        return $this->study_hours ? $this->study_hours * 60 : (int) $this->duration_minutes;
    }

    /** Quem pediu aviso para quando um curso «Brevemente» abrir. */
    public function waitlist(): BelongsToMany
    {
        return $this->belongsToMany(User::class, 'course_waitlist')->withPivot('notified_at')->withTimestamps();
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function instructor(): BelongsTo
    {
        return $this->belongsTo(User::class, 'instructor_id');
    }

    /** Perguntas da avaliação final (quando final_mode = questions). */
    public function finalQuiz(): HasOne
    {
        return $this->hasOne(Quiz::class)->whereNull('lesson_id');
    }

    /** questions | avatar | none */
    public function finalMode(): string
    {
        return in_array($this->final_mode, ['questions', 'avatar', 'none'], true) ? $this->final_mode : 'none';
    }

    public function modules(): HasMany
    {
        return $this->hasMany(Module::class)->orderBy('order_index');
    }

    /** Todas as lições do curso (através dos módulos) — usado p/ detetar lições de IA. */
    public function lessons(): HasManyThrough
    {
        return $this->hasManyThrough(Lesson::class, Module::class);
    }

    public function enrollments(): HasMany
    {
        return $this->hasMany(Enrollment::class);
    }
}

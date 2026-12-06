<?php

namespace App\Models;

use App\Support\GoogleLink;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Facades\Storage;

class LessonAttachment extends Model
{
    protected $fillable = ['lesson_id', 'name', 'path', 'size', 'order_index'];

    protected function casts(): array
    {
        return ['size' => 'integer'];
    }

    public function lesson(): BelongsTo
    {
        return $this->belongsTo(Lesson::class);
    }

    /** pdf | image | slides | forms | file (só descarregar). Os links do Google ficam no path (ver GoogleLink). */
    public function kind(): string
    {
        if ($g = GoogleLink::kind($this->path)) {
            return $g;
        }

        return match (strtolower(pathinfo($this->path, PATHINFO_EXTENSION))) {
            'pdf' => 'pdf',
            'jpg', 'jpeg', 'png', 'webp' => 'image',
            default => 'file',
        };
    }

    public function isLink(): bool
    {
        return GoogleLink::kind($this->path) !== null;
    }

    /** O endereço para o iframe da aula (só links do Google). */
    public function embedUrl(): ?string
    {
        return $this->isLink() ? GoogleLink::embed($this->path) : null;
    }

    public function url(): string
    {
        if ($this->isLink()) {
            return GoogleLink::open($this->path);
        }
        // Caminho começado por "/" = ficheiro fixo do projeto em public/ (ex.: materiais do curso de demonstração)
        return str_starts_with($this->path, '/') ? $this->path : Storage::disk('public')->url($this->path);
    }
}

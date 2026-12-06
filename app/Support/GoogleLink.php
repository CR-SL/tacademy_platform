<?php

namespace App\Support;

use Illuminate\Support\Facades\Http;
use Throwable;

/**
 * Links do Google Slides e do Google Forms como anexos das aulas (2026-12-05).
 * Ficam em lesson_attachments.path na forma canónica (https://docs.google.com/presentation/d/ID,
 * …/presentation/d/e/ID quando publicado, …/forms/d/ID ou …/forms/d/e/ID); o aluno vê-os na caixa
 * do Material por um iframe, só depois de escolher «Abrir aqui» (o Google põe cookies dele).
 * Só se aceita docs.google.com: o servidor nunca pede outros endereços.
 */
class GoogleLink
{
    public const HOST = 'https://docs.google.com';

    private const PATTERN = '#^https://docs\.google\.com/(presentation|forms)/(?:u/\d+/)?d/(e/)?([A-Za-z0-9_-]{10,200})(?:[/?\#]|$)#';

    /** O link colado pelo formador (ou um caminho canónico) → ['kind' => slides|forms, 'path' => canónico], ou null. */
    public static function parse(?string $url): ?array
    {
        if (! is_string($url) || ! preg_match(self::PATTERN, trim($url), $m)) {
            return null;
        }
        $type = $m[1];

        return [
            'kind' => $type === 'presentation' ? 'slides' : 'forms',
            'path' => self::HOST."/$type/d/".($m[2] ? 'e/' : '').$m[3],
        ];
    }

    /** Já está na forma canónica (o que o editor devolve ao gravar). */
    public static function isCanonical(?string $path): bool
    {
        return ($p = self::parse($path)) !== null && $p['path'] === $path;
    }

    public static function kind(string $path): ?string
    {
        return self::parse($path)['kind'] ?? null;
    }

    /** O endereço que vai no iframe da aula. */
    public static function embed(string $path): string
    {
        return self::kind($path) === 'slides'
            ? "$path/embed?start=false&loop=false&delayms=60000&rm=minimal"
            : "$path/viewform?embedded=true";
    }

    /** «Abrir no Google ↗»: num separador novo. */
    public static function open(string $path): string
    {
        if (self::kind($path) === 'forms') {
            return "$path/viewform";
        }

        return str_contains($path, '/d/e/') ? "$path/pub" : "$path/edit?usp=sharing";
    }

    /**
     * Pergunta ao Google se o link abre sem login (para o formador saber se os alunos o vão ver).
     * Devolve ['status' => ok|private|missing|unknown, 'title' => ?string]. Links forms.gle são seguidos até ao formulário.
     */
    public static function check(string $path): array
    {
        try {
            $res = Http::withoutRedirecting()->timeout(8)
                ->withHeaders(['User-Agent' => 'Mozilla/5.0 (compatible; t.academy link check)', 'Accept-Language' => 'pt-PT,pt;q=0.9'])
                ->get(self::embed($path));
        } catch (Throwable) {
            return ['status' => 'unknown', 'title' => null];
        }
        if ($res->redirect()) {
            $to = (string) $res->header('Location');

            return ['status' => str_contains($to, 'accounts.google.com') || str_contains($to, 'ServiceLogin') ? 'private' : 'unknown', 'title' => null];
        }
        if ($res->status() === 404) {
            return ['status' => 'missing', 'title' => null];
        }
        if (! $res->successful()) {
            return ['status' => 'unknown', 'title' => null];
        }
        $title = null;
        if (preg_match('#<title[^>]*>(.*?)</title>#is', $res->body(), $m)) {
            $title = trim(html_entity_decode(strip_tags($m[1]), ENT_QUOTES | ENT_HTML5, 'UTF-8'));
            $title = trim(preg_replace('/\s*[-–]\s*Google\s+(Slides|Forms|Apresentações|Formulários|Docs)\s*$/iu', '', $title));
            $title = $title !== '' ? mb_substr($title, 0, 190) : null;
        }

        return ['status' => 'ok', 'title' => $title];
    }

    /** forms.gle/… → o link do formulário (só se o destino for docs.google.com/forms). */
    public static function resolveShort(string $url): ?string
    {
        if (! preg_match('#^https://forms\.gle/[A-Za-z0-9_-]{4,64}/?$#', trim($url))) {
            return null;
        }
        try {
            $res = Http::withoutRedirecting()->timeout(8)->get(trim($url));
        } catch (Throwable) {
            return null;
        }
        $to = (string) $res->header('Location');

        return self::kind($to) === 'forms' ? $to : null;
    }
}

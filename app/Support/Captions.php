<?php

namespace App\Support;

/**
 * Lê um ficheiro de legendas (.srt ou .vtt) e devolve-o sempre em WebVTT simples: só os tempos e o texto, sem estilos,
 * posições nem etiquetas. Assim o leitor da aula só tem de saber ler um formato.
 */
class Captions
{
    public const MAX_KB = 1024;

    private const TIME = '(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})';

    /** O texto em WebVTT, ou null se o ficheiro não tiver nenhuma legenda que se consiga ler. */
    public static function toVtt(string $raw): ?string
    {
        $text = self::utf8($raw);
        $cues = [];
        foreach (preg_split('/\n[ \t]*\n+/', str_replace(["\r\n", "\r"], "\n", $text)) as $block) {
            $lines = explode("\n", trim($block));
            // Antes dos tempos pode vir o número ou o nome da legenda; NOTE, STYLE e REGION não têm tempos
            foreach ($lines as $i => $line) {
                if (! preg_match('/^\s*'.self::TIME.'\s*-->\s*'.self::TIME.'/', $line, $m, PREG_UNMATCHED_AS_NULL)) continue;
                $start = self::ms($m[1], $m[2], $m[3], $m[4]);
                $end = self::ms($m[5], $m[6], $m[7], $m[8]);
                $words = self::clean(array_slice($lines, $i + 1));
                if ($end > $start && $words !== '') $cues[] = [$start, $end, $words];
                break;
            }
        }
        if (! $cues) return null;
        usort($cues, fn ($a, $b) => $a[0] <=> $b[0]);

        return "WEBVTT\n\n".implode("\n\n", array_map(fn ($c) => self::stamp($c[0]).' --> '.self::stamp($c[1])."\n".$c[2], $cues))."\n";
    }

    /** Muitos programas do Windows guardam o .srt em Windows-1252 ou UTF-16: sem isto os acentos saíam trocados. */
    private static function utf8(string $raw): string
    {
        if (str_starts_with($raw, "\xFF\xFE")) return mb_convert_encoding(substr($raw, 2), 'UTF-8', 'UTF-16LE');
        if (str_starts_with($raw, "\xFE\xFF")) return mb_convert_encoding(substr($raw, 2), 'UTF-8', 'UTF-16BE');
        if (str_starts_with($raw, "\xEF\xBB\xBF")) $raw = substr($raw, 3);

        return mb_check_encoding($raw, 'UTF-8') ? $raw : mb_convert_encoding($raw, 'UTF-8', 'Windows-1252');
    }

    private static function clean(array $lines): string
    {
        $out = [];
        foreach ($lines as $line) {
            // Só etiquetas a sério (<i>, </font>, <00:01.000>, {\an8}): "pressão < 5 bar" fica
            $line = preg_replace(['~</?[a-zA-Z][^<>]*>~', '~<[\d:.]+>~', '~\{\\\\[^}]*\}~'], '', $line);
            $line = trim(preg_replace('/[\x00-\x1F\x7F]+/u', ' ', html_entity_decode($line, ENT_QUOTES | ENT_HTML5, 'UTF-8')));
            if ($line !== '') $out[] = str_replace(['&', '<', '>'], ['&amp;', '&lt;', '&gt;'], $line);
        }

        return implode("\n", $out);
    }

    private static function ms(?string $h, string $m, string $s, string $ms): int
    {
        return ((int) $h * 3600 + (int) $m * 60 + (int) $s) * 1000 + (int) str_pad($ms, 3, '0');
    }

    private static function stamp(int $ms): string
    {
        return sprintf('%02d:%02d:%02d.%03d', intdiv($ms, 3600000), intdiv($ms, 60000) % 60, intdiv($ms, 1000) % 60, $ms % 1000);
    }
}

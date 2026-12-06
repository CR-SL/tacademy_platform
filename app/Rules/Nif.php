<?php

namespace App\Rules;

use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * NIF: um NIF português (9 dígitos, com o dígito de controlo certo, com ou sem "PT" à frente)
 * ou um número de contribuinte de outro país com o código do país (ex.: ES12345678Z).
 */
class Nif implements ValidationRule
{
    /** Tira espaços, pontos e traços e o "PT" do início; null se ficar vazio. */
    public static function normalize(?string $value): ?string
    {
        $v = strtoupper(preg_replace('/[\s.\-]/', '', (string) $value));
        if (preg_match('/^PT\d{9}$/', $v)) $v = substr($v, 2);

        return $v === '' ? null : $v;
    }

    public static function portuguese(string $nif): bool
    {
        if (! preg_match('/^[1-35-9]\d{8}$/', $nif)) return false;
        $sum = 0;
        for ($i = 0; $i < 8; $i++) $sum += (int) $nif[$i] * (9 - $i);
        $check = 11 - $sum % 11;

        return ($check >= 10 ? 0 : $check) === (int) $nif[8];
    }

    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $v = self::normalize(is_string($value) ? $value : null);
        if ($v === null) return;
        $ok = ctype_digit($v) ? self::portuguese($v) : (bool) preg_match('/^[A-Z]{2}[A-Z0-9]{2,18}$/', $v);
        if (! $ok) $fail(__('Este NIF não é válido.'));
    }
}

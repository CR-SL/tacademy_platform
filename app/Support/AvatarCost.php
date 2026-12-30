<?php

namespace App\Support;

use App\Models\Setting;
use Illuminate\Support\Collection;

/**
 * Custo estimado do avatar (D12, 2026-12-30). O Tavus cobra uma mensalidade em dólares com minutos incluídos e, acima
 * deles, um preço por minuto. O plano e o câmbio mudam-se em Administração > Formador IA. É uma estimativa sem IVA e só
 * conta as conversas desta plataforma: o valor certo é o da fatura do Tavus.
 */
class AvatarCost
{
    private const KEY = 'avatar_cost';

    /** Plano Business (tavus.io/pricing, 2026-12-30) e câmbio do Banco Central Europeu de 2026-12-29 (1 € = 1,0662 $). */
    public const DEFAULTS = ['monthly' => 975, 'included' => 4000, 'extra' => 0.26, 'rate' => 0.938];

    public static function plan(): array
    {
        return array_map(floatval(...), array_replace(self::DEFAULTS, Setting::find(self::KEY)?->value ?? []));
    }

    public static function save(array $plan): void
    {
        Setting::updateOrCreate(['key' => self::KEY], ['value' => array_intersect_key($plan, self::DEFAULTS)]);
    }

    /**
     * Minutos cobrados: cada conversa arredonda aos 6 segundos e conta no mínimo 30. No máximo 60 minutos, o limite do
     * Tavus: se o aviso do fim chegar tarde, a hora guardada pode ser muito depois do fim verdadeiro.
     */
    public static function billedMinutes(Collection $talks): float
    {
        return $talks->filter(fn ($t) => $t->ended_at)
            ->sum(fn ($t) => min(3600, max(30, ceil($t->created_at->diffInSeconds($t->ended_at) / 6) * 6))) / 60;
    }

    /** Quanto custam $minutes (minutos cobrados em 30 dias), em euros, com a mensalidade incluída. */
    public static function total(array $plan, float $minutes): float
    {
        return ($plan['monthly'] + max(0, $minutes - $plan['included']) * $plan['extra']) * $plan['rate'];
    }

    /**
     * O preço de um minuto, em euros, para repartir pelos cursos: dentro do plano, a mensalidade a dividir pelos minutos
     * incluídos; acima dele, o total a dividir pelos minutos gastos.
     */
    public static function perMinute(array $plan, float $minutes): float
    {
        return self::total($plan, $minutes) / max($minutes, $plan['included'], 1);
    }

    /** Para fixar preços: o mais caro entre o minuto do plano e o minuto extra, porque com mais alunos o plano esgota-se. */
    public static function safeMinute(array $plan, float $minutes): float
    {
        return max(self::perMinute($plan, $minutes), $plan['extra'] * $plan['rate']);
    }
}

<?php

namespace App\Support;

use App\Models\Setting;

/**
 * Limites e preços do avatar que o administrador muda em Administração > Formador IA (2026-12-30): minutos incluídos em
 * cada curso, aviso ao aluno, tentativas dos testes com avatar e pacotes de minutos à venda. Sem nada guardado, valem os
 * de config/services.php.
 */
class AvatarRules
{
    private const KEY = 'avatar_rules';

    /** Máximo de tentativas numa avaliação com avatar, para o administrador e para o formador (decisão de 2026-12-30). */
    public const MAX_ATTEMPTS = 3;

    /** IVA e comissão do pagamento (easypay, contas novas até 2027-03-31), só para estimar quanto sobra de um pacote. */
    public const FEES = ['vat' => 0.23, 'feeFixed' => 0.20, 'feeRate' => 0.012];

    /** @return array{course_minutes: int, warn: int, attempts: int, packs: list<array{minutes: int, price: float}>} */
    public static function all(): array
    {
        // Lido em quase todas as páginas do aluno: uma só consulta por pedido
        if (! app()->bound(self::class.':saved')) {
            app()->instance(self::class.':saved', Setting::find(self::KEY)?->value ?? []);
        }
        $saved = app(self::class.':saved');
        $default = config('services.tavus');
        $packs = $saved['packs'] ?? collect($default['packs'] ?? [])->map(fn ($price, $minutes) => compact('minutes', 'price'))->values()->all();

        return [
            'course_minutes' => max(0, (int) ($saved['course_minutes'] ?? $default['course_minutes'] ?? 30)),
            'warn' => max(0, (int) ($saved['warn'] ?? $default['warn_minutes'] ?? 5)),
            'attempts' => self::attempts($saved['attempts'] ?? $default['test_attempts'] ?? null),
            'packs' => collect($packs)->map(fn ($p) => ['minutes' => (int) $p['minutes'], 'price' => (float) $p['price']])->sortBy('minutes')->values()->all(),
        ];
    }

    /** Entre 1 e o máximo; sem valor, o máximo. */
    public static function attempts(mixed $n): int
    {
        return min(self::MAX_ATTEMPTS, (int) $n ?: self::MAX_ATTEMPTS);
    }

    public static function save(array $rules): void
    {
        Setting::updateOrCreate(['key' => self::KEY], ['value' => array_intersect_key($rules, array_flip(['course_minutes', 'warn', 'attempts', 'packs']))]);
        app()->forgetInstance(self::class.':saved');
    }
}

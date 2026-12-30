<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Support\Carbon;

/**
 * Pedido: nasce no formulário de contactos, num pedido de alteração do team leader
 * ou numa compra a título pessoal. É gerido pelos Gestores de Cursos em "Pedidos".
 */
class ContactRequest extends Model
{
    public const TYPES = [
        'empresa' => 'Empresa',
        'particular' => 'Particular',
    ];

    public const KINDS = [
        'esclarecimento' => 'Esclarecimento',
        'compra' => 'Compra de curso',
        'minutos' => 'Compra de minutos de avatar',
        'alteracao' => 'Alteração de equipa',
    ];

    public const TEAM_SIZES = [
        '1-5' => '1 – 5',
        '6-20' => '6 – 20',
        '21-50' => '21 – 50',
        '50+' => 'Mais de 50',
    ];

    /** Percurso de um pedido de compra; os outros tipos usam só Novo / Em esclarecimento / Concluído / Cancelado. */
    public const STATUSES = [
        'novo' => 'Novo',
        'em_esclarecimento' => 'Em esclarecimento',
        'aguardar_pagamento' => 'A aguardar pagamento',
        'pago' => 'Pago',
        'equipa_criada' => 'Equipa criada',
        'concluido' => 'Concluído',
        'cancelado' => 'Cancelado',
    ];

    /** Rótulos para mostrar (as constantes ficam em português; traduz-se aqui, na língua de quem vê). */
    public static function labels(array $map): array
    {
        return array_map(fn ($label) => __($label), $map);
    }

    public const OPEN = ['novo', 'em_esclarecimento', 'aguardar_pagamento', 'pago', 'equipa_criada'];

    /** Estados em que uma compra pessoal ou de minutos ainda se pode autorizar. */
    public const AUTHORIZABLE = ['aguardar_pagamento', 'pago'];

    public const CHANGE_TYPES = [
        'adicionar' => 'Adicionar pessoa',
        'retirar' => 'Retirar pessoa',
        'lugares' => 'Mais lugares (pack de 10)',
        'curso' => 'Novo curso',
        'outro' => 'Outro',
    ];

    protected $fillable = [
        'kind',
        'minutes', // minutos de avatar de uma compra "minutos" (servem só no curso do pedido)
        'amount', // preço pago (compra pessoal), para a receita não mudar quando o preço do curso muda
        'payment_ref', // referência do pagamento, escrita pelo gestor ao autorizar
        'is_test', // compra fictícia (easypay em modo de teste): não conta para a receita
        'type',
        'name',
        'email',
        'phone',
        'company',
        'nif',
        'team_size',
        'course_id',
        'packs',
        'people',
        'change_type',
        'company_id',
        'user_id',
        'assigned_to',
        'message',
        'consent_at',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'consent_at' => 'datetime',
            'nif' => 'encrypted', // cifrado na base de dados (2026-12-17)
            'people' => 'array',
            'packs' => 'integer',
            'minutes' => 'integer',
            'is_test' => 'boolean',
        ];
    }

    /** O título do curso fica guardado no pedido (como o valor): o registo da compra não muda quando o curso muda de nome. */
    protected static function booted(): void
    {
        static::saving(function (ContactRequest $r) {
            if ($r->isDirty('course_id')) {
                $r->course_title = $r->course_id ? Course::withTrashed()->whereKey($r->course_id)->value('title') : null;
            }
        });
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    /** Equipa a que o pedido diz respeito (alterações) ou que foi criada a partir dele. */
    public function team(): BelongsTo
    {
        return $this->belongsTo(Company::class, 'company_id');
    }

    public function requester(): BelongsTo
    {
        return $this->belongsTo(User::class, 'user_id');
    }

    /** Prazo da equipa, em dias úteis: responder a um pedido novo, e dar seguimento aos outros (lote 9, 2026-12-29). */
    public const ANSWER_DAYS = 1;

    public const FOLLOW_UP_DAYS = 3;

    /**
     * Até quando a equipa devia tratar o pedido. Sem prazo: à espera do pagamento do cliente, equipa já criada e fechados.
     * Os feriados contam como dias úteis.
     */
    public function dueAt(): ?Carbon
    {
        if ($this->status === 'novo') {
            return $this->created_at?->copy()->addWeekdays(self::ANSWER_DAYS);
        }
        if (! in_array($this->status, ['em_esclarecimento', 'pago'], true)) {
            return null;
        }
        // Última novidade: a última mudança do pedido ou a última mensagem. Ficar com o pedido não conta (takeBy).
        $last = collect([$this->updated_at, $this->messages->max('created_at')])->filter()->max();

        return $last ? Carbon::parse($last)->addWeekdays(self::FOLLOW_UP_DAYS) : null;
    }

    public function isLate(): bool
    {
        return (bool) $this->dueAt()?->isPast();
    }

    /** Fica com o pedido. Não mexe na data da última mudança, para um pedido atrasado não deixar de o ser. */
    public function takeBy(User $user): void
    {
        $this->timestamps = false;
        $this->forceFill(['assigned_to' => $user->id])->save();
        $this->timestamps = true;
    }

    /** Compra pessoal ou de minutos que envolve dinheiro: só se autoriza com a referência do pagamento. */
    public function needsPayment(): bool
    {
        // Pedidos antigos não têm o preço guardado (amount vazio): conta como pago
        return $this->kind === 'minutos'
            || ($this->kind === 'compra' && $this->type === 'particular' && ($this->amount === null || (float) $this->amount > 0));
    }

    public function assignee(): BelongsTo
    {
        return $this->belongsTo(User::class, 'assigned_to');
    }

    public function messages(): HasMany
    {
        return $this->hasMany(RequestMessage::class)->oldest();
    }
}

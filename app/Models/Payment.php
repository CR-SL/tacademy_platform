<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Concerns\HasUlids;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

/**
 * Um pagamento de um curso ou de minutos de avatar, feito na plataforma (easypay).
 *
 * aberto: a escolher como pagar, ou à espera do MB WAY · referencia: há uma referência Multibanco por pagar ·
 * pago · falhou: pode tentar outra vez · rever: entrou dinheiro que não bate certo, a equipa tem de ver.
 */
class Payment extends Model
{
    use HasUlids;

    public const OPEN = ['aberto', 'referencia', 'falhou'];

    public const METHODS = ['MBW' => 'MB WAY', 'CC' => 'Cartão', 'MB' => 'Multibanco'];

    protected $fillable = [
        'user_id', 'course_id', 'contact_request_id', 'kind', 'minutes', 'amount', 'is_test', 'status', 'method',
        'checkout_id', 'payment_id', 'entity', 'reference', 'expires_at', 'paid_at', 'note',
    ];

    protected function casts(): array
    {
        return ['minutes' => 'integer', 'amount' => 'decimal:2', 'is_test' => 'boolean', 'expires_at' => 'datetime', 'paid_at' => 'datetime'];
    }

    public function uniqueIds(): array
    {
        return ['ulid'];
    }

    public function getRouteKeyName(): string
    {
        return 'ulid';
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class);
    }

    public function request(): BelongsTo
    {
        return $this->belongsTo(ContactRequest::class, 'contact_request_id');
    }

    /** Referência Multibanco que ainda se pode pagar. */
    public function hasLiveReference(): bool
    {
        return $this->status === 'referencia' && (! $this->expires_at || $this->expires_at->isFuture());
    }

    /** A referência por pagar de uma pessoa: [id do curso => ulid do pagamento]. */
    public static function waiting(int $userId, string $kind): \Illuminate\Support\Collection
    {
        return static::where('user_id', $userId)->where('kind', $kind)->where('status', 'referencia')
            ->where(fn ($q) => $q->whereNull('expires_at')->orWhere('expires_at', '>', now()))->pluck('ulid', 'course_id');
    }
}

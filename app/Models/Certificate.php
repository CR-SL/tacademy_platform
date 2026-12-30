<?php

namespace App\Models;

use App\Models\Concerns\HasUlid;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Support\Str;

/**
 * Certificado de conclusão de um curso. Guarda os nomes do dia em que saiu (pessoa, curso e formador): o PDF
 * (CertificatePdf) e a página pública de confirmação leem daqui, por isso dizem sempre o mesmo.
 */
class Certificate extends Model
{
    use HasUlid;

    public $timestamps = false;

    protected $fillable = ['user_id', 'course_id', 'person_name', 'course_title', 'trainer_name', 'certificate_number', 'status', 'issued_at', 'expires_at', 'revoked_at', 'pdf_url'];

    protected $hidden = ['email_hash'];

    protected static function booted(): void
    {
        static::creating(function (Certificate $c) {
            $c->person_name ??= $c->user?->name;
            $c->course_title ??= $c->course?->title;
            $c->trainer_name ??= $c->course?->instructor?->name;
        });
    }

    protected function casts(): array
    {
        return ['issued_at' => 'datetime', 'expires_at' => 'datetime', 'revoked_at' => 'datetime', 'account_erased_at' => 'datetime'];
    }

    /** Também o curso apagado: quem o concluiu mantém o certificado. */
    public function course(): BelongsTo
    {
        return $this->belongsTo(Course::class)->withTrashed();
    }

    /** Também a conta desativada ou apagada: o certificado continua a existir. */
    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class)->withTrashed();
    }

    /** Certificado válido com este código, escrito de qualquer maneira (maiúsculas, espaços). */
    public static function findValid(string $code): ?self
    {
        return self::where('certificate_number', self::cleanCode($code))->where('status', 'valid')->first();
    }

    public static function cleanCode(string $code): string
    {
        return Str::upper(preg_replace('/\s+/', '', $code));
    }

    /** Página pública onde qualquer pessoa confirma este certificado (o QR do PDF e o «Copiar link»). */
    public function publicUrl(): string
    {
        return rtrim((string) config('app.url'), '/').'/certificado/'.$this->certificate_number;
    }

    /** «18 de dezembro de 2026», na língua que estiver ligada. */
    public function issuedDate(): string
    {
        return (string) $this->issued_at?->translatedFormat(app()->getLocale() === 'en' ? 'j F Y' : 'j \d\e F \d\e Y');
    }

    /** A conta foi apagada e a pessoa escolheu guardar os certificados. */
    public function isKept(): bool
    {
        return $this->account_erased_at !== null;
    }

    /**
     * «Impressão digital» do email de quem apagou a conta: serve para confirmar que um email é o mesmo, mas não dá para
     * saber qual é. Usa a APP_KEY; se ela mudar, a antiga tem de ficar em APP_PREVIOUS_KEYS.
     */
    public static function emailHash(string $email, ?string $key = null): string
    {
        return hash_hmac('sha256', Str::lower(trim($email)), 'certificado|'.($key ?? config('app.key')));
    }

    /** @return string[] com a chave de hoje e com as anteriores */
    public static function emailHashes(string $email): array
    {
        return array_map(fn ($key) => self::emailHash($email, $key), [config('app.key'), ...config('app.previous_keys', [])]);
    }

    /** Os certificados válidos de quem usa este email ou o usava quando apagou a conta. */
    public function scopeOfEmail(Builder $query, string $email): void
    {
        $query->where('status', 'valid')->where(fn (Builder $q) => $q
            ->whereIn('email_hash', self::emailHashes($email))
            ->orWhereIn('user_id', User::withTrashed()->where('email', Str::lower(trim($email)))->select('id')));
    }
}

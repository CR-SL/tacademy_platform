<?php

namespace App\Models;

use App\Models\Concerns\HasUlid;
use App\Rules\Nif;
use Database\Factories\UserFactory;
use Illuminate\Contracts\Auth\MustVerifyEmail;
use Illuminate\Contracts\Translation\HasLocalePreference;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;

/**
 * MustVerifyEmail: quem cria conta tem de confirmar o email antes de usar a plataforma (o middleware `verified`
 * das rotas passa a funcionar). Sem isto, qualquer pessoa podia criar a conta com o email de outra e receber os
 * cursos quando esse email fosse incluído numa equipa. As contas criadas pela gestão ficam confirmadas quando a
 * pessoa define a palavra-passe pelo link do convite (NewPasswordController), porque esse link chegou ao email dela.
 */
class User extends Authenticatable implements HasLocalePreference, MustVerifyEmail
{
    /** @use HasFactory<UserFactory> */
    use HasFactory, HasUlid, Notifiable, SoftDeletes;

    protected $fillable = [
        'company_id',
        'role_id',
        'name',
        'email',
        'password',
        'phone',
        'nif',
        'avatar_url',
        'theme',
        'email_reminders',
        'last_active_at',
    ];

    protected $hidden = [
        'password',
        'remember_token',
        'panel_layouts',
    ];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'last_active_at' => 'datetime',
            'password' => 'hashed',
            'panel_layouts' => 'array',
            'email_reminders' => 'boolean',
            'erased_at' => 'datetime',
            'nif' => 'encrypted', // cifrado na base de dados (2026-12-17)
        ];
    }

    /** Telefone (obrigatório) e NIF (opcional; só é pedido ao comprar), iguais no registo e no perfil. */
    public static function contactRules(): array
    {
        return [
            'phone' => ['required', 'string', 'max:30', function ($attribute, $value, $fail) {
                if (! preg_match('/^\+?[\d\s().\-]+$/', $value) || strlen(preg_replace('/\D/', '', $value)) < 9) {
                    $fail(__('Este número de telefone não é válido.'));
                }
            }],
            'nif' => ['nullable', 'string', 'max:30', new Nif],
        ];
    }

    /** Os valores de contactRules já arrumados para guardar. */
    public static function contactValues(array $data): array
    {
        $phone = trim(preg_replace('/\s+/', ' ', (string) ($data['phone'] ?? '')));

        return ['phone' => $phone === '' ? null : $phone, 'nif' => Nif::normalize($data['nif'] ?? null)];
    }

    /**
     * Comprar (cursos com valor, pacotes do avatar) pede o NIF, para a fatura. Quem ainda não o tem no perfil
     * indica-o no pedido de compra (campo nif) e fica guardado; sem um NIF válido, a compra não avança.
     */
    public function ensureNif(\Illuminate\Http\Request $request): void
    {
        if ($this->nif) return;
        $nif = $request->validate(
            ['nif' => ['required', 'string', 'max:30', new Nif]],
            ['nif.required' => __('Para comprar, indica o teu NIF.')],
        )['nif'];
        $this->update(['nif' => Nif::normalize($nif)]);
    }

    /** A própria pessoa apagou a conta (RGPD, ver AccountEraser): sem dados pessoais e não se reativa. */
    public function isErased(): bool
    {
        return $this->erased_at !== null;
    }

    /** Pode apagar a própria conta nas Definições: só alunos (os outros perfis têm cursos e trabalho ligados à conta). */
    public function canEraseOwnAccount(): bool
    {
        return $this->hasRole('aluno');
    }

    // Relações

    public function role(): BelongsTo
    {
        return $this->belongsTo(Role::class);
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function enrollments(): HasMany
    {
        return $this->hasMany(Enrollment::class);
    }

    /** Cursos «Brevemente» de que a pessoa pediu aviso. */
    public function waitingFor(): BelongsToMany
    {
        return $this->belongsToMany(Course::class, 'course_waitlist')->withPivot('notified_at')->withTimestamps();
    }

    // Papéis / autorização

    public function hasRole(string $name): bool
    {
        return $this->role?->name === $name;
    }

    /** Língua dos emails e notificações enviados a esta pessoa (a da plataforma, ou o português). */
    public function preferredLocale(): string
    {
        return $this->locale ?: config('app.locale', 'pt');
    }

    public function isAdmin(): bool
    {
        return $this->hasRole('admin');
    }

    /** Pode fazer isto? (Administração › Permissões; o admin pode sempre) */
    public function canDo(string $permission): bool
    {
        return $this->isAdmin() || in_array($permission, $this->role?->permissionKeys() ?? [], true);
    }

    /** Quem trata pedidos (sino dos pedidos, pré-visualizar cursos). */
    public function isCourseStaff(): bool
    {
        return $this->canDo('pedidos');
    }

    public function isTeamLeader(): bool
    {
        return $this->hasRole('team_leader') && $this->company_id !== null;
    }

    /**
     * Navegação "só o seu trabalho" (opção D, 2026-11-09): formador, gestor de cursos e admin
     * não têm a parte do aluno na barra. Aluno e team leader ficam como estavam.
     */
    public function worksOnly(): bool
    {
        return in_array($this->role?->name, ['formador', 'gestor_cursos', 'admin'], true);
    }

    /**
     * Início de trabalho (2026-11-10): formador, gestor de cursos ou admin com pelo menos uma
     * permissão de trabalho. Sem nenhuma (permissões retiradas), fica com o Início do aluno.
     */
    public function hasWork(): bool
    {
        return $this->worksOnly() && collect(['estatisticas', 'pessoas', 'pedidos', 'equipas', 'cursos.todos', 'cursos.criar'])
            ->contains(fn ($p) => $this->canDo($p));
    }

    /**
     * Caixas de aprender no Início: quem tem "Fazer cursos" ou, sem nenhuma permissão de trabalho,
     * quem ficaria sem caixas (o mesmo que a barra faz). O admin tem todas as permissões, mas não é
     * aluno: o Início dele (e o menu "Painéis visíveis") fica só com o trabalho (2026-11-13).
     */
    public function learns(): bool
    {
        return ($this->canDo('aprender') && ! $this->isAdmin()) || ! $this->hasWork();
    }

    /** Primeira página depois de entrar (e do logótipo): o Início, igual para todos (cada um vê as suas caixas). */
    public function homeUrl(): string
    {
        return '/dashboard';
    }
}

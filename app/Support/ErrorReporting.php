<?php

namespace App\Support;

use App\Mail\ErrorAlert;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Mail;
use Illuminate\Support\Str;
use Throwable;

/**
 * Erros do servidor (2026-12-17):
 * - cada erro tem um código curto (ERR-7F3A2C) que vai para o registo e aparece na página de erro, para o cliente
 *   o poder enviar ao suporte e o dev o encontrar nos registos;
 * - o dev recebe um email (ERROR_MAIL_TO), no máximo um por hora para o mesmo erro.
 * Os erros "normais" (404, 403, sessão expirada, validação) não são reportados, por isso não geram email.
 */
class ErrorReporting
{
    public const MAIL_EVERY_MINUTES = 60;

    /** O código deste pedido (o mesmo no registo, na página de erro e no email). */
    public static function ref(): string
    {
        $request = app()->bound('request') ? request() : null;
        if ($request && $ref = $request->attributes->get('error_ref')) {
            return $ref;
        }
        $ref = 'ERR-'.Str::upper(Str::random(6));
        $request?->attributes->set('error_ref', $ref);

        return $ref;
    }

    /** A página deste endereço pede conta (para a sessão expirada mandar para o login em vez de voltar atrás). */
    public static function needsLogin(string $url): bool
    {
        try {
            $route = app('router')->getRoutes()->match(\Illuminate\Http\Request::create($url));
        } catch (Throwable) {
            return false;
        }

        return collect($route->gatherMiddleware())->contains(fn ($m) => is_string($m) && ($m === 'auth' || str_starts_with($m, 'auth:')));
    }

    /** Email ao dev. Nunca deixa a falha do envio estragar a resposta ao cliente. */
    public static function notify(Throwable $e): void
    {
        $to = config('tacademy.error_mail_to');
        if (! $to) {
            return;
        }
        try {
            // O mesmo erro (tipo, ficheiro e linha) só gera um email por hora
            $key = 'error-mail:'.sha1(get_class($e).'|'.$e->getFile().'|'.$e->getLine());
            if (! Cache::add($key, true, now()->addMinutes(self::MAIL_EVERY_MINUTES))) {
                return;
            }
            Mail::to(array_map('trim', explode(',', $to)))->send(new ErrorAlert(self::details($e)));
        } catch (Throwable) {
            // Sem email (Resend em baixo, cache em falta…): o erro continua no registo
        }
    }

    /**
     * A mensagem do erro sem dados pessoais. Os erros da base de dados trazem os valores que se tentaram gravar
     * (nome, email, NIF, texto…): no email vai só o código do erro e a instrução SQL com «?» no lugar dos valores.
     * Nas outras mensagens, emails e números compridos (NIF, telefone) ficam tapados. O registo do servidor tem o erro completo.
     */
    public static function safeMessage(Throwable $e): string
    {
        if ($e instanceof \Illuminate\Database\QueryException) {
            $reason = $e->errorInfo[2] ?? '';
            // «Duplicate entry 'ana@x.pt' for key …» e «Incorrect … value: '…'» também levam o valor
            $reason = preg_replace("/'[^']*'(?= for key| for column)|value: '[^']*'/", "'…'", $reason);

            return 'SQLSTATE '.$e->getCode().($reason ? ': '.$reason : '').' · SQL: '.$e->getSql();
        }

        return preg_replace(['/[^\s@\'"<>]+@[^\s@\'"<>]+\.[a-z]{2,}/i', '/\d{6,}/'], ['[email]', '[número]'], $e->getMessage());
    }

    /** O que o email leva: sem dados do formulário (palavras-passe, NIF…) nem a query do endereço. */
    public static function details(Throwable $e): array
    {
        // Nos testes a "consola" é um pedido verdadeiro; num comando artisan ou tarefa agendada não há pedido
        $request = app()->runningInConsole() && ! app()->runningUnitTests() ? null : request();
        $user = $request?->user();
        $base = base_path().DIRECTORY_SEPARATOR;
        $trace = collect($e->getTrace())
            ->filter(fn ($f) => isset($f['file']) && ! str_contains($f['file'], DIRECTORY_SEPARATOR.'vendor'.DIRECTORY_SEPARATOR))
            ->take(10)
            ->map(fn ($f) => str_replace($base, '', $f['file']).':'.$f['line'].'  '.($f['class'] ?? '').($f['type'] ?? '').($f['function'] ?? ''))
            ->values()->all();

        return [
            'ref' => self::ref(),
            'when' => now()->format('Y-m-d H:i:s'),
            'env' => app()->environment(),
            'class' => get_class($e),
            'message' => Str::limit(self::safeMessage($e), 500),
            'where' => str_replace($base, '', $e->getFile()).':'.$e->getLine(),
            'request' => $request ? $request->method().' '.$request->url() : 'consola / tarefa agendada',
            'user' => $user ? '#'.$user->id.' ('.($user->role?->name ?? 'sem papel').')' : 'sem sessão',
            'trace' => $trace,
            'every' => self::MAIL_EVERY_MINUTES,
        ];
    }
}

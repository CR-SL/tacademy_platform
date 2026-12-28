<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use RuntimeException;

/**
 * Vídeos das aulas no Bunny Stream (2026-12-23), em alternativa ao nosso servidor. https://docs.bunny.net/stream
 *
 * - Desligado por defeito. Liga-se no .env com VIDEO_STORAGE=bunny e as quatro chaves BUNNY_*: a partir daí o
 *   formador escolhe, em cada vídeo NOVO, o Bunny (já selecionado) ou a plataforma. Os que já estão no nosso servidor continuam a tocar de lá; as duas formas convivem.
 *   Ao voltar a VIDEO_STORAGE=servidor, os que estão no Bunny continuam a tocar enquanto as chaves lá estiverem.
 * - O vídeo vai do browser do formador direto para o Bunny (protocolo TUS), com uma assinatura feita aqui: não passa
 *   pelo nosso servidor e a chave da API nunca sai dele.
 * - A aula guarda "bunny:<guid>" em content_url. O aluno recebe um endereço assinado que expira, só depois de a
 *   página da aula confirmar o acesso (LessonController). Toca no nosso leitor (HLS, várias qualidades).
 */
class BunnyStream
{
    public const PREFIX = 'bunny:';

    /** Validade do endereço do vídeo: chega para uma aula aberta o dia inteiro. */
    public const PLAY_HOURS = 12;

    /** Tempo para o formador acabar de enviar o ficheiro. */
    public const UPLOAD_HOURS = 6;

    private const API = 'https://video.bunnycdn.com';

    /** As quatro chaves estão no .env? A de segurança é obrigatória: sem ela qualquer pessoa com o link via o vídeo. */
    public static function configured(): bool
    {
        foreach (['library_id', 'api_key', 'cdn_host', 'token_key'] as $key) {
            if (blank(config("services.bunny.$key"))) return false;
        }

        return true;
    }

    /** O formador pode pôr vídeos novos no Bunny? (com isto ligado, escolhe em cada um: Bunny ou plataforma) */
    public static function active(): bool
    {
        return config('tacademy.video_storage') === 'bunny' && self::configured();
    }

    /** O guid de "bunny:<guid>", ou null se o link não for de um vídeo no Bunny. */
    public static function guid(?string $url): ?string
    {
        return preg_match('/^'.self::PREFIX.'([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})$/', (string) $url, $m) ? $m[1] : null;
    }

    /**
     * Cria o vídeo no Bunny e devolve o que o browser precisa para enviar o ficheiro.
     *
     * @return array{url: string, guid: string, endpoint: string, headers: array<string, string>}
     */
    public function createUpload(string $title): array
    {
        $res = $this->send(fn (PendingRequest $http) => $http->post($this->path(), ['title' => $title]));
        $guid = strtolower((string) $res->json('guid'));
        if (! self::guid(self::PREFIX.$guid)) {
            throw new RuntimeException('Resposta do Bunny sem o guid do vídeo.');
        }
        $library = (string) config('services.bunny.library_id');
        $expires = (string) now()->addHours(self::UPLOAD_HOURS)->timestamp;

        return [
            'url' => self::PREFIX.$guid,
            'guid' => $guid,
            'endpoint' => self::API.'/tusupload',
            'headers' => [
                'AuthorizationSignature' => hash('sha256', $library.config('services.bunny.api_key').$expires.$guid),
                'AuthorizationExpire' => $expires,
                'LibraryId' => $library,
                'VideoId' => $guid,
            ],
        ];
    }

    /**
     * Em que ponto está o vídeo: o Bunny demora a preparar as várias qualidades depois do envio.
     *
     * @return array{state: 'preparing'|'ready'|'failed', progress: int}
     */
    public function status(string $guid): array
    {
        $res = $this->send(fn (PendingRequest $http) => $http->get($this->path($guid)));

        return [
            // 0 criado, 1 enviado, 2 a processar, 3 a converter, 4 pronto, 5 erro, 6 envio falhou, 7 e 8 pronto a pedido
            'state' => match ((int) $res->json('status')) {
                4, 8 => 'ready',
                5, 6 => 'failed',
                default => 'preparing',
            },
            'progress' => (int) $res->json('encodeProgress'),
        ];
    }

    /** Apaga o vídeo no Bunny. Nunca falha para quem chama: se o Bunny não responder, fica no registo. */
    public function delete(string $guid): void
    {
        if (! self::configured()) {
            Log::warning('Vídeo por apagar no Bunny: faltam as chaves BUNNY_*', ['guid' => $guid]);

            return;
        }
        try {
            $this->send(fn (PendingRequest $http) => $http->delete($this->path($guid)));
        } catch (RuntimeException $e) {
            Log::warning('Vídeo por apagar no Bunny', ['guid' => $guid, 'error' => $e->getMessage()]);
        }
    }

    /**
     * Endereço assinado do vídeo. A assinatura vale para a pasta do vídeo (a lista e todos os pedaços) e vai no
     * caminho, para o leitor a levar em cada pedaço.
     * https://docs.bunny.net/cdn/security/token-authentication/advanced
     */
    public static function playbackUrl(string $guid): ?string
    {
        if (! self::configured()) return null;

        $folder = "/$guid/";
        $expires = now()->addHours(self::PLAY_HOURS)->timestamp;
        $hash = hash_hmac('sha256', $folder.$expires.'token_path='.$folder, (string) config('services.bunny.token_key'), true);
        $token = 'HS256-'.rtrim(strtr(base64_encode($hash), '+/', '-_'), '=');

        return 'https://'.self::host()."/bcdn_token=$token&expires=$expires&token_path=".rawurlencode($folder).$folder.'playlist.m3u8';
    }

    /** O domínio dos vídeos, mesmo que no .env tenha ficado com https:// ou uma barra no fim. */
    private static function host(): string
    {
        return rtrim(preg_replace('#^https?://#i', '', trim((string) config('services.bunny.cdn_host'))), '/');
    }

    private function path(string $guid = ''): string
    {
        return self::API.'/library/'.rawurlencode((string) config('services.bunny.library_id')).'/videos'.($guid ? '/'.rawurlencode($guid) : '');
    }

    /** Erros do Bunny viram RuntimeException com uma mensagem curta; a chave nunca entra nos registos. */
    private function send(callable $call): \Illuminate\Http\Client\Response
    {
        try {
            $res = $call(Http::withHeaders(['AccessKey' => (string) config('services.bunny.api_key')])->acceptJson()->asJson()->timeout(20));
        } catch (ConnectionException $e) {
            Log::warning('Bunny sem resposta', ['error' => $e->getMessage()]);
            throw new RuntimeException('O Bunny não respondeu.', 0, $e);
        }
        if ($res->failed()) {
            Log::warning('Bunny recusou o pedido', ['status' => $res->status(), 'body' => mb_substr($res->body(), 0, 500)]);
            throw new RuntimeException('O Bunny recusou o pedido ('.$res->status().').');
        }

        return $res;
    }
}

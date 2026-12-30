<?php

namespace App\Services;

use App\Models\ContactRequest;
use App\Models\Course;
use App\Models\Payment;
use App\Models\User;
use Illuminate\Http\Client\PendingRequest;
use Illuminate\Http\Client\RequestException;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

/**
 * Pagamentos com a easypay (Checkout): cria o formulário, confirma o pagamento e dá o curso ou os minutos.
 *
 * A regra: o acesso só abre com o que a API da easypay responde às nossas chaves. O que o browser ou um aviso
 * dizem serve apenas para ir perguntar outra vez (sync).
 */
class EasypayPayments
{
    public function __construct(private Purchases $purchases, private TeamService $teams) {}

    /** O modo ligado: test, live, ou null (desligado, ou sem chaves). */
    public static function mode(): ?string
    {
        $mode = config('easypay.mode');

        return in_array($mode, ['test', 'live'], true) && config('easypay.account_id') && config('easypay.api_key') ? $mode : null;
    }

    /** Esta pessoa paga na plataforma? Em teste, só as contas escolhidas (EASYPAY_TESTERS). */
    public static function enabledFor(?User $user): bool
    {
        return $user && match (self::mode()) {
            'live' => true,
            'test' => in_array(mb_strtolower($user->email), config('easypay.testers'), true),
            default => false,
        };
    }

    /** Começa uma compra, ou retoma a que ficou a meio (mesmo curso, mesmos minutos, mesmo preço). */
    public function start(User $user, Course $course, float $amount, ?int $minutes = null): Payment
    {
        $what = [
            'user_id' => $user->id, 'course_id' => $course->id, 'kind' => $minutes ? 'minutos' : 'compra', 'minutes' => $minutes,
            'amount' => number_format($amount, 2, '.', ''), 'is_test' => self::mode() === 'test',
        ];

        // Uma linha por utilizador de cada vez: dois cliques não criam dois pagamentos
        return DB::transaction(function () use ($user, $what) {
            User::whereKey($user->id)->lockForUpdate()->first();

            return Payment::where($what)->whereIn('status', Payment::OPEN)->latest('id')->first() ?? Payment::create($what + ['status' => 'aberto']);
        });
    }

    /**
     * Um formulário novo da easypay (dura 30 minutos). O anterior é anulado primeiro, para não haver duas formas de
     * pagar a mesma compra. Devolve null quando afinal já está paga.
     */
    public function session(Payment $payment): ?array
    {
        $this->sync($payment);
        if (! in_array($payment->status, Payment::OPEN, true)) return null;
        $this->cancel($payment);

        $user = $payment->user;
        $title = $this->title($payment);
        $value = (float) $payment->amount;
        $phone = preg_replace('/^(\+|00)?351/', '', preg_replace('/[^\d+]/', '', (string) $user->phone));
        $res = $this->http($payment)->post('/checkout', [
            'type' => ['single'],
            'payment' => [
                'methods' => config('easypay.methods'),
                'type' => 'sale',
                'currency' => 'EUR',
                'key' => $payment->ulid,
                'capture' => ['descriptive' => mb_substr('t.academy '.$title, 0, 100), 'transaction_key' => $payment->ulid],
                'multibanco' => ['expiration_time' => now()->addDays(config('easypay.reference_days'))->utc()->format('Y-m-d\TH:i:s\Z')],
                'notification' => ['customer_method_instructions_email' => true], // a easypay envia a referência por email
            ],
            'order' => ['key' => $payment->ulid, 'value' => $value, 'items' => [['description' => mb_substr($title, 0, 150), 'quantity' => 1, 'key' => $payment->ulid, 'value' => $value]]],
            // Só o que o pagamento precisa. O NIF fica connosco (é para a fatura).
            'customer' => array_filter([
                'name' => $user->name, 'email' => $user->email, 'key' => $user->ulid, 'language' => strtoupper(app()->getLocale()),
                'phone' => preg_match('/^9\d{8}$/', $phone) ? $phone : null,
                'phone_indicative' => preg_match('/^9\d{8}$/', $phone) ? '+351' : null,
            ]),
        ])->throw()->json();

        $payment->update([
            'checkout_id' => $res['id'], 'status' => 'aberto', 'payment_id' => null, 'method' => null,
            'entity' => null, 'reference' => null, 'expires_at' => null,
        ]);

        return ['id' => $res['id'], 'session' => $res['session'], 'config' => $res['config'] ?? null];
    }

    /** Pergunta à easypay como está este pagamento e atualiza-o. */
    public function sync(Payment $payment): Payment
    {
        if (! $payment->checkout_id || $payment->paid_at || $payment->is_test !== (self::mode() === 'test')) return $payment;

        // Sempre pelo formulário atual: ao tentar outra vez, o aluno pode ter criado outro pagamento nele
        $res = $this->http($payment)->get("/checkout/{$payment->checkout_id}");
        $id = $res->status() === 404 ? $payment->payment_id : $res->throw()->json('payment.id');
        if ($id) {
            $res = $this->http($payment)->get("/single/$id");
            if ($res->status() !== 404) $this->apply($payment, $res->throw()->json());
        }

        return $payment;
    }

    /** Aviso da easypay: vai buscar o pagamento à API e trata-o. Avisos de coisas que não são nossas são ignorados. */
    public function notified(array $body): void
    {
        $id = (string) ($body['id'] ?? '');
        if (! preg_match('/^[0-9a-f-]{36}$/i', $id) || ! ($mode = self::mode())) return;
        if (in_array($body['type'] ?? null, ['refund', 'chargeback'], true)) {
            Log::warning('easypay: devolução ou contestação, a ver pela equipa', ['type' => $body['type'], 'id' => $id, 'status' => $body['status'] ?? null]);
            if ($body['type'] === 'refund') return; // o id é o da devolução, não o do pagamento
        }

        $res = $this->client($mode)->get("/single/$id");
        if ($res->status() === 404) return;
        $single = $res->throw()->json();
        $payment = Payment::where('is_test', $mode === 'test')->where(fn ($q) => $q->where('payment_id', $id)->orWhere('ulid', (string) ($single['key'] ?? '')))->first();
        if (! $payment) return;
        // Um aviso atrasado de um formulário já anulado não muda nada, a não ser que afinal tenha sido pago
        ($single['payment_status'] ?? null) === 'paid' || $payment->payment_id === $id ? $this->apply($payment, $single) : $this->sync($payment);
    }

    /** O estado vindo da API. Pago com o valor certo dá o acesso; outro valor fica para a equipa rever. */
    private function apply(Payment $payment, array $single): void
    {
        $id = (string) ($single['id'] ?? '');
        $method = strtoupper((string) data_get($single, 'method.type'));
        $status = $single['payment_status'] ?? null;

        if ($status === 'paid') {
            $this->paid($payment, $id, $method, $single);

            return;
        }
        if ($payment->paid_at) return;

        $reference = data_get($single, 'method.reference');
        $payment->update(['payment_id' => $id ?: null, 'method' => $method ?: null] + match (true) {
            in_array($status, ['failed', 'error', 'deleted'], true) => ['status' => 'falhou', 'entity' => null, 'reference' => null, 'expires_at' => null],
            $method === 'MB' && $reference => [
                'status' => 'referencia', 'entity' => data_get($single, 'method.entity'), 'reference' => $reference,
                'expires_at' => ! empty($single['expiration_time']) ? Carbon::parse($single['expiration_time'], 'Europe/Lisbon')->setTimezone(config('app.timezone')) : $payment->expires_at,
            ],
            default => ['status' => 'aberto'],
        });
    }

    private function paid(Payment $payment, string $id, string $method, array $single): void
    {
        $tell = null; // pedido que a equipa tem de ver
        $ready = DB::transaction(function () use ($payment, $id, $method, $single, &$tell) {
            $row = Payment::whereKey($payment->id)->lockForUpdate()->first();
            if ($row->paid_at) {
                // Dois pagamentos da mesma compra: não se dá nada em dobro, mas a equipa tem de devolver um
                if ($row->payment_id !== $id && ! str_contains((string) $row->note, $id)) {
                    $row->update(['note' => mb_substr("Pago duas vezes: devolver $id", 0, 255)]);
                    Log::critical('easypay: a mesma compra foi paga duas vezes', ['payment' => $row->ulid, 'easypay' => $id]);
                    $row->request?->messages()->create(['author' => 'easypay', 'body' => __('Esta compra foi paga duas vezes. É preciso devolver o pagamento :id.', ['id' => $id])]);
                    $tell = $row->request;
                }

                return $row->status === 'pago' ? $row : null;
            }

            // No Multibanco pode pagar-se outro valor: conta o que entrou, não o que se pediu
            $in = collect($single['transactions'] ?? [])->map(fn ($t) => data_get($t, 'values.paid'))->filter(fn ($v) => $v !== null);
            $cents = (int) round(100 * (float) ($in->isNotEmpty() ? $in->sum() : ($single['value'] ?? 0)));
            $user = $row->user_id ? User::find($row->user_id) : null;
            $problem = match (true) {
                $cents !== (int) round(100 * (float) $row->amount) || ($single['currency'] ?? 'EUR') !== 'EUR' => 'Valor recebido diferente: '.number_format($cents / 100, 2, ',', ' ').' €',
                ! $user || ! $row->course_id => 'A conta ou o curso já não existe',
                default => null,
            };
            $row->fill(['payment_id' => $id, 'method' => $method ?: null, 'paid_at' => now(), 'status' => $problem ? 'rever' : 'pago', 'note' => $problem]);
            if ($problem) {
                Log::critical('easypay: pagamento a rever', ['payment' => $row->ulid, 'easypay' => $id, 'problem' => $problem]);
            }
            if ($user && $row->course_id) {
                $request = $this->request($row, $user, $problem);
                $row->contact_request_id = $request->id;
                if ($problem) $tell = $request;
            }
            $row->save();

            return $problem ? null : $row;
        });
        $payment->refresh();
        if ($tell) $this->teams->notifyStaff($tell->load('course'));

        // Fora da transação: dá o curso ou os minutos e envia o email. Só o faz uma vez (ver Purchases::confirm);
        // se falhar a meio, o aviso seguinte volta a tentar.
        if ($ready && $ready->request && in_array($ready->request->status, ContactRequest::AUTHORIZABLE, true)) {
            $this->purchases->confirm($ready->request, $ready->request->payment_ref);
        }
    }

    /** O pedido, para Pedidos e a receita. Nasce já com a referência do pagamento; com um problema, fica em esclarecimento. */
    private function request(Payment $p, User $user, ?string $problem): ContactRequest
    {
        $method = Payment::METHODS[$p->method] ?? $p->method;

        return ContactRequest::create([
            'kind' => $p->kind, 'type' => 'particular', 'status' => $problem ? 'em_esclarecimento' : 'pago', 'minutes' => $p->minutes, 'course_id' => $p->course_id,
            'amount' => $p->amount, 'is_test' => $p->is_test,
            'payment_ref' => ($p->is_test ? 'TESTE · ' : '')."easypay · $method · {$p->payment_id}",
            'name' => $user->name, 'email' => $user->email, 'phone' => $user->phone, 'nif' => $user->nif, 'user_id' => $user->id,
            'message' => $problem ? __('Pagamento a rever: :problem. O acesso ainda não foi dado.', ['problem' => $problem]) : ($p->is_test ? __('Compra fictícia, feita em modo de teste.') : __('Compra paga na plataforma.')),
        ]);
    }

    /** Anula o formulário anterior e a referência ou o pedido MB WAY que ele criou. */
    private function cancel(Payment $payment): void
    {
        if (! $payment->checkout_id) return;
        foreach (array_filter([$payment->payment_id ? "/single/{$payment->payment_id}" : null, "/checkout/{$payment->checkout_id}"]) as $path) {
            $res = $this->http($payment)->delete($path);
            if ($res->serverError()) throw new RequestException($res);
            if ($res->failed() && $res->status() !== 404) Log::info('easypay: não foi possível anular', ['path' => $path, 'status' => $res->status()]);
        }
    }

    public function title(Payment $p): string
    {
        return $p->kind === 'minutos' ? __(':n minutos de avatar', ['n' => $p->minutes]) : (string) $p->course?->title;
    }

    private function http(Payment $payment): PendingRequest
    {
        return $this->client($payment->is_test ? 'test' : 'live');
    }

    private function client(string $mode): PendingRequest
    {
        return Http::baseUrl(config("easypay.api.$mode"))->acceptJson()->timeout(8)->connectTimeout(4)
            ->withHeaders(['AccountId' => config('easypay.account_id'), 'ApiKey' => config('easypay.api_key')]);
    }
}

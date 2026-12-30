<?php

namespace App\Http\Controllers;

use App\Models\Payment;
use App\Models\User;
use App\Rules\Nif;
use App\Services\EasypayPayments;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\RequestException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;
use Inertia\Response as Page;

/** Página de compra (easypay) e os avisos de pagamento. Ver EasypayPayments. */
class PaymentController extends Controller
{
    public function __construct(private EasypayPayments $easypay) {}

    public function show(Request $request, Payment $payment): Page
    {
        $this->own($request, $payment);
        $this->refreshQuietly($payment);
        $course = $payment->course()->withTrashed()->first();

        return Inertia::render('Checkout', [
            'purchase' => [
                'ulid' => $payment->ulid,
                'kind' => $payment->kind,
                'minutes' => $payment->minutes,
                'title' => $this->easypay->title($payment),
                'course' => $course?->title,
                'slug' => $course?->slug,
                'image' => $course?->thumbnail_url ?: (config('tacademy.course_images')[$course?->slug] ?? config('tacademy.course_image_fallback')),
                'amount' => (float) $payment->amount,
                'avatar' => (bool) $course?->avatar_enabled,
                'certificate' => (bool) $course?->certificate_enabled,
                'test' => $payment->is_test,
            ] + $this->state($payment),
            'packMinutes' => \App\Support\AvatarRules::all()['course_minutes'],
        ]);
    }

    /** Guarda o NIF no perfil (para a fatura). */
    public function nif(Request $request, Payment $payment): RedirectResponse
    {
        $this->own($request, $payment);
        $nif = $request->validate(['nif' => ['required', 'string', 'max:30', new Nif]], ['nif.required' => __('Para comprar, indica o teu NIF.')])['nif'];
        $request->user()->update(User::contactValues(['phone' => $request->user()->phone, 'nif' => $nif]));

        return back();
    }

    /** O formulário da easypay (dura 30 minutos). */
    public function session(Request $request, Payment $payment): JsonResponse
    {
        $this->own($request, $payment);
        abort_unless(EasypayPayments::enabledFor($request->user()) && $payment->is_test === (EasypayPayments::mode() === 'test'), 403);
        if ($payment->kind === 'compra') {
            $enrollment = $request->user()->enrollments()->where('course_id', $payment->course_id)->first();
            abort_if($enrollment && ! $enrollment->isExpired(), 409, __('Já tens acesso a este curso.'));
        }
        abort_unless($request->user()->nif, 422, __('Para comprar, indica o teu NIF.'));
        try {
            $manifest = $this->easypay->session($payment);
        } catch (ConnectionException|RequestException $e) {
            Log::error('easypay: não abriu o formulário', ['payment' => $payment->ulid, 'error' => mb_substr($e->getMessage(), 0, 500)]);

            return response()->json(['message' => __('Não foi possível abrir o pagamento. Tenta outra vez daqui a pouco.')], 503);
        }

        return response()->json(['manifest' => $manifest] + $this->state($payment));
    }

    /** Como está o pagamento (a página pergunta depois de pagar). */
    public function status(Request $request, Payment $payment): JsonResponse
    {
        $this->own($request, $payment);
        $this->refreshQuietly($payment);

        return response()->json($this->state($payment));
    }

    /** Aviso da easypay. Sem o código certo não entra; com ele, a verdade vem sempre da API. Uma falha faz a easypay repetir. */
    public function webhook(Request $request): Response
    {
        $code = (string) config('easypay.webhook_code');
        abort_unless($code !== '' && hash_equals($code, (string) $request->header('x-easypay-code')), 401);
        try {
            $this->easypay->notified($request->json()->all());
        } catch (ConnectionException|RequestException $e) {
            Log::warning('easypay: aviso por confirmar', ['error' => mb_substr($e->getMessage(), 0, 300)]);
            abort(503);
        }

        return response()->noContent();
    }

    private function own(Request $request, Payment $payment): void
    {
        abort_unless($payment->user_id === $request->user()->id, 404);
    }

    private function refreshQuietly(Payment $payment): void
    {
        try {
            $this->easypay->sync($payment);
        } catch (ConnectionException|RequestException $e) {
            Log::info('easypay: estado por confirmar', ['payment' => $payment->ulid, 'error' => mb_substr($e->getMessage(), 0, 200)]);
        }
    }

    private function state(Payment $p): array
    {
        return [
            'status' => $p->status === 'referencia' && ! $p->hasLiveReference() ? 'expirou' : $p->status,
            'method' => $p->method,
            'methodName' => $p->method ? __(Payment::METHODS[$p->method] ?? $p->method) : null,
            'entity' => $p->entity,
            'reference' => $p->reference,
            'until' => $p->expires_at?->copy()->setTimezone('Europe/Lisbon')->locale(app()->getLocale())->isoFormat('LLL'),
            'order' => $p->contact_request_id,
        ];
    }
}

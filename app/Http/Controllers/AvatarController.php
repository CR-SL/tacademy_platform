<?php

namespace App\Http\Controllers;

use App\Models\AvatarConversation;
use App\Models\ContactRequest;
use App\Models\Course;
use App\Services\AvatarAttemptsUsed;
use App\Services\AvatarEvaluationDone;
use App\Services\AvatarLimitReached;
use App\Services\AvatarService;
use App\Services\EasypayPayments;
use App\Services\TeamService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Validation\Rule;
use RuntimeException;

/** Conversas com o avatar (Tavus): começar, terminar, comprar minutos e receber os avisos do Tavus. */
class AvatarController extends Controller
{
    public function __construct(private AvatarService $avatar) {}

    public function store(Request $request): JsonResponse
    {
        $data = $request->validate([
            'place' => ['required', Rule::in(AvatarService::PLACES)],
            'lesson' => ['required_if:place,aula,teste,roleplay,avaliacao', 'nullable', 'string', 'max:30'],
            // Fora das aulas: o curso que a caixa do avatar mostra (sem ele, o de helpCourse)
            'course' => ['nullable', 'string', 'max:255'],
            // Vídeo (por omissão) ou só voz (o Tavus sem a cara, 2026-12-13)
            'mode' => ['nullable', Rule::in(['video', 'voz'])],
        ]);

        try {
            return response()->json($this->avatar->start($request->user(), $data['place'], $data['lesson'] ?? null, ($data['mode'] ?? 'video') === 'voz', $data['course'] ?? null), 201);
        } catch (AuthorizationException) {
            return response()->json(['message' => __('O avatar não está disponível aqui.')], 403);
        } catch (AvatarEvaluationDone) {
            return response()->json(['message' => __('Já fizeste esta avaliação com o avatar.')], 409);
        } catch (AvatarAttemptsUsed) {
            return response()->json(['message' => __('Já usaste todas as tentativas. Fala com o formador do curso.')], 409);
        } catch (AvatarLimitReached $e) {
            return response()->json(['message' => __('Já usaste os minutos de avatar deste curso. Compra mais minutos para continuar.'), 'left' => 0], 429);
        } catch (RuntimeException) {
            return response()->json(['message' => __('O avatar não está disponível agora. Tenta daqui a pouco.')], 503);
        }
    }

    /** O aluno escolhe, na caixa do avatar, sobre qual dos seus cursos quer falar. */
    public function course(Request $request): RedirectResponse
    {
        $slug = $request->validate(['course' => ['required', 'string', 'max:255']])['course'];
        abort_unless($this->avatar->chooseCourse($request->user(), $slug), 403);

        return back();
    }

    /**
     * Compra de um pacote de minutos de avatar para um curso (os minutos servem só nesse curso). Como a compra de
     * cursos: fica um pedido "A aguardar pagamento"; confirmado o pagamento (hoje pelo gestor em Pedidos, depois pelo
     * fornecedor de pagamentos), os minutos entram (Purchases::confirm).
     */
    public function buy(Request $request, Course $course, TeamService $teams, EasypayPayments $easypay): RedirectResponse
    {
        $packs = collect(AvatarService::packs())->keyBy('minutes');
        $minutes = (int) $request->validate(['minutes' => ['required', 'integer', Rule::in($packs->keys()->all())]])['minutes'];
        $user = $request->user();
        abort_unless($this->avatar->enrolledOrPreview($user, $course), 403); // só para um curso que tem

        if ($this->avatar->pendingMinutes($user, $course)) {
            return back()->with('status', __('Já tens uma compra de minutos deste curso à espera do pagamento.'));
        }
        if (EasypayPayments::enabledFor($user)) {
            return to_route('payment.show', $easypay->start($user, $course, (float) $packs[$minutes]['price'], $minutes));
        }
        $user->ensureNif($request); // como nos cursos: o NIF, para a fatura

        $amount = (float) $packs[$minutes]['price'];
        $r = ContactRequest::create([
            'kind' => 'minutos',
            'type' => 'particular',
            'status' => 'aguardar_pagamento', // o gestor só autoriza com a referência do pagamento
            'minutes' => $minutes,
            'course_id' => $course->id,
            'amount' => $amount,
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'nif' => $user->nif,
            'user_id' => $user->id,
            'message' => __('Compra de :n minutos de avatar para o curso :course (:price €). A aguardar pagamento: a equipa da t.academy envia os dados de pagamento por email.', [
                'n' => $minutes, 'course' => $course->title, 'price' => number_format($amount, 2, ',', ' '),
            ]),
        ]);
        $r->messages()->create(['user_id' => $user->id, 'author' => $user->name, 'body' => $r->message]);
        $teams->notifyStaff($r->load('course'));

        return back()->with('status', __('Compra registada. Vais receber por email os dados de pagamento; os minutos ficam disponíveis assim que o pagamento for confirmado.'));
    }

    public function end(Request $request, AvatarConversation $conversation): JsonResponse
    {
        abort_unless($conversation->user_id === $request->user()->id, 403);
        $this->avatar->end($conversation);

        return response()->json(['ok' => true, 'left' => $this->avatar->minutesLeft($request->user(), $conversation->course_id ? \App\Models\Course::find($conversation->course_id) : null)]);
    }

    /** Avisos do Tavus (fim da sala, transcrição), assinados com o segredo da conversa. */
    public function webhook(Request $request): Response
    {
        $body = $request->getContent();
        abort_unless($this->avatar->validSignature($body, $request->header('X-Tavus-Signature')), 401);
        $this->avatar->handleCallback(json_decode($body, true) ?: []);

        return response()->noContent();
    }
}

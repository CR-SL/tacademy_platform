<?php

namespace App\Http\Controllers\Staff;

use App\Http\Controllers\Controller;
use App\Mail\PlatformMail;
use App\Models\Company;
use App\Models\ContactRequest;
use App\Models\Course;
use App\Models\User;
use App\Services\Purchases;
use App\Services\TeamService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * "Pedidos" do Gestor de Cursos (e do admin): esclarecimentos, compras e alterações de equipa.
 * Responder (vai por email), mudar o estado, criar a equipa de um pedido pago e autorizar compras pessoais.
 */
class RequestController extends Controller
{
    public function __construct(private TeamService $teams, private Purchases $purchases) {}

    public function index(Request $request): Response
    {
        $requests = ContactRequest::with(['course:id,title', 'assignee:id,name', 'messages', 'team:id,name'])
            ->latest()->limit(300)->get();

        return Inertia::render('Staff/Requests', [
            'requests' => $requests->map(fn (ContactRequest $r) => [
                'id' => $r->id,
                'kind' => $r->kind,
                'type' => $r->type,
                'status' => $r->status,
                'name' => $r->name,
                'email' => $r->email,
                'phone' => $r->phone,
                'company' => $r->company,
                'nif' => $r->nif,
                'team_size' => $r->team_size,
                // Curso apagado: fica o título guardado no pedido
                'course' => $r->course ? ['id' => $r->course->id, 'title' => $r->course->title] : ($r->course_title ? ['id' => null, 'title' => $r->course_title] : null),
                'packs' => $r->packs,
                'minutes' => $r->minutes,
                'amount' => $r->amount !== null ? (float) $r->amount : null,
                'payment_ref' => $r->payment_ref,
                'needs_payment' => $r->needsPayment(),
                'people' => $r->people ?? [],
                'change_type' => $r->change_type,
                'team' => $r->team ? ['id' => $r->team->id, 'ulid' => $r->team->ulid, 'name' => $r->team->name] : null,
                'requester' => $r->user_id,
                'assignee' => $r->assignee?->name,
                'mine' => $r->assigned_to === $request->user()->id,
                'date' => $r->created_at?->format('d/m/Y H:i'),
                'ago' => $r->created_at?->diffForHumans(),
                'open' => in_array($r->status, ContactRequest::OPEN, true),
                'late' => $r->isLate(),
                'messages' => $r->messages->map(fn ($m) => [
                    'author' => $m->author, 'body' => $m->body, 'staff' => $m->from_staff, 'when' => $m->created_at?->format('d/m H:i'),
                ])->values(),
            ]),
            'open' => (int) $request->query('pedido') ?: null,
            'statuses' => ContactRequest::labels(ContactRequest::STATUSES),
            'kinds' => ContactRequest::labels(ContactRequest::KINDS),
            'changeTypes' => ContactRequest::labels(ContactRequest::CHANGE_TYPES),
            'courses' => Course::where('status', 'published')->orderBy('title')->get(['id', 'title']),
        ]);
    }

    public function reply(Request $request, ContactRequest $contactRequest): RedirectResponse
    {
        $data = $request->validate(['body' => ['required', 'string', 'min:2', 'max:5000']]);
        $me = $request->user();

        $contactRequest->messages()->create(['user_id' => $me->id, 'author' => $me->name, 'body' => $data['body'], 'from_staff' => true]);
        $contactRequest->update([
            'status' => $contactRequest->status === 'novo' ? 'em_esclarecimento' : $contactRequest->status,
            'assigned_to' => $contactRequest->assigned_to ?? $me->id,
        ]);

        $recipient = User::where('email', $contactRequest->email)->first();
        $sent = PlatformMail::inLocaleOf($recipient ?? 'pt', fn () => PlatformMail::deliver($contactRequest->email, new PlatformMail(
            subjectLine: __('Re: o seu pedido #:id · t.academy', ['id' => $contactRequest->id]),
            heading: __('Olá :name,', ['name' => Str::before($contactRequest->name, ' ')]),
            lines: [__('A equipa de gestão de cursos da t.academy respondeu ao seu pedido:')],
            quote: $data['body'],
        )));

        return back()->with('status', $sent ? __('Resposta enviada por email para :email.', ['email' => $contactRequest->email]) : __('Resposta guardada, mas o email não foi enviado (ver configuração de email).'));
    }

    public function update(Request $request, ContactRequest $contactRequest): RedirectResponse
    {
        $data = $request->validate([
            'status' => ['sometimes', Rule::in(array_keys(ContactRequest::STATUSES))],
            'assign' => ['sometimes', 'boolean'],
        ]);
        if (! empty($data['assign'])) $contactRequest->takeBy($request->user());
        if (isset($data['status'])) $contactRequest->update(['status' => $data['status']]);

        return back();
    }

    /** "Ficar com este" / "Ficar com estes", na lista. Só os que ainda não têm responsável: ninguém tira pedidos a um colega. */
    public function take(Request $request): RedirectResponse
    {
        $data = $request->validate(['ids' => ['required', 'array', 'min:1', 'max:300'], 'ids.*' => ['integer']]);
        $free = ContactRequest::whereIn('id', $data['ids'])->whereNull('assigned_to')->whereIn('status', ContactRequest::OPEN)->get();
        $free->each(fn (ContactRequest $r) => $r->takeBy($request->user()));

        return back()->with('status', $free->isEmpty()
            ? __('Estes pedidos já têm responsável.')
            : trans_choice('{1} Ficaste com 1 pedido.|[2,*] Ficaste com :count pedidos.', $free->count()));
    }

    /** Pedido de compra (empresa) pago → cria a equipa e envia os convites. */
    public function createTeam(Request $request, ContactRequest $contactRequest): RedirectResponse
    {
        abort_unless($contactRequest->kind === 'compra' && $contactRequest->status === 'pago' && ! $contactRequest->company_id, 422, __('Este pedido não está pronto para criar equipa.'));

        $data = $request->validate([
            'company' => ['required', 'string', 'max:150'],
            'nif' => ['nullable', 'string', 'max:20'],
            'packs' => ['required', 'integer', 'between:1,50'],
            'course_ids' => ['required', 'array', 'min:1'],
            'course_ids.*' => [Rule::exists('courses', 'id')->where('status', 'published')],
            'people' => ['required', 'array', 'min:1'],
            'people.*.name' => ['required', 'string', 'max:150'],
            'people.*.email' => ['required', 'email', 'max:150'],
            'leader' => ['required', 'email'],
        ], ['people.*.name.required' => __('Falta o nome.'), 'people.*.email.*' => __('Email inválido.')]);

        $company = $this->teams->createFromRequest($contactRequest, $data, $request->user());

        return to_route('staff.teams.show', $company)->with('status', __('Equipa criada. Os convites foram enviados por email.'));
    }

    /**
     * Compra a título pessoal → dá acesso ao curso, ou os minutos de avatar do curso. Ainda não há pagamento pela
     * plataforma: quando a compra envolve dinheiro, o gestor tem de escrever a referência do pagamento que confirmou.
     * A entrega fica em Purchases::confirm, o mesmo que o aviso do fornecedor de pagamentos vai chamar.
     */
    public function authorizePurchase(Request $request, ContactRequest $contactRequest): RedirectResponse
    {
        $ref = $this->paymentRef($request, $contactRequest);
        if (! $this->purchases->confirm($contactRequest, $ref, $request->user()->id)) {
            return back()->with('status', __('Este pedido já tinha sido tratado.'));
        }
        $name = $contactRequest->requester->name;

        return back()->with('status', $contactRequest->kind === 'minutos'
            ? __(':name recebeu :n minutos de avatar no curso :course.', ['name' => $name, 'n' => $contactRequest->minutes, 'course' => $contactRequest->course->title])
            : __('Acesso autorizado. :name já tem o curso.', ['name' => $name]));
    }

    /**
     * A referência do pagamento (MB Way, transferência, fatura…). Obrigatória quando a compra envolve dinheiro,
     * a não ser que já esteja no pedido. Um pedido marcado "Pago" à mão também precisa dela.
     */
    private function paymentRef(Request $request, ContactRequest $contactRequest): ?string
    {
        $ref = $request->validate([
            'payment_ref' => [$contactRequest->needsPayment() && ! $contactRequest->payment_ref ? 'required' : 'nullable', 'string', 'max:120'],
        ], ['payment_ref.required' => __('Escreve a referência do pagamento (MB Way, transferência, fatura…) antes de autorizar.')])['payment_ref'] ?? null;

        return trim((string) $ref) ?: $contactRequest->payment_ref;
    }
}

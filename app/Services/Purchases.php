<?php

namespace App\Services;

use App\Mail\PlatformMail;
use App\Models\AvatarMinute;
use App\Models\ContactRequest;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

/**
 * Compras pessoais (curso ou minutos de avatar): o momento em que o pagamento fica confirmado.
 *
 * Hoje quem confirma é o Gestor de Cursos, em Pedidos, com a referência do pagamento (Staff\RequestController).
 * Quando houver pagamento na plataforma, o aviso do fornecedor (MB Way, Multibanco, cartão) chama o mesmo
 * confirm() com a referência do fornecedor: o aluno recebe o curso ou os minutos e o email, como hoje.
 */
class Purchases
{
    public function __construct(private TeamService $teams) {}

    /** Compra pessoal: de um curso (particular) ou de minutos de avatar de um curso. */
    public function isPurchase(ContactRequest $r): bool
    {
        return $r->user_id && $r->course_id && match ($r->kind) {
            'compra' => $r->type === 'particular',
            'minutos' => $r->minutes > 0,
            default => false,
        };
    }

    /**
     * Pagamento confirmado: o pedido passa a "concluido" (com a referência) e o aluno recebe o curso ou os minutos,
     * e um email. Devolve false se o pedido já tinha sido tratado (dois cliques, ou dois avisos do fornecedor).
     * $by: quem confirmou (o gestor); null quando é o fornecedor de pagamentos.
     */
    public function confirm(ContactRequest $r, ?string $paymentRef, ?int $by = null): bool
    {
        abort_unless($this->isPurchase($r), 422, __('Este pedido não é uma compra pessoal por autorizar.'));
        $student = User::findOrFail($r->user_id);

        $done = DB::transaction(function () use ($r, $student, $paymentRef, $by) {
            // Com a linha bloqueada: só o primeiro muda o estado, por isso o curso ou os minutos só se dão uma vez.
            // Pelo modelo, para o registo de atividade ver a mudança de estado.
            $locked = ContactRequest::whereKey($r->id)->lockForUpdate()->first();
            if (! $locked || ! in_array($locked->status, ContactRequest::AUTHORIZABLE, true)) return false;
            $locked->update(['status' => 'concluido', 'payment_ref' => $paymentRef, 'assigned_to' => $locked->assigned_to ?? $by]);

            if ($r->kind === 'minutos') {
                AvatarMinute::create(['user_id' => $student->id, 'course_id' => $r->course_id, 'minutes' => $r->minutes, 'contact_request_id' => $r->id]);
            } else {
                $this->teams->enroll($student, $r->course_id, null);
            }

            return true;
        });
        if (! $done) return false;

        $r->refresh();
        $r->kind === 'minutos' ? $this->mailMinutes($student, $r) : $this->mailCourse($student, $r);

        return true;
    }

    private function mailCourse(User $student, ContactRequest $r): void
    {
        $course = $r->course;
        $amount = $r->amount ?? $course->price;
        $free = $r->amount !== null && (float) $r->amount <= 0; // curso gratuito: é uma inscrição, não uma compra
        PlatformMail::inLocaleOf($student, fn () => PlatformMail::deliver($student->email, new PlatformMail(
            subjectLine: __('Já tens acesso ao curso :course', ['course' => $course->title]),
            heading: __('Olá :name, o teu curso está pronto', ['name' => Str::before($student->name, ' ')]),
            lines: [$free ? __('A tua inscrição está feita e o curso já está na tua conta. Podes começar quando quiseres.') : __('A tua compra foi confirmada e o curso já está na tua conta. Podes começar quando quiseres.')],
            actionText: __('Começar o curso'),
            actionUrl: url('/plataforma/cursos'),
            badge: $free ? __('Inscrição confirmada') : __('Compra confirmada'),
            card: PlatformMail::courseCard($course),
            summaryTitle: $free ? __('Resumo da inscrição') : __('Resumo da compra'),
            summary: array_values(array_filter([
                [__('Curso'), $course->title],
                $free ? [__('Preço'), __('Grátis')] : null,
                ! $free && $amount !== null ? [__('Valor pago'), number_format((float) $amount, 2, ',', ' ').' €'] : null,
                $r->payment_ref ? [__('Referência do pagamento'), $r->payment_ref] : null,
                [__('Data'), now()->format('d/m/Y')],
                [__('Acesso'), $course->access_months ? __('Durante :n meses', ['n' => $course->access_months]) : __('Sem fim')],
            ])),
            steps: [
                __('Abre o curso em Os meus cursos e escolhe a primeira aula.'),
                __('O teu progresso fica guardado: retomas sempre onde paraste, no computador ou no telemóvel.'),
                __('Conclui as aulas e os testes para receberes o certificado t.academy.'),
            ],
        )));
    }

    private function mailMinutes(User $student, ContactRequest $r): void
    {
        $course = $r->course;
        PlatformMail::inLocaleOf($student, fn () => PlatformMail::deliver($student->email, new PlatformMail(
            subjectLine: __('Os teus minutos de avatar já estão disponíveis'),
            heading: __('Olá :name, já podes voltar a falar com o avatar', ['name' => Str::before($student->name, ' ')]),
            lines: [__('A tua compra de :n minutos de avatar para o curso :course foi confirmada.', ['n' => $r->minutes, 'course' => $course->title])],
            actionText: __('Abrir o curso'),
            actionUrl: url('/plataforma/meus-cursos?curso='.urlencode($course->slug)),
            badge: __('Compra confirmada'),
            card: PlatformMail::courseCard($course),
            summaryTitle: __('Resumo da compra'),
            summary: array_values(array_filter([
                [__('Curso'), $course->title],
                [__('Minutos de avatar'), (string) $r->minutes],
                $r->amount !== null ? [__('Valor pago'), number_format((float) $r->amount, 2, ',', ' ').' €'] : null,
                $r->payment_ref ? [__('Referência do pagamento'), $r->payment_ref] : null,
                [__('Data'), now()->format('d/m/Y')],
            ])),
        )));
    }
}

<?php

namespace App\Support;

use App\Models\AvatarConversation;
use App\Models\Certificate;
use App\Models\ContactRequest;
use App\Models\CourseMessage;
use App\Models\CourseView;
use App\Models\Enrollment;
use App\Models\LessonNote;
use App\Models\LessonProgress;
use App\Models\QuizAttempt;
use App\Models\RequestMessage;
use App\Models\Review;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Str;

/**
 * "Apagar a minha conta" (RGPD, auditoria ponto 11). Diferente de "desativar" (gestão), que se pode desfazer.
 *
 * Apaga: progresso, testes, notas, mensagens com o formador, conversas com o avatar (e transcrições), inscrições,
 * certificados (a não ser que a pessoa escolha guardá-los), opiniões dos cursos, avisos de cursos Brevemente, sessões, convites e o pedido de nova palavra-passe.
 * Fica, sem dados pessoais:
 *  - a linha da conta, com o nome "Conta apagada" e um email que não existe (o email verdadeiro fica livre para
 *    uma conta nova). Não se pode reativar;
 *  - os pagamentos e os pedidos de compra (de empresa, ou pessoais com valor): a lei obriga a guardar os registos de faturação.
 *    Os outros pedidos (contactos sem compra) ficam sem nome, email, telefone e mensagem, e sem o que a pessoa escreveu;
 *  - nos pedidos de empresa feitos por outra pessoa, a linha dela na lista de participantes fica «Conta apagada»;
 *  - se a pessoa escolheu guardar os certificados (lote 12): o nome, o curso, a data e o código de cada um, e a
 *    «impressão digital» do email, para o suporte lhe voltar a enviar o PDF. Ficam enquanto a plataforma existir, a não
 *    ser que a pessoa peça para os apagar (Administração › Certificados);
 *  - o registo de atividade, sem nome, email, IP nem browser (Activity::forget).
 */
class AccountEraser
{
    public const ERASED_NAME = 'Conta apagada';

    public static function erase(User $user, bool $keepCertificates = false): void
    {
        DB::transaction(function () use ($user, $keepCertificates) {
            $id = $user->id;
            $email = $user->email;

            LessonProgress::where('user_id', $id)->delete();
            QuizAttempt::where('user_id', $id)->delete();
            LessonNote::where('user_id', $id)->delete();
            CourseMessage::where('student_id', $id)->orWhere('sender_id', $id)->delete();
            AvatarConversation::where('user_id', $id)->delete();
            Enrollment::where('user_id', $id)->delete();
            Certificate::where('user_id', $id)->when($keepCertificates, fn ($q) => $q->where('status', '!=', 'valid'))->delete();
            // Os que ficam (se ficarem): já têm o nome e o curso escritos
            Certificate::where('user_id', $id)->update(['email_hash' => Certificate::emailHash($email), 'account_erased_at' => now()]);
            Review::where('user_id', $id)->delete(); // opiniões dos cursos (estrelas e comentário)
            DB::table('course_waitlist')->where('user_id', $id)->delete(); // «Avisa-me» dos cursos Brevemente
            CourseView::where('user_id', $id)->update(['user_id' => null]);
            DB::table('sessions')->where('user_id', $id)->delete();
            DB::table('password_reset_tokens')->where('email', $email)->delete();
            DB::table('invite_tokens')->where('email', $email)->delete();

            // Pedidos de compra (com valor): ficam para a faturação. Os outros perdem os dados de contacto e o que a
            // pessoa escreveu (a mensagem do pedido e as dela na conversa com a equipa).
            $requests = ContactRequest::where(fn ($q) => $q->where('user_id', $id)->orWhere('email', $email));
            $anonymous = (clone $requests)->where('kind', '!=', 'compra')->where(fn ($q) => $q->whereNull('amount')->orWhere('amount', '<=', 0));
            $anonymousIds = (clone $anonymous)->pluck('id')->all();
            $anonymous->update([
                'name' => __(self::ERASED_NAME), 'email' => self::erasedEmail($user), 'phone' => null, 'message' => '',
            ]);
            RequestMessage::whereIn('contact_request_id', $anonymousIds)->where('from_staff', false)
                ->update(['author' => __(self::ERASED_NAME), 'body' => '']);
            RequestMessage::where('user_id', $id)->update(['author' => __(self::ERASED_NAME)]);
            self::forgetInParticipants($user, $email);

            $user->forceFill([
                'name' => __(self::ERASED_NAME),
                'email' => self::erasedEmail($user),
                'phone' => null,
                'nif' => null,
                'avatar_url' => null,
                'password' => Hash::make(Str::random(64)),
                'remember_token' => null,
                'company_id' => null,
                'panel_layouts' => null,
                'email_reminders' => false,
                'erased_at' => now(),
            ])->save();
            if (! $user->trashed()) {
                $user->delete();
            }

            // No fim, para apanhar também as linhas que apagar a conta acabou de escrever (ex.: «apagou a conta»)
            Activity::forget($user, $email, $anonymousIds);
        });
    }

    /**
     * A pessoa na lista de participantes de pedidos de empresa (feitos por outra pessoa, ex.: o team leader):
     * fica «Conta apagada», sem o email. O resto da lista não muda.
     */
    private static function forgetInParticipants(User $user, string $email): void
    {
        $like = '%'.addcslashes($email, '%_\\').'%';
        ContactRequest::whereNotNull('people')->where('people', 'like', $like)->get()->each(function (ContactRequest $r) use ($user, $email) {
            $people = collect($r->people)->map(fn ($p) => is_array($p) && Str::lower($p['email'] ?? '') === Str::lower($email)
                ? ['name' => __(self::ERASED_NAME), 'email' => self::erasedEmail($user)]
                : $p)->all();
            $r->forceFill(['people' => $people])->save();
        });
    }

    /** Email que não existe e é único (domínio .invalid, reservado): deixa o verdadeiro livre para uma conta nova. */
    private static function erasedEmail(User $user): string
    {
        return 'apagada-'.$user->ulid.'@conta-apagada.invalid';
    }
}

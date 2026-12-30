<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Mail\PlatformMail;
use App\Models\Certificate;
use App\Services\CertificatePdf;
use App\Support\Activity;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;

/**
 * Administração › Certificados (lote 12): encontrar o certificado de alguém pelo email ou pelo código, também de quem
 * apagou a conta e escolheu guardá-los. O email vai sempre no corpo do pedido, para não ficar nos registos do servidor.
 */
class CertificateController extends Controller
{
    public function search(Request $request): JsonResponse
    {
        $q = trim($request->validate(['q' => ['required', 'string', 'max:150']], ['q.required' => __('Escreve o email ou o código.')])['q']);
        $byEmail = str_contains($q, '@');
        $found = $byEmail
            ? Certificate::with('user', 'course')->ofEmail($q)->latest('issued_at')->limit(50)->get()
            : collect([Certificate::findValid($q)])->filter();

        return response()->json(['email' => $byEmail ? $q : null, 'certificates' => $found->map(fn (Certificate $c) => $this->row($c))->values()]);
    }

    /** Envia o PDF, mas só para o email da pessoa: o da conta, ou o que usava quando a apagou. */
    public function send(Request $request, Certificate $certificate, CertificatePdf $pdf): JsonResponse
    {
        $email = $request->validate(['email' => ['required', 'email', 'max:150']])['email'];
        if (! Certificate::ofEmail($email)->whereKey($certificate->id)->exists()) {
            throw ValidationException::withMessages(['email' => __('Este email não é o da pessoa deste certificado.')]);
        }

        $sent = PlatformMail::inLocaleOf($certificate->user, fn () => PlatformMail::deliver($email, new PlatformMail(
            subjectLine: __('O teu certificado: :course', ['course' => $certificate->course_title]),
            heading: __('O teu certificado'),
            lines: [__('Olá :name,', ['name' => $certificate->person_name]), __('Segue em anexo o certificado do curso “:course”, que nos pediste.', ['course' => $certificate->course_title])],
            actionText: __('Confirmar o certificado'),
            actionUrl: $certificate->publicUrl(),
            files: [$pdf->filename($certificate) => $pdf->render($certificate)],
        )));
        if (! $sent) {
            throw ValidationException::withMessages(['email' => __('Não foi possível enviar o email. Descarrega o PDF e envia-o tu.')]);
        }
        Activity::log('certificado.enviado', $certificate);

        return response()->json(['ok' => true]);
    }

    /** O nome fica escrito no dia em que o certificado sai; se tiver um erro, corrige-se aqui. */
    public function rename(Request $request, Certificate $certificate): JsonResponse
    {
        $name = trim($request->validate(['name' => ['required', 'string', 'max:150']], [], ['name' => __('nome')])['name']);
        if ($name !== $certificate->person_name) {
            $certificate->update(['person_name' => $name]);
            Activity::log('certificado.nome_corrigido', $certificate);
        }

        return response()->json($this->row($certificate));
    }

    /** Só de quem já apagou a conta e pediu para apagar também o certificado. Não se pode desfazer. */
    public function destroy(Certificate $certificate): JsonResponse
    {
        abort_unless($certificate->isKept(), 422, __('Este certificado é de uma conta ativa.'));
        Activity::log('certificado.apagado', $certificate);
        $certificate->delete();

        return response()->json(['ok' => true]);
    }

    private function row(Certificate $c): array
    {
        return [
            'id' => $c->ulid,
            'name' => $c->person_name,
            'course' => $c->course_title,
            'image' => $c->course?->thumbnail_url ?: (config('tacademy.course_images')[$c->course?->slug] ?? config('tacademy.course_image_fallback')),
            'number' => $c->certificate_number,
            'date' => $c->issuedDate(),
            'erased' => $c->account_erased_at?->format('d/m/Y'),
        ];
    }
}

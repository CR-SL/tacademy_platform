<?php

namespace App\Http\Controllers;

use App\Models\Certificate;
use App\Models\User;
use App\Services\CertificatePdf;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Symfony\Component\HttpFoundation\Response;

/** Certificado em PDF e a página pública onde qualquer pessoa confirma se um certificado é verdadeiro (lote 12). */
class CertificateController extends Controller
{
    /**
     * /certificado (escrever o código) e /certificado/{código} (QR do PDF e «Copiar link»). Sem sessão.
     * Mostra só o que está no PDF: nome, curso, data e código. Não aparece nos motores de busca.
     */
    public function show(Request $request, ?string $code = null): Response
    {
        $c = $code !== null ? Certificate::findValid($code) : null;

        $response = Inertia::render('Certificate', [
            'code' => $code !== null ? mb_substr(Certificate::cleanCode($code), 0, 50) : null,
            'certificate' => $c ? [
                'name' => $c->person_name,
                'course' => $c->course_title,
                'date' => $c->issuedDate(),
                'number' => $c->certificate_number,
            ] : null,
        ])->toResponse($request);
        $response->headers->set('X-Robots-Tag', 'noindex, nofollow');

        return $response;
    }

    /** O PDF: a própria pessoa, o team leader (cursos da equipa) e quem gere pessoas. Para os outros, não existe. */
    public function download(Request $request, string $code, CertificatePdf $pdf): Response
    {
        $c = Certificate::findValid($code);
        abort_unless($c && $this->mayDownload($request->user(), $c), 404);

        return response($pdf->render($c), 200, [
            'Content-Type' => 'application/pdf',
            'Content-Disposition' => 'attachment; filename="'.$pdf->filename($c).'"',
            'Cache-Control' => 'private, no-store',
        ]);
    }

    private function mayDownload(User $user, Certificate $c): bool
    {
        if ($c->user_id === $user->id || $user->canDo('pessoas')) {
            return true;
        }

        // Só os cursos da equipa: os que a pessoa comprou por conta própria não são da empresa
        return Gate::allows('equipa') && $user->company_id !== null
            && $c->user?->company_id === $user->company_id
            && $user->company->courses()->whereKey($c->course_id)->exists();
    }
}

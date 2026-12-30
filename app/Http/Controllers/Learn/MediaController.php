<?php

namespace App\Http\Controllers\Learn;

use App\Http\Controllers\Controller;
use App\Models\Course;
use App\Models\Lesson;
use App\Models\LessonAttachment;
use App\Models\LessonCaption;
use App\Models\User;
use App\Services\CourseBuilder;
use App\Services\LearningService;
use App\Support\CourseFiles;
use Illuminate\Contracts\Filesystem\Filesystem;
use Illuminate\Http\Request;
use Illuminate\Http\Response;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\HeaderUtils;

/**
 * Entrega os vídeos e os anexos das aulas (ver CourseFiles), nos mesmos endereços de sempre
 * (/storage/cursos/videos/…, /storage/cursos/anexos/…), mas só a quem pode abrir a aula:
 * inscrito com o acesso válido, pré-visualização da equipa/formador, ou a aula de amostra.
 * Os vídeos podem avançar e recuar (pedidos Range: a resposta de ficheiro do Symfony trata disso).
 *
 * Com COURSE_FILES_SENT_BY (2026-12-23), aqui só se confirma o acesso: quem envia o ficheiro é o nginx ou o Caddy,
 * e o processo do PHP fica logo livre. Sem isso, muitos alunos a ver vídeos ao mesmo tempo ocupavam os processos todos.
 */
class MediaController extends Controller
{
    public function __construct(private LearningService $learning) {}

    public function video(Request $request, string $file): BinaryFileResponse|Response
    {
        $path = CourseBuilder::VIDEO_DIR.'/'.$file;
        // O link pode estar relativo ou completo (https://…/storage/…); o "_" do LIKE apanha qualquer letra: confirma-se a seguir
        $lessons = Lesson::with('module.course')->where('content_url', 'like', '%/storage/'.$path)->get()
            ->filter(fn (Lesson $l) => str_ends_with((string) $l->content_url, '/storage/'.$path))->values();

        // Vídeo acabado de carregar no editor, ainda sem aula gravada: só quem cria cursos o pré-visualiza
        $allowed = $lessons->isEmpty()
            ? Gate::allows('create', Course::class)
            : $this->canOpenAny($request->user(), $lessons);

        return $this->serve($path, $allowed);
    }

    public function attachment(Request $request, string $path): BinaryFileResponse|Response
    {
        $path = CourseBuilder::UPLOAD_DIR.'/anexos/'.$path;
        // As legendas dos vídeos (.vtt) ficam na mesma pasta e seguem a mesma regra
        $attachments = str_ends_with($path, '.vtt')
            ? LessonCaption::with('lesson.module.course')->where('path', $path)->get()
            : LessonAttachment::with('lesson.module.course')->where('path', $path)->get();
        $user = $request->user();

        // Anexo acabado de carregar no editor: só quem o carregou (fica na sua pasta)
        $allowed = $attachments->isEmpty()
            ? str_starts_with($path, CourseBuilder::UPLOAD_DIR.'/'.CourseBuilder::attachmentDir($user->id).'/')
            : $this->canOpenAny($user, $attachments->pluck('lesson')->filter());

        return $this->serve($path, $allowed, $attachments->first()?->name);
    }

    /** Pode abrir alguma destas aulas (a mesma regra da página da aula). */
    private function canOpenAny(User $user, Collection $lessons): bool
    {
        return $lessons->contains(function (Lesson $lesson) use ($user) {
            $course = $lesson->module?->course;

            return $course && $this->learning->canOpen($this->learning->access($user, $course), $course, $lesson);
        });
    }

    private function serve(string $path, bool $allowed, ?string $name = null): BinaryFileResponse|Response
    {
        // Sem acesso, 404 (não se diz que o ficheiro existe)
        abort_unless($allowed && ! str_contains($path, '..'), 404);
        $disk = CourseFiles::locate($path);
        abort_unless($disk, 404);

        $response = filled(config('tacademy.files_sent_by'))
            ? $this->handOver($disk, $path)
            : response()->file($disk->path($path));
        $response->headers->set('X-Content-Type-Options', 'nosniff');
        // Nenhuma cópia fica guardada: num computador partilhado, o vídeo abria até 1 hora depois de o aluno sair da conta
        $response->headers->set('Cache-Control', 'no-store, private');
        if (str_ends_with($path, '.vtt')) {
            $response->headers->set('Content-Type', 'text/vtt; charset=utf-8');
        }
        if ($name) {
            $response->headers->set('Content-Disposition', HeaderUtils::makeDisposition(
                'inline', str_replace(['/', '\\'], '-', $name), str($name)->ascii()->replace(['/', '\\', '%'], '-')->value(),
            ));
        }

        return $response;
    }

    /**
     * Resposta vazia que diz ao servidor web qual o ficheiro a enviar. O endereço interno /_ficheiros/… corresponde a
     * storage/app/… e nunca abre de fora (no nginx, "internal"). O servidor web trata também dos pedidos Range.
     */
    private function handOver(Filesystem $disk, string $path): Response
    {
        $folder = $disk->path('') === Storage::disk('public')->path('') ? 'public' : 'private';

        return response('', 200, [
            'Content-Type' => $disk->mimeType($path) ?: 'application/octet-stream',
            'X-Accel-Redirect' => "/_ficheiros/$folder/".implode('/', array_map('rawurlencode', explode('/', $path))),
        ]);
    }
}

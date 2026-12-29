<?php

namespace App\Http\Controllers\Instructor;

use App\Http\Controllers\Controller;
use App\Models\Category;
use App\Models\Certificate;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Lesson;
use App\Models\LessonProgress;
use App\Models\User;
use App\Services\LearningService;
use App\Services\BunnyStream;
use App\Services\ComingSoon;
use App\Services\CourseBuilder;
use App\Support\CourseFiles;
use App\Support\GoogleLink;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use RuntimeException;
use Symfony\Component\HttpFoundation\File\File as SymfonyFile;
use Throwable;

/**
 * "Os meus cursos": formadores criam e publicam os seus cursos; o admin gere todos.
 * O editor (React) guarda sozinho a cada alteração (update em JSON).
 */
class CourseBuilderController extends Controller
{
    public function __construct(private CourseBuilder $builder) {}

    public function index(Request $request): Response
    {
        $user = $request->user();
        $courses = Course::with(['category', 'instructor'])
            ->withCount('enrollments')
            ->withCount(['enrollments as completed_count' => fn ($q) => $q->where('status', 'completed')])
            ->withCount(['waitlist as waiting_count' => fn ($q) => $q->whereNull('course_waitlist.notified_at')])
            ->when(! $user->canDo('cursos.todos'), fn ($q) => $q->where('instructor_id', $user->id))
            ->latest('updated_at')
            ->get();

        return Inertia::render('Instructor/Courses', [
            'isAdmin' => $user->canDo('cursos.todos'), // vê e edita os cursos de todos
            // Botão «+ Brevemente» ao lado de «+ Criar curso» (2026-12-17): só quem publica
            'canSoon' => $user->canDo('cursos.publicar') || $user->canDo('cursos.todos'),
            'categories' => Category::orderBy('name')->get(['id', 'name']),
            'library' => self::library(),
            'courses' => $courses->map(fn (Course $c) => [
                'ulid' => $c->ulid,
                'slug' => $c->slug,
                'title' => $c->title ?: __('Curso sem título'),
                'area' => $c->category?->name,
                'level' => $c->level,
                'minutes' => $c->duration_minutes,
                'status' => $c->status,
                'waiting' => $c->waiting_count,
                'image' => $c->thumbnail_url ?: (config('tacademy.course_images')[$c->slug] ?? null),
                'students' => $c->enrollments_count,
                'completion' => $c->enrollments_count ? (int) round($c->completed_count / $c->enrollments_count * 100) : null,
                'author' => $c->instructor?->name,
                'mine' => $c->instructor_id === $user->id,
                'updated' => $c->updated_at?->diffForHumans(),
                'attendance' => (bool) $c->requires_attendance,
            ]),
        ]);
    }

    public function create(): Response
    {
        Gate::authorize('create', Course::class);

        return $this->editor(null);
    }

    /** Primeira gravação de um curso novo (o editor passa depois a usar o update). */
    public function store(Request $request): JsonResponse
    {
        Gate::authorize('create', Course::class);
        $course = new Course(['instructor_id' => $request->user()->id, 'status' => 'draft', 'currency' => 'EUR']);
        $maps = $this->builder->save($course, $this->validated($request), $request->user()->id);

        return response()->json(['ulid' => $course->ulid, 'slug' => $course->slug, ...$maps], 201);
    }

    public function edit(Course $course): Response
    {
        Gate::authorize('update', $course);

        return $this->editor($course);
    }

    public function update(Request $request, Course $course): JsonResponse
    {
        Gate::authorize('update', $course);
        $maps = $this->builder->save($course, $this->validated($request), $request->user()->id);

        return response()->json(['ulid' => $course->ulid, 'slug' => $course->slug, ...$maps]);
    }

    public function publish(Course $course): RedirectResponse
    {
        Gate::authorize('publish', $course);
        if ($problems = $this->builder->publishProblems($course)) {
            return back()->withErrors(['publish' => __('Falta completar: :items.', ['items' => collect($problems)->pluck(0)->map(fn ($p) => __($p))->implode(', ')])]);
        }
        if ($waiting = $this->builder->videoProblem($course)) {
            return back()->withErrors(['publish' => $waiting]);
        }
        $course->update(['status' => 'published', 'soon_at' => null]);
        // Esteve em «Brevemente»: quem pediu aviso (e ainda não foi avisado) recebe o email. Os emails saem depois de
        // a página responder, para publicar não ficar lento quando há muita gente à espera (não precisa de fila).
        $waiting = app(ComingSoon::class)->waiting($course);
        if ($waiting) {
            dispatch(fn () => app(ComingSoon::class)->notifyOpened($course))->afterResponse();
        }

        return to_route('instructor.courses.index')->with('status', $waiting
            ? trans_choice('“:title” publicado. Já está no catálogo e vamos avisar 1 pessoa que estava à espera.|“:title” publicado. Já está no catálogo e vamos avisar :count pessoas que estavam à espera.', $waiting, ['title' => $course->title])
            : __('“:title” publicado. Já está no catálogo.', ['title' => $course->title]));
    }

    /**
     * «+ Brevemente» (2026-12-17): cria o curso já no catálogo como «Brevemente», só com título, área e capa
     * (mês previsto e frase opcionais). Depois o formador constrói-o no editor e publica-o.
     */
    public function storeSoon(Request $request): RedirectResponse
    {
        Gate::authorize('create', Course::class);
        abort_unless($request->user()->canDo('cursos.publicar') || $request->user()->canDo('cursos.todos'), 403);
        $data = $request->validate([
            'title' => ['required', 'string', 'max:200'],
            'category_id' => ['required', 'integer', 'exists:categories,id'],
            'thumbnail_url' => ['required', 'string', 'max:255', 'regex:#^/(images/cursos|storage/'.CourseBuilder::UPLOAD_DIR.'/capas)/[\w.\-]+$#'],
            'short_description' => ['nullable', 'string', 'max:'.CourseBuilder::SHORT_MAX],
            'expected_month' => ['nullable', 'date_format:Y-m'],
        ], [], ['title' => __('título'), 'category_id' => __('área'), 'thumbnail_url' => __('imagem de capa')]);

        $course = new Course(['instructor_id' => $request->user()->id, 'status' => 'draft', 'currency' => 'EUR']);
        $this->builder->save($course, $data + ['modules' => []], $request->user()->id);
        $course->update(['status' => 'soon', 'soon_at' => now()]);

        return back()->with('status', __('“:title” está no catálogo como Brevemente. Os alunos já podem pedir um aviso.', ['title' => $course->title]));
    }

    public function unpublish(Course $course): RedirectResponse
    {
        Gate::authorize('update', $course);
        $wasSoon = $course->status === 'soon';
        $course->update(['status' => 'draft', 'soon_at' => null]);

        return back()->with('status', $wasSoon
            ? __('O curso voltou a rascunho e saiu do catálogo. Os pedidos de aviso ficam guardados para quando o publicares.')
            : __('O curso voltou a rascunho e saiu do catálogo. Quem já está inscrito continua a ter acesso.'));
    }

    public function destroy(Course $course): RedirectResponse
    {
        Gate::authorize('delete', $course);
        abort_if(in_array($course->status, ['published', 'soon'], true), 422, __('Passe o curso a rascunho antes de o apagar.'));
        // Quem está inscrito perdia o curso e o acesso às aulas
        if ($course->enrollments()->exists()) {
            return back()->with('status', __('Este curso tem alunos inscritos e não pode ser apagado. Podes deixá-lo em rascunho: sai do catálogo e os alunos continuam a ter acesso.'));
        }
        $course->delete();

        return to_route('instructor.courses.index')->with('status', __('Rascunho apagado.'));
    }

    /** Alunos do curso, com o progresso e a presença, para o formador confirmar quem esteve presente. */
    public function students(Course $course, LearningService $learning): JsonResponse
    {
        Gate::authorize('update', $course);
        $lessons = $learning->lessons($course);
        $enrollments = Enrollment::with('user:id,ulid,name,email')->where('course_id', $course->id)->get()
            ->filter(fn ($e) => $e->user)->sortBy(fn ($e) => $e->user->name, SORT_NATURAL | SORT_FLAG_CASE);

        // Aulas feitas e certificados de todos os alunos de uma vez (antes eram duas consultas por aluno)
        $userIds = $enrollments->pluck('user_id');
        $done = LessonProgress::whereIn('user_id', $userIds)->whereIn('lesson_id', $lessons->pluck('id'))->where('status', 'completed')
            ->groupBy('user_id')->selectRaw('user_id, COUNT(DISTINCT lesson_id) as n')->pluck('n', 'user_id');
        $certified = Certificate::where('course_id', $course->id)->whereIn('user_id', $userIds)->where('status', 'valid')->pluck('user_id')->flip();

        return response()->json([
            'students' => $enrollments->map(fn (Enrollment $e) => $this->studentRow($e, $lessons, $learning, (int) ($done[$e->user_id] ?? 0), $certified->has($e->user_id)))->values(),
        ]);
    }

    /** Confirma (ou retira) a presença de um aluno. Com a presença confirmada, o certificado sai se o resto estiver cumprido. */
    public function attendance(Request $request, Course $course, User $student, LearningService $learning): JsonResponse
    {
        Gate::authorize('update', $course);
        $data = $request->validate(['attended' => ['required', 'boolean']]);
        $e = Enrollment::with('user:id,ulid,name,email')->where('course_id', $course->id)->where('user_id', $student->id)->firstOrFail();
        $e->forceFill(['attended_at' => $data['attended'] ? ($e->attended_at ?? now()) : null])->save();
        if ($data['attended']) {
            $learning->afterProgress($student, $course);
        }

        return response()->json(['student' => $this->studentRow($e, $learning->lessons($course), $learning)]);
    }

    private function studentRow(Enrollment $e, $lessons, LearningService $learning, ?int $done = null, ?bool $certificate = null): array
    {
        $done ??= $learning->completedIds($e->user, $lessons)->count();

        return [
            'id' => $e->user->id,
            'ulid' => $e->user->ulid,
            'name' => $e->user->name,
            'email' => $e->user->email,
            'progress' => $lessons->count() ? (int) floor($done / $lessons->count() * 100) : 0,
            'attended' => $e->attended_at?->format('d/m/Y'),
            'certificate' => $certificate ?? Certificate::where('user_id', $e->user_id)->where('course_id', $e->course_id)->where('status', 'valid')->exists(),
        ];
    }

    /** Capa do curso (imagem) ou anexo de uma aula; devolve o caminho para o editor. */
    public function upload(Request $request): JsonResponse
    {
        Gate::authorize('create', Course::class);
        $kind = $request->input('kind');
        $request->validate([
            'kind' => ['required', Rule::in(['cover', 'attachment'])],
            'file' => $kind === 'cover'
                ? ['required', 'image', 'mimes:jpg,jpeg,png,webp', 'max:5120']
                : ['required', 'file', 'mimes:'.implode(',', CourseBuilder::ATTACHMENT_TYPES), 'max:'.config('tacademy.attachment_max_mb') * 1024],
        ], [], ['file' => $kind === 'cover' ? 'imagem' : 'ficheiro']);

        $file = $request->file('file');
        // Anexos numa pasta de quem os carrega: ao gravar o curso só se aceitam anexos novos da própria pessoa
        $dir = $kind === 'cover' ? 'capas' : CourseBuilder::attachmentDir($request->user()->id);
        // Capas no disco public (aparecem no catálogo); anexos no privado (só para quem pode ver a aula)
        $path = $file->store(CourseBuilder::UPLOAD_DIR.'/'.$dir, $kind === 'cover' ? 'public' : CourseFiles::diskName());
        if (! $path) {
            return $this->notStored();
        }

        return response()->json([
            'path' => $path,
            'url' => '/storage/'.$path,
            'name' => $file->getClientOriginalName(),
            'size' => $file->getSize(),
        ]);
    }

    /**
     * Vídeo da aula (MP4 ou WebM), enviado aos pedaços de CourseBuilder::VIDEO_CHUNK_BYTES.
     * Os pedaços juntam-se num ficheiro temporário; no último, o vídeo passa para o disco privado
     * (cursos/videos/…) e devolve o endereço que fica no link da aula.
     */
    public function uploadVideo(Request $request): JsonResponse
    {
        Gate::authorize('create', Course::class);
        $maxBytes = config('tacademy.video_max_mb') * 1024 * 1024;
        $data = $request->validate([
            'id' => ['required', 'uuid'],
            'index' => ['required', 'integer', 'min:0'],
            'total' => ['required', 'integer', 'min:1', 'max:'.(int) ceil($maxBytes / CourseBuilder::VIDEO_CHUNK_BYTES)],
            'size' => ['required', 'integer', 'min:1', 'max:'.$maxBytes],
            'name' => ['required', 'string', 'max:255', 'regex:/\.(mp4|webm)$/i'],
            'chunk' => ['required', 'file', 'max:'.(int) ceil(CourseBuilder::VIDEO_CHUNK_BYTES / 1024)],
        ], [
            'name.regex' => __('O vídeo tem de ser MP4 ou WebM.'),
            'size.max' => __('O vídeo não pode ter mais de :mb MB.', ['mb' => config('tacademy.video_max_mb')]),
        ]);
        // Os campos chegam como texto (FormData)
        [$index, $total, $size] = [(int) $data['index'], (int) $data['total'], (int) $data['size']];
        abort_unless($index < $total, 422);

        $tmp = Storage::disk('local');
        $part = 'video-uploads/'.$request->user()->id.'-'.$data['id'].'.part';
        if ($stop = $this->appendChunk($request, $part, $index, __('O envio foi interrompido. Tenta carregar o vídeo outra vez.'))) {
            return $stop;
        }
        if ($index < $total - 1) {
            return response()->json(['done' => false]);
        }

        // Último pedaço: confirma o tamanho e o tipo real do ficheiro antes de o publicar
        $path = $tmp->path($part);
        clearstatcache(true, $path);
        $mime = mime_content_type($path) ?: '';
        if (filesize($path) !== $size || ! in_array($mime, ['video/mp4', 'video/webm', 'video/x-m4v'], true)) {
            $tmp->delete($part);

            return response()->json(['message' => $mime === 'video/quicktime'
                ? __('Este ficheiro é .mov. Exporta o vídeo em MP4 (H.264) e tenta outra vez.')
                : __('O ficheiro não é um vídeo MP4 ou WebM válido.')], 422);
        }
        $ext = $mime === 'video/webm' ? 'webm' : 'mp4';
        $final = CourseBuilder::VIDEO_DIR.'/'.Str::lower((string) Str::ulid()).'.'.$ext;
        if (! $this->storeFile($path, $final)) {
            $tmp->delete($part);

            return $this->notStored();
        }
        $tmp->delete($part);

        return response()->json([
            'done' => true,
            'url' => '/storage/'.$final,
            'name' => $data['name'],
            'size' => $size,
        ]);
    }

    /**
     * Vídeo da aula no Bunny (VIDEO_STORAGE=bunny): cria-o lá e devolve a assinatura com que o browser envia o ficheiro
     * diretamente. O endereço devolvido (bunny:…) fica no link da aula quando o envio acaba.
     */
    public function startBunnyVideo(Request $request, BunnyStream $bunny): JsonResponse
    {
        Gate::authorize('create', Course::class);
        abort_unless(BunnyStream::active(), 404);
        $data = $request->validate([
            'name' => ['required', 'string', 'max:255', 'regex:/\.(mp4|webm)$/i'],
            'size' => ['required', 'integer', 'min:1', 'max:'.(config('tacademy.video_max_mb') * 1024 * 1024)],
        ], [
            'name.regex' => __('O vídeo tem de ser MP4 ou WebM.'),
            'size.max' => __('O vídeo não pode ter mais de :mb MB.', ['mb' => config('tacademy.video_max_mb')]),
        ]);
        try {
            return response()->json($bunny->createUpload($data['name']));
        } catch (RuntimeException) {
            return response()->json(['message' => __('O serviço de vídeo não respondeu. Tenta outra vez daqui a pouco.')], 502);
        }
    }

    /** O Bunny já preparou o vídeo? (o editor pergunta de vez em quando) */
    public function bunnyVideo(BunnyStream $bunny, string $guid): JsonResponse
    {
        Gate::authorize('create', Course::class);
        abort_unless(BunnyStream::configured(), 404);
        try {
            return response()->json($bunny->status($guid));
        } catch (RuntimeException) {
            return response()->json(['state' => 'unknown', 'progress' => 0]);
        }
    }

    /**
     * Link do Google Slides ou Forms colado no editor: devolve a forma canónica (o que se grava), o tipo, se o Google o
     * abre sem login e o título (para sugerir o nome). Só docs.google.com e forms.gle; o servidor não pede outros sites.
     */
    public function googleLink(Request $request): JsonResponse
    {
        Gate::authorize('create', Course::class);
        $url = trim((string) $request->validate(['url' => ['required', 'string', 'max:500']])['url']);
        $link = GoogleLink::parse(GoogleLink::resolveShort($url) ?? $url);
        if (! $link) {
            return response()->json(['message' => __('Só aceitamos links do Google Slides e do Google Forms (docs.google.com).')], 422);
        }

        return response()->json([...$link, ...GoogleLink::check($link['path']), 'url' => GoogleLink::open($link['path'])]);
    }

    /**
     * Anexo de uma aula (PDF, imagem ou PowerPoint), enviado aos pedaços como os vídeos: cada pedido leva só
     * CourseBuilder::VIDEO_CHUNK_BYTES, por isso os limites do PHP e os tempos limite do servidor não contam.
     * No último pedaço confirma o tamanho e o tipo real do ficheiro (as mesmas regras do envio de uma vez) e
     * guarda-o na pasta de anexos de quem o carrega.
     */
    public function uploadAttachment(Request $request): JsonResponse
    {
        Gate::authorize('create', Course::class);
        $maxBytes = config('tacademy.attachment_max_mb') * 1024 * 1024;
        $data = $request->validate([
            'id' => ['required', 'uuid'],
            'index' => ['required', 'integer', 'min:0'],
            'total' => ['required', 'integer', 'min:1', 'max:'.(int) ceil($maxBytes / CourseBuilder::VIDEO_CHUNK_BYTES)],
            'size' => ['required', 'integer', 'min:1', 'max:'.$maxBytes],
            'name' => ['required', 'string', 'max:255', 'regex:/\.('.implode('|', CourseBuilder::ATTACHMENT_TYPES).')$/i'],
            'chunk' => ['required', 'file', 'max:'.(int) ceil(CourseBuilder::VIDEO_CHUNK_BYTES / 1024)],
        ], [
            'name.regex' => __('Este tipo de ficheiro não é aceite. Usa PDF, imagens (JPG, PNG, WebP) ou PowerPoint.'),
            'size.max' => __('O ficheiro não pode ter mais de :mb MB.', ['mb' => config('tacademy.attachment_max_mb')]),
        ]);
        [$index, $total, $size] = [(int) $data['index'], (int) $data['total'], (int) $data['size']];
        abort_unless($index < $total, 422);

        $tmp = Storage::disk('local');
        $part = 'attachment-uploads/'.$request->user()->id.'-'.$data['id'].'.part';
        if ($stop = $this->appendChunk($request, $part, $index, __('O envio foi interrompido. Tenta carregar o ficheiro outra vez.'))) {
            return $stop;
        }
        if ($index < $total - 1) {
            return response()->json(['done' => false]);
        }

        // Último pedaço: o tamanho certo e o tipo real do ficheiro (o mesmo que o envio de uma vez aceita)
        $path = $tmp->path($part);
        clearstatcache(true, $path);
        $ok = filesize($path) === $size && Validator::make(
            ['file' => new SymfonyFile($path)],
            ['file' => ['mimes:'.implode(',', CourseBuilder::ATTACHMENT_TYPES)]],
        )->passes();
        if (! $ok) {
            $tmp->delete($part);

            return response()->json(['message' => __('O ficheiro não corresponde ao tipo indicado (PDF, imagem ou PowerPoint).')], 422);
        }
        $ext = Str::lower(pathinfo($data['name'], PATHINFO_EXTENSION));
        $final = CourseBuilder::UPLOAD_DIR.'/'.CourseBuilder::attachmentDir($request->user()->id).'/'.Str::random(40).'.'.$ext;
        if (! $this->storeFile($path, $final)) {
            $tmp->delete($part);

            return $this->notStored();
        }
        $tmp->delete($part);

        return response()->json([
            'done' => true,
            'path' => $final,
            'url' => '/storage/'.$final,
            'name' => $data['name'],
            'size' => $size,
        ]);
    }

    /**
     * Copia o ficheiro juntado para o disco privado (o volume pode ser outro disco: copiar em vez de mover) e
     * confirma que ficou lá inteiro. Com o disco cheio a cópia falha ou fica cortada: apaga-se e devolve false,
     * para o editor avisar em vez de guardar um endereço para um ficheiro que não existe.
     */
    private function storeFile(string $from, string $to): bool
    {
        $disk = CourseFiles::disk(); // privado: os vídeos e anexos só se entregam a quem pode ver a aula
        $in = fopen($from, 'rb');
        try {
            $ok = $disk->writeStream($to, $in);
        } catch (Throwable $e) {
            $ok = false;
        } finally {
            if (is_resource($in)) fclose($in);
        }
        clearstatcache();
        if ($ok && $disk->exists($to) && $disk->size($to) === filesize($from)) {
            return true;
        }
        report(new RuntimeException("Ficheiro não gravado no disco: {$to} (disco cheio?)"));
        $disk->delete($to);

        return false;
    }

    private function notStored(): JsonResponse
    {
        return response()->json(['message' => __('O ficheiro não ficou guardado no servidor (pode estar sem espaço). Avisa a equipa t.academy.')], 507);
    }

    /**
     * Junta um pedaço ao ficheiro temporário do envio. Cada pedaço tem de chegar pela ordem certa; se não,
     * devolve a resposta de erro (409) para o editor pedir para carregar outra vez.
     */
    private function appendChunk(Request $request, string $part, int $index, string $interrupted): ?JsonResponse
    {
        $tmp = Storage::disk('local');
        if ($index === 0) {
            $tmp->delete($part);
            if ($busy = $this->tooManyUploads($tmp, $part)) {
                return $busy;
            }
        }
        $have = $tmp->exists($part) ? $tmp->size($part) : 0;
        if ($have !== $index * CourseBuilder::VIDEO_CHUNK_BYTES) {
            return response()->json(['message' => $interrupted], 409);
        }
        $tmp->makeDirectory(dirname($part));
        file_put_contents($tmp->path($part), $request->file('chunk')->get(), FILE_APPEND | LOCK_EX);

        return null;
    }

    /** Envios a decorrer ao mesmo tempo, por pessoa (cada um pode ter até o tamanho máximo do vídeo). */
    public const MAX_OPEN_UPLOADS = 3;

    /**
     * Ao começar um envio (auditoria, ponto 15): os envios interrompidos da própria pessoa com mais de 24 h saem
     * (são só pedaços temporários, nunca ficheiros de um curso). Se ainda tiver MAX_OPEN_UPLOADS a decorrer, recusa,
     * para os envios a meio não poderem encher o disco.
     */
    private function tooManyUploads(\Illuminate\Contracts\Filesystem\Filesystem $tmp, string $part): ?JsonResponse
    {
        $dir = dirname($part);
        $mine = collect($tmp->files($dir))
            ->filter(fn ($p) => str_starts_with(basename($p), auth()->id().'-') && str_ends_with($p, '.part') && $p !== $part);
        $stale = $mine->filter(fn ($p) => $tmp->lastModified($p) < now()->subDay()->getTimestamp());
        $tmp->delete($stale->all());
        if ($mine->count() - $stale->count() >= self::MAX_OPEN_UPLOADS) {
            return response()->json(['message' => __('Já tens :n envios a decorrer. Espera que acabem (ou volta a tentar amanhã) para começar outro.', ['n' => self::MAX_OPEN_UPLOADS])], 429);
        }

        return null;
    }

    /** Capas da biblioteca da t.academy (editor e «Brevemente»). */
    private static function library(): array
    {
        return array_values(array_unique(array_merge(
            array_values(config('tacademy.course_images')),
            array_values(config('tacademy.area_images')),
            ['/images/cursos/cta-motor.jpg', '/images/cursos/cta-oficina.jpg', '/images/cursos/hibridos-eletricos.jpg', '/images/cursos/adas.jpg',
                '/images/cursos/airbags.jpg', '/images/cursos/baterias-alta-tensao.jpg', '/images/cursos/climatizacao.jpg', '/images/cursos/colisoes-estrutura.jpg',
                '/images/cursos/geometria-suspensao.jpg', '/images/cursos/pintura.jpg', '/images/cursos/travagem-abs.jpg'],
        )));
    }

    private function editor(?Course $course): Response
    {
        return Inertia::render('Instructor/CourseEditor', [
            'course' => $course ? $this->builder->toEditor($course) : null,
            'problems' => $course ? $this->builder->publishProblems($course) : null,
            'students' => $course ? $course->enrollments()->count() : 0, // para o aviso ao passar a rascunho
            'categories' => Category::orderBy('name')->get(['id', 'name']),
            'library' => self::library(),
            'shortMax' => CourseBuilder::SHORT_MAX,
            // Avatar: o formador liga-o nos seus cursos; o admin e o gestor de cursos também o bloqueiam
            'canAvatar' => (bool) (request()->user()?->canDo('cursos.avatar') || request()->user()?->canDo('cursos.avatar.gerir')),
            'canManageAvatar' => (bool) request()->user()?->canDo('cursos.avatar.gerir'),
            'videoMaxMb' => config('tacademy.video_max_mb'),
            'videoStorage' => BunnyStream::active() ? 'bunny' : 'servidor',
            'attachmentMaxMb' => config('tacademy.attachment_max_mb'),
        ]);
    }

    private function validated(Request $request): array
    {
        $types = array_merge(CourseBuilder::LESSON_TYPES, ['video_upload', 'live']); // aulas antigas do backoffice

        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:200'],
            'category_id' => ['nullable', 'integer', 'exists:categories,id'],
            'level' => ['nullable', Rule::in(array_keys(Course::LEVELS))],
            // Só imagens da biblioteca ou carregadas pelo próprio editor
            'thumbnail_url' => ['nullable', 'string', 'max:255', 'regex:#^/(images/cursos|storage/'.CourseBuilder::UPLOAD_DIR.'/capas)/[\w.\-]+$#'],
            'short_description' => ['nullable', 'string', 'max:200'],
            'description' => ['nullable', 'string', 'max:10000'],
            'learning_outcomes' => ['array', 'max:20'],
            'learning_outcomes.*' => ['nullable', 'string', 'max:200'],
            'prerequisites' => ['nullable', 'string', 'max:255'],
            'audience' => ['nullable', 'string', 'max:255'],
            'is_free' => ['boolean'],
            'price' => ['nullable', 'numeric', 'min:0', 'max:99999'],
            'access_months' => ['nullable', Rule::in(CourseBuilder::ACCESS_MONTHS)],
            // O prazo cabe sempre dentro da validade do acesso
            'deadline_days' => ['nullable', Rule::in(CourseBuilder::DEADLINE_DAYS), function ($attr, $value, $fail) use ($request) {
                $months = $request->input('access_months');
                if ($value && $months && $value > $months * 30) $fail(__('O prazo não pode ser maior do que a validade do acesso.'));
            }],
            'requires_attendance' => ['boolean'],
            'avatar_enabled' => ['boolean'],
            'avatar_name' => ['nullable', 'string', 'max:40'],
            'avatar_pal_id' => ['nullable', 'string', 'max:64', 'regex:/^[A-Za-z0-9_-]+$/'],
            'avatar_face_id' => ['nullable', 'string', 'max:64', 'regex:/^[A-Za-z0-9_-]+$/'],
            'avatar_blocked' => ['boolean'],
            'certificate_enabled' => ['boolean'],
            'certificate_min_progress' => ['integer', 'between:0,100'],
            'certificate_min_score' => ['integer', 'between:0,100'],
            'expected_month' => ['nullable', 'date_format:Y-m'],
            'modules' => ['array', 'max:50'],
            'modules.*.key' => ['required', 'string', 'max:40'],
            'modules.*.id' => ['nullable', 'integer'],
            'modules.*.title' => ['nullable', 'string', 'max:200'],
            'modules.*.description' => ['nullable', 'string', 'max:1000'],
            'modules.*.lessons' => ['array', 'max:100'],
            'modules.*.lessons.*.key' => ['required', 'string', 'max:40'],
            'modules.*.lessons.*.id' => ['nullable', 'integer'],
            'modules.*.lessons.*.title' => ['nullable', 'string', 'max:200'],
            'modules.*.lessons.*.type' => ['nullable', Rule::in($types)],
            // O que a aula tem e a avaliação (2026-11-25); sem `parts`, as partes vêm do tipo (editor antigo)
            // Fase 2 (2026-11-27): tipo de atividade, roleplay, pesos das perguntas e a avaliação final
            'modules.*.lessons.*.kind' => ['nullable', Rule::in(Lesson::KINDS)],
            'modules.*.lessons.*.roleplay_role' => ['nullable', 'string', 'max:255'],
            'modules.*.lessons.*.graded' => ['nullable', 'boolean'],
            'modules.*.lessons.*.weighted' => ['nullable', 'boolean'],
            'modules.*.lessons.*.quiz.*.points' => ['nullable', 'integer', 'between:1,100'],
            'final_mode' => ['nullable', Rule::in(['questions', 'avatar', 'none'])],
            'final_pass' => ['nullable', 'integer', 'between:0,100'],
            'final_minutes' => ['nullable', 'integer', 'between:1,120'],
            'final_prompt' => ['nullable', 'string', 'max:2000'],
            'final_pal_id' => ['nullable', 'string', 'max:64', 'regex:/^[A-Za-z0-9_-]+$/'],
            'final_weight' => ['nullable', 'integer', 'between:0,100'],
            'final_weighted' => ['nullable', 'boolean'],
            'final_quiz' => ['array', 'max:100'],
            'final_quiz.*.key' => ['nullable', 'string', 'max:40'],
            'final_quiz.*.id' => ['nullable', 'integer'],
            'final_quiz.*.question' => ['nullable', 'string', 'max:500'],
            'final_quiz.*.points' => ['nullable', 'integer', 'between:1,100'],
            'final_quiz.*.option_ids' => ['nullable', 'array', 'max:8'],
            'final_quiz.*.option_ids.*' => ['nullable', 'integer'],
            'final_quiz.*.options' => ['array', 'max:8'],
            'final_quiz.*.options.*' => ['nullable', 'string', 'max:300'],
            'final_quiz.*.correct' => ['integer', 'min:0'],
            'modules.*.lessons.*.parts' => ['sometimes', 'array', 'max:4'],
            'modules.*.lessons.*.parts.*' => ['string'], // as que não são partes da aula são ignoradas (CourseBuilder)
            'modules.*.lessons.*.evaluation' => ['nullable', Rule::in(Lesson::EVALUATIONS)],
            'modules.*.lessons.*.evaluation_prompt' => ['nullable', 'string', 'max:2000'],
            'modules.*.lessons.*.evaluation_pal_id' => ['nullable', 'string', 'max:64', 'regex:/^[A-Za-z0-9_-]+$/'],
            'modules.*.lessons.*.url' => ['nullable', 'string', 'max:500'],
            'modules.*.lessons.*.minutes' => ['nullable', 'integer', 'between:0,600'],
            'modules.*.lessons.*.body' => ['nullable', 'string', 'max:50000'],
            'modules.*.lessons.*.attachments' => ['array', 'max:20'],
            'modules.*.lessons.*.attachments.*.path' => ['required', 'string', 'max:300'],
            'modules.*.lessons.*.attachments.*.name' => ['nullable', 'string', 'max:200'],
            'modules.*.lessons.*.quiz' => ['array', 'max:50'],
            'modules.*.lessons.*.quiz.*.key' => ['nullable', 'string', 'max:40'],
            'modules.*.lessons.*.quiz.*.id' => ['nullable', 'integer'],
            'modules.*.lessons.*.quiz.*.option_ids' => ['nullable', 'array', 'max:8'],
            'modules.*.lessons.*.quiz.*.option_ids.*' => ['nullable', 'integer'],
            'modules.*.lessons.*.quiz.*.question' => ['nullable', 'string', 'max:500'],
            'modules.*.lessons.*.quiz.*.options' => ['array', 'max:8'],
            'modules.*.lessons.*.quiz.*.options.*' => ['nullable', 'string', 'max:300'],
            'modules.*.lessons.*.quiz.*.correct' => ['integer', 'min:0'],
            'modules.*.lessons.*.checks' => ['array', 'max:5'],
            'modules.*.lessons.*.checks.*.key' => ['nullable', 'string', 'max:40'],
            'modules.*.lessons.*.checks.*.id' => ['nullable', 'integer'],
            'modules.*.lessons.*.checks.*.question' => ['nullable', 'string', 'max:500'],
            'modules.*.lessons.*.checks.*.options' => ['array', 'max:4'],
            'modules.*.lessons.*.checks.*.options.*' => ['nullable', 'string', 'max:300'],
            'modules.*.lessons.*.checks.*.correct' => ['integer', 'min:0'],
            'modules.*.lessons.*.checks.*.explanation' => ['nullable', 'string', 'max:500'],
        ]);

        // Avatar: quem gere (admin, gestor de cursos) muda tudo, bloqueio incluído; o formador liga-o
        // e desliga-o nos seus cursos, a não ser que a equipa o tenha bloqueado nesse curso
        $user = $request->user();
        if (! $user->canDo('cursos.avatar.gerir')) {
            $course = $request->route('course');
            unset($data['avatar_blocked']);
            if (! $user->canDo('cursos.avatar') || ($course instanceof Course && $course->avatar_blocked)) {
                unset($data['avatar_enabled'], $data['avatar_name'], $data['avatar_pal_id'], $data['avatar_face_id'], $data['final_pal_id']);
            }
        }

        return $data;
    }
}

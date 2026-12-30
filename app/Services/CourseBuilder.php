<?php

namespace App\Services;

use App\Models\Course;
use App\Models\Lesson;
use App\Models\LessonAttachment;
use App\Models\LessonCaption;
use App\Models\Module;
use App\Models\QuizAttempt;
use App\Models\QuizQuestion;
use App\Support\AvatarRules;
use App\Support\CourseFiles;
use App\Support\GoogleLink;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * Editor de cursos dos formadores ("Os meus cursos").
 *
 * O editor envia sempre o curso inteiro (com módulos, aulas, anexos e quizzes) e
 * este serviço sincroniza-o com a base de dados: atualiza o que já existe (pelo id),
 * cria o que é novo e apaga o que foi removido. Cada módulo/aula novo traz uma
 * `key` gerada no browser; devolvemos key → id para o editor não os voltar a criar.
 */
class CourseBuilder
{
    /** Tipos de aula que o editor permite escolher. */
    public const LESSON_TYPES = ['video_link', 'avatar', 'document', 'text', 'quiz'];

    public const ACCESS_MONTHS = [3, 6, 12];

    /** Prazos que quem cria o curso pode escolher (dias a contar da inscrição). */
    public const DEADLINE_DAYS = [30, 60, 90, 180];

    public const SHORT_MAX = 160;

    /** Quem está a gravar: só os anexos novos que esta pessoa carregou são aceites (ver syncAttachments). */
    private ?int $uploaderId = null;

    /** Aula a rever de cada pergunta desta gravação: [id da pergunta => chave da aula no editor]. */
    private array $reviews = [];

    /** Pasta dos anexos carregados por uma pessoa (dentro de UPLOAD_DIR). */
    public static function attachmentDir(int $userId): string
    {
        return 'anexos/u'.$userId;
    }

    /** Pasta onde ficam capas (disco public) e anexos (disco privado, ver CourseFiles) carregados no editor. */
    public const UPLOAD_DIR = 'cursos';

    /** Vídeos carregados pelo formador (disco privado, ver CourseFiles), entregues em /storage/cursos/videos/… só a quem pode ver a aula */
    public const VIDEO_DIR = self::UPLOAD_DIR.'/videos';

    /** Tamanho de cada pedaço do upload de vídeo (abaixo do upload_max_filesize de 2 MB por defeito do PHP). */
    public const VIDEO_CHUNK_BYTES = 1536 * 1024;

    /**
     * Tipos de anexo das aulas (extensões; o tipo real do ficheiro é confirmado ao carregar). Desde 2026-12-05 só os que
     * abrem na caixa do Material (PDF e imagens) e o PowerPoint, só para descarregar (Word, Excel e zip saíram;
     * os que já existem continuam para descarregar).
     * Google Slides e Forms entram como links (GoogleLink).
     */
    public const ATTACHMENT_TYPES = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'ppt', 'pptx'];

    /** Curso no formato do editor (React). */
    public function toEditor(Course $course): array
    {
        $course->load(['modules.lessons.attachments', 'modules.lessons.captions', 'modules.lessons.checks', 'modules.lessons.quiz.questions.options', 'finalQuiz.questions.options']);

        return [
            'ulid' => $course->ulid,
            'slug' => $course->slug,
            'status' => $course->status,
            // «Brevemente»: mês previsto (opcional) e quantos pediram aviso
            'expected_month' => $course->expected_on?->format('Y-m') ?? '',
            'waiting' => $course->exists ? $course->waitlist()->wherePivotNull('notified_at')->count() : 0,
            'title' => $course->title,
            'category_id' => $course->category_id,
            'level' => $course->level,
            // Cursos antigos sem capa guardada usam a mesma foto que o catálogo público
            'thumbnail_url' => $course->thumbnail_url ?: (config('tacademy.course_images')[$course->slug] ?? null),
            'short_description' => $course->short_description ?? '',
            'description' => $course->description ?? '',
            'learning_outcomes' => $course->learning_outcomes ?: [''],
            'prerequisites' => $course->prerequisites ?? '',
            'audience' => $course->audience ?? '',
            'study_hours' => $course->study_hours ?? '',
            'is_free' => $course->is_free,
            'price' => $course->is_free || (float) $course->price === 0.0 ? '' : (string) $course->price,
            'access_months' => $course->access_months,
            'deadline_days' => $course->deadline_days,
            'requires_attendance' => (bool) $course->requires_attendance,
            'avatar_enabled' => (bool) $course->avatar_enabled,
            'avatar_pal_id' => $course->avatar_pal_id ?? '',
            'avatar_face_id' => $course->avatar_face_id ?? '',
            'avatar_name' => $course->avatar_name ?? '',
            'avatar_blocked' => (bool) $course->avatar_blocked,
            'certificate_enabled' => $course->certificate_enabled,
            'certificate_min_progress' => $course->certificate_min_progress,
            'certificate_min_score' => $course->certificate_min_score,
            // Avaliação final do curso (fase 2, 2026-11-27)
            'final_mode' => $course->finalMode(),
            'final_pass' => (int) ($course->final_pass ?: 70),
            'final_minutes' => (int) ($course->final_minutes ?: 15),
            'final_attempts' => $course->final_attempts ?? $course->finalQuiz?->max_attempts ?? '', // '' = o da plataforma
            'final_prompt' => $course->final_prompt ?? '',
            'final_pal_id' => $course->final_pal_id ?? '',
            'final_weight' => (int) $course->final_weight,
            'final_weighted' => (bool) $course->finalQuiz?->weighted,
            'final_quiz' => $course->finalQuiz ? $this->questionsToEditor($course->finalQuiz) : [],
            'modules' => $course->modules->map(fn (Module $m) => [
                'key' => 'm'.$m->id,
                'id' => $m->id,
                'title' => $m->title,
                'description' => $m->description ?? '',
                'lessons' => $m->lessons->map(fn (Lesson $l) => [
                    'key' => 'l'.$l->id,
                    'id' => $l->id,
                    'title' => $l->title,
                    'type' => $l->content_type,
                    'kind' => $l->kindName(),
                    // O avatar deixou de ser uma parte da aula (é o avatar de ajuda do curso)
                    'parts' => array_values(array_diff($l->setRelation('module', $m->setRelation('course', $course))->partList(), ['avatar'])),
                    'roleplay_role' => $l->roleplay_role ?? '',
                    'graded' => (bool) $l->graded,
                    'weighted' => (bool) $l->quiz?->weighted,
                    'evaluation' => $l->evaluationKind(),
                    'max_attempts' => $l->max_attempts ?? $l->quiz?->max_attempts ?? '', // '' = o da plataforma
                    'evaluation_prompt' => $l->evaluation_prompt ?? '',
                    'evaluation_pal_id' => $l->evaluation_pal_id ?? '',
                    // Só o vídeo: o avatar já não usa este campo (antes partilhavam-no e o link do vídeo aparecia no avatar)
                    'url' => $l->content_url ?? '',
                    'minutes' => $l->duration_seconds ? (int) round($l->duration_seconds / 60) : '',
                    'body' => $l->body ?? '',
                    'attachments' => $l->attachments->map(fn (LessonAttachment $a) => [
                        'name' => $a->name, 'path' => $a->path, 'size' => $a->size, 'url' => $a->url(), 'kind' => $a->kind(),
                    ])->values()->all(),
                    'captions' => $l->captions->map(fn (LessonCaption $x) => ['lang' => $x->lang, 'name' => $x->name, 'path' => $x->path, 'url' => $x->url()])->values()->all(),
                    'quiz' => $l->quiz ? $this->questionsToEditor($l->quiz) : [],
                    'checks' => $l->checks->map(fn ($c) => [
                        'key' => 'c'.$c->id, 'id' => $c->id,
                        'question' => $c->question, 'options' => $c->options, 'correct' => $c->correct, 'explanation' => $c->explanation ?? '',
                    ])->values()->all(),
                ])->values()->all(),
            ])->values()->all(),
        ];
    }

    /**
     * Duplicar (lote 11): um rascunho novo com o mesmo conteúdo, sem alunos, notas, opiniões nem pedidos de aviso.
     * É do mesmo formador. Os ficheiros são os mesmos: só se apagam quando nenhuma aula os usar.
     */
    public function duplicate(Course $course): Course
    {
        $data = $this->toEditor($course);
        $attachments = [];
        $data['title'] = Str::limit(__('Cópia de :title', ['title' => $course->title ?: __('Curso sem título')]), 197);
        unset($data['expected_month']);
        foreach ($data['modules'] as &$m) {
            unset($m['id']);
            foreach ($m['lessons'] as &$l) {
                $attachments[$l['key']] = $l['id'];
                unset($l['id']);
                $l['captions'] = [];
                $l['attachments'] = []; // copiam-se em baixo: o editor só aceita ficheiros que a pessoa acabou de carregar
                $l['quiz'] = $this->withoutIds($l['quiz']);
                $l['checks'] = $this->withoutIds($l['checks']);
            }
            unset($l);
        }
        unset($m);
        $data['final_quiz'] = $this->withoutIds($data['final_quiz']);

        return DB::transaction(function () use ($course, $data, $attachments) {
            $copy = new Course(['instructor_id' => $course->instructor_id, 'status' => 'draft', 'currency' => $course->currency]);
            $maps = $this->save($copy, $data);
            foreach ($attachments as $key => $lessonId) {
                LessonAttachment::where('lesson_id', $lessonId)->orderBy('order_index')->get()
                    ->each(fn (LessonAttachment $a) => $a->replicate()->fill(['lesson_id' => $maps['lessons'][$key]])->save());
                LessonCaption::where('lesson_id', $lessonId)->get()
                    ->each(fn (LessonCaption $x) => $x->replicate()->fill(['lesson_id' => $maps['lessons'][$key]])->save());
            }

            return $copy;
        });
    }

    private function withoutIds(array $questions): array
    {
        return array_map(fn (array $q) => array_diff_key($q, ['id' => 0, 'option_ids' => 0]), $questions);
    }

    /** Perguntas de um questionário no formato do editor (com o peso de cada uma). */
    private function questionsToEditor(\App\Models\Quiz $quiz): array
    {
        return $quiz->questions->map(fn ($q) => [
            'key' => 'q'.$q->id,
            'id' => $q->id,
            'question' => $q->question,
            'points' => (int) ($q->points ?: 1),
            'option_ids' => $q->options->pluck('id')->all(),
            'options' => $q->options->pluck('option_text')->all(),
            'correct' => max(0, $q->options->search(fn ($o) => $o->is_correct)),
            'explanation' => $q->explanation ?? '',
            'review' => $q->review_lesson_id ? 'l'.$q->review_lesson_id : '', // a chave da aula no editor
        ])->values()->all();
    }

    /**
     * Guarda o estado do editor. Devolve ['modules' => [key => id], 'lessons' => [key => id],
     * 'questions' => [key => ['id', 'option_ids']], 'checks' => [key => id]].
     */
    public function save(Course $course, array $data, ?int $uploaderId = null): array
    {
        $this->uploaderId = $uploaderId;
        $this->reviews = [];
        // Publicado, ou em rascunho com inscritos (lote 13): há alunos a ver o que se grava
        $live = $course->exists && ($course->status === 'published' || $course->enrollments()->exists());

        // O que já faltava antes desta gravação (num curso que os alunos veem): não volta a bloquear a gravação
        $missingBefore = $live
            ? collect($this->publishProblems($course->fresh()))->pluck(0)
            : collect();

        // Um vídeo novo só chega aos alunos depois de o Bunny o preparar (o antigo continua a tocar)
        if ($live) {
            $current = Lesson::whereIn('module_id', $course->modules()->select('id'))->whereNotNull('content_url')->pluck('content_url');
            if ($waiting = $this->videosNotReady($this->dataVideos($data)->diff($current))) {
                throw ValidationException::withMessages(['course' => $waiting.' '.__('Até lá, os alunos continuam a ver a versão anterior.')]);
            }
        }

        return DB::transaction(function () use ($course, $data, $missingBefore, $live) {
            $isFree = (bool) ($data['is_free'] ?? false);
            $title = trim($data['title'] ?? '');

            $course->fill([
                'title' => $title,
                'category_id' => $data['category_id'] ?? null,
                'level' => ($data['level'] ?? null) ?: ($course->level ?: 'iniciante'),
                'thumbnail_url' => $data['thumbnail_url'] ?? null,
                'short_description' => $data['short_description'] ?? null,
                'description' => $data['description'] ?? null,
                'learning_outcomes' => array_values(array_filter(array_map('trim', $data['learning_outcomes'] ?? []))),
                'prerequisites' => $data['prerequisites'] ?? null,
                'audience' => $data['audience'] ?? null,
                'is_free' => $isFree,
                'price' => $isFree ? 0 : (float) ($data['price'] ?? 0),
                'access_months' => $data['access_months'] ?? null,
                'deadline_days' => $data['deadline_days'] ?? null,
                'requires_attendance' => (bool) ($data['requires_attendance'] ?? false),
                'certificate_enabled' => (bool) ($data['certificate_enabled'] ?? true),
                'certificate_min_progress' => $data['certificate_min_progress'] ?? 100,
                'certificate_min_score' => $data['certificate_min_score'] ?? 70,
            ]);
            if (array_key_exists('study_hours', $data)) {
                $course->study_hours = ((int) $data['study_hours']) ?: null;
            }
            if (array_key_exists('expected_month', $data)) {
                $course->expected_on = ($data['expected_month'] ?? null) ? $data['expected_month'].'-01' : null;
            }
            // Avatar: o controlador só deixa passar estes campos a quem os pode mudar
            if (array_key_exists('avatar_enabled', $data)) {
                $course->fill([
                    'avatar_enabled' => (bool) $data['avatar_enabled'],
                    'avatar_name' => trim((string) ($data['avatar_name'] ?? '')) ?: null,
                    'avatar_pal_id' => ($data['avatar_pal_id'] ?? null) ?: null,
                    'avatar_face_id' => ($data['avatar_face_id'] ?? null) ?: null,
                ]);
            }
            if (array_key_exists('avatar_blocked', $data)) {
                $course->avatar_blocked = (bool) $data['avatar_blocked'];
            }
            if ($course->avatar_blocked) {
                $course->avatar_enabled = false; // bloqueado pela equipa: fica desligado
            }

            // O endereço só muda enquanto o curso é rascunho: publicado ou «Brevemente» já está no catálogo e pode
            // ter sido partilhado (o link não parte quando o título muda)
            if (! in_array($course->status, ['published', 'soon'], true) || ! $course->slug) {
                $course->slug = $this->uniqueSlug($title ?: 'curso-'.Str::lower(Str::random(6)), $course->id);
            }
            $course->save();

            $maps = ['modules' => [], 'lessons' => [], 'questions' => [], 'checks' => []];
            $existingModules = $course->modules()->get()->keyBy('id');
            $existingLessons = Lesson::whereIn('module_id', $existingModules->keys())->get()->keyBy('id');
            $oldVideos = $existingLessons->toBase()->map(fn (Lesson $l) => self::ownVideo($l->content_url) ? $l->content_url : null)->filter()->unique();
            $keptModules = [];
            $keptLessons = [];
            $minutes = 0;

            foreach (array_values($data['modules'] ?? []) as $mi => $m) {
                $module = isset($m['id']) && $existingModules->has($m['id'])
                    ? $existingModules[$m['id']]
                    : new Module(['course_id' => $course->id]);
                $module->fill(['title' => trim($m['title'] ?? ''), 'description' => $m['description'] ?? null, 'order_index' => $mi]);
                $module->course_id = $course->id;
                $module->save();
                $keptModules[] = $module->id;
                $maps['modules'][$m['key']] = $module->id;

                foreach (array_values($m['lessons'] ?? []) as $li => $l) {
                    $lesson = isset($l['id']) && $existingLessons->has($l['id']) ? $existingLessons[$l['id']] : new Lesson;
                    // Editor aberto antes das partes (só com o tipo): as partes vêm do tipo, como na migração
                    if (! array_key_exists('parts', $l) && ! array_key_exists('kind', $l)) {
                        $old = (new Lesson(['content_type' => $l['type'] ?? 'video_link']))->setRelation('module', null);
                        $l['parts'] = $old->partList();
                        $l['evaluation'] = $old->evaluationKind();
                    }
                    // Editor aberto antes da fase 2 (sem o tipo): o teste sozinho é um Teste; o resto é uma Aula
                    if (! array_key_exists('kind', $l)) {
                        $l['kind'] = ($l['evaluation'] ?? 'none') !== 'none' && ! array_diff((array) $l['parts'], ['avatar']) ? 'teste' : 'aula';
                    }
                    // Tipo de atividade (fase 2): o que cada uma guarda está em Lesson (ver a migração de 2026-11-27)
                    $kind = in_array($l['kind'] ?? 'aula', Lesson::KINDS, true) ? ($l['kind'] ?? 'aula') : 'aula';
                    $parts = $kind === 'aula' ? array_values(array_intersect(Lesson::PARTS, (array) ($l['parts'] ?? []))) : [];
                    $evaluation = match ($kind) {
                        'teste' => ($l['evaluation'] ?? 'quiz') === 'avatar' ? 'avatar' : 'quiz',
                        'exercicio' => ($l['evaluation'] ?? 'none') === 'quiz' ? 'quiz' : 'none',
                        'roleplay' => 'avatar',
                        default => 'none',
                    };
                    $withAvatar = $evaluation === 'avatar'; // teste com avatar ou roleplay
                    $hasVideo = in_array('video', $parts, true);
                    $url = trim($l['url'] ?? '');
                    if (self::youtubeOrVimeo($url)) $url = ''; // o editor já só aceita vídeos carregados
                    $lesson->fill([
                        'module_id' => $module->id,
                        'kind' => $kind,
                        'title' => trim($l['title'] ?? ''),
                        'parts' => $parts,
                        'evaluation' => $evaluation,
                        // Casos do teste com avatar / instruções do roleplay (o aluno não vê)
                        'evaluation_prompt' => $withAvatar ? (trim($l['evaluation_prompt'] ?? '') ?: null) : null,
                        'roleplay_role' => $kind === 'roleplay' ? (trim($l['roleplay_role'] ?? '') ?: null) : null,
                        'graded' => $kind === 'roleplay' ? (bool) ($l['graded'] ?? false) : true,
                        'content_type' => Lesson::mainType($parts, $evaluation, $lesson->content_type),
                        'content_url' => $hasVideo ? ($url ?: null) : null,
                        // Notas da aula, o que o aluno faz no exercício prático, ou a situação do roleplay
                        'body' => in_array('notas', $parts, true) || $kind === 'roleplay' || ($kind === 'exercicio' && $evaluation === 'none') ? ($l['body'] ?? null) : null,
                        'duration_seconds' => (int) ($l['minutes'] ?? 0) * 60,
                        'order_index' => $li,
                    ]);
                    // Tentativas do teste (um editor aberto antes de 2026-12-30 não as traz: ficam como estavam)
                    $tries = array_key_exists('max_attempts', $l) ? ['max_attempts' => $kind === 'teste' ? self::attempts($l['max_attempts'], $withAvatar) : null] : [];
                    $lesson->fill($tries);
                    // PAL do avatar desta atividade: só quem pode mudar o avatar do curso
                    if (array_key_exists('avatar_enabled', $data)) {
                        $lesson->evaluation_pal_id = $withAvatar ? (($l['evaluation_pal_id'] ?? null) ?: null) : null;
                    }
                    $lesson->save();
                    $keptLessons[] = $lesson->id;
                    $maps['lessons'][$l['key']] = $lesson->id;
                    $minutes += (int) ($l['minutes'] ?? 0);

                    $this->syncAttachments($lesson, $l['attachments'] ?? []);
                    if (! $hasVideo || array_key_exists('captions', $l)) {
                        $this->syncCaptions($lesson, $hasVideo && $url ? ($l['captions'] ?? []) : []);
                    }
                    $maps['questions'] += $this->syncQuiz($lesson, $evaluation === 'quiz' ? ($l['quiz'] ?? []) : null, (bool) ($l['weighted'] ?? false), $kind !== 'exercicio', $tries);
                    $maps['checks'] += $this->syncChecks($lesson, $hasVideo ? ($l['checks'] ?? []) : []);
                }
            }

            // Removidos no editor
            $existingLessons->except($keptLessons)->each(function (Lesson $l) {
                $this->syncAttachments($l, []);
                $this->syncCaptions($l, []);
                $l->delete();
            });
            $existingModules->except($keptModules)->each->delete();

            // Vídeos carregados que deixaram de ser usados (aula apagada ou vídeo trocado) saem do disco ou do Bunny
            // (só depois de a gravação ser confirmada)
            $unused = $oldVideos->diff(Lesson::whereNotNull('content_url')->pluck('content_url'));
            DB::afterCommit(fn () => $unused->each(fn ($url) => self::deleteVideo($url)));

            $this->saveFinal($course, $data, $maps);
            $this->saveReviews($maps['lessons']);

            $course->forceFill([
                'duration_minutes' => $minutes,
            ])->save();

            // Um curso que os alunos já veem não fica mais incompleto: se esta gravação deixar a faltar alguma
            // coisa nova, é recusada (o editor mostra o aviso e guarda quando estiver completo). O que já faltava
            // antes (por ex. um vídeo que não ficou no servidor) não bloqueia: senão nada se gravava, nem anexos.
            $new = $live
                ? collect($this->publishProblems($course))->pluck(0)->diff($missingBefore)
                : collect();
            if ($new->isNotEmpty()) {
                throw ValidationException::withMessages(['course' => $course->status === 'published'
                    ? __('Este curso está publicado e não pode ficar incompleto. Falta: :items. Completa-o ou passa-o a rascunho para gravar.', ['items' => $new->implode(', ')])
                    : __('Este curso tem inscritos e não lhes pode chegar incompleto. Falta: :items. Completa-o antes de enviar.', ['items' => $new->implode(', ')])]);
            }

            return $maps;
        });
    }

    /**
     * O que falta para publicar (vazio = pode publicar). Cada item: [texto, passo do editor].
     *
     * @return array<int, array{0: string, 1: int}>
     */
    public function publishProblems(Course $course): array
    {
        $course->load(['modules.lessons.attachments', 'modules.lessons.checks', 'modules.lessons.quiz.questions.options']);
        $lessons = $course->modules->flatMap->lessons;
        $problems = [];

        if (! trim($course->title)) $problems[] = [__('Título do curso'), 0];
        if (! $course->category_id || ! $course->level) $problems[] = [__('Área e nível'), 0];
        if (! $course->thumbnail_url) $problems[] = [__('Imagem de capa'), 0];
        if (! trim((string) $course->short_description) || mb_strlen($course->short_description) > self::SHORT_MAX) {
            $problems[] = [__('Descrição curta'), 0];
        }
        if ($lessons->isEmpty()) $problems[] = [__('Pelo menos 1 módulo com 1 atividade'), 1];
        if ($course->modules->contains(fn ($m) => ! trim($m->title))) $problems[] = [__('Todos os módulos têm título'), 1];
        if ($lessons->contains(fn ($l) => ! $this->lessonComplete($l))) {
            $problems[] = [__('Todas as atividades completas (título + link/conteúdo)'), 1];
        }
        // Sem os minutos, o vídeo não conclui a aula (o aluno ficava preso; ver LearningService::videoReady)
        if ($lessons->contains(fn ($l) => $l->hasPart('video') && (int) $l->duration_seconds <= 0)) {
            $problems[] = [__('Minutos em todas as aulas de vídeo'), 1];
        }
        // Avaliação final com perguntas: tem de ter perguntas prontas (passo 4)
        if ($course->finalMode() === 'questions' && ! self::quizReady($course->finalQuiz()->with('questions.options')->first())) {
            $problems[] = [__('Perguntas da avaliação final'), 3];
        }
        // Avatar de ajuda ligado: o nome e a persona que tira as dúvidas (passo 3)
        if ($course->avatar_enabled && (! trim((string) $course->avatar_pal_id) || ! trim((string) $course->avatar_name))) {
            $problems[] = [__('Nome e código do avatar de ajuda'), 2];
        }
        if ($course->finalMode() === 'avatar' && ! trim((string) $course->final_pal_id)) {
            $problems[] = [__('Código do avatar da avaliação final'), 3];
        }
        if (! $course->is_free && (float) $course->price <= 0) $problems[] = [__('Preço definido'), 4];

        return $problems;
    }

    /** Vídeos por preparar no Bunny neste curso: a mensagem para o formador, ou null se pode publicar (2026-12-28). */
    public function videoProblem(Course $course): ?string
    {
        $videos = $course->modules()->with('lessons')->get()->values()->flatMap(fn (Module $m, int $mi) => $m->lessons->values()
            ->filter(fn (Lesson $l) => $l->hasPart('video'))
            ->mapWithKeys(fn (Lesson $l, int $li) => [($mi + 1).'.'.($li + 1) => $l->content_url]));

        return $this->videosNotReady($videos);
    }

    /** Vídeos das aulas no estado enviado pelo editor: ['1.2' => endereço]. */
    private function dataVideos(array $data): Collection
    {
        $videos = [];
        foreach (array_values($data['modules'] ?? []) as $mi => $m) {
            foreach (array_values($m['lessons'] ?? []) as $li => $l) {
                if (in_array('video', (array) ($l['parts'] ?? ['video']), true)) $videos[($mi + 1).'.'.($li + 1)] = trim($l['url'] ?? '');
            }
        }

        return collect($videos);
    }

    /**
     * Pergunta ao Bunny por cada vídeo (os do nosso servidor estão sempre prontos). Se o Bunny não responder, não se
     * publica: antes esperar do que os alunos encontrarem uma aula sem vídeo.
     *
     * @param  Collection<string, string|null>  $videos  ['1.2' => endereço]
     */
    private function videosNotReady(Collection $videos): ?string
    {
        $preparing = $failed = [];
        foreach ($videos as $n => $url) {
            if (! $guid = BunnyStream::guid($url)) continue;
            try {
                $state = app(BunnyStream::class)->status($guid)['state'];
            } catch (\RuntimeException) {
                return __('Não foi possível confirmar se os vídeos estão prontos. Tenta outra vez daqui a pouco.');
            }
            if ($state === 'preparing') $preparing[] = $n;
            if ($state === 'failed') $failed[] = $n;
        }
        if ($failed) return __('O vídeo não ficou bem nas atividades: :items. Carrega-o outra vez.', ['items' => implode(', ', $failed)]);
        if ($preparing) return __('O vídeo ainda está a ser preparado nas atividades: :items. Só podes publicar quando estiver pronto a ver.', ['items' => implode(', ', $preparing)]);

        return null;
    }

    public function lessonComplete(Lesson $l): bool
    {
        if (! trim($l->title)) return false;
        if ($l->content_type === 'live') return true; // aulas antigas do backoffice

        $parts = $l->partList();
        $evaluation = $l->evaluationKind();
        // Cada parte ligada tem de ter o seu conteúdo; o avatar e a avaliação com o avatar não pedem nada (PAL opcional)
        $checks = [
            'video' => fn () => (self::validUrl($l->content_url) && ! self::youtubeOrVimeo($l->content_url)) || self::ownVideo($l->content_url),
            'material' => fn () => $l->attachments->isNotEmpty(),
            'notas' => fn () => trim(strip_tags((string) $l->body)) !== '',
            'avatar' => fn () => true,
        ];
        foreach ($parts as $part) {
            if (! $checks[$part]()) return false;
        }
        if ($evaluation === 'quiz') {
            return self::quizReady($l->quiz);
        }

        return match ($l->kindName()) {
            // Teste com avatar e roleplay: a persona do Tavus (PAL ID), onde está o guião (opção 1, 2026-11-27)
            'teste' => trim((string) $l->evaluation_pal_id) !== '',
            'roleplay' => trim((string) $l->evaluation_pal_id) !== '' && trim((string) $l->body) !== '' && trim((string) $l->roleplay_role) !== '',
            'exercicio' => trim(strip_tags((string) $l->body)) !== '', // o que o aluno tem de fazer
            default => $parts !== [], // uma aula vazia não está completa
        };
    }

    /**
     * Cada pergunta: texto, 2 opções com texto e a opção certa com texto (senão ninguém a podia acertar).
     * Com a % de cada pergunta escolhida pelo formador (2026-12-07), a soma tem de dar 100 (o exercício não conta para a nota).
     */
    public static function quizReady(?\App\Models\Quiz $quiz): bool
    {
        return $quiz && $quiz->questions->isNotEmpty() && $quiz->questions->every(
            fn ($q) => trim($q->question) && $q->options->filter(fn ($o) => trim($o->option_text))->count() >= 2
                && $q->options->contains(fn ($o) => $o->is_correct && trim($o->option_text) !== '')
        ) && (! $quiz->weighted || ! $quiz->graded || $quiz->questions->sum(fn ($q) => (int) $q->points) === 100);
    }

    public static function validUrl(?string $url): bool
    {
        return (bool) filter_var($url, FILTER_VALIDATE_URL) && preg_match('#^https?://#i', $url);
    }

    /** Links do YouTube ou do Vimeo: não são aceites (2026-11-30; a política de cookies não os prevê). */
    public static function youtubeOrVimeo(?string $url): bool
    {
        return (bool) preg_match('~(youtube\.com|youtube-nocookie\.com|youtu\.be|vimeo\.com)/~i', (string) $url);
    }

    /** Caminho no disco public de um vídeo carregado pelo formador (/storage/cursos/videos/…), ou null. */
    public static function uploadedVideo(?string $url): ?string
    {
        return preg_match('#^/storage/('.preg_quote(self::VIDEO_DIR, '#').'/[\w-]+\.(mp4|webm))$#', (string) $url, $m) ? $m[1] : null;
    }

    /** Vídeo carregado no editor: no nosso servidor ou no Bunny. */
    public static function ownVideo(?string $url): bool
    {
        return self::uploadedVideo($url) !== null || BunnyStream::guid($url) !== null;
    }

    /** Apaga um vídeo carregado. No Bunny, só depois de responder, para a gravação do editor não esperar. */
    private static function deleteVideo(string $url): void
    {
        if ($path = self::uploadedVideo($url)) {
            CourseFiles::delete($path);
        } elseif ($guid = BunnyStream::guid($url)) {
            dispatch(fn () => app(BunnyStream::class)->delete($guid))->afterResponse();
        }
    }

    private function uniqueSlug(string $title, ?int $ignoreId): string
    {
        $base = Str::slug($title) ?: 'curso';
        $slug = $base;
        for ($i = 2; Course::withTrashed()->where('slug', $slug)->when($ignoreId, fn ($q) => $q->whereKeyNot($ignoreId))->exists(); $i++) {
            $slug = "{$base}-{$i}";
        }

        return $slug;
    }

    /** Mantém os anexos cujo ficheiro continua no editor; apaga os restantes (e o ficheiro). */
    private function syncAttachments(Lesson $lesson, array $items): void
    {
        $current = $lesson->attachments()->get()->keyBy('path');
        $keep = [];
        foreach (array_values($items) as $i => $a) {
            $path = $a['path'] ?? '';
            // Ficheiros fixos do projeto (ex.: materiais do curso de demonstração em /cursos-demo/) mantêm-se tal como estão
            if ($current->has($path) && str_starts_with($path, '/')) {
                $keep[] = $path;
                $current[$path]->update(['order_index' => $i]);
                continue;
            }
            if ($current->has($path)) {
                $keep[] = $path;
                // Nos links do Google o formador pode mudar o nome que o aluno vê
                $current[$path]->update(['order_index' => $i] + (GoogleLink::isCanonical($path) && filled($a['name'] ?? null) ? ['name' => Str::limit($a['name'], 195, '')] : []));
                continue;
            }
            // Link do Google Slides ou Forms (já na forma canónica, ver GoogleLink): não há ficheiro a guardar nem a apagar
            if (GoogleLink::isCanonical($path)) {
                if (in_array($path, $keep, true)) continue;
                $keep[] = $path;
                $lesson->attachments()->create([
                    'name' => Str::limit(filled($a['name'] ?? null) ? $a['name'] : (GoogleLink::kind($path) === 'slides' ? 'Google Slides' : 'Google Forms'), 195, ''),
                    'path' => $path,
                    'size' => 0,
                    'order_index' => $i,
                ]);
                continue;
            }
            // Anexo novo: só um ficheiro que esta pessoa carregou agora (a sua pasta, sem "..").
            // Sem isto, indicar o caminho de um anexo de outro curso e retirá-lo depois apagava o ficheiro desse curso.
            $mine = $this->uploaderId
                && preg_match('#^'.preg_quote(self::UPLOAD_DIR.'/'.self::attachmentDir($this->uploaderId), '#').'/[\w.\-]+$#', $path)
                && ! str_contains($path, '..');
            if (! $mine) continue;
            $keep[] = $path;
            if (CourseFiles::exists($path)) {
                $lesson->attachments()->create([
                    'name' => Str::limit($a['name'] ?? basename($path), 195, ''),
                    'path' => $path,
                    'size' => CourseFiles::size($path),
                    'order_index' => $i,
                ]);
            }
        }
        // Pelo caminho (o except() de uma coleção Eloquent compara ids, não chaves: apagava todos os anexos que já existiam)
        $current->reject(fn (LessonAttachment $a) => in_array($a->path, $keep, true))->each(function (LessonAttachment $a) {
            $a->delete();
            // Ficheiros do projeto não se apagam; os outros só depois de a gravação ser confirmada (pode ser recusada)
            // e só se nenhuma outra aula usar o mesmo ficheiro
            if (! str_starts_with($a->path, '/') && ! $a->isLink()) {
                $path = $a->path;
                DB::afterCommit(function () use ($path) {
                    if (! LessonAttachment::where('path', $path)->exists()) CourseFiles::delete($path);
                });
            }
        });
    }

    /**
     * Legendas do vídeo, uma por língua: ficam as que continuam no editor; as novas têm de ser um ficheiro que esta
     * pessoa carregou (a mesma regra dos anexos). O ficheiro só sai do disco quando nenhuma aula o usar.
     */
    private function syncCaptions(Lesson $lesson, array $items): void
    {
        $current = $lesson->captions()->get()->keyBy('lang');
        $keep = [];
        foreach ($items as $c) {
            [$lang, $path] = [$c['lang'] ?? '', $c['path'] ?? ''];
            if (! in_array($lang, LessonCaption::LANGS, true) || in_array($lang, $keep, true)) continue;
            if ($current->get($lang)?->path === $path) {
                $keep[] = $lang;
                continue;
            }
            $mine = $this->uploaderId
                && preg_match('#^'.preg_quote(self::UPLOAD_DIR.'/'.self::attachmentDir($this->uploaderId), '#').'/[\w-]+\.vtt$#', $path)
                && CourseFiles::exists($path);
            if (! $mine) continue;
            $keep[] = $lang;
            if ($old = $current->pull($lang)) $this->dropCaption($old);
            $lesson->captions()->create(['lang' => $lang, 'name' => Str::limit(($c['name'] ?? '') ?: basename($path), 195, ''), 'path' => $path]);
        }
        $current->reject(fn (LessonCaption $c) => in_array($c->lang, $keep, true))->each(fn (LessonCaption $c) => $this->dropCaption($c));
    }

    private function dropCaption(LessonCaption $caption): void
    {
        $path = $caption->path;
        $caption->delete();
        DB::afterCommit(function () use ($path) {
            if (! LessonCaption::where('path', $path)->exists()) CourseFiles::delete($path);
        });
    }

    /** Aula a rever de cada pergunta: só depois de todas as aulas terem id (a pergunta pode apontar para uma aula nova). */
    private function saveReviews(array $lessonIds): void
    {
        QuizQuestion::whereKey(array_keys($this->reviews))->get()->each(
            fn (QuizQuestion $q) => $q->fill(['review_lesson_id' => $lessonIds[$this->reviews[$q->id]] ?? null])->save(),
        );
    }

    /**
     * Guarda as perguntas rápidas do fim da aula (só aulas de vídeo; perguntas vazias são ignoradas).
     * As que já existem são atualizadas pelo id, para não perder as respostas dos alunos
     * (lesson_progress.check_answers guarda o id da pergunta). Devolve [key => id].
     */
    private function syncChecks(Lesson $lesson, array $checks): array
    {
        $existing = $lesson->checks()->get()->keyBy('id');
        $kept = [];
        $map = [];
        foreach (array_values(array_filter($checks, fn ($c) => trim($c['question'] ?? '') !== '')) as $i => $c) {
            $options = array_values(array_filter(array_map(fn ($o) => trim((string) $o), $c['options'] ?? []), fn ($o) => $o !== ''));
            if (count($options) < 2) continue;
            $check = isset($c['id']) && $existing->has($c['id']) ? $existing[$c['id']] : $lesson->checks()->make();
            $check->fill([
                'question' => trim($c['question']),
                'options' => $options,
                'correct' => min((int) ($c['correct'] ?? 0), count($options) - 1),
                'explanation' => trim($c['explanation'] ?? '') ?: null,
                'order_index' => $i,
            ])->save();
            $kept[] = $check->id;
            if (! empty($c['key'])) $map[$c['key']] = $check->id;
        }
        $lesson->checks()->whereNotIn('id', $kept)->delete();

        return $map;
    }

    /**
     * Guarda as perguntas do quiz da aula (null = a aula já não é quiz).
     * Perguntas e opções que já existem são atualizadas pelo id, porque as tentativas dos alunos
     * (quiz_attempts.answers = {question_id: option_id}) apontam para esses ids.
     * Devolve [key => ['id' => id da pergunta, 'option_ids' => [...]]].
     */
    private function syncQuiz(Lesson $lesson, ?array $questions, bool $weighted = false, bool $graded = true, array $extra = []): array
    {
        return $this->syncQuestions($lesson->quiz(), $lesson->title ?: 'Teste', $questions, $weighted, $graded, $lesson->title, $extra);
    }

    /** Tentativas escolhidas pelo formador (null = o habitual); com avatar, nunca mais do que o máximo. */
    private static function attempts(mixed $n, bool $avatar): ?int
    {
        return (int) $n ? ($avatar ? AvatarRules::attempts($n) : (int) $n) : null;
    }

    /** Avaliação final do curso: modo, nota mínima, duração, o que o avatar avalia, peso e as perguntas. */
    private function saveFinal(Course $course, array $data, array &$maps): void
    {
        if (! array_key_exists('final_mode', $data)) return; // editor aberto antes da fase 2
        $mode = in_array($data['final_mode'], ['questions', 'avatar', 'none'], true) ? $data['final_mode'] : 'none';
        $course->fill([
            'final_mode' => $mode,
            'final_pass' => max(0, min(100, (int) ($data['final_pass'] ?? 70))),
            'final_minutes' => max(1, min(AvatarService::MAX_MINUTES, (int) ($data['final_minutes'] ?? 15))),
            'final_prompt' => $mode === 'avatar' ? (trim($data['final_prompt'] ?? '') ?: null) : null,
            'final_weight' => max(0, min(100, (int) ($data['final_weight'] ?? 50))),
        ]);
        $tries = [];
        if (array_key_exists('final_attempts', $data)) {
            $course->final_attempts = self::attempts($data['final_attempts'], $mode === 'avatar');
            $tries = ['max_attempts' => $course->final_attempts];
        }
        if (array_key_exists('avatar_enabled', $data)) {
            $course->final_pal_id = $mode === 'avatar' ? (($data['final_pal_id'] ?? null) ?: null) : null;
        }
        $course->save();
        // As perguntas ficam guardadas mesmo noutro modo, se já houver tentativas (as notas dos alunos não se perdem)
        $maps['questions'] += $this->syncQuestions(
            $course->finalQuiz(), 'Avaliação final', $mode === 'questions' ? ($data['final_quiz'] ?? []) : null,
            (bool) ($data['final_weighted'] ?? false), true, null, ['course_id' => $course->id, 'passing_score' => $course->final_pass] + $tries,
        );
    }

    private function syncQuestions($relation, string $title, ?array $questions, bool $weighted, bool $graded, ?string $lessonTitle, array $extra = []): array
    {
        $quiz = $relation->first();
        if ($questions === null) {
            if (! $quiz) return [];
            // Apagar o quiz apagava também as tentativas, e com elas as notas do certificado
            if (QuizAttempt::where('quiz_id', $quiz->id)->exists()) {
                if ($lessonTitle === null) return []; // avaliação final: fica guardada
                throw ValidationException::withMessages(['modules' => __('A aula ":title" é um teste que já tem tentativas de alunos. Não podes mudar o tipo desta aula.', ['title' => $lessonTitle ?: __('Teste')])]);
            }
            $quiz->delete();

            return [];
        }
        $quiz ??= $relation->create(['title' => $title] + $extra);
        $quiz->update(['title' => $title, 'weighted' => $weighted, 'graded' => $graded] + $extra);

        $existing = $quiz->questions()->with('options')->get()->keyBy('id');
        $kept = [];
        $map = [];
        foreach (array_values($questions) as $qi => $q) {
            $question = isset($q['id']) && $existing->has($q['id']) ? $existing[$q['id']] : $quiz->questions()->make();
            $question->fill(['question' => trim($q['question'] ?? ''), 'points' => max(1, min(100, (int) ($q['points'] ?? 1))), 'order_index' => $qi]);
            // Editor aberto antes do lote 13: não traz estes campos, ficam como estavam
            if (array_key_exists('explanation', $q)) $question->explanation = trim((string) $q['explanation']) ?: null;
            $question->save();
            $kept[] = $question->id;
            if (array_key_exists('review', $q)) $this->reviews[$question->id] = (string) $q['review'];

            // Opções: pelo id que o editor envia; sem ids (editor aberto antes desta versão), pela posição
            $old = $question->relationLoaded('options') ? $question->options->values() : collect();
            $byId = $old->keyBy('id');
            $sentIds = $q['option_ids'] ?? null;
            $optionIds = [];
            foreach (array_values($q['options'] ?? []) as $oi => $text) {
                $id = is_array($sentIds) ? ($sentIds[$oi] ?? null) : $old->get($oi)?->id;
                $option = $id && $byId->has($id) && ! in_array($id, $optionIds, true) ? $byId[$id] : $question->options()->make();
                $option->fill(['option_text' => trim((string) $text), 'is_correct' => $oi === (int) ($q['correct'] ?? 0)])->save();
                $optionIds[] = $option->id;
            }
            $question->options()->whereNotIn('id', $optionIds)->delete();
            if (! empty($q['key'])) $map[$q['key']] = ['id' => $question->id, 'option_ids' => $optionIds];
        }
        $quiz->questions()->whereNotIn('id', $kept)->delete(); // as opções vão em cascata

        return $map;
    }
}

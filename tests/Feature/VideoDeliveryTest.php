<?php

namespace Tests\Feature;

use App\Models\Category;
use App\Models\Course;
use App\Models\Enrollment;
use App\Models\Lesson;
use App\Models\Module;
use App\Models\Role;
use App\Models\User;
use App\Services\BunnyStream;
use App\Services\CourseBuilder;
use App\Support\CourseFiles;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\Request as ClientRequest;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Entrega dos vídeos: enviados pelo servidor web (X-Accel-Redirect) e vídeos no Bunny Stream (2026-12-23). */
class VideoDeliveryTest extends TestCase
{
    use RefreshDatabase;

    private const GUID = '657bb740-a71b-4529-a012-528021c31a92';

    private const FILE = 'cursos/videos/01aula.mp4';

    private Course $course;

    private Lesson $lesson;

    private User $formador;

    protected function setUp(): void
    {
        parent::setUp();
        Storage::fake('local');
        Storage::fake('public');
        Http::preventStrayRequests();
        foreach (['aluno', 'formador', 'admin'] as $r) Role::firstOrCreate(['name' => $r]);
        $this->formador = $this->user('formador');
        $cat = Category::create(['slug' => 'mecanica', 'name' => 'Mecânica', 'color_hex' => '#F8B101']);
        $this->course = Course::create([
            'ulid' => (string) Str::ulid(), 'category_id' => $cat->id, 'title' => 'Curso pago', 'slug' => 'curso-pago',
            'level' => 'iniciante', 'status' => 'published', 'price' => 49, 'instructor_id' => $this->formador->id,
        ]);
        $m = Module::create(['course_id' => $this->course->id, 'title' => 'Módulo 1', 'order_index' => 0]);
        $this->lesson = Lesson::create(['module_id' => $m->id, 'title' => 'Vídeo', 'content_type' => 'video_upload', 'parts' => ['video'],
            'content_url' => '/storage/'.self::FILE, 'duration_seconds' => 100, 'order_index' => 0]);
        CourseFiles::disk()->put(self::FILE, str_repeat('v', 1000));
    }

    private function user(string $role = 'aluno'): User
    {
        return User::factory()->create(['role_id' => Role::where('name', $role)->value('id')]);
    }

    private function enrolled(): User
    {
        $u = $this->user();
        Enrollment::create(['user_id' => $u->id, 'course_id' => $this->course->id, 'source' => 'manual', 'enrolled_at' => now()]);

        return $u;
    }

    private function bunny(string $storage = 'bunny'): void
    {
        config(['tacademy.video_storage' => $storage, 'services.bunny' => [
            'library_id' => '133', 'api_key' => 'chave-da-api', 'cdn_host' => 'https://vz-teste.b-cdn.net/', 'token_key' => 'chave-de-seguranca',
        ]]);
    }

    public function test_the_web_server_sends_the_file_after_php_checks_access(): void
    {
        config(['tacademy.files_sent_by' => 'nginx']);
        $res = $this->actingAs($this->enrolled())->get('/storage/'.self::FILE, ['Range' => 'bytes=100-199'])->assertOk()
            ->assertHeader('X-Accel-Redirect', '/_ficheiros/private/'.self::FILE)
            ->assertHeader('Cache-Control', 'no-store, private')->assertHeader('X-Content-Type-Options', 'nosniff');
        $this->assertSame('', $res->getContent()); // o PHP não envia nada

        // Sem acesso continua a ser 404, sem dizer onde está o ficheiro
        $this->actingAs($this->user())->get('/storage/'.self::FILE)->assertNotFound()->assertHeaderMissing('X-Accel-Redirect');
    }

    public function test_handed_over_attachments_keep_their_name_and_old_files_come_from_the_public_folder(): void
    {
        config(['tacademy.files_sent_by' => 'caddy']);
        $path = 'cursos/anexos/u1/esquema-1.pdf';
        Storage::disk('public')->put($path, '%PDF-1.4');
        $this->lesson->attachments()->create(['name' => 'Esquema elétrico.pdf', 'path' => $path, 'size' => 8, 'order_index' => 0]);

        $res = $this->actingAs($this->enrolled())->get('/storage/cursos/anexos/u1/esquema-1.pdf')->assertOk()
            ->assertHeader('X-Accel-Redirect', '/_ficheiros/public/cursos/anexos/u1/esquema-1.pdf')
            ->assertHeader('Content-Type', 'application/pdf');
        $this->assertStringContainsString("filename*=utf-8''Esquema%20el%C3%A9trico.pdf", $res->headers->get('Content-Disposition'));
    }

    public function test_without_the_setting_php_still_sends_the_file(): void
    {
        $this->actingAs($this->enrolled())->get('/storage/'.self::FILE, ['Range' => 'bytes=100-199'])
            ->assertStatus(206)->assertHeaderMissing('X-Accel-Redirect');
    }

    public function test_bunny_is_off_until_every_key_is_set(): void
    {
        $this->assertFalse(BunnyStream::active());
        $this->actingAs($this->formador)->postJson('/formador/videos/bunny', ['name' => 'a.mp4', 'size' => 10])->assertNotFound();

        $this->bunny();
        config(['services.bunny.token_key' => null]); // sem a proteção dos links não se liga
        $this->assertFalse(BunnyStream::active());
        $this->assertNull(BunnyStream::playbackUrl(self::GUID));

        $this->bunny();
        $this->assertTrue(BunnyStream::active());
    }

    public function test_the_trainer_gets_a_signed_upload_without_the_api_key(): void
    {
        $this->bunny();
        Http::fake(['video.bunnycdn.com/library/133/videos' => Http::response(['guid' => self::GUID, 'status' => 0])]);

        $res = $this->actingAs($this->formador)->postJson('/formador/videos/bunny', ['name' => 'aula.mp4', 'size' => 5000])->assertOk()
            ->assertJson(['url' => 'bunny:'.self::GUID, 'endpoint' => 'https://video.bunnycdn.com/tusupload']);
        $h = $res->json('headers');
        $this->assertSame(hash('sha256', '133'.'chave-da-api'.$h['AuthorizationExpire'].self::GUID), $h['AuthorizationSignature']);
        $this->assertStringNotContainsString('chave-da-api', $res->getContent());
        Http::assertSent(fn (ClientRequest $r) => $r->hasHeader('AccessKey', 'chave-da-api') && $r['title'] === 'aula.mp4');

        $this->actingAs($this->formador)->postJson('/formador/videos/bunny', ['name' => 'aula.mov', 'size' => 5000])->assertStatus(422);
        $this->actingAs($this->user())->postJson('/formador/videos/bunny', ['name' => 'aula.mp4', 'size' => 5000])->assertForbidden();
    }

    public function test_bunny_errors_do_not_break_the_editor(): void
    {
        $this->bunny();
        Http::fake(['video.bunnycdn.com/*' => Http::response('erro', 500)]);
        $this->actingAs($this->formador)->postJson('/formador/videos/bunny', ['name' => 'aula.mp4', 'size' => 5000])->assertStatus(502);
        $this->actingAs($this->formador)->getJson('/formador/videos/bunny/'.self::GUID)->assertOk()->assertJson(['state' => 'unknown']);
    }

    public function test_the_editor_sees_when_the_video_is_ready(): void
    {
        $this->bunny();
        Http::fakeSequence()->push(['status' => 3, 'encodeProgress' => 40])->push(['status' => 4, 'encodeProgress' => 100])->push(['status' => 5]);
        foreach (['preparing', 'ready', 'failed'] as $state) {
            $this->actingAs($this->formador)->getJson('/formador/videos/bunny/'.self::GUID)->assertOk()->assertJson(['state' => $state]);
        }
    }

    public function test_the_playback_link_is_signed_for_the_video_folder_and_expires(): void
    {
        $this->bunny();
        $this->travelTo('2026-12-23 10:00:00');
        $expires = now()->addHours(12)->timestamp;
        $folder = '/'.self::GUID.'/';
        $hash = rtrim(strtr(base64_encode(hash_hmac('sha256', $folder.$expires.'token_path='.$folder, 'chave-de-seguranca', true)), '+/', '-_'), '=');

        $this->assertSame("https://vz-teste.b-cdn.net/bcdn_token=HS256-$hash&expires=$expires&token_path=%2F".self::GUID.'%2F'.$folder.'playlist.m3u8',
            BunnyStream::playbackUrl(self::GUID));
    }

    public function test_only_who_can_open_the_lesson_gets_the_bunny_link(): void
    {
        $this->bunny('servidor'); // desligado para os novos: os que já lá estão continuam a tocar
        $this->lesson->update(['content_url' => 'bunny:'.self::GUID]);
        $this->assertTrue(app(CourseBuilder::class)->lessonComplete($this->lesson->fresh()));

        $page = $this->actingAs($this->enrolled())->get("/plataforma/cursos/curso-pago/aulas/{$this->lesson->ulid}")->assertOk();
        $page->assertInertia(fn ($p) => $p->where('lesson.video.kind', 'file')
            ->where('lesson.video.url', fn ($u) => str_starts_with($u, 'https://vz-teste.b-cdn.net/bcdn_token=HS256-')));

        $other = $this->actingAs($this->user())->get("/plataforma/cursos/curso-pago/aulas/{$this->lesson->ulid}");
        $this->assertStringNotContainsString('bcdn_token', (string) $other->getContent());
    }

    public function test_replacing_a_bunny_video_deletes_it_there_only_if_no_lesson_uses_it(): void
    {
        $this->bunny();
        Http::fake(['video.bunnycdn.com/*' => Http::response(['success' => true])]);
        $this->course->update(['status' => 'draft']);
        $this->lesson->update(['content_url' => 'bunny:'.self::GUID]);
        $copy = $this->lesson->replicate(['ulid']);
        $copy->forceFill(['ulid' => (string) Str::ulid(), 'module_id' => Module::create(['course_id' => $this->course->id, 'title' => 'M2', 'order_index' => 1])->id])->save();

        $save = function (array $urls) {
            $modules = $this->course->modules()->with('lessons')->orderBy('order_index')->get()->values()->map(fn ($m, $i) => [
                'key' => "m$i", 'id' => $m->id, 'title' => $m->title, 'lessons' => [[
                    'key' => "l$i", 'id' => $m->lessons[0]->id, 'title' => 'Vídeo', 'type' => 'video_link', 'kind' => 'aula',
                    'parts' => ['video'], 'evaluation' => 'none', 'url' => $urls[$i], 'minutes' => 5,
                ]],
            ])->all();
            $this->actingAs($this->formador)->putJson("/formador/cursos/{$this->course->ulid}", ['title' => 'Curso pago', 'is_free' => false, 'price' => 49, 'modules' => $modules])->assertOk();
        };
        $save(['/storage/'.self::FILE, 'bunny:'.self::GUID]);
        Http::assertNothingSent(); // a outra aula ainda o usa

        $save(['/storage/'.self::FILE, '']);
        Http::assertSent(fn (ClientRequest $r) => $r->method() === 'DELETE' && str_ends_with($r->url(), '/library/133/videos/'.self::GUID));
    }

    public function test_a_course_is_only_published_when_its_bunny_videos_are_ready(): void
    {
        $this->bunny();
        $this->course->update(['status' => 'draft', 'thumbnail_url' => '/images/cursos/a.jpg', 'short_description' => 'Curta']);
        $this->lesson->update(['content_url' => 'bunny:'.self::GUID]);
        $publish = fn () => $this->actingAs($this->formador)->post("/formador/cursos/{$this->course->ulid}/publicar");

        Http::fakeSequence()->push(['status' => 1])->push(['status' => 5])->push('erro', 500)->push(['status' => 4]);
        foreach (['a ser preparado nas atividades: 1.1', 'não ficou bem nas atividades: 1.1', 'Não foi possível confirmar'] as $message) {
            $publish()->assertSessionHasErrors('publish');
            $this->assertStringContainsString($message, session('errors')->first('publish'));
            $this->assertSame('draft', $this->course->fresh()->status);
        }
        $publish()->assertSessionHasNoErrors();
        $this->assertSame('published', $this->course->fresh()->status);
    }

    public function test_a_published_course_keeps_the_old_video_until_the_new_one_is_ready(): void
    {
        $this->bunny();
        $save = fn (string $url) => $this->actingAs($this->formador)->putJson("/formador/cursos/{$this->course->ulid}", [
            'title' => 'Curso pago', 'is_free' => false, 'price' => 49, 'category_id' => $this->course->category_id, 'level' => 'iniciante',
            'modules' => [['key' => 'm', 'id' => $this->lesson->module_id, 'title' => 'Módulo 1', 'lessons' => [[
                'key' => 'l', 'id' => $this->lesson->id, 'title' => 'Vídeo', 'kind' => 'aula', 'parts' => ['video'], 'evaluation' => 'none', 'url' => $url, 'minutes' => 5,
            ]]]],
        ]);
        Http::fakeSequence()->push(['status' => 3])->push(['status' => 4]);

        $save('bunny:'.self::GUID)->assertStatus(422)->assertJsonValidationErrors('course');
        $this->assertSame('/storage/'.self::FILE, $this->lesson->fresh()->content_url);
        CourseFiles::disk()->assertExists(self::FILE);

        $save('bunny:'.self::GUID)->assertOk();
        $this->assertSame('bunny:'.self::GUID, $this->lesson->fresh()->content_url);

        // Já publicado: gravar outra alteração não volta a perguntar ao Bunny
        $save('bunny:'.self::GUID)->assertOk();
        Http::assertSentCount(2);
    }
}

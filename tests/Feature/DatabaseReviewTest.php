<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\Category;
use App\Models\Certificate;
use App\Models\ContactRequest;
use App\Models\Course;
use App\Models\RequestMessage;
use App\Models\Review;
use App\Models\Role;
use App\Models\User;
use App\Support\ErrorReporting;
use Illuminate\Database\QueryException;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Tests\TestCase;

/** Revisão da base de dados (2026-12-17): o que a revisão encontrou e foi corrigido. */
class DatabaseReviewTest extends TestCase
{
    use RefreshDatabase;

    private Course $course;

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['aluno', 'formador', 'admin', 'team_leader', 'gestor_cursos'] as $r) {
            Role::firstOrCreate(['name' => $r]);
        }
        $cat = Category::create(['slug' => 'mecanica', 'name' => 'Mecânica', 'color_hex' => '#F8B101']);
        $this->course = Course::create(['ulid' => (string) Str::ulid(), 'category_id' => $cat->id, 'title' => 'Travões', 'slug' => 'travoes',
            'level' => 'iniciante', 'status' => 'published', 'price' => 10]);
    }

    private function user(string $role = 'aluno', array $attrs = []): User
    {
        return User::factory()->create(['role_id' => Role::where('name', $role)->value('id')] + $attrs);
    }

    public function test_erasing_the_account_leaves_no_email_or_name_behind(): void
    {
        $email = 'zulmira@oficina.pt';
        $u = $this->user('aluno', ['name' => 'Zulmira Costa', 'email' => $email]);
        Review::create(['user_id' => $u->id, 'course_id' => $this->course->id, 'rating' => 5, 'comment' => 'Gostei muito', 'status' => 'approved']);
        DB::table('course_waitlist')->insert(['course_id' => $this->course->id, 'user_id' => $u->id, 'created_at' => now(), 'updated_at' => now()]);
        DB::table('invite_tokens')->insert(['email' => $email, 'token' => 'x', 'created_at' => now()]);
        // Entrada falhada com o email dela (fica no registo com o email)
        $this->post('/login', ['email' => $email, 'password' => 'errada']);
        // Pedido de esclarecimento, com a conversa
        $question = ContactRequest::create(['kind' => 'esclarecimento', 'type' => 'particular', 'name' => 'Zulmira Costa', 'email' => $email,
            'message' => 'Moro na Rua X', 'user_id' => $u->id, 'status' => 'novo']);
        RequestMessage::create(['contact_request_id' => $question->id, 'user_id' => $u->id, 'author' => 'Zulmira Costa', 'body' => 'Moro na Rua X']);
        RequestMessage::create(['contact_request_id' => $question->id, 'author' => 'Equipa', 'body' => 'Obrigado', 'from_staff' => true]);
        // Pedido da empresa, feito pelo team leader, com ela na lista
        $leader = $this->user('team_leader');
        $team = ContactRequest::create(['kind' => 'compra', 'type' => 'empresa', 'name' => 'Chefe', 'email' => 'chefe@oficina.pt', 'message' => 'm',
            'user_id' => $leader->id, 'people' => [['name' => 'Zulmira Costa', 'email' => $email], ['name' => 'Rui', 'email' => 'rui@oficina.pt']]]);

        $this->actingAs($u)->delete('/profile', ['password' => 'password'])->assertRedirect('/');

        $this->assertSame(0, Review::where('user_id', $u->id)->count());
        $this->assertSame(0, DB::table('course_waitlist')->where('user_id', $u->id)->count());
        $this->assertSame(0, DB::table('invite_tokens')->where('email', $email)->count());

        // Em nenhuma linha do registo de atividade fica o email, o nome ou o IP dela
        foreach (ActivityLog::all() as $row) {
            $json = json_encode($row->getAttributes());
            $this->assertStringNotContainsString($email, $json, $row->action);
            $this->assertStringNotContainsString('Zulmira', $json, $row->action);
        }
        $this->assertSame(0, ActivityLog::where('action', 'conta.email_mudado')->count());
        $this->assertSame(0, ActivityLog::where('subject_type', 'pessoa')->where('subject_id', $u->id)->whereNull('user_id')->whereNotNull('ip')->count());

        // A conversa do pedido fica sem o que ela escreveu (a resposta da equipa fica)
        $this->assertSame(['', 'Obrigado'], $question->messages()->pluck('body')->all());

        // Na lista do pedido da empresa: ela fica «Conta apagada»; o colega não muda
        $people = $team->fresh()->people;
        $this->assertSame('Conta apagada', $people[0]['name']);
        $this->assertStringEndsWith('@conta-apagada.invalid', $people[0]['email']);
        $this->assertSame('rui@oficina.pt', $people[1]['email']);
        $this->assertStringNotContainsString($email, json_encode(ContactRequest::all()->toArray()));
    }

    public function test_the_error_email_does_not_carry_the_values_being_saved(): void
    {
        $e = new QueryException('mysql', 'insert into `users` (`name`, `email`, `nif`) values (?, ?, ?)',
            ['Ana Lopes', 'ana@oficina.pt', '123456789'],
            new \PDOException("SQLSTATE[23000]: Integrity constraint violation: 1062 Duplicate entry 'ana@oficina.pt' for key 'users_email_unique'"));
        $e->errorInfo = ['23000', 1062, "Duplicate entry 'ana@oficina.pt' for key 'users_email_unique'"];

        $message = ErrorReporting::safeMessage($e);
        $this->assertStringContainsString('users_email_unique', $message);
        $this->assertStringContainsString('values (?, ?, ?)', $message);
        foreach (['Ana Lopes', 'ana@oficina.pt', '123456789'] as $value) {
            $this->assertStringNotContainsString($value, $message);
        }

        $other = ErrorReporting::safeMessage(new \RuntimeException('Falhou para ana@oficina.pt com o NIF 123456789'));
        $this->assertSame('Falhou para [email] com o NIF [número]', $other);
    }

    public function test_the_database_refuses_a_second_certificate_for_the_same_course(): void
    {
        $u = $this->user();
        Certificate::create(['user_id' => $u->id, 'course_id' => $this->course->id, 'certificate_number' => 'TA-1', 'status' => 'valid', 'issued_at' => now()]);

        $this->expectException(QueryException::class);
        Certificate::create(['user_id' => $u->id, 'course_id' => $this->course->id, 'certificate_number' => 'TA-2', 'status' => 'valid', 'issued_at' => now()]);
    }

    public function test_the_database_refuses_a_second_final_evaluation_for_the_same_course(): void
    {
        $this->course->finalQuiz()->create(['title' => 'Avaliação final']);

        $this->expectException(QueryException::class);
        $this->course->finalQuiz()->create(['title' => 'Outra']);
    }

    public function test_a_request_keeps_the_course_title_it_was_made_for(): void
    {
        $r = ContactRequest::create(['kind' => 'compra', 'type' => 'particular', 'name' => 'Ana', 'email' => 'ana@oficina.pt', 'message' => 'm',
            'course_id' => $this->course->id, 'amount' => 10]);
        $this->course->update(['title' => 'Travões e ABS']);

        $this->assertSame('Travões', $r->fresh()->course_title);
    }

    public function test_the_nif_is_stored_encrypted_and_read_back_normally(): void
    {
        $u = $this->user('aluno', ['nif' => '123456789']);
        $r = ContactRequest::create(['kind' => 'compra', 'type' => 'particular', 'name' => 'Ana', 'email' => 'ana@oficina.pt', 'message' => 'm', 'nif' => '123456789']);
        $c = \App\Models\Company::create(['name' => 'Oficina Lopes', 'nif' => '509876543']);

        foreach ([['users', $u->id], ['contact_requests', $r->id], ['companies', $c->id]] as [$table, $id]) {
            $raw = DB::table($table)->where('id', $id)->value('nif');
            $this->assertStringNotContainsString('123456789', $raw, $table);
            $this->assertStringNotContainsString('509876543', $raw, $table);
        }
        $this->assertSame('123456789', $u->fresh()->nif);
        $this->assertSame('123456789', $r->fresh()->nif);
        $this->assertSame('509876543', $c->fresh()->nif);

        // A pessoa continua a ver o seu NIF no perfil
        $this->actingAs($u)->get(route('profile.edit'))->assertInertia(fn ($page) => $page->where('auth.user.nif', '123456789'));
    }

    public function test_names_and_emails_longer_than_the_database_keeps_are_refused(): void
    {
        $this->post('/register', ['name' => str_repeat('a', 151), 'email' => str_repeat('b', 140).'@oficina.pt', 'phone' => '912345678',
            'password' => 'uma-palavra-1', 'password_confirmation' => 'uma-palavra-1'])
            ->assertSessionHasErrors(['name', 'email']);
    }
}

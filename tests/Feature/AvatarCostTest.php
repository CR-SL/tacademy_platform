<?php

namespace Tests\Feature;

use App\Models\ActivityLog;
use App\Models\AvatarConversation;
use App\Models\Category;
use App\Models\Course;
use App\Models\Lesson;
use App\Models\Module;
use App\Models\Role;
use App\Models\User;
use App\Support\AvatarCost;
use App\Support\AvatarRules;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Tests\TestCase;

class AvatarCostTest extends TestCase
{
    use RefreshDatabase;

    private const PLAN = ['monthly' => 1000, 'included' => 100, 'extra' => 0.5, 'rate' => 0.5];

    private function user(string $role): User
    {
        return User::factory()->create(['role_id' => Role::firstOrCreate(['name' => $role])->id]);
    }

    private function course(string $title): Course
    {
        return Course::create(['ulid' => (string) Str::ulid(), 'title' => $title, 'slug' => Str::slug($title), 'level' => 'iniciante', 'status' => 'published', 'price' => 10,
            'category_id' => Category::firstOrCreate(['slug' => 'm'], ['name' => 'M', 'color_hex' => '#F8B101'])->id, 'avatar_enabled' => true]);
    }

    private function talk(?Course $c, int $seconds, int $daysAgo = 1, string $place = 'aula'): void
    {
        $at = now()->subDays($daysAgo)->startOfMinute();
        $t = new AvatarConversation(['user_id' => $this->user('aluno')->id, 'course_id' => $c?->id, 'place' => $place, 'tavus_id' => Str::random(8), 'status' => 'ended', 'ended_at' => $at->copy()->addSeconds($seconds)]);
        $t->created_at = $at;
        $t->save();
    }

    public function test_the_plan_is_shared_by_the_courses_and_the_most_expensive_comes_first(): void
    {
        AvatarCost::save(self::PLAN);
        [$a, $b] = [$this->course('A'), $this->course('B')];
        $this->talk($a, 5);      // conta 30 segundos
        $this->talk($b, 601);    // conta 606 segundos
        $this->talk($b, 6000, 40); // há mais de 30 dias

        // Um minuto custa 1000 $ / 100 min × 0,5 = 5 €
        $this->actingAs($this->user('admin'))->get('/administracao/formador-ia')->assertInertia(fn ($p) => $p
            ->where('data.courses.0.title', 'B')->where('data.courses.0.cost', 50.5)
            ->where('data.courses.1.cost', 2.5)
            ->where('data.cost.used', 11)->where('data.cost.total', 500)->where('data.cost.canEdit', true));
    }

    private const RULES = ['course_minutes' => 20, 'warn' => 3, 'attempts' => 2, 'packs' => [['minutes' => 60, 'price' => 25], ['minutes' => 10, 'price' => 6.5]]];

    public function test_test_minutes_are_counted_apart_with_the_most_a_learner_can_cost(): void
    {
        AvatarCost::save(self::PLAN); // 5 € por minuto dentro do plano
        AvatarRules::save(self::RULES);
        $a = $this->course('A');
        $b = $this->course('B');
        $b->update(['avatar_enabled' => false, 'final_mode' => 'avatar', 'final_minutes' => 10]); // só a avaliação final
        $m = Module::create(['course_id' => $a->id, 'title' => 'M', 'order_index' => 0]);
        Lesson::create(['module_id' => $m->id, 'kind' => 'teste', 'evaluation' => 'avatar', 'title' => 'T', 'content_type' => 'avatar', 'duration_seconds' => 300, 'order_index' => 0]);
        $this->talk($a, 600);
        $this->talk($a, 300, 1, 'teste');

        $this->actingAs($this->user('admin'))->get('/administracao/formador-ia')->assertInertia(fn ($p) => $p
            ->has('data.courses', 2)
            ->where('data.courses.0.minutes', 10)->where('data.courses.0.testMinutes', 5)
            ->where('data.courses.0.maxMinutes', 30)->where('data.courses.0.maxCost', 150) // 20 + 2 × 5 min
            ->where('data.courses.1.enabled', false)->where('data.courses.1.maxMinutes', 20)); // 2 × 10 min

        // O formador deu 1 tentativa no teste do curso A: 20 + 1 × 5 min
        Lesson::where('module_id', $m->id)->update(['max_attempts' => 1]);
        $this->get('/administracao/formador-ia')->assertInertia(fn ($p) => $p->where('data.courses', fn ($c) => collect($c)->firstWhere('title', 'A')['maxMinutes'] === 25));
    }

    public function test_only_the_admin_changes_limits_and_packs_and_it_is_logged(): void
    {
        $url = '/administracao/formador-ia-regras';
        $this->actingAs($this->user('gestor_cursos'))->put($url, self::RULES)->assertForbidden();
        $this->actingAs($this->user('admin'));
        $this->put($url, ['attempts' => 4] + self::RULES)->assertSessionHasErrors('attempts');
        $this->put($url, ['packs' => []] + self::RULES)->assertSessionHasErrors('packs');
        $this->put($url, ['packs' => [['minutes' => 10, 'price' => 5], ['minutes' => 10, 'price' => 6]]] + self::RULES)->assertSessionHasErrors('packs.0.minutes');
        $this->put($url, self::RULES)->assertSessionHasNoErrors();
        $this->put($url, self::RULES);

        $this->assertSame([20, 3, 2], [AvatarRules::all()['course_minutes'], AvatarRules::all()['warn'], AvatarRules::all()['attempts']]);
        $this->assertEquals([['minutes' => 10, 'price' => 6.5], ['minutes' => 60, 'price' => 25]], AvatarRules::all()['packs']); // do mais pequeno para o maior
        $this->assertSame(1, ActivityLog::where('action', 'avatar.regras_mudadas')->count());
        $this->get('/administracao/registo')->assertOk();
    }

    public function test_a_late_end_counts_at_most_one_hour(): void
    {
        $this->talk(null, 9000);
        $this->assertEquals(60, AvatarCost::billedMinutes(AvatarConversation::all()));
    }

    public function test_minutes_above_the_plan_are_paid_apart(): void
    {
        $this->assertEquals(500, AvatarCost::total(self::PLAN, 100));
        $this->assertEquals(525, AvatarCost::total(self::PLAN, 200)); // mais 100 min × 0,5 $ × 0,5
        $this->assertEquals(2.625, AvatarCost::perMinute(self::PLAN, 200));
        $this->assertEquals(0, AvatarCost::total(['monthly' => 0, 'included' => 0, 'extra' => 0, 'rate' => 1], 0));
    }

    public function test_only_the_admin_changes_the_prices_and_it_is_logged(): void
    {
        $this->assertEquals(975, AvatarCost::plan()['monthly']);
        $gestor = $this->user('gestor_cursos');
        $this->actingAs($gestor)->get('/administracao/formador-ia')->assertOk()->assertInertia(fn ($p) => $p->where('data.cost.canEdit', false));
        $this->actingAs($gestor)->put('/administracao/formador-ia-preco', self::PLAN)->assertForbidden();

        $admin = $this->user('admin');
        $this->actingAs($admin)->put('/administracao/formador-ia-preco', ['rate' => 0] + self::PLAN)->assertSessionHasErrors('rate');
        $this->actingAs($admin)->put('/administracao/formador-ia-preco', self::PLAN)->assertSessionHasNoErrors();
        $this->assertEquals(self::PLAN, AvatarCost::plan());
        $this->actingAs($admin)->put('/administracao/formador-ia-preco', self::PLAN);
        $this->assertSame(1, ActivityLog::where('action', 'avatar.preco_mudado')->count());
        $this->actingAs($admin)->get('/administracao/registo')->assertOk();
    }
}

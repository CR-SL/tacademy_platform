<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Opiniões dos alunos sobre os cursos (2026-12-05): estrelas e comentário no fim do curso, aprovados pela equipa
 * t.academy antes de aparecerem no catálogo; o formador responde ao comentário e a resposta também é aprovada.
 * - reviews (a antiga, sem uso, saiu a 2026-11-25): criada de novo com o estado e a resposta do formador.
 * - Permissão nova "opinioes" para o Gestor de Cursos (o admin tem todas).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('reviews', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('course_id')->constrained()->cascadeOnDelete();
            $table->unsignedTinyInteger('rating'); // 1 a 5
            $table->text('comment')->nullable();
            $table->string('status', 10)->default('pending'); // pending | approved | rejected
            $table->foreignId('reviewed_by')->nullable()->constrained('users')->nullOnDelete();
            $table->timestamp('reviewed_at')->nullable();
            $table->text('reply')->nullable();
            $table->foreignId('reply_by')->nullable()->constrained('users')->nullOnDelete();
            $table->string('reply_status', 10)->nullable(); // pending | approved | rejected
            $table->timestamp('reply_at')->nullable();
            $table->timestamps();
            $table->unique(['user_id', 'course_id']);
            $table->index(['course_id', 'status']);
        });
        $this->gestor(fn (array $p) => array_values(array_unique([...$p, 'opinioes'])));
    }

    public function down(): void
    {
        $this->gestor(fn (array $p) => array_values(array_diff($p, ['opinioes'])));
        Schema::dropIfExists('reviews');
    }

    /** Perfil Gestor de Cursos com permissões já guardadas: ganha "opinioes" (sem permissões guardadas, vem dos valores iniciais). */
    private function gestor(callable $change): void
    {
        DB::table('roles')->where('name', 'gestor_cursos')->whereNotNull('permissions')->get()->each(function ($role) use ($change) {
            $p = json_decode($role->permissions, true) ?: [];
            DB::table('roles')->where('id', $role->id)->update(['permissions' => json_encode($change($p))]);
        });
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Cursos «Brevemente» (2026-12-17): o formador põe no catálogo um curso que ainda está a preparar
 * (título, área e capa obrigatórios; mês previsto opcional) e os alunos pedem um aviso para quando abrir.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('courses', function (Blueprint $table) {
            $table->enum('status', ['draft', 'soon', 'published', 'archived'])->default('draft')->change();
            $table->date('expected_on')->nullable()->after('status'); // só o mês conta (dia 1)
            $table->timestamp('soon_at')->nullable()->after('expected_on'); // quando passou a «Brevemente»
        });

        Schema::create('course_waitlist', function (Blueprint $table) {
            $table->id();
            $table->foreignId('course_id')->constrained()->cascadeOnDelete();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->timestamp('notified_at')->nullable(); // email enviado quando o curso abriu
            $table->timestamps();
            $table->unique(['course_id', 'user_id']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('course_waitlist');
        Schema::table('courses', function (Blueprint $table) {
            $table->dropColumn(['expected_on', 'soon_at']);
        });
        \Illuminate\Support\Facades\DB::table('courses')->where('status', 'soon')->update(['status' => 'draft']);
        Schema::table('courses', function (Blueprint $table) {
            $table->enum('status', ['draft', 'published', 'archived'])->default('draft')->change();
        });
    }
};

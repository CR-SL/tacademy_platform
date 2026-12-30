<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Tentativas escolhidas pelo formador em cada teste e na avaliação final (2026-12-30), escritos ou com avatar.
 * Vazio = o valor da plataforma: 3 nos escritos; nos de avatar, o de Administração > Formador IA.
 * Nos escritos, o valor passa também para quizzes.max_attempts, que é o que conta ao responder.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lessons', fn (Blueprint $t) => $t->unsignedTinyInteger('max_attempts')->nullable()->after('evaluation'));
        Schema::table('courses', fn (Blueprint $t) => $t->unsignedTinyInteger('final_attempts')->nullable()->after('final_minutes'));
    }

    public function down(): void
    {
        Schema::table('lessons', fn (Blueprint $t) => $t->dropColumn('max_attempts'));
        Schema::table('courses', fn (Blueprint $t) => $t->dropColumn('final_attempts'));
    }
};

<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Revisão da base de dados (2026-12-17): lesson_checks.ai_generated marcava as perguntas rápidas geradas por IA,
 * uma ideia que nunca chegou ao editor. Nada a escreve nem a lê. Sai.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('lesson_checks', function (Blueprint $table) {
            $table->dropColumn('ai_generated');
        });
    }

    public function down(): void
    {
        Schema::table('lesson_checks', function (Blueprint $table) {
            $table->boolean('ai_generated')->default(false);
        });
    }
};

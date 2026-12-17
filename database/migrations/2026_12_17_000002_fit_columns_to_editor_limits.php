<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Revisão da base de dados (2026-12-17): o editor aceitava mais texto do que estas colunas guardam, e o MySQL
 * recusava a gravação (erro 500). Respostas dos testes até 300 caracteres e links de vídeo até 500, como no editor.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('quiz_options', function (Blueprint $table) {
            $table->string('option_text', 300)->change();
        });
        Schema::table('lessons', function (Blueprint $table) {
            $table->string('content_url', 500)->nullable()->change();
        });
    }

    public function down(): void
    {
        Schema::table('quiz_options', function (Blueprint $table) {
            $table->string('option_text', 255)->change();
        });
        Schema::table('lessons', function (Blueprint $table) {
            $table->string('content_url', 255)->nullable()->change();
        });
    }
};

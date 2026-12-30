<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Lote 13 (2026-12-30): explicação e aula a rever em cada pergunta, tempo de estudo do curso e legendas dos vídeos. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('quiz_questions', function (Blueprint $table) {
            $table->string('explanation', 500)->nullable();
            $table->foreignId('review_lesson_id')->nullable()->constrained('lessons')->nullOnDelete();
        });
        Schema::table('courses', function (Blueprint $table) {
            $table->unsignedSmallInteger('study_hours')->nullable();
        });
        Schema::create('lesson_captions', function (Blueprint $table) {
            $table->id();
            $table->foreignId('lesson_id')->constrained()->cascadeOnDelete();
            $table->string('lang', 5);
            $table->string('name');
            $table->string('path')->index();
            $table->timestamps();
            $table->unique(['lesson_id', 'lang']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('lesson_captions');
        Schema::table('courses', fn (Blueprint $table) => $table->dropColumn('study_hours'));
        Schema::table('quiz_questions', function (Blueprint $table) {
            $table->dropConstrainedForeignId('review_lesson_id');
            $table->dropColumn('explanation');
        });
    }
};

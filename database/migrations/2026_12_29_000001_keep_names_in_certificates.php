<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Certificado em PDF (lote 12, 2026-12-29): o certificado guarda o nome da pessoa, o título do curso e o nome do
 * formador no dia em que sai, para o PDF e a página de confirmação não mudarem depois. Os que já existem ficam com os
 * nomes de hoje.
 * email_hash e account_erased_at: só quando a pessoa apaga a conta e escolhe guardar os certificados (ver AccountEraser).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('certificates', function (Blueprint $table) {
            $table->string('person_name')->nullable()->after('course_id');
            $table->string('course_title', 200)->nullable()->after('person_name');
            $table->string('trainer_name')->nullable()->after('course_title');
            $table->string('email_hash', 64)->nullable()->index();
            $table->timestamp('account_erased_at')->nullable();
        });

        DB::table('certificates')->orderBy('id')->each(function ($c) {
            $course = DB::table('courses')->where('id', $c->course_id)->first(['title', 'instructor_id']);
            DB::table('certificates')->where('id', $c->id)->update([
                'person_name' => DB::table('users')->where('id', $c->user_id)->value('name'),
                'course_title' => $course?->title,
                'trainer_name' => $course?->instructor_id ? DB::table('users')->where('id', $course->instructor_id)->value('name') : null,
            ]);
        });
    }

    public function down(): void
    {
        Schema::table('certificates', function (Blueprint $table) {
            $table->dropIndex(['email_hash']);
            $table->dropColumn(['person_name', 'course_title', 'trainer_name', 'email_hash', 'account_erased_at']);
        });
    }
};

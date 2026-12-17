<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Revisão da base de dados (2026-12-17): regras que até aqui só o código garantia passam a estar também na base de
 * dados. Um certificado por pessoa e curso; um teste por aula; uma avaliação final por curso.
 * (O código já o evita, com a pessoa bloqueada durante a gravação; isto apanha o que escapar, ex.: um script.)
 */
return new class extends Migration
{
    public function up(): void
    {
        $repeated = [
            'certificados repetidos (pessoa e curso)' => DB::table('certificates')->select('user_id', 'course_id')->groupBy('user_id', 'course_id')->havingRaw('count(*) > 1')->count(),
            'aulas com mais de um teste' => DB::table('quizzes')->whereNotNull('lesson_id')->select('lesson_id')->groupBy('lesson_id')->havingRaw('count(*) > 1')->count(),
            'cursos com mais de uma avaliação final' => DB::table('quizzes')->whereNotNull('course_id')->select('course_id')->groupBy('course_id')->havingRaw('count(*) > 1')->count(),
        ];
        // Não se apaga nada sozinho (são notas e certificados de alunos): se houver repetidos, pára e diz quais
        $found = array_filter($repeated);
        if ($found) {
            throw new RuntimeException('Há dados repetidos que é preciso ver à mão antes desta migração: '
                .collect($found)->map(fn ($n, $what) => "$n $what")->implode('; ').'.');
        }

        Schema::table('certificates', function (Blueprint $table) {
            $table->unique(['user_id', 'course_id']);
        });
        Schema::table('quizzes', function (Blueprint $table) {
            $table->unique('lesson_id');
            $table->unique('course_id');
        });
    }

    public function down(): void
    {
        // As chaves estrangeiras precisam de um índice. A MariaDB guarda o índice simples quando se cria o único; o MySQL
        // pode tê-lo apagado. Volta (se faltar) antes de sair o único.
        $restore = function (string $table, string $column) {
            $name = "{$table}_{$column}_foreign";
            if (! Schema::hasIndex($table, $name)) {
                Schema::table($table, fn (Blueprint $t) => $t->index($column, $name));
            }
        };
        $restore('certificates', 'user_id');
        $restore('quizzes', 'lesson_id');
        $restore('quizzes', 'course_id');
        Schema::table('certificates', fn (Blueprint $t) => $t->dropUnique(['user_id', 'course_id']));
        Schema::table('quizzes', function (Blueprint $table) {
            $table->dropUnique(['lesson_id']);
            $table->dropUnique(['course_id']);
        });
    }
};

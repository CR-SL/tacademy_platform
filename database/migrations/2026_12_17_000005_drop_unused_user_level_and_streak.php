<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/**
 * Revisão da base de dados (2026-12-17): users.level (bronze/prata/ouro) e users.streak_days vinham do início do
 * projeto e nada na plataforma os usa. Saem.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropColumn(['level', 'streak_days']);
        });
    }

    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->enum('level', ['bronze', 'silver', 'gold'])->default('bronze');
            $table->unsignedInteger('streak_days')->default(0);
        });
    }
};

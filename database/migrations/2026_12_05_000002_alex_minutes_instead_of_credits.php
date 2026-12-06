<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Avatar (2026-12-05): vendem-se pacotes de minutos, que servem só no curso onde foram comprados.
 * Substitui os créditos (1 crédito = 1 conversa, válidos em qualquer curso):
 * - alex_minutes: minutos comprados por aluno e curso (um registo por compra confirmada);
 * - contact_requests.credits → minutes; pedidos "creditos" → "minutos";
 * - saem users.alex_credits e alex_conversations.paid_credit (as conversas gastam os minutos do curso).
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('alex_minutes', function (Blueprint $table) {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->foreignId('course_id')->constrained()->cascadeOnDelete();
            $table->unsignedSmallInteger('minutes');
            $table->foreignId('contact_request_id')->nullable()->unique()->constrained()->nullOnDelete();
            $table->timestamps();
            $table->index(['user_id', 'course_id']);
        });

        Schema::table('contact_requests', fn (Blueprint $table) => $table->renameColumn('credits', 'minutes'));
        DB::table('contact_requests')->where('kind', 'creditos')->update(['kind' => 'minutos']);
        Schema::table('alex_conversations', fn (Blueprint $table) => $table->dropColumn('paid_credit'));
        Schema::table('users', fn (Blueprint $table) => $table->dropColumn('alex_credits'));
    }

    public function down(): void
    {
        Schema::table('users', fn (Blueprint $table) => $table->unsignedInteger('alex_credits')->default(0));
        Schema::table('alex_conversations', fn (Blueprint $table) => $table->boolean('paid_credit')->default(false)->after('place'));
        DB::table('contact_requests')->where('kind', 'minutos')->update(['kind' => 'creditos']);
        Schema::table('contact_requests', fn (Blueprint $table) => $table->renameColumn('minutes', 'credits'));
        Schema::dropIfExists('alex_minutes');
    }
};

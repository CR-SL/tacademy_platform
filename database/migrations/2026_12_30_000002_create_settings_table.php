<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Valores que o administrador muda na plataforma, sem mexer no servidor (o primeiro: o preço do avatar). */
return new class extends Migration
{
    public function up(): void
    {
        if (Schema::hasTable('settings')) return;
        Schema::create('settings', function (Blueprint $table) {
            $table->string('key', 60)->primary();
            $table->json('value');
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('settings');
    }
};

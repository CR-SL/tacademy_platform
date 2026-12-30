<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

/** Pagamentos na plataforma (easypay). O pedido (contact_requests) só nasce quando o dinheiro está confirmado. */
return new class extends Migration
{
    public function up(): void
    {
        Schema::create('payments', function (Blueprint $table) {
            $table->id();
            $table->ulid('ulid')->unique(); // também é a chave enviada à easypay
            $table->foreignId('user_id')->nullable()->constrained('users')->nullOnDelete();
            $table->foreignId('course_id')->nullable()->constrained('courses')->nullOnDelete();
            $table->foreignId('contact_request_id')->nullable()->constrained('contact_requests')->nullOnDelete();
            $table->string('kind', 20); // compra | minutos
            $table->unsignedSmallInteger('minutes')->nullable();
            $table->decimal('amount', 8, 2);
            $table->boolean('is_test')->default(false);
            $table->string('status', 20)->default('aberto'); // ver App\Models\Payment
            $table->string('method', 5)->nullable();
            $table->string('checkout_id', 64)->nullable();
            $table->string('payment_id', 64)->nullable()->unique();
            $table->string('entity', 10)->nullable();
            $table->string('reference', 20)->nullable();
            $table->timestamp('expires_at')->nullable();
            $table->timestamp('paid_at')->nullable();
            $table->string('note', 255)->nullable(); // porque ficou "a rever"
            $table->timestamps();
            $table->index(['user_id', 'status']);
        });
        Schema::table('contact_requests', function (Blueprint $table) {
            $table->boolean('is_test')->default(false)->after('payment_ref'); // compra fictícia: não conta para a receita
        });
    }

    public function down(): void
    {
        Schema::table('contact_requests', fn (Blueprint $table) => $table->dropColumn('is_test'));
        Schema::dropIfExists('payments');
    }
};

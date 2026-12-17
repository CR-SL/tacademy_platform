<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Revisão da base de dados (2026-12-17): o pedido de compra guarda o título do curso no momento do pedido
 * (como o valor), para o registo da compra não mudar quando o curso muda de nome. As compras pessoais antigas já
 * concluídas e sem valor ficam com o preço que o curso tem hoje (o melhor que se sabe), para a receita deixar de depender dele.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('contact_requests', function (Blueprint $table) {
            $table->string('course_title', 200)->nullable()->after('course_id');
        });

        DB::table('contact_requests')->whereNotNull('course_id')->orderBy('id')->each(function ($r) {
            $course = DB::table('courses')->where('id', $r->course_id)->first(['title', 'price']);
            if (! $course) return;
            $set = ['course_title' => $course->title];
            // Só compras de cursos já concluídas (minutos: o preço não é o do curso; nas por concluir, sem valor
            // quer dizer "pedido antigo, conta como pago" e o gestor não tem de pedir referência — ver needsPayment)
            if ($r->amount === null && $r->type === 'particular' && $r->kind === 'compra' && $r->status === 'concluido') {
                $set['amount'] = $course->price;
            }
            DB::table('contact_requests')->where('id', $r->id)->update($set);
        });
    }

    public function down(): void
    {
        Schema::table('contact_requests', function (Blueprint $table) {
            $table->dropColumn('course_title');
        });
    }
};

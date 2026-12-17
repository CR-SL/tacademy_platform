<?php

use Illuminate\Contracts\Encryption\DecryptException;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Crypt;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Revisão da base de dados (2026-12-17): o NIF passa a ficar cifrado (com a APP_KEY) nos utilizadores, nos pedidos
 * e nas empresas. Quem tiver uma cópia da base de dados não o consegue ler. A plataforma nunca procura por NIF,
 * por isso nada deixa de funcionar. O texto cifrado é comprido: as colunas passam a TEXT.
 * Atenção: sem a APP_KEY que os cifrou, os NIF perdem-se (ver ENTREGA.md).
 */
return new class extends Migration
{
    private const TABLES = ['users', 'contact_requests', 'companies'];

    public function up(): void
    {
        foreach (self::TABLES as $table) {
            Schema::table($table, fn (Blueprint $t) => $t->text('nif')->nullable()->change());
            DB::table($table)->whereNotNull('nif')->orderBy('id')->each(function ($row) use ($table) {
                if ($this->isEncrypted($row->nif)) return; // já cifrado (migração corrida a meio)
                DB::table($table)->where('id', $row->id)->update(['nif' => Crypt::encryptString($row->nif)]);
            });
        }
    }

    public function down(): void
    {
        foreach (self::TABLES as $table) {
            DB::table($table)->whereNotNull('nif')->orderBy('id')->each(function ($row) use ($table) {
                if (! $this->isEncrypted($row->nif)) return;
                DB::table($table)->where('id', $row->id)->update(['nif' => Crypt::decryptString($row->nif)]);
            });
            Schema::table($table, fn (Blueprint $t) => $t->string('nif', 20)->nullable()->change());
        }
    }

    private function isEncrypted(string $value): bool
    {
        try {
            Crypt::decryptString($value);

            return true;
        } catch (DecryptException) {
            return false;
        }
    }
};

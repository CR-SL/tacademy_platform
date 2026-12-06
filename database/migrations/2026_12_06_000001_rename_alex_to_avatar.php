<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * O nome interno "alex" passa a "avatar" (2026-12-06): pode haver avatares com outros nomes, e o Alex é só o nome
 * por omissão. Muda o nome das tabelas, das colunas dos cursos, das permissões guardadas nos perfis e da caixa do
 * avatar nas disposições guardadas dos utilizadores. Os dados ficam todos.
 */
return new class extends Migration
{
    private const COLUMNS = ['enabled', 'pal_id', 'face_id', 'blocked', 'name'];

    public function up(): void
    {
        $this->rename('alex', 'avatar');
    }

    public function down(): void
    {
        $this->rename('avatar', 'alex');
    }

    private function rename(string $from, string $to): void
    {
        Schema::rename("{$from}_conversations", "{$to}_conversations");
        Schema::rename("{$from}_minutes", "{$to}_minutes");
        Schema::table('courses', function (Blueprint $table) use ($from, $to) {
            foreach (self::COLUMNS as $c) {
                $table->renameColumn("{$from}_{$c}", "{$to}_{$c}");
            }
        });

        // Permissões guardadas: cursos.alex e cursos.alex.gerir
        DB::table('roles')->whereNotNull('permissions')->get(['id', 'permissions'])->each(function ($role) use ($from, $to) {
            $p = json_decode($role->permissions, true) ?: [];
            $new = array_map(fn ($k) => preg_replace('/^cursos\.'.$from.'(\.|$)/', 'cursos.'.$to.'$1', $k), $p);
            if ($new !== $p) {
                DB::table('roles')->where('id', $role->id)->update(['permissions' => json_encode(array_values($new))]);
            }
        });

        // Disposições guardadas: a caixa "alex" de cada página (posição, ordem, oculta, recolhida). A chave "avatar"
        // de cima (o tamanho da caixa, igual em todas as páginas) não é uma página e fica como está.
        DB::table('users')->whereNotNull('panel_layouts')->where('panel_layouts', 'like', '%"'.$from.'"%')
            ->get(['id', 'panel_layouts'])->each(function ($u) use ($from, $to) {
                $all = json_decode($u->panel_layouts, true);
                if (! is_array($all)) {
                    return;
                }
                foreach ($all as $view => $l) {
                    if ($view === 'avatar' || ! is_array($l)) {
                        continue;
                    }
                    if (isset($l['items'][$from]) && ! isset($l['items'][$to])) {
                        $l['items'][$to] = $l['items'][$from];
                        unset($l['items'][$from]);
                    }
                    foreach (['order', 'hidden', 'collapsed'] as $list) {
                        if (isset($l[$list]) && is_array($l[$list])) {
                            $l[$list] = array_map(fn ($id) => $id === $from ? $to : $id, $l[$list]);
                        }
                    }
                    $all[$view] = $l;
                }
                DB::table('users')->where('id', $u->id)->update(['panel_layouts' => json_encode($all)]);
            });
    }
};

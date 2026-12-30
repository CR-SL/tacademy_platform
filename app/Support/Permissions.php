<?php

namespace App\Support;

/**
 * Permissões da plataforma, atribuídas por perfil na Administração › Permissões.
 * O admin tem sempre todas. Os valores iniciais são os de antes de haver permissões configuráveis.
 */
class Permissions
{
    /** chave => o que deixa fazer (texto em português; traduz-se ao mostrar) */
    public const ALL = [
        // Caixas de aprender no Início (2026-11-10): os seus cursos, continuar, notas, resultados, sugestões
        'aprender' => 'Ver as caixas de aluno no Início',
        'cursos.criar' => 'Criar e editar os próprios cursos',
        'cursos.publicar' => 'Publicar os próprios cursos no catálogo',
        'cursos.todos' => 'Editar qualquer curso do catálogo',
        'cursos.avatar' => 'Ligar o avatar nos próprios cursos',
        'cursos.avatar.gerir' => 'Desligar e bloquear o avatar em qualquer curso',
        'equipa' => 'Acompanhar a sua equipa, enviar lembretes e atribuir cursos',
        'pedidos' => 'Tratar pedidos e autorizar compras',
        'equipas' => 'Criar e gerir equipas de empresas',
        'opinioes' => 'Aprovar as opiniões dos alunos e as respostas dos formadores',
        'estatisticas' => 'Ver a Administração e as estatísticas',
        'pessoas' => 'Gerir pessoas (contas, perfis e convites)',
    ];

    public const DEFAULTS = [
        'aluno' => ['aprender'],
        'formador' => ['cursos.criar', 'cursos.publicar', 'cursos.avatar'],
        'team_leader' => ['aprender', 'equipa'],
        'gestor_cursos' => ['pedidos', 'equipas', 'cursos.avatar.gerir', 'opinioes'],
    ];

    /** Perfis pela ordem em que aparecem, com o nome a mostrar e uma frase. */
    public const ROLES = [
        'aluno' => ['Aluno', 'Vê o catálogo, compra e faz cursos.'],
        'formador' => ['Formador', 'Cria cursos no editor e acompanha os seus alunos.'],
        'team_leader' => ['Responsável de equipa', 'Acompanha a equipa da sua empresa.'],
        'gestor_cursos' => ['Gestor de cursos', 'Trata pedidos, equipas e compras.'],
        'admin' => ['Admin', 'Tem acesso a tudo.'],
    ];

    public static function keys(): array
    {
        return array_keys(self::ALL);
    }
}

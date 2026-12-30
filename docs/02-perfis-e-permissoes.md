# 2. Perfis e permissões

Cada pessoa tem **um perfil** (`users.role_id` → `roles`). Cada perfil tem uma lista de **permissões**, que o admin muda em Administração › Permissões. O código pergunta sempre pela permissão, nunca pelo perfil (com duas exceções, abaixo).

Tudo isto está em `app/Support/Permissions.php`.

## Os perfis

| Perfil (`roles.name`) | Quem é | Permissões de origem |
|---|---|---|
| `aluno` | Técnico que faz cursos. Quem se regista sozinho é sempre aluno | `aprender` |
| `team_leader` | Aluno que também acompanha a equipa da sua empresa | `aprender`, `equipa` |
| `formador` | Cria, publica e vende os seus cursos; acompanha os seus alunos (progresso, vídeo visto, notas, última atividade) e confirma presenças | `cursos.criar`, `cursos.publicar`, `cursos.avatar` |
| `gestor_cursos` | Equipa t.academy: pedidos, equipas, compras, opiniões | `pedidos`, `equipas`, `cursos.avatar.gerir`, `opinioes` |
| `admin` | Tem acesso a tudo | todas, sempre |

## As permissões

| Permissão | O que deixa fazer |
|---|---|
| `aprender` | Ver as caixas de aluno no Início (fazer cursos não precisa de permissão) |
| `cursos.criar` | Criar e editar os próprios cursos |
| `cursos.publicar` | Publicar os próprios cursos (e criar cursos "Brevemente") |
| `cursos.todos` | Editar e publicar qualquer curso |
| `cursos.avatar` | Ligar o avatar nos próprios cursos |
| `cursos.avatar.gerir` | Desligar e bloquear o avatar em qualquer curso |
| `equipa` | Acompanhar a sua equipa, enviar lembretes e atribuir cursos |
| `pedidos` | Tratar pedidos e autorizar compras |
| `equipas` | Criar e gerir equipas de empresas |
| `opinioes` | Aprovar opiniões dos alunos e respostas dos formadores |
| `estatisticas` | Ver a Administração e as estatísticas |
| `pessoas` | Gerir pessoas (contas, perfis e convites); as permissões são só do admin |

**Mudar permissões:** os cliques em Administração › Permissões só valem com "Guardar alterações", que mostra antes quantas pessoas são afetadas. Guarda-se tudo ou nada (`PeopleController::permissions`) e cada perfil mudado fica no registo.

**Mudar o perfil a várias pessoas** (`PeopleController::changeRoles`): também tudo ou nada. Não inclui a própria conta nem o perfil de team leader, que se trata em Equipas.

## Como o código as verifica

- **No modelo:** `$user->canDo('pedidos')`. O admin devolve sempre `true` (`User::canDo`).
- **Nas rotas:** cada permissão é também um Gate com o mesmo nome (`AppServiceProvider`), por isso as rotas usam `->middleware('can:pedidos')`. Há um `Gate::before` que deixa passar o admin.
- **Nos cursos:** `app/Policies/CoursePolicy.php`. `cursos.criar` dá o próprio curso; `cursos.todos` dá qualquer curso; publicar pede `cursos.publicar` no próprio curso ou `cursos.todos`.
- **No React:** a página recebe o que pode mostrar. A interface esconde botões, mas quem decide é sempre o servidor.

**As duas exceções que olham para o perfil:**
1. `team_leader` precisa de ter empresa (`User::isTeamLeader`). Sem empresa, o perfil não faz sentido, e a Administração não deixa gravá-lo (`PeopleController::guardRole`).
2. A navegação e o Início: `formador`, `gestor_cursos` e `admin` veem só o seu trabalho (`User::worksOnly`, `hasWork`, `learns`). O aluno e o team leader veem a parte de aprender.

## Regras de segurança das pessoas

`app/Http/Controllers/Admin/PeopleController.php`:
- Quem tem `pessoas` mas não é admin não cria admins, não promove ninguém a admin e não mexe em contas de admin (senão podia tornar-se admin a si próprio).
- Fica sempre pelo menos um admin.
- **Desativar** uma conta (soft delete) impede a pessoa de entrar. A conta fica guardada e pode ser reativada.
- **Apagar a conta (RGPD)** é outra coisa: só o próprio aluno o faz, nas Definições (`User::canEraseOwnAccount`). Os outros perfis têm cursos e trabalho ligados à conta. Ver o fluxo em [Fluxos](03-fluxos.md#9-apagar-a-conta-rgpd).

## O que cada perfil vê

O Início e a barra montam-se pelas permissões, não pelo perfil. Com as permissões de origem fica assim:

| Permissão | Caixas no Início (`WorkArea::panels`, `StudentArea`) | Na barra (`Layouts/StudentLayout.jsx`) |
|---|---|---|
| `aprender` | Continuar, os meus cursos, prazos, testes por fazer, resultados, notas, documentos, sugestões, mensagens | Início, Os meus cursos, Documentos, Avaliações, Certificados, Catálogo |
| `equipa` | Equipa (quem precisa de atenção) | Equipas (`/equipa`) |
| `cursos.criar` | Os seus cursos e os resultados dos seus alunos | Os meus cursos (editor), Avaliações dos alunos |
| `cursos.todos` | Catálogo (publicados, rascunhos, os mais recentes) | Gerir cursos |
| `pedidos` | Pedidos novos e compras por autorizar | Pedidos e o sino do topo |
| `equipas` | Equipas (lugares e quem está fora do prazo) | Equipas (`/gestao/equipas`) |
| `opinioes` | (só na barra) | Opiniões, com o número por rever |
| `estatisticas` | Esta semana (`AdminStats::week`; as mudanças de permissões e contas desativadas só para o admin), Riscos, números de 30 dias, cliques | Administração |
| `pessoas` | Pessoas (contas novas, quem nunca entrou) | Administração (Pessoas e Certificados) |
| `cursos.avatar.gerir` | (só na Administração) | Administração |

Todos têm Definições e Contactos no menu da conta.

O Início é uma só página (`/dashboard`, `DashboardController`). Cada caixa só existe para quem tem a permissão dela, e só se calculam os dados das caixas visíveis (`app/Services/WorkArea.php` para o trabalho, `app/Services/StudentArea.php` para aprender). Cada pessoa pode reordenar e esconder caixas (`users.panel_layouts`); no telemóvel, a ordem (`order`) e as caixas fechadas (`phoneHidden`) são à parte das do computador (`items`, `hidden`). O aluno abre com a disposição Essencial e pode escolher Estudo ou Completa (`resources/js/Pages/Dashboard.jsx`).

O que pede ação aparece na caixa **Pendentes** e em números na barra (`app/Services/Tasks.php`). O sino do topo é só para quem trata pedidos.

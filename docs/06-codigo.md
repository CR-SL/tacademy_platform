# 6. Código

Como o código está organizado e as convenções a seguir.

## O caminho de um pedido

```mermaid
flowchart LR
    B["Browser (React)"] -->|"Inertia: GET ou POST"| R["routes/web.php"]
    R --> M["Middleware: auth, verified, can:permissão, throttle"]
    M --> C["Controlador (valida)"]
    C --> S["Serviço (regras)"]
    S --> DB[("Base de dados")]
    C -->|"Inertia::render(Página, dados)"| B
```

- **Não há API.** Cada página é um componente React em `resources/js/Pages`, e o controlador devolve `Inertia::render('Pasta/Pagina', [...dados])`. Os formulários usam `router.post`/`useForm` do Inertia e o controlador responde com `redirect()->back()->with('status', '…')`.
- **Exceções que devolvem JSON:** o editor de cursos (gravação automática e envio de ficheiros aos pedaços), o progresso do vídeo, o avatar e a pesquisa do topo.
- **Dados partilhados por todas as páginas** (`HandleInertiaRequests::share`): a pessoa (só os campos que a interface usa), o perfil, `can` (as permissões, para mostrar botões), a língua, os avisos (`flash.status`, `flash.problem`), os números da barra e o avatar.

## Pastas do servidor

| Pasta | O quê |
|---|---|
| `routes/web.php` | Todas as rotas da plataforma, agrupadas por área e protegidas por middleware. `routes/auth.php`: entrar, registo, palavras-passe, validação |
| `app/Http/Controllers` | Controladores leves, por área: `Learn` (aluno na aula), `Instructor` (formador), `Staff` (gestor), `Team` (team leader), `Admin`, `Auth`. Na raiz: catálogo, compras, contactos, Início, avatar, opiniões, pesquisa, definições |
| `app/Http/Middleware` | `HandleInertiaRequests` (dados partilhados), `SecurityHeaders` (CSP e cabeçalhos), `SetLocale` (língua), `TouchLastActive` (última atividade), `TrustHosts` (só o domínio do `APP_URL`) |
| `app/Http/Requests` | Validações maiores: `ContactRequestForm`, `ProfileUpdateRequest`, `Auth/LoginRequest` (limites de tentativas por IP e por email) |
| `app/Services` | As regras do negócio (tabela abaixo) |
| `app/Support` | Peças à parte: `Permissions`, `Activity` e `ActivityRecorder` (registo), `AccountEraser` (RGPD), `CourseFiles` (ficheiros privados), `OrphanFiles` (ficheiros sem uso), `Captions` (legendas), `GoogleLink`, `InviteLink`, `ErrorReporting` (emails de erro), `Csv` (exportações seguras) |
| `app/Models` | Modelos Eloquent com relações e regras pequenas: `Enrollment::expiresAt`/`deadline`, `User::canDo`, `ContactRequest::needsPayment`, `Company::seats` |
| `app/Policies/CoursePolicy.php` | Quem vê, edita, publica e apaga cada curso |
| `app/Rules/Nif.php` | Validação do NIF português |
| `app/Mail` | `PlatformMail` (o modelo único de email, `resources/views/emails/message.blade.php`) e `ErrorAlert` |
| `config/tacademy.php` | Opções da plataforma (ficheiros privados, tamanhos máximos, emails, CSP, avatar). `config/services.php`: Tavus e Resend |
| `routes/console.php` | Comandos (`activity:prune`, `files:clean`, `files:make-private`) e o agendamento diário |

### Os serviços

| Serviço | Faz |
|---|---|
| `LearningService` | Acesso, progresso do vídeo, perguntas rápidas, testes, nota, certificado |
| `CertificatePdf` | O certificado em PDF (dompdf) e o QR (bacon-qr-code) |
| `CourseBuilder` | Editor: converte o curso para o editor e grava-o (sincroniza módulos, aulas, anexos, testes); o que falta para publicar |
| `TeamService` | Equipas: criar, membros, inscrições, relatório, lembretes, atribuir, avisos aos gestores |
| `Purchases` | Confirmar uma compra pessoal (curso ou minutos) |
| `BunnyStream` | Vídeos no Bunny: criar, assinar o envio, estado, link do aluno, apagar |
| `AvatarService`, `TavusClient` | Conversas com o avatar, minutos, contexto, aviso do Tavus |
| `ComingSoon` | «Avisa-me» e os emails quando o curso abre |
| `Opinions` | Opiniões, respostas e aprovação |
| `StudentArea` | Dados das caixas e páginas do aluno |
| `WorkArea` | Caixas de trabalho do Início, por permissão |
| `InstructorArea` | Área do formador e resultados dos alunos |
| `CourseLearners` | Alunos de cada curso, ficha do aluno e quem precisa de ajuda |
| `Tasks` | Caixa Pendentes e números da barra |
| `AdminStats` | Números da Administração |
| `PlatformSearch` | Pesquisa do topo (só áreas e cursos) |

`TeamService`, `StudentArea`, `InstructorArea`, `AdminStats` e `Tasks` são **uma instância por pedido** (`AppServiceProvider::register`): guardam contas já feitas, porque a barra, os Pendentes e as caixas pedem o mesmo relatório várias vezes.

## Pastas da interface

| Pasta | O quê |
|---|---|
| `resources/js/Pages` | Uma página por ecrã, com as subpastas dos controladores |
| `resources/js/Layouts` | `StudentLayout.jsx` (a barra de todas as páginas com sessão, montada pelas permissões) e `GuestLayout.jsx` |
| `resources/js/Components/ui` | A base de botões, campos, caixas e números. **Usar estes**, não criar outros |
| `resources/js/Components/…` | Por área: `Learn` (aula, `CinemaPlayer.jsx`), `CourseBuilder` (editor), `Avatar`, `Panels` (caixas do Início), `Admin`, `Teams` |
| `resources/js/i18n.js` | `t('texto em português', { variavel })` |
| `resources/css` | `app.css` (tokens e base), um ficheiro por área (`lesson.css`, `panels.css`, `avatar.css`, …) |
| `resources/views` | Só o `app.blade.php`, os emails e as páginas de erro |

O design system (cores, letra Manrope, componentes, tom) está em [`../DESIGN.md`](../DESIGN.md). Temas claro e escuro têm de funcionar sempre; a entrada fica sempre em claro.

## Convenções

- **Língua do código:** os comentários e os textos estão em português. Os nomes de classes e funções estão em inglês (`LearningService`), mas algumas chaves do negócio ficam em português, porque é assim que a equipa fala: perfis (`gestor_cursos`), permissões (`cursos.criar`), estados dos pedidos (`aguardar_pagamento`), tipos de atividade (`exercicio`), lugares do avatar (`inicio`, `aula`).
- **Textos da interface:** sempre dentro de `__('…')` (PHP) ou `t('…')` (React), escritos em português, com a tradução em `lang/en.json` (chave = a frase em português). Frases inteiras, nunca pedaços colados. Plurais com `trans_choice`. O conteúdo dos cursos não se traduz.
- **Controladores leves, regras nos serviços.** Uma regra vive num só sítio (por exemplo, a validade só em `Enrollment::expiresAt`) e o resto chama-a.
- **Só dados reais:** nada de números, notificações ou exemplos inventados na interface.
- **O servidor decide.** A interface esconde o que a pessoa não pode fazer, mas cada rota volta a verificar.
- **Emails:** sempre por `PlatformMail::deliver`, que nunca faz falhar a ação da pessoa (uma falha fica só no registo). Na língua de quem recebe (`PlatformMail::inLocaleOf`). Com `MAIL_ALWAYS_TO`, vão todos para essa caixa (testes).
- **Trabalho depois da resposta:** não há fila. O que pode demorar (emails a muitas pessoas) usa `dispatch(fn () => …)->afterResponse()`.
- **Registo de atividade:** ações importantes com `Activity::log('curso.publicado', $curso)`. As mudanças nos modelos registam-se sozinhas (`ActivityRecorder`). Registar nunca faz falhar a ação.
- **Dados pessoais novos:** acrescentar ao `AccountEraser` e ao `DatabaseReviewTest`.
- **Migrações:** uma por alteração, com `down()` que funciona. Testar numa cópia da base de dados (subir, descer, subir) antes de correr na verdadeira.

## Testes

```
php artisan test
php artisan test --filter=LearningTest
```

- SQLite em memória (`phpunit.xml`): não toca na base de dados local.
- Os discos de ficheiros são falsos (`Storage::fake`) nos testes que mexem em ficheiros.
- Os mais importantes: `LearningTest` e `ScoringTest` (progresso, testes, nota, certificado), `TeamsAndRequestsTest` (equipas, pedidos, compras), `CourseBuilderTest` (editor e publicar), `AvatarTest`, `AccountErasureTest` e `DatabaseReviewTest` (RGPD), `SecurityHeadersTest`, `MediaTest` (ficheiros privados), `PerformanceTest` (número de consultas).
- Ao mudar uma regra, mudar ou acrescentar o teste dela.

Compilar a interface: `npm run build` (produção) ou `npm run dev` (ao programar).

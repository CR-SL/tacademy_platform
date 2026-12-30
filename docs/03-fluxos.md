# 3. Fluxos

Os percursos principais da plataforma, do ecrã até ao código. Cada fluxo diz onde começa, o que acontece e que ficheiros o fazem.

1. [Registo e entrada](#1-registo-e-entrada)
2. [Pedido de contacto](#2-pedido-de-contacto)
3. [Compra de um curso (pessoal)](#3-compra-de-um-curso-pessoal)
4. [Empresa: do pedido à equipa](#4-empresa-do-pedido-à-equipa)
5. [Team leader: acompanhar a equipa](#5-team-leader-acompanhar-a-equipa)
6. [Formador: criar e publicar um curso](#6-formador-criar-e-publicar-um-curso)
7. [Aluno: fazer um curso até ao certificado](#7-aluno-fazer-um-curso-até-ao-certificado)
8. [Avatar (Tavus)](#8-avatar-tavus)
9. [Apagar a conta (RGPD)](#9-apagar-a-conta-rgpd)
10. [Opiniões](#10-opiniões)

---

## 1. Registo e entrada

Há duas maneiras de ter conta: registar-se sozinho (fica **aluno**) ou ser **convidado** por uma equipa.

```mermaid
flowchart TD
    A["Entrada (/)"] --> B{"Tem conta?"}
    B -->|"Não"| C["Criar conta: nome, email, telefone e NIF opcionais, palavra-passe"]
    C --> D["Conta de aluno + email para validar"]
    D --> E["Valida o email"]
    B -->|"Sim"| F["Entrar"]
    E --> G["Início (/dashboard)"]
    F --> G
    H["Gestor cria a equipa"] --> I["Conta criada com palavra-passe aleatória"]
    I --> J["Email: Definir palavra-passe (link de 3 dias)"]
    J --> K["Define a palavra-passe: email fica validado"]
    K --> G
```

- **Registo:** `Auth/RegisteredUserController::store`. Quem se regista é sempre `aluno`. Há um campo escondido `website` que trava robôs. O telefone e o NIF são opcionais (`User::contactRules`).
- **Validar o email:** quase todas as páginas com sessão pedem o email validado (middleware `verified`).
- **Convite:** `TeamService::syncMembers` cria a conta e `TeamService::invite` envia o email com `InviteLink::url` (broker de palavras-passe `invites`, 3 dias). Definir a palavra-passe pelo convite valida o email.
- **Mudar ou repor a palavra-passe** termina as outras sessões da pessoa (`InviteLink::endOtherSessions`).
- **Entrada:** `Auth/AuthenticatedSessionController` e a página `Pages/Auth/Entrada.jsx` (entrar e criar conta no mesmo ecrã).
- **Língua:** cada pessoa escolhe PT ou EN (`users.locale`, `LocaleController`, middleware `SetLocale`). Os emails saem na língua da pessoa (`PlatformMail::inLocaleOf`).

## 2. Pedido de contacto

Qualquer pessoa, com ou sem sessão, pode escrever em **Contactos** (`/plataforma/contactos`).

- **Particular:** fica um pedido `esclarecimento`.
- **Empresa:** indica a empresa, o tamanho da equipa e, opcionalmente, o curso e a lista de participantes ("Nome, email" por linha). Com curso, fica um pedido `compra` (de empresa). Sem curso, `esclarecimento`.
- O pedido entra em **Pedidos** do gestor de cursos, com um email de aviso aos gestores (`TeamService::notifyStaff`) e o número no sino.
- O gestor responde dentro do pedido. A resposta vai por email e fica na conversa do pedido (`RequestMessage`).

Ficheiros: `ContactController`, `Http/Requests/ContactRequestForm.php`, `Staff/RequestController`, `Pages/Staff/Requests.jsx`.

### Tipos e estados dos pedidos

| Tipo (`kind`) | De onde vem |
|---|---|
| `esclarecimento` | Contactos, sem curso (ou particular) |
| `compra` | Contactos de empresa com curso (`type=empresa`), ou compra pessoal no catálogo (`type=particular`) |
| `minutos` | Compra de minutos de avatar de um curso |
| `alteracao` | Team leader pede uma alteração à equipa |

```mermaid
stateDiagram-v2
    [*] --> novo: contactos, alteração de equipa
    [*] --> aguardar_pagamento: compra pessoal com valor, minutos
    [*] --> pago: compra pessoal de curso gratuito
    novo --> em_esclarecimento
    novo --> aguardar_pagamento
    em_esclarecimento --> aguardar_pagamento
    aguardar_pagamento --> pago
    pago --> equipa_criada: compra de empresa
    pago --> concluido: compra pessoal autorizada
    aguardar_pagamento --> concluido: gestor confirma com a referência
    equipa_criada --> concluido
    novo --> cancelado
    em_esclarecimento --> cancelado
    aguardar_pagamento --> cancelado
```

Os estados estão em `ContactRequest::STATUSES`. Os abertos em `ContactRequest::OPEN`. Os que ainda se podem autorizar em `ContactRequest::AUTHORIZABLE` (`aguardar_pagamento` e `pago`).

**Atrasados** (`ContactRequest::isLate`): um pedido `novo` está atrasado passado 1 dia útil; um `em_esclarecimento` ou `pago`, passados 3 dias úteis sem novidades. `aguardar_pagamento` e `equipa_criada` nunca contam. Os feriados contam como dias úteis. A lista abre já filtrada com `/gestao/pedidos?vista=atrasados&estado=novo` (vistas: `abertos`, `meus`, `atribuir`, `atrasados`, `todos`).

**Ficar com um pedido** (`requests.take`): muda só o responsável, nunca o estado nem a contagem do atraso. Só vale para pedidos abertos sem responsável, por isso ninguém tira um pedido a um colega.

## 3. Compra de um curso (pessoal)

**Ainda não há pagamento na plataforma.** A compra cria um pedido e o gestor de cursos confirma o pagamento à mão, com a referência. Quando houver um fornecedor de pagamentos, o aviso dele chama o mesmo `Purchases::confirm` (ver `ENTREGA.md`, "Compras na aplicação").

```mermaid
sequenceDiagram
    actor Aluno
    participant Cat as Catálogo
    participant PC as PurchaseController
    participant Ped as Pedidos (gestor)
    participant P as Purchases::confirm
    Aluno->>Cat: Comprar
    Cat->>PC: POST /cursos/{slug}/comprar
    PC->>PC: Já tem acesso? Já há compra aberta?
    PC->>PC: Pede o NIF se o perfil não o tiver
    PC->>Ped: Pedido "compra", "A aguardar pagamento", com o preço de hoje
    Ped-->>Aluno: Gestor envia os dados de pagamento (resposta no pedido, por email)
    Aluno-->>Ped: Paga fora da plataforma
    Ped->>P: Autorizar, com a referência do pagamento
    P->>P: Pedido "concluido" (uma só vez, com a linha bloqueada)
    P->>Aluno: Inscrição pessoal + email "Já tens acesso"
```

- **Curso gratuito:** o pedido nasce `pago` (sem valor). O gestor autoriza sem referência.
- **Acesso expirado:** pode comprar outra vez. Ao confirmar, a validade conta de novo a partir desse dia (`TeamService::enroll`).
- **O preço fica no pedido** (`amount`), e também o título do curso (`course_title`). Se o curso mudar de preço ou de nome, o registo da compra não muda.
- **NIF:** pedido a quem compra com valor e não o tem no perfil (`User::ensureNif`). Fica guardado no perfil, cifrado.
- **Referência obrigatória** quando há dinheiro (`ContactRequest::needsPayment`, `Staff/RequestController::paymentRef`).

Ficheiros: `PurchaseController`, `Services/Purchases.php`, `Staff/RequestController::authorizePurchase`, `Pages/Catalog.jsx`.

## 4. Empresa: do pedido à equipa

**Uma empresa é uma equipa** (`companies`). A equipa compra **packs de 10 lugares** (`Company::SEATS_PER_PACK`) e tem uma lista de cursos (`company_course`). O pagamento é combinado fora da plataforma.

```mermaid
flowchart TD
    A["Empresa preenche Contactos com o curso e a lista de pessoas"] --> B["Pedido compra (empresa)"]
    B --> C["Gestor combina o pagamento e marca Pago"]
    C --> D["Criar equipa: nome, NIF, packs, cursos, pessoas, team leader"]
    D --> E["TeamService::createFromRequest"]
    E --> F["Cria as contas que não existem"]
    E --> G["Inscreve todos nos cursos da equipa"]
    E --> H["Convites por email (só depois de gravar)"]
    E --> I["Pedido fica equipa_criada"]
```

Regras de `TeamService::syncMembers` (a mesma função cria e altera a equipa):
- Não pode haver mais pessoas do que lugares.
- O team leader tem de estar entre os membros.
- Uma pessoa só pode estar numa empresa.
- Contas desativadas têm de ser reativadas primeiro (na Administração).
- Só alunos e team leaders mudam de perfil ao entrar. Um formador incluído na equipa continua formador.
- **Quem sai da equipa** mantém a conta, os cursos que comprou e os que já concluiu (com o certificado). Perde só o acesso aos cursos da equipa por concluir, mas o progresso fica guardado: se voltar, retoma onde estava (`Enrollment::releaseFromCompany`).
- Se alguém já tinha comprado o curso, a inscrição passa a contar para a equipa e continua pessoal: não a perde ao sair.

Depois de criada, o gestor muda a equipa em **Equipas** (`/gestao/equipas/{ulid}`, `Staff/TeamController`).

## 5. Team leader: acompanhar a equipa

Em **Equipas** (`/equipa`, `Team/TeamController`), o team leader vê só a sua equipa e o progresso nos cursos da equipa (as compras pessoais dos membros não aparecem).

| Ação | O que faz | Onde |
|---|---|---|
| Ver o progresso | Por pessoa e curso: aulas feitas, nota, prazo, última atividade | `TeamService::report` (poucas consultas, seja qual for o tamanho da equipa) |
| Quem precisa de atenção | Ainda não entrou, fora do prazo, parado há mais de 10 dias, ou por começar 10 dias depois de receber o curso | `TeamService::attentionReason` (a mesma regra no Início e nos Pendentes) |
| Atribuir curso | Um curso da equipa a pessoas escolhidas, com prazo opcional e email | `TeamService::assign` |
| Enviar lembrete | Email sobre um curso. Fica de fora quem já concluiu, quem recebeu um há menos de 20 horas, ou quem desligou os lembretes nas Definições | `TeamService::remind` |
| Pedir alteração | Adicionar ou retirar pessoa, mais lugares, novo curso, outro. Cria um pedido `alteracao` para o gestor | `Team/TeamController::requestChange` |

**O team leader não muda membros**: pede ao gestor de cursos.

**Prazos:** o da empresa (`enrollments.due_at`, ao atribuir) ou, se não houver, o do curso (`courses.deadline_days`, contado desde a inscrição). Ver `Enrollment::deadline`.

## 6. Formador: criar e publicar um curso

O formador cria o curso no **editor** (`/formador/cursos`, `Pages/Instructor/CourseEditor.jsx`). O editor grava sozinho (1,2 s depois de cada alteração) e envia sempre o curso inteiro. `CourseBuilder::save` sincroniza: atualiza pelo id, cria o novo e apaga o que saiu.

Os passos do editor:

| Passo | O quê |
|---|---|
| 0. Informação | Título, área, nível, capa, descrições, o que se aprende, pré-requisitos, tempo de estudo |
| 1. Programa | Módulos e atividades (ver abaixo) |
| 2. Avatar de ajuda | Ligar o avatar das dúvidas: nome, código do avatar (o PAL ID do Tavus) e código do rosto (FACE ID) |
| 3. Avaliação final | Nenhuma, perguntas, ou conversa com o avatar; nota mínima e peso na nota |
| 4. Preço e acesso | Preço ou gratuito, meses de acesso (3, 6, 12 ou sem fim), prazo (30 a 180 dias), certificado, presença na aula presencial |
| 5. Rever e publicar | Pré-visualizar e publicar |

**Atividades de um módulo** (`lessons.kind`):
- `aula`: com as partes que o formador liga (`video`, `material`, `notas`, `avatar`) e, se quiser, um teste no fim (perguntas ou avatar);
- `exercicio`: um trabalho a fazer (texto);
- `teste`: perguntas, ou uma conversa de avaliação com o avatar;
- `roleplay`: o avatar faz uma personagem e o aluno treina uma situação real.

**Ficheiros:** os vídeos vão aos pedaços de 1,5 MB (até 1 GB). Os anexos aceites são PDF, imagens e PowerPoint (só para descarregar), e links do Google Slides e Forms. Não se aceitam links do YouTube nem do Vimeo. O guia para fazer PDFs acessíveis está em `/formador/guia-pdf`.

**Legendas:** o formador junta ao vídeo um ficheiro `.srt` ou `.vtt` por língua (português e inglês, até 1 MB). O servidor converte-o para WebVTT simples (`App\Support\Captions`) e guarda-o com os anexos (`POST /formador/legendas`). O leitor desenha as legendas (`Components/Learn/captions.js`), desligadas até o aluno as ligar.

**Perguntas dos testes:** cada uma pode ter uma explicação e uma aula a rever.

### Publicar

```mermaid
flowchart LR
    R["Rascunho (draft)"] -->|"Publicar: sem nada em falta"| P["Publicado"]
    R -->|"Criar como Brevemente: título, área, capa"| S["Brevemente (soon)"]
    S -->|"Publicar"| P
    P -->|"Voltar a rascunho"| R
    S -->|"Voltar a rascunho"| R
```

- **O que falta para publicar** está em `CourseBuilder::publishProblems`: título, área e nível, capa, descrição curta (até 160 caracteres), pelo menos um módulo com uma aula, todas as aulas completas, minutos em todas as aulas de vídeo, perguntas da avaliação final, nome e PAL ID do avatar se estiver ligado, e o preço se não for gratuito.
- **Publicar** pede a permissão `cursos.publicar` (no próprio curso) ou `cursos.todos`.
- **Brevemente:** o curso aparece no catálogo com a fita «Brevemente» antes de estar pronto, com o mês previsto. O aluno carrega em «Avisa-me». Ao publicar, cada pessoa que pediu recebe um email, uma só vez, depois de a página responder (`ComingSoon::notifyOpened`). O endereço (`slug`) não muda depois de publicado ou Brevemente.
- **Recomendado:** o último passo mostra também o que melhora o curso (objetivos, pré-requisitos, legendas, explicações), sem impedir de publicar (`recommendations` em `CourseBuilder/model.js`).
- **Alterar um curso com inscritos:** as alterações não se gravam sozinhas. Ficam no computador do formador até «Publicar alterações», que mostra antes o que muda para os inscritos (`CourseBuilder/impact.js`, com os números de `GET /formador/cursos/{curso}/impacto`).
- **Voltar a rascunho:** sai do catálogo, mas quem está inscrito continua a ter acesso. Com inscritos, funciona como publicado: as alterações só lhes chegam com «Enviar aos inscritos», e o servidor recusa um curso incompleto. Os pedidos de aviso ficam guardados.
- **Apagar:** só em rascunho (soft delete).

Ficheiros: `Instructor/CourseBuilderController`, `Services/CourseBuilder.php`, `Services/ComingSoon.php`, `Policies/CoursePolicy.php`.

**Duplicar** (`POST /formador/cursos/{curso}/duplicar`, `CourseBuilder::duplicate`): cria um rascunho com o mesmo conteúdo, sem alunos, notas nem opiniões. Os ficheiros são partilhados e só se apagam quando nenhuma aula os usa.

**Acompanhar os alunos** (`CourseLearners`): cada curso tem a sua lista (`Pages/Instructor/Learners.jsx`), com quem precisa de ajuda primeiro (não passou num teste, parado há mais de 10 dias, ainda não começou ao fim de 10 dias). A ficha do aluno (`Components/Instructor/LearnerSheet.jsx`) abre na lista e nas Avaliações, e dela o formador pode escrever primeiro ao aluno. O Início do formador começa por «Precisa de ti» (`InstructorArea::tasks`).

## 7. Aluno: fazer um curso até ao certificado

```mermaid
flowchart TD
    A["Os meus cursos: abre o curso (caixa lateral)"] --> B["Escolhe uma aula (qualquer uma, sem ordem obrigatória)"]
    B --> C{"Tipo"}
    C -->|"Vídeo"| D["Conclui ao ver 90% dos segundos"]
    C -->|"Documento, texto, avatar"| E["Conclui ao abrir"]
    C -->|"Teste com perguntas"| F["Até 3 tentativas; conclui ao passar"]
    C -->|"Aula presencial"| G["Formador confirma em Alunos"]
    D --> H["afterProgress"]
    E --> H
    F --> H
    G --> H
    H --> I{"Todas as aulas?"}
    I -->|"Sim"| J["Inscrição concluída"]
    H --> K{"Critérios do certificado?"}
    K -->|"Sim"| L["Certificado TA-AAAA-XXXXXX"]
```

**Quem abre uma aula** (`LearningService::access`):
- inscrito, dentro da validade (`enrolled`);
- o formador do curso ou a gestão, em pré-visualização (`preview`);
- com a validade passada, já não abre (`expired`). Os documentos do curso continuam disponíveis para sempre.

**Vídeo** (`LearningService::recordProgress`, `completeVideoIfReady`):
- O leitor envia o mapa dos segundos realmente vistos. O servidor junta-o ao que já tinha.
- O browser pode mentir. Por isso cada envio só aceita, no máximo, o tempo real que passou desde o anterior, à velocidade 2× (a mais alta do leitor). Marcar a aula como vista sem a ver leva tanto tempo como vê-la a 2×.
- Só conclui com os minutos do vídeo indicados pelo formador (por isso são obrigatórios para publicar).
- **Perguntas rápidas** no fim do vídeo (`LessonCheck`): opcionais, respondem-se uma vez.

**Testes** (`LearningService::submitQuiz`, `submitFinal`):
- 3 tentativas por omissão (`quizzes.max_attempts`). Conta a melhor nota.
- Entre tentativas, o aluno vê o que acertou e errou e as aulas a rever das perguntas erradas. As respostas certas e as explicações só chegam ao browser quando passa ou esgota as tentativas.
- Cada pergunta pode ter um peso em % (a soma tem de dar 100).
- Os pedidos da mesma pessoa passam um de cada vez (a linha da pessoa fica bloqueada): um duplo clique não dá 4 tentativas nem 2 certificados.

**Nota do curso** (`LearningService::courseScore`): a média da melhor tentativa de cada teste com nota. Com avaliação final por perguntas, entra com o seu peso (`final_weight`) e os testes com o resto. A avaliação final com o avatar ainda não dá nota (a nota vem da plataforma dos avatares, ainda por ligar).

**Certificado** (`LearningService::afterProgress`, `certificateStatus`): sai sozinho quando o curso o tem ligado e o aluno cumpre:
- a % mínima de aulas feitas (`certificate_min_progress`);
- a nota mínima (`certificate_min_score`), se houver testes com nota;
- a presença na aula presencial, se o curso a exigir (o formador confirma em `/formador/cursos/{curso}/alunos`).

Há um só certificado por pessoa e curso. Guarda o nome da pessoa, o título do curso e o nome do formador **do dia em que saiu**: mudar o nome da conta ou o título do curso não muda um certificado já emitido.

**PDF** (`Services/CertificatePdf.php`, desenho em `resources/views/pdf/certificate.blade.php`): faz-se na hora, não fica guardado. A4 ao baixo, na língua da conta (o título do curso fica como foi escrito).
- Descarregam-no a própria pessoa (Certificados e caixa do curso), o team leader (só nos cursos da equipa) e quem tem a permissão `pessoas`.
- **Assinatura e carimbo:** o espaço está preparado, mas ainda não há imagens. Quando houver, põem-se no disco privado (`storage/app/private/certificados/`), em JPG de fundo branco: `assinatura-{id do formador}.jpg` e `carimbo.jpg`. Aparecem sozinhas, também nos certificados antigos desse formador.

**Confirmar um certificado:** `/certificado/{código}` abre sem sessão (QR do PDF e «Copiar link») e mostra só o nome, o curso, a data e o código. Em `/certificado` escreve-se o código. Não aparece nos motores de busca. O endereço do QR vem do `APP_URL`.

**Notas e mensagens:** o aluno escreve notas na aula, presas ao segundo do vídeo (`LessonNote`). Fala com o formador do curso por mensagens (`CourseMessage`). Para já, o aluno só fala com o formador.

Ficheiros: `Learn/CourseController`, `Learn/LessonController`, `Services/LearningService.php`, `Services/StudentArea.php`, `Pages/Learn/Lesson.jsx`, `Components/Learn/CinemaPlayer.jsx`.

## 8. Avatar (Tavus)

O avatar é um formador virtual em vídeo, do Tavus. A plataforma cria uma sala privada no Tavus para cada conversa e mostra-a dentro da página. A identidade, o papel e o que o avatar sabe vivem no **PAL** (a persona) do Tavus. A plataforma envia o contexto: quem é o aluno, o curso, a aula.

**Onde aparece** (`AvatarService::PLACES`):

| Lugar | O quê | Minutos |
|---|---|---|
| `inicio`, `aula` | Avatar de ajuda: tira dúvidas | Gasta os minutos do curso |
| `roleplay` | Faz uma personagem; o aluno treina | Gasta os minutos do curso |
| `teste` | Teste oral de uma atividade | À parte |
| `avaliacao` | Avaliação final com o avatar | À parte (`final_minutes`) |

**Minutos** (`AvatarService::minutesLeft`): cada aluno tem **30 minutos por curso** (`TAVUS_COURSE_MINUTES`), mais os que comprar para esse curso (limites e pacotes em Administração > Formador IA, `App\Support\AvatarRules`; a compra é um pedido `minutos`, confirmado como uma compra de curso). Conta o tempo real das conversas, em minutos completos.

```mermaid
sequenceDiagram
    actor Aluno
    participant AC as AvatarController
    participant AS as AvatarService
    participant T as Tavus
    Aluno->>AC: Falar (vídeo ou só voz)
    AC->>AS: start(place, aula)
    AS->>AS: Pode falar aqui? Tem minutos?
    AS->>AS: Termina a conversa que estiver aberta
    AS->>T: Cria a sala (PAL, contexto, tempo máximo, aviso de fim)
    T-->>Aluno: Sala de vídeo na página (Daily)
    Aluno->>AC: Terminar
    AC->>T: Fecha a sala
    T->>AC: Aviso: fim e transcrição (/webhooks/tavus, assinado)
```

- **Uma conversa de cada vez** por aluno.
- **O aviso do Tavus** (`/webhooks/tavus`) é verificado com uma assinatura derivada da `APP_KEY` (`AvatarService::validSignature`). Só funciona com o endereço público em HTTPS.
- **Transcrições** apagam-se ao fim de 90 dias (`Activity::pruneTranscripts`). A conversa fica, sem o texto.
- **Teste e roleplay** contam como feitos quando a conversa chega a começar. **A avaliação final com o avatar nunca fecha** até a plataforma dos avatares enviar a nota (`AvatarService::evaluationDone` devolve sempre `false`).
- **O gestor pode desligar ou bloquear** o avatar de um curso (`cursos.avatar.gerir`, Administração).

Ficheiros: `AvatarController`, `Services/AvatarService.php`, `Services/TavusClient.php`, `Components/Avatar/`.

## 9. Apagar a conta (RGPD)

Só o **aluno** apaga a própria conta, nas Definições. Os outros perfis são desativados na Administração.

É diferente de **desativar** (feito pela gestão), que se pode desfazer. Apagar não se desfaz. `Support/AccountEraser.php` faz tudo numa transação.

**Apaga:** o progresso, as tentativas dos testes, as notas, as mensagens com o formador, as conversas com o avatar (com as transcrições), as inscrições, as opiniões, os avisos de «Brevemente», as sessões, os convites e os pedidos de nova palavra-passe.

**Os certificados, a pessoa escolhe** (nada vem escolhido, e sem escolha a conta não se apaga):
- **Guardar:** fica o nome, o curso, a data, o código e uma «impressão digital» do email (`email_hash`, HMAC com a `APP_KEY`: confirma um email, mas não o revela). O certificado continua válido. Ficam enquanto a plataforma existir;
- **Apagar também:** deixam de se poder confirmar e não há segunda via.

**Pedido ao suporte:** em Administração › Certificados procura-se pelo email ou pelo código. O PDF só se envia para o email da pessoa. Se ela pedir, o certificado guardado apaga-se ali.

**Fica, sem dados pessoais:**
- a linha da conta, com o nome "Conta apagada" e um email que não existe (`apagada-{ulid}@conta-apagada.invalid`). O email verdadeiro fica livre para uma conta nova. Não se pode reativar;
- os pedidos de compra e os pagamentos: a lei obriga a guardar os registos de faturação;
- os outros pedidos (contactos sem compra), sem o nome, o email, o telefone, a mensagem e o que a pessoa escreveu na conversa;
- nos pedidos de empresa feitos por outra pessoa, a linha dela na lista de participantes passa a «Conta apagada»;
- o registo de atividade: as ações ficam, sem o nome, o email, o IP e o browser (`Activity::forget`).

**Quem criar tabelas novas com dados pessoais acrescenta-as aqui.** O teste `tests/Feature/DatabaseReviewTest.php` confirma que não sobra o email nem o nome em nenhuma tabela.

## 10. Opiniões

- O aluno dá a opinião (estrelas e comentário opcional) **só depois de concluir o curso**, na caixa do curso em Os meus cursos.
- A equipa t.academy (`opinioes`) aprova antes de aparecer no catálogo. Mudar a opinião volta a pô-la por aprovar.
- O formador responde no próprio comentário, no catálogo. A resposta também é aprovada.
- A média só aparece com pelo menos 3 opiniões aprovadas.

Ficheiros: `OpinionController`, `Services/Opinions.php`, `Pages/Staff/Opinions.jsx`.

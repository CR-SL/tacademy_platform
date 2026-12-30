# 4. Regras do negócio

As regras todas juntas, com o sítio do código onde vivem. Quando mudar uma regra, mudar também aqui.

## Acesso aos cursos

| Regra | Valor | Onde |
|---|---|---|
| Quem abre uma aula | Inscrito dentro da validade, ou o formador do curso e a gestão (pré-visualização). Não há aulas grátis de amostra | `LearningService::access`, `canOpen` |
| Ordem das aulas | Livre: o inscrito abre qualquer aula. Não há bloqueios nem botão "Concluir" | `LearningService` |
| Validade do acesso | `courses.access_months` (3, 6, 12 ou sem fim), contados desde a inscrição | `Enrollment::expiresAt` (a única regra; tudo o resto usa esta) |
| Acesso expirado | Pode comprar outra vez; ao dar o curso de novo, a validade conta a partir desse dia | `TeamService::enroll` |
| Documentos do curso | Ficam disponíveis para sempre, mesmo depois do fim do acesso | `StudentArea::documents` |
| Curso em rascunho | Sai do catálogo, mas quem está inscrito continua a ter acesso | `CourseBuilderController::unpublish` |
| Apagar um curso | Só em rascunho | `CourseBuilderController::destroy` |
| Inscrição pessoal | Criada sem empresa (compra): não se perde ao sair de uma equipa | `Enrollment::booted`, `personal` |

## Progresso

| Regra | Valor | Onde |
|---|---|---|
| Vídeo concluído | 90% dos segundos realmente vistos | `LearningService::videoReady` |
| Velocidade máxima aceite | 2×: cada envio só aceita os segundos que cabem no tempo real passado | `LearningService::MAX_PLAYBACK_RATE`, `recordProgress` |
| Duração do vídeo | A do formador (minutos, obrigatórios para publicar). A do leitor só conta se for pelo menos metade da do formador | `LearningService::videoDuration` |
| Documento, texto, avatar | Concluem ao abrir | `completeOnOpen` |
| Perguntas rápidas do vídeo | Opcionais; cada uma responde-se uma vez | `answerCheck` |
| Inscrição concluída | Todas as aulas feitas, ou o certificado emitido | `afterProgress` |
| Pedidos ao mesmo tempo | A linha da pessoa fica bloqueada: progresso, tentativas e certificado passam um de cada vez | `lockLearner` |

## Testes e nota

| Regra | Valor | Onde |
|---|---|---|
| Tentativas | 3 por omissão; o formador escolhe de 1 a 10 no editor (`lessons.max_attempts`, `courses.final_attempts` → `quizzes.max_attempts`) | `LearningService::maxAttempts` |
| Aulas a rever | Entre tentativas, as das perguntas erradas, se o formador as escolheu | `Learn/LessonController` |
| Respostas certas e explicações | Só aparecem quando o teste fecha (passou ou esgotou as tentativas) | `Learn/LessonController` |
| Pontos | Repartidos por igual entre as perguntas; o formador pode dar pesos (a soma tem de dar 100) | `CourseBuilder::quizReady` |
| Exercício | Não conta para a nota (`graded = false`) | `quizzes.graded` |
| Nota do curso | Média da melhor tentativa de cada teste com nota. Com avaliação final por perguntas, entra com `final_weight` % e os testes com o resto | `LearningService::courseScore` |
| Nota que o team leader vê | A mesma conta, só com o que a pessoa já fez | `TeamService::teamScore` |
| Avaliação final com avatar | Ainda não dá nota nem fecha: o que a limita são as tentativas e o tempo de cada conversa | `AvatarService::evaluationDone` (devolve sempre `false`) |

## Certificado

| Regra | Valor | Onde |
|---|---|---|
| Quando sai | Sozinho, ao cumprir: % de aulas (`certificate_min_progress`), nota mínima (`certificate_min_score`, se houver testes com nota) e presença na aula presencial (se o curso a exigir) | `LearningService::afterProgress`, `certificateStatus` |
| Quantos | Um por pessoa e curso (único na base de dados) | `certificates(user_id, course_id)` |
| Número | `TA-AAAA-XXXXXX` (6 letras e números ao acaso, único) | `LearningService::newNumber` |
| PDF | Feito na hora, com os nomes do dia em que o certificado saiu | `CertificatePdf` |
| Confirmar | Qualquer pessoa, sem sessão, em `/certificado/{código}` | `CertificateController::show` |
| Validade | Não tem | |
| Ao apagar a conta | A pessoa escolhe entre guardar e apagar | `AccountEraser` |
| Presença na aula presencial | O formador confirma em `/formador/cursos/{curso}/alunos` | `CourseBuilderController::attendance` |

## Publicar um curso

Tem de ter (`CourseBuilder::publishProblems`): título; área e nível; capa; descrição curta até 160 caracteres; pelo menos um módulo com uma aula; módulos com título; todas as aulas completas; minutos em todas as aulas de vídeo; perguntas prontas na avaliação final (se for por perguntas); nome e PAL ID do avatar (se estiver ligado); PAL ID da avaliação final (se for com o avatar); preço (se não for gratuito). As mesmas regras valem ao enviar alterações de um rascunho com inscritos.

A duração mostrada é o tempo de estudo do formador (`courses.study_hours`), ou a soma das atividades se não o indicar (`Course::shownMinutes`).

| Regra | Valor |
|---|---|
| Quem publica | O próprio formador com `cursos.publicar`, ou quem tem `cursos.todos`. Sem aprovação da t.academy |
| Vídeos no Bunny | Só se publica com todos prontos a ver (`CourseBuilder::videoProblem`). Num curso já publicado, um vídeo novo por preparar recusa a gravação e os alunos continuam com o anterior. Se o Bunny não responder, não publica |
| Preço | Definido pelo formador |
| Curso publicado incompleto | Gravar é recusado (não se pode estragar um curso que está à venda) |
| Endereço (`slug`) | Muda com o título só em rascunho; publicado ou Brevemente, fica |
| Brevemente | Pede só título, área e capa. «Avisa-me» manda um email uma só vez, ao publicar |
| Vídeos | Só carregados (MP4, WebM), até 1 GB (`VIDEO_MAX_MB`). Links do YouTube e do Vimeo recusados |
| Anexos | PDF, imagens e PowerPoint (só para descarregar), até 100 MB (`ATTACHMENT_MAX_MB`); links do Google Slides e Forms |
| Capa | JPG, PNG ou WebP, até 5 MB. O editor reduz as imagens grandes antes de as enviar (ficam normalmente abaixo de 500 KB, `coverImage.js`) |

## Compras e pedidos

| Regra | Valor | Onde |
|---|---|---|
| Pagamento | Fora da plataforma. O gestor confirma com a referência | `Purchases::confirm` |
| Referência | Obrigatória quando há dinheiro | `ContactRequest::needsPayment` |
| Confirmar duas vezes | Impossível: só o primeiro muda o estado | `Purchases::confirm` (linha bloqueada) |
| Preço guardado | O do momento da compra (`amount`), com o título (`course_title`) | `PurchaseController`, `ContactRequest::booted` |
| Comprar o que já tem | Recusado, a não ser que o acesso tenha expirado; uma compra aberta de cada vez | `PurchaseController::store` |
| Pedido atrasado | `novo`: 1 dia útil; `em_esclarecimento` e `pago`: 3 dias úteis sem novidades | `ContactRequest::ANSWER_DAYS`, `FOLLOW_UP_DAYS` |
| Autorizar | Só na página do pedido (o Início tem "Rever", que o abre) | `workBoxes.jsx` |
| NIF | Obrigatório para comprar com valor; guardado no perfil, cifrado | `User::ensureNif`, `App\Rules\Nif` |

## Equipas

| Regra | Valor | Onde |
|---|---|---|
| Empresa | Uma empresa = uma equipa | `companies` |
| Lugares | Packs de 10 | `Company::SEATS_PER_PACK` |
| Uma pessoa | Só numa empresa | `TeamService::syncMembers` |
| Team leader | Um dos membros; só vê, não muda membros (pede ao gestor) | `Team/TeamController` |
| Quem sai | Nunca perde a conta. Fica com o que comprou e com o que já concluiu (e o certificado). Perde os cursos da equipa por concluir, mas o progresso fica | `Enrollment::releaseFromCompany` |
| Precisa de atenção | Ainda não entrou, fora do prazo, parado há mais de 10 dias, ou por começar 10 dias depois de receber o curso | `TeamService::attentionReason` |
| Prazo | O da empresa (`due_at`) ou o do curso (`deadline_days`: 30, 60, 90 ou 180) | `Enrollment::deadline` |
| Prazo nos Pendentes | Aparece 14 dias antes de acabar | `StudentArea::DEADLINE_SOON_DAYS` |
| Lembretes | No máximo um a cada 20 horas por pessoa e curso; não vai a quem concluiu nem a quem os desligou | `TeamService::REMIND_EVERY_HOURS`, `users.email_reminders` |

## Avatar

| Regra | Valor | Onde |
|---|---|---|
| Minutos incluídos | 30 por aluno e por curso (dúvidas e roleplays) | Administração > Formador IA (`AvatarRules`) |
| Minutos comprados | Servem só no curso onde se compram. Pacotes: 15 min 8 €, 30 min 15 €, 60 min 28 €, com IVA (provisórios) | Administração > Formador IA (`AvatarRules`) |
| Aviso ao aluno | Quando faltam 5 minutos: durante a conversa e na caixa do avatar, já com a compra | Administração > Formador IA (`AvatarRules`) |
| Conta dos minutos | Tempo real das conversas, em minutos completos; as que falharam não contam | `AvatarService::minutesLeft` |
| Testes e avaliação final | Não gastam os minutos do curso; têm o seu tempo (15 min por omissão; o formador muda-o no editor, até 60, o limite do Tavus) | `AvatarService::minutesFor` |
| Tentativas dos testes com avatar | 3 em cada teste e na avaliação final, que é também o máximo; o formador pode dar menos no editor; conversas com menos de 1 minuto não contam | Administração > Formador IA (`AvatarRules`), `AvatarService::attemptsUsed` |
| Conversas ao mesmo tempo | Uma: a aberta termina antes de começar outra | `AvatarService::start` |
| Curso do avatar fora das aulas | O da última aula mexida; o aluno com vários pode escolher outro na caixa, até voltar a mexer numa aula | `AvatarService::helpCourse`, `chooseCourse` |
| Transcrições | Apagadas ao fim de 90 dias (`AVATAR_TRANSCRIPT_DAYS`) | `Activity::pruneTranscripts` |
| Tratamento | O avatar trata o aluno por você | contexto em `AvatarService` |

## Opiniões

Só depois de concluir o curso; aprovadas pela equipa t.academy antes de aparecer; mudar a opinião volta a pô-la por aprovar; o formador responde e a resposta também é aprovada; a média só aparece com 3 opiniões aprovadas; comentário até 1000 caracteres (`Opinions`).

## Contas

| Regra | Valor | Onde |
|---|---|---|
| Registo público | Sempre aluno; telefone e NIF opcionais | `RegisteredUserController` |
| Palavra-passe | Pelo menos 10 caracteres; em produção, recusa as que aparecem em fugas conhecidas | `AppServiceProvider` |
| Email | Tem de ser validado para usar a plataforma | middleware `verified` |
| Convite | Link de 3 dias; definir a palavra-passe valida o email | `InviteLink` |
| "Esqueci-me" | Link de 60 minutos | `config/auth.php` |
| Mudar ou repor a palavra-passe | Termina as outras sessões | `InviteLink::endOtherSessions` |
| Desativar | Gestão; reversível | `PeopleController` |
| Apagar a conta | Só o próprio aluno; não se desfaz | `AccountEraser` |
| Admins | Fica sempre pelo menos um; quem não é admin não cria nem promove admins | `PeopleController` |

## Registo de atividade

Guarda-se 12 meses; as compras e os certificados ficam mais tempo, sem IP nem browser. Só o admin consulta. Na aprendizagem regista só os marcos (acesso, teste, curso concluído, presença, certificado), não cada aula aberta (`App\Support\Activity`).

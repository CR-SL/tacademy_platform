# 7. Integrações

Os serviços de fora com que a plataforma fala. As chaves ficam só no `.env` do servidor (nunca no git nem no browser).

| Serviço | Para quê | Variáveis | Código |
|---|---|---|---|
| Tavus | Avatar de IA em vídeo | `TAVUS_API_KEY`, `TAVUS_PAL_ID`, `TAVUS_FACE_ID`, `TAVUS_*` | `TavusClient`, `AvatarService`, `AvatarController` |
| Bunny Stream (opcional, desligado) | Vídeos das aulas em várias qualidades | `VIDEO_STORAGE`, `BUNNY_*` | `BunnyStream`, `CourseBuilderController` |
| Daily | A sala de vídeo da conversa com o avatar (no browser) | nenhuma | `@daily-co/daily-js`, `Components/Avatar/` |
| Resend | Enviar emails | `RESEND_API_KEY`, `MAIL_MAILER=resend`, `MAIL_FROM_ADDRESS` | `PlatformMail` |
| Google Slides e Forms | Anexos das aulas por link | nenhuma | `GoogleLink` |
| Have I Been Pwned | Recusar palavras-passe que apareceram em fugas | nenhuma | `Password::uncompromised()` em `AppServiceProvider` |
| Plataforma de avatares | Outra plataforma da equipa; vai enviar as notas das avaliações com o avatar | ainda não existe | `AvatarService::evaluationDone` |

## Tavus (avatar)

**O que vive no Tavus:** a persona (PAL), com a identidade, o papel e a base de conhecimento do avatar, e o rosto (FACE). Os IDs não são secretos. Cada curso pode ter o seu avatar (`courses.avatar_pal_id`, `avatar_face_id`), as atividades de teste e roleplay o seu PAL (`lessons.evaluation_pal_id`), e a avaliação final o seu (`courses.final_pal_id`). Sem PAL próprio, usa o da config.

**O que a plataforma envia** ao criar a conversa (`POST /v2/conversations`, `AvatarService::payload`):
- o PAL e o rosto;
- o contexto: quem é o aluno, o curso, a aula, e o que fazer naquele lugar (dúvidas, teste, roleplay, avaliação). Na avaliação final vão as perguntas como temas, **sem as opções nem a resposta certa**;
- a saudação;
- `participant_tags = tacademy-{ulid}`: o Tavus lembra-se de cada aluno entre conversas;
- `require_auth`: a sala é privada;
- o tempo máximo (`max_call_duration`, pelos minutos que a pessoa ainda tem) e a saída quando o aluno sai ou não aparece;
- o endereço do aviso de fim (`/webhooks/tavus`), a partir do `APP_URL`.

**O que o Tavus devolve:** o endereço da sala, que a página abre com o Daily. No fim, o aviso `POST /webhooks/tavus` traz o fim da sala e a transcrição. A assinatura é verificada com HMAC-SHA256, com um segredo derivado da `APP_KEY` (`AvatarService::callbackSecret`, `validSignature`). **Só funciona com o endereço público em HTTPS.**

**Terminar:** `POST /v2/conversations/{id}/end` quando o aluno termina ou começa outra.

**Custo estimado:** Administração > Formador IA mostra quanto custa cada curso em 30 dias (`App\Support\AvatarCost`). Conta a mensalidade, os minutos incluídos, o minuto extra e o câmbio, que o administrador muda na página. Os valores iniciais são os do plano Business.

**Não mexer na conta do Tavus pela plataforma.** Os limites e as notas ficam do lado da plataforma de avatares; a plataforma de cursos só cria e termina conversas. Na conta do Tavus convém ter um limite de gasto mensal e o acordo de dados (DPA) assinado.

**Sites que podem aparecer em iframes** (avatar): `AVATAR_HOSTS` (por omissão `daily.co`, `tavus.io`, `avatar.tacademy.pt`). Entram na CSP (`SecurityHeaders::frameSources`).

## Emails (Resend)

- Todos os emails da plataforma usam `PlatformMail` (um só modelo visual) e saem por `PlatformMail::deliver`, que **nunca** faz falhar a ação: uma falha fica no registo (`Email não enviado`).
- Os emails de validar a conta e de repor a palavra-passe usam as notificações do Laravel, com o aspeto do `PlatformMail` (`AppServiceProvider`). Estes ainda mostram um erro se o envio falhar (está na lista "Por fazer" do `ENTREGA.md`).
- **`MAIL_ALWAYS_TO`:** em testes, todos os emails vão para essa caixa. Tem de estar vazio em produção.
- **Domínio:** hoje sai de `onboarding@resend.dev`. Para produção, verificar o domínio no Resend (SPF, DKIM, DMARC no DNS) e mudar `MAIL_FROM_ADDRESS`. O Railway bloqueia o SMTP nos planos baratos, por isso usa-se a API do Resend. No servidor OVH pode ser SMTP (`MAIL_MAILER=smtp`).
- A letra dos emails vem do próprio servidor (`public/fonts/email`), nada da Google.

Emails que a plataforma envia: validar a conta, repor a palavra-passe, convite da equipa (definir a palavra-passe), curso atribuído, lembrete, compra confirmada (curso ou minutos), resposta a um pedido, pedido novo (aos gestores), curso Brevemente aberto, erro do servidor (`ERROR_MAIL_TO`).

## Google Slides e Forms

- O formador cola o link no editor («+ Link do Google»). O servidor guarda-o na forma canónica e pergunta ao Google se abre sem login, para avisar o formador (`GoogleLink::check`). **Só se aceita `docs.google.com`**: o servidor nunca pede outros endereços.
- O aluno vê primeiro um cartão «Este conteúdo está no Google» e só carrega o iframe com «Abrir aqui», porque o Google põe cookies dele.

## Vídeos

Há dois sítios para os vídeos, e convivem. Com `VIDEO_STORAGE=bunny` e as chaves, o formador escolhe em cada vídeo a qualidade: **Automática** (fica no Bunny, já selecionada) ou **Original** (fica no nosso servidor). Com `servidor`, a escolha não aparece e os novos ficam todos no nosso servidor.

| | Plataforma (o nosso servidor) | Bunny |
|---|---|---|
| Envio | Aos pedaços para o nosso servidor (`uploadVideo`) | Do browser direto para o Bunny, com uma assinatura nossa (`startBunnyVideo`, `tusUpload.js`) |
| O que a aula guarda (`lessons.content_url`) | `/storage/cursos/videos/…` | `bunny:<guid>` |
| Quem confirma o acesso | `MediaController`, em cada pedido | `LessonController`, ao abrir a aula: só então cria um link assinado, válido 12 horas |
| Qualidade | A do ficheiro | Várias, ajustadas à internet do aluno |
| Leitor e progresso | `CinemaPlayer` | O mesmo |

YouTube e Vimeo foram retirados de propósito (cookies e política de privacidade).

### Ligar o Bunny

1. Criar a conta e uma **biblioteca de vídeo** (Stream), uma só para este servidor: trocar um vídeo no editor apaga-o da biblioteca.
2. Na biblioteca, em **API**: copiar o *Video Library ID* (`BUNNY_LIBRARY_ID`), a *API Key* (`BUNNY_API_KEY`) e o *CDN Hostname* (`BUNNY_CDN_HOST`, por exemplo `vz-xxxx.b-cdn.net`).
3. Na **pull zone** dessa biblioteca, em Security › Token Authentication: ligar a autenticação e copiar a chave (`BUNNY_TOKEN_KEY`). **É obrigatório:** sem ela ligada no Bunny, quem tiver o link vê o vídeo. A validação por IP fica desligada.
4. Em Encoding, escolher as qualidades (por exemplo 360p, 720p e 1080p). Mais qualidades ocupam mais espaço. O *Early-Play* fica desligado.
5. `VIDEO_STORAGE=bunny` no `.env` e `php artisan optimize`. Se faltar alguma das quatro chaves, a escolha não aparece e os vídeos continuam a ir para o nosso servidor.
6. Carregar um vídeo pequeno no editor, esperar por "Pronto a ver" e abri-lo como aluno inscrito.

Bom saber:
- **Confirmado com uma conta de teste (2026-12-28):** o envio, o vídeo a carregar no nosso leitor em várias qualidades e a recusa de links sem assinatura. Um vídeo de 1 minuto demorou até 15 minutos a ficar pronto.
- **A conversão gratuita é uma fila partilhada** e pode demorar. Um curso só se publica com os vídeos todos prontos (`videoStates.js` no editor, `CourseBuilder::videoProblem` no servidor).
- Os vídeos que já existem ficam no nosso servidor. Para passar um para o Bunny, usar "Trocar vídeo" no editor.
- Voltar a `VIDEO_STORAGE=servidor` não estraga nada, desde que as chaves fiquem no `.env`: os vídeos do Bunny continuam a tocar.
- Um envio cancelado, ou um vídeo carregado e nunca gravado num curso, fica na biblioteca do Bunny. O `files:clean` só limpa o nosso servidor; esses apagam-se no painel do Bunny.
- Se o Bunny não responder ao apagar um vídeo, fica um aviso no registo ("Vídeo por apagar no Bunny").

## Pagamentos

Ainda não há. O ponto de ligação já existe: o aviso do fornecedor chama `app(Purchases::class)->confirm($pedido, $referencia)` (ver `ENTREGA.md`, "Compras na aplicação").

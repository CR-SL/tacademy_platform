# 7. Integrações

Os serviços de fora com que a plataforma fala. As chaves ficam só no `.env` do servidor (nunca no git nem no browser).

| Serviço | Para quê | Variáveis | Código |
|---|---|---|---|
| Tavus | Avatar de IA em vídeo | `TAVUS_API_KEY`, `TAVUS_PAL_ID`, `TAVUS_FACE_ID`, `TAVUS_*` | `TavusClient`, `AvatarService`, `AvatarController` |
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

Não há serviço de vídeo de fora. Os vídeos são carregados pelo formador e ficam no servidor (pasta privada), entregues só a quem pode ver a aula (`MediaController`). YouTube e Vimeo foram retirados de propósito (cookies e política de privacidade). Se um dia os vídeos forem para um serviço (Bunny, Mux, Cloudflare Stream), o sítio a mudar é `CourseBuilder` (gravar) e `MediaController` (entregar).

## Pagamentos

Ainda não há. O ponto de ligação já existe: o aviso do fornecedor chama `app(Purchases::class)->confirm($pedido, $referencia)` (ver `ENTREGA.md`, "Compras na aplicação").

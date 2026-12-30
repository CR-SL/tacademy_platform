# 8. Segurança e privacidade

O que protege a plataforma, onde está, e o que não se pode desligar sem pensar. Inclui o resumo da auditoria de segurança de 2026-11-16. O que ficou por fazer está no [`ENTREGA.md`](../ENTREGA.md), secção 11.

## Contas e entrada

| Proteção | Onde |
|---|---|
| Palavra-passe com pelo menos 10 caracteres; em produção, recusa as que aparecem em fugas conhecidas (Have I Been Pwned: só sai o início do hash) | `AppServiceProvider` |
| Entrar: no máximo 5 tentativas por IP e email, e 20 por email (15 minutos), venha de onde vier | `Auth/LoginRequest` |
| Registo e "esqueci-me" com limites (`throttle` em `routes/auth.php`); campo escondido contra robôs no registo | `routes/auth.php`, `RegisteredUserController` |
| Email validado para usar a plataforma | middleware `verified` |
| "Esqueci-me": link de 60 minutos. Convite: 3 dias | `config/auth.php` |
| Mudar ou repor a palavra-passe termina as outras sessões e o "manter a sessão" | `InviteLink::endOtherSessions` |
| Sessões na base de dados, cifradas, cookie só em HTTPS | `SESSION_ENCRYPT`, `SESSION_SECURE_COOKIE` |
| Quem gere pessoas sem ser admin não cria nem promove admins | `PeopleController::guardAdmin` |

## Domínio e proxies

- **Só o domínio do `APP_URL`** é aceite (`TrustHosts`); outro domínio recebe 400. O `/up` fica de fora (o Railway chama-o com outro domínio).
- **Em produção, todos os links usam o `APP_URL`** (`URL::forceRootUrl`), nunca o domínio que vem no pedido. Sem isto, um atacante podia receber os links de "esqueci-me" de outra pessoa.
- **Proxies de confiança:** só os de `TRUSTED_PROXIES` (`127.0.0.1` com nginx na mesma máquina; `*` no Railway). Sem isto, o IP podia ser inventado e os limites de tentativas não travavam.

## Permissões

- Cada rota de trabalho tem `can:permissão` (ver [Perfis e permissões](02-perfis-e-permissoes.md)). Os cursos passam pela `CoursePolicy`.
- A interface recebe `can` para esconder botões, mas **o servidor volta sempre a verificar**.
- Os endereços usam `ulid` ou `slug`, nunca o `id` sequencial.

## Conteúdo pago

- **Vídeos e anexos** ficam na pasta privada (`storage/app/private/cursos/…`). Os endereços parecem públicos (`/storage/cursos/videos/…`), mas o pedido chega à app (`Learn/MediaController`), que só entrega a quem pode abrir a aula; os outros recebem 404 (`CourseFiles`). O browser não guarda cópia (`Cache-Control: no-store`), para nada abrir depois de o aluno sair da conta num computador partilhado.
- **Quem envia o ficheiro** pode ser o servidor web (`COURSE_FILES_SENT_BY`): o PHP confirma o acesso na mesma, e o endereço interno `/_ficheiros/` nunca abre de fora.
- **Vídeos no Bunny** (se estiver ligado): o aluno só recebe o link depois de a aula confirmar o acesso. O link é assinado e vale 12 horas; quem o partilhar nesse tempo dá acesso ao vídeo. O Bunny recebe o IP do aluno.
- **No Railway** a pasta privada não sobrevive aos deploys, por isso lá os ficheiros ficam na pasta pública e quem protege é o nginx (`servidor/nginx-regras.conf`), que manda sempre esses pedidos à plataforma. No servidor final ficam na pasta privada.
- **Envio de ficheiros:** o tipo real do ficheiro é confirmado (não só a extensão); os anexos novos ficam na pasta de quem os carrega e só esses são aceites ao gravar; um ficheiro só se apaga se nenhuma outra aula o usar.
- **Progresso verdadeiro:** o servidor não confia no browser (ver [Regras](04-regras-do-negocio.md#progresso)): segundos vistos limitados pelo tempo real, duração do formador obrigatória, linha da pessoa bloqueada para não haver tentativas ou certificados a mais.
- **O que o formador vê dos alunos:** nome, empresa, progresso, % de vídeo, notas e última atividade, só nos seus cursos. Não vê o email. A política de privacidade tem de o dizer.
- **Compras:** o acesso só se dá com a referência do pagamento, e uma só vez por pedido.

## Avatar

- A sala do Tavus é privada (`require_auth`) e a chave fica no servidor.
- A avaliação final não envia ao Tavus as opções nem as respostas certas.
- O aviso do Tavus é verificado por HMAC-SHA256 (`hash_equals`).
- Os minutos e uma conversa de cada vez evitam gastos a mais; limite de 10 conversas novas por minuto.
- O iframe do avatar só aceita os sites de `AVATAR_HOSTS`, com `sandbox` e `referrerpolicy="no-referrer"`.

## Cabeçalhos (`SecurityHeaders`)

- Sempre: `X-Frame-Options: SAMEORIGIN` e `frame-ancestors` (nenhum outro site mostra a plataforma num iframe), `nosniff`, `Referrer-Policy`, HSTS em HTTPS (1 ano, sem subdomínios até o domínio estar fixo).
- CSP em duas partes: a base, sempre aplicada (`base-uri`, `object-src`, `frame-ancestors`, os sites permitidos em iframes); e a completa (scripts com nonce, ligações, imagens), que **só reporta** para `/csp-report` até `CSP_ENFORCE=true`. Ligar depois de uns dias sem avisos no servidor novo.

## Limites de pedidos

Quase todas as rotas que escrevem têm `throttle` em `routes/web.php` (por exemplo: contactos 5 por minuto, 20 por dia por ligação e 5 por dia por email; avatar 10 conversas por minuto; compras de minutos 10 por minuto). Os envios de vídeo aos pedaços têm um limite alto (1200 por minuto), porque cada vídeo são centenas de pedaços.

## Erros

- Cada erro do servidor tem um código curto (`ERR-7F3A2C`) que aparece na página de erro e no registo. O cliente envia o código ao suporte; o dev procura-o em `storage/logs`.
- O dev recebe um email (`ERROR_MAIL_TO`), no máximo um por hora para o mesmo erro. 404, 403, sessão expirada e validação não geram email.
- **O email do erro não leva dados pessoais:** nos erros da base de dados vai só o código e a instrução com `?` no lugar dos valores; nos outros, emails e números compridos (NIF, telefone) ficam tapados (`ErrorReporting::safeMessage`). Os dados do formulário nunca vão.
- `APP_DEBUG=false` em produção: os visitantes nunca veem erros técnicos.
- **Exportações CSV:** texto que comece por `= + - @` leva um apóstrofo à frente, para o Excel não o executar como fórmula (`Support/Csv`).

## Privacidade (RGPD)

| O quê | Como |
|---|---|
| Apagar a conta | O aluno apaga nas Definições; tira os dados pessoais de todas as tabelas (`AccountEraser`, ver [Fluxos](03-fluxos.md#9-apagar-a-conta-rgpd)). Os registos de compras ficam, por lei. Os certificados ficam só se a pessoa o escolher |
| Certificados de quem apagou a conta | Nome, curso, data, código e «impressão digital» do email. Enquanto a plataforma existir, ou até a pessoa pedir para apagar |
| Página pública do certificado | Só o que está no PDF; precisa do código; fora dos motores de busca |
| NIF | Cifrado na base de dados (`APP_KEY`) |
| Registo de atividade | Com IP, só o admin vê; 12 meses (compras e certificados mais tempo, sem IP) |
| Transcrições do avatar | Apagadas aos 90 dias |
| Cookies | Só os necessários (sessão, língua). Sem YouTube nem Vimeo. O Google Slides/Forms só carrega depois de o aluno escolher «Abrir aqui» |
| Letra | Servida pelo próprio servidor, nada da Google Fonts |
| Erros | Sem dados pessoais no email do erro |
| Por fazer | Página de privacidade (deve referir o IP no registo, os cookies do Google e os certificados guardados depois de apagar a conta), acordo de dados (DPA) com o Tavus, e também com o Bunny, se for ligado |

**Quem juntar dados pessoais novos** (uma tabela, uma coluna, um JSON) acrescenta-os ao `AccountEraser` e ao teste `DatabaseReviewTest`, e pensa se devem ser cifrados.

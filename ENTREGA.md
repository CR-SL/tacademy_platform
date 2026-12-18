# t.academy · entrega para o servidor (2026-11-30, atualizado a 2026-12-18)

Laravel 12 + Inertia React + Tailwind, MySQL/MariaDB.
O Railway (`tacademyplatform.up.railway.app`) foi só para testes. No servidor OVH a plataforma **começa de novo**, com o domínio final (provavelmente `tacademy.pt`): as contas, os pedidos e o progresso dos testes não passam.

Este documento é a lista do que fazer, pela ordem em que se faz. Onde aparece `<domínio>`, usar o domínio final.
Para perceber como a plataforma funciona, ver a documentação técnica em [`docs/`](docs/README.md).

## 1. O que recebes

| O quê | Onde | Notas |
|---|---|---|
| Código | A pasta do projeto | Sem o `.env` |
| Configuração | `.env.example`, na pasta | O `.env` preenche-se no servidor (secção 5) |
| Base de dados | Por decidir: um ficheiro SQL só com o curso AVAC, ou nada | Ver a secção 6 |
| Ficheiros do curso | `storage/app/public/cursos/` | Só se o curso vier no ficheiro SQL: a capa, os vídeos e os anexos dele |

Não são precisos (geram-se ou são lixo local): `vendor/`, `node_modules/`, `public/build/`, `public/storage`, `storage/logs/`, `storage/framework/`, `storage/app/private/*-uploads/` (restos de envios), `public/landing-concepts/` (protótipos).

## 2. Decidir antes de começar

- [ ] **Domínio final** (por exemplo `tacademy.pt` ou `plataforma.tacademy.pt`). Tudo o resto depende dele.
- [ ] **Como montar o servidor.** Escolher um de dois caminhos e seguir sempre esse:
  - **Caminho A: Docker com FrankenPHP, como no Railway.** O `Caddyfile` do projeto já protege os vídeos. É o que dá menos surpresas. Precisa de um proxy à frente para o HTTPS (Caddy ou nginx).
  - **Caminho B: nginx e PHP-FPM.** A montagem clássica num VPS. Os vídeos e os anexos passam para a pasta privada com um comando, uma vez.

## 3. Preparar o servidor

- [ ] PHP 8.2 ou mais recente (só no caminho B; no A vem na imagem), com as extensões `pdo_mysql`, `mbstring`, `intl`, `gd`, `zip`, `bcmath`, `fileinfo`, `curl` e `openssl`.
- [ ] Composer e Node 20+ (só para compilar), ou compilar noutra máquina e copiar `public/build`.
- [ ] Firewall: só as portas 22 (SSH), 80 e 443 abertas.
- [ ] HTTPS com Let's Encrypt (certbot, ou o Caddy no caminho A), renovado sozinho.
- [ ] Alerta de disco cheio. Os vídeos ocupam muito: cada um pode ter até 1 GB.

**Só no caminho B (nginx):**
- [ ] A raiz do site é a pasta `public/` do projeto.
- [ ] `server_name <domínio>` exato, e um bloco por defeito que recusa qualquer outro domínio (`return 444`).
- [ ] O nginx define os cabeçalhos `X-Forwarded-For`, `X-Forwarded-Proto` e `X-Forwarded-Host`, em vez de os deixar passar de fora.
- [ ] `autoindex off`, e nada de PHP dentro de `/storage`.
- [ ] `client_max_body_size 10M`, e `upload_max_filesize`/`post_max_size` do PHP com pelo menos 10 MB. Os vídeos e os anexos sobem aos pedaços de 1,5 MB, mas as capas vão de uma vez (até 5 MB).

### Base de dados

- [ ] **Versão:** a mesma no computador de desenvolvimento e no servidor (MySQL 8.4 ou MariaDB 10.11/11.4). O XAMPP local tem a MariaDB 10.4, que já não tem atualizações.
- [ ] **Utilizador próprio**, nunca o `root`: só com acesso à base da plataforma e uma palavra-passe forte (gerada, no `.env`).
  ```sql
  CREATE DATABASE tacademy CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  CREATE USER 'tacademy'@'localhost' IDENTIFIED BY '<gerada>';
  GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES, LOCK TABLES ON tacademy.* TO 'tacademy'@'localhost';
  ```
- [ ] **Fechada à internet:** o MySQL só escuta no próprio servidor (`bind-address = 127.0.0.1`) e a porta 3306 fica fechada na firewall.
- [ ] **Cópias de segurança (hoje não há nenhuma):**
  - uma por dia, por exemplo `mysqldump --single-transaction --routines tacademy | gzip > tacademy-AAAA-MM-DD.sql.gz` no cron;
  - guardadas **fora do servidor** (o armazenamento de backups da OVH ou outro sítio), cifradas, porque têm dados pessoais;
  - guardar 30 dias; as pastas `storage/app/public` e `storage/app/private` (vídeos, capas, anexos) também entram;
  - **sem a `APP_KEY`**: a chave não entra nas cópias (ver a secção 5); para repor, vem do gestor de palavras-passe;
  - **testar a reposição** numa base à parte antes de abrir e depois de vez em quando (uma cópia que nunca se repôs não conta).
  - Ideia, se preferires que não dependa do servidor: um comando da plataforma que faz a cópia em PHP (sem `mysqldump`), comprime, cifra com uma chave própria e envia para um armazenamento S3 compatível (ex.: Cloudflare R2, 10 GB grátis). Guarda 30 dias, avisa por email se falhar e tem um comando para testar a reposição. Os ficheiros dos cursos (~700 MB) podem ir uma vez por semana.

## 4. Instalar a plataforma

```
composer install --no-dev --optimize-autoloader
npm ci && npm run build
cp .env.example .env            # preencher (ver a secção 5)
php artisan key:generate        # uma só vez, antes de haver dados
php artisan storage:link
```

- [ ] Dar à pasta `storage` e à pasta `bootstrap/cache` permissão de escrita para o utilizador do PHP.
- [ ] As migrações, os perfis e o primeiro admin vêm na secção 6.

## 5. O ficheiro `.env` do servidor

Começar pelo `.env.example` e preencher o seguinte.

> **A `APP_KEY` gera-se uma vez, na instalação, e depois não muda.** O NIF das pessoas, dos pedidos e das empresas fica cifrado com ela: se a chave se perder ou mudar, os NIF ficam ilegíveis. Guarda-a logo num gestor de palavras-passe, fora do servidor. Para a trocar um dia, a antiga passa para `APP_PREVIOUS_KEYS`.
> Não é preciso a chave do Railway, porque nenhum NIF passa de lá.

- [ ] **O `.env` só se lê pelo utilizador do PHP:** `chmod 600 .env` e o dono é esse utilizador. Nunca vai para um repositório (já está no `.gitignore`).
- [ ] **A `APP_KEY` fica longe das cópias de segurança.** As cópias da base de dados têm os NIF cifrados: guardadas junto com a chave, quem apanhar uma cópia lê os NIF. A chave fica só no `.env` e no gestor de palavras-passe, nunca no mesmo sítio das cópias.

**Mudar ou confirmar:**

| Variável | Valor no servidor | Porquê |
|---|---|---|
| `APP_ENV` | `production` | |
| `APP_DEBUG` | `false` | Nunca mostrar erros técnicos aos visitantes |
| `APP_URL` | `https://<domínio>` | Tem de ser **exatamente** o endereço por onde se entra. Com outro domínio, a plataforma responde 400. Os links dos emails e o aviso do Tavus usam este valor |
| `APP_KEY` | a gerada na instalação (`php artisan key:generate`) | Ver o aviso acima |
| `TRUSTED_PROXIES` | `127.0.0.1` | O nginx ou o proxy na mesma máquina. No Railway era `*` |
| `SESSION_DRIVER` | `database` | |
| `SESSION_SECURE_COOKIE` | `true` | O cookie da sessão só viaja em HTTPS |
| `SESSION_ENCRYPT` | `true` | Sessões cifradas |
| `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, `DB_PASSWORD` | os da base de dados do servidor | |
| `MAIL_FROM_ADDRESS` | um endereço do domínio (ex.: `plataforma@<domínio>`) | Tem de ser do domínio verificado no Resend |
| `ERROR_MAIL_TO` | o email do dev | Cada erro do servidor manda um email (no máximo um por hora para o mesmo erro) com o código `ERR-…` que o cliente vê na página de erro. Procura esse código nos registos para ver o erro completo |
| `LOG_STACK` | `daily` | Um ficheiro de registo por dia, guardado 14 dias |

**Vazio ou sem a linha:**
- [ ] `MAIL_ALWAYS_TO`: enquanto existir, todos os emails vão para esse endereço e não para as pessoas.
- [ ] `SEED_DEMO` e `SEED_DEMO_PASSWORD`: não pode haver dados nem contas de demonstração em produção.

**Ficheiros dos cursos (depende do caminho):**

| Variável | Caminho A (Docker) | Caminho B (nginx) |
|---|---|---|
| `COURSE_FILES_PRIVATE` | `false` (o `Caddyfile` faz a proteção) | não pôr: fica ligado sozinho |

**Serviços e contactos:**
- `RESEND_API_KEY`, da conta do Resend;
- `TAVUS_API_KEY`, da conta do Tavus. `TAVUS_PAL_ID`, `TAVUS_FACE_ID` e os outros `TAVUS_*` só para mudar os valores por omissão;
- `TACADEMY_CONTACT_*` e `TACADEMY_RESPONSE_TIME`;
- `AVATAR_HOSTS`, só para mudar. Por defeito aceita `daily.co`, `tavus.io` e `avatar.tacademy.pt`.

**Nomes antigos:** `ALEX_TRANSCRIPT_DAYS` e `TAVUS_ALEX_MINUTES` ainda funcionam, mas os nomes novos são `AVATAR_TRANSCRIPT_DAYS` e `TAVUS_AVATAR_MINUTES`.

**Para mais tarde (não pôr já):** `CSP_ENFORCE=true`. Ver a secção 10.

## 6. Base de dados, primeiro admin e curso

Há duas maneiras, ainda por decidir. Em nenhuma passam contas, pedidos nem NIF do ambiente de testes.

**A. Base vazia (o curso entra depois, pelo editor):**
- [ ] Criar as tabelas, os perfis e as áreas:
  ```
  php artisan migrate --force
  php artisan db:seed --force
  ```
- [ ] Criar o primeiro admin (abaixo).
- [ ] Criar o curso no editor e carregar lá a capa, os vídeos e os anexos.

**B. Ficheiro SQL só com o curso:**
- [ ] Importar o ficheiro SQL e correr os mesmos dois comandos (`migrate` e `db:seed`), que só criam o que faltar.
- [ ] Copiar os ficheiros do curso para `storage/app/public/cursos/`.
- [ ] **Só no servidor com nginx (caminho B da secção 2):** passar os vídeos e os anexos para a pasta privada. Primeiro ver a lista, depois passar mesmo:
  ```
  php artisan files:make-private
  php artisan files:make-private --force
  ```
- [ ] Confirmar que o ficheiro não trouxe contas de teste (Administração › Pessoas) e criar o primeiro admin, se não vier nenhum.

**Primeiro admin.** Quem se regista fica sempre aluno, por isso a primeira conta de admin cria-se no servidor (mudar o nome e o email):
```
php artisan tinker --execute='$u = App\Models\User::create(["name" => "Nome Apelido", "email" => "nome@exemplo.pt", "password" => Hash::make(Str::random(40)), "role_id" => App\Models\Role::where("name", "admin")->value("id")]); echo App\Support\InviteLink::url($u);'
```
O comando mostra um link, válido 3 dias, onde essa pessoa define a sua palavra-passe. Quem tiver o link fica com a conta de admin: não o partilhar. As outras contas criam-se depois em Administração › Pessoas.

- [ ] No fim, guardar as configurações em cache: `php artisan optimize`.

## 7. Tarefas automáticas

- [ ] Uma linha no `cron` do utilizador do PHP, que corre as limpezas diárias (registo de atividade com mais de 12 meses, transcrições do avatar com mais de 90 dias):
  ```
  * * * * * cd /caminho/para/tacademy_platform && php artisan schedule:run >> /dev/null 2>&1
  ```
- [ ] A limpeza dos ficheiros sem uso **não** é automática, de propósito, porque apaga ficheiros. Corre-se à mão de vez em quando, primeiro sem `--force` para ver a lista: `php artisan files:clean`.

## 8. Serviços externos

- [ ] **DNS:** apontar o domínio (registo `A`, e `AAAA` se houver IPv6) para o IP do servidor.
- [ ] **Resend (emails):** verificar o domínio e pôr no DNS os registos SPF, DKIM e DMARC que ele indica. Sem isto, os emails vão para o spam ou não chegam. Em alternativa, o SMTP do servidor (`MAIL_MAILER=smtp`).
- [ ] **Tavus (avatar):**
  - o endereço dos avisos (`https://<domínio>/webhooks/tavus`) é enviado sozinho em cada conversa, a partir do `APP_URL`. Só funciona com HTTPS público;
  - pôr um limite de gasto mensal na conta do Tavus;
  - pedir e assinar o acordo de tratamento de dados (DPA) com o Tavus, por causa do RGPD.
- [ ] **Plataforma de avatares** (`avatar.tacademy.pt`): os links das aulas de avatar só abrem se forem desse site, do Tavus ou do Daily.

## 9. Verificar depois de ligar

Abrir `https://<domínio>` e confirmar:

- [ ] `https://<domínio>/up` responde.
- [ ] A entrada abre e dá para entrar com uma conta real.
- [ ] Com outro endereço (por exemplo o IP do servidor), a plataforma **não** abre (400 ou ligação recusada).
- [ ] **Emails:** validar email, "Esqueci-me da palavra-passe" (o link dura 60 minutos e aponta para `https://<domínio>`), convite de empresa, compra autorizada, pedido de contacto. Nenhum vai para o spam.
- [ ] **Vídeos:** um vídeo de uma aula aberto sem sessão manda para a entrada; com um aluno inscrito, o vídeo arranca e deixa avançar para o meio.
- [ ] **Anexos:** um PDF de uma aula abre dentro da aula.
- [ ] **Editor:** carregar um vídeo pequeno no editor e confirmar que fica na aula.
- [ ] **Avatar:** fazer uma conversa curta e confirmar em Administração › Registo que a conversa terminou (o aviso do Tavus chegou).
- [ ] **Certificados:** com um aluno que já concluiu um curso, a página Certificados mostra o certificado e o número.
- [ ] **NIF:** pôr um NIF no perfil de uma conta de teste e confirmar que se lê no ecrã. Na base de dados (`users.nif`) tem de aparecer ilegível.
- [ ] **Cabeçalhos de segurança:** `curl -sI https://<domínio>/login` mostra `strict-transport-security`, `x-frame-options`, `x-content-type-options`, `content-security-policy` e `content-security-policy-report-only`.
- [ ] Os registos (`storage/logs/`) não mostram erros novos.

## 10. Depois da mudança

- [ ] **Política de conteúdo (CSP):** nos primeiros dias, procurar avisos `CSP` nos registos depois de usar a plataforma normalmente, incluindo um vídeo e uma conversa com o avatar. Sem avisos, pôr `CSP_ENFORCE=true` no `.env` e correr `php artisan optimize`.
- [ ] **HSTS:** quando o domínio estiver definitivo, pode passar a incluir os subdomínios (`includeSubDomains`), em `app/Http/Middleware/SecurityHeaders.php`.
- [ ] Depois de tudo confirmado, apagar o serviço do Railway, a base de dados e o volume `tacademy-uploads`.

## 11. Por fazer na plataforma

**Emails**
- [ ] Os emails de validar a conta e de repor a palavra-passe usam o envio padrão do Laravel: se o envio falhar, quem está a usar a plataforma vê um erro. Devem falhar em silêncio e ficar só no registo, como os outros emails da plataforma (`PlatformMail::deliver`). Não se nota enquanto `MAIL_ALWAYS_TO` estiver definido.
- [ ] O formulário de contactos só tem um campo-armadilha contra spam e um limite de envios. Quando houver conta na Cloudflare, acrescentar o Turnstile.

**Compras na aplicação**
Há duas compras pessoais, as duas já com o NIF (pedido na compra a quem não o tem no perfil) e o telefone:
- **Curso:** `PurchaseController::store` cria um pedido `compra` "A aguardar pagamento", com o valor.
- **Minutos de avatar:** cada curso com avatar inclui 30 minutos; acabados, o aluno compra um pacote de minutos que serve **só nesse curso** (`AvatarController::buy`, pedido `minutos` com o curso e os minutos). Os minutos comprados ficam na tabela `avatar_minutes`.

Hoje o Gestor de Cursos confirma o pagamento à mão em Pedidos, com a referência. Essa confirmação está toda em **`App\Services\Purchases::confirm($pedido, $referencia)`**: passa o pedido a "concluido", dá o curso ou os minutos e envia o email. Só funciona uma vez por pedido (um segundo aviso devolve `false`).

- [ ] Escolher o fornecedor de pagamentos (cartão, MB Way, Multibanco). Na compra, em vez de (ou além de) esperar pelo gestor, mandar o aluno para o pagamento do fornecedor com o id do pedido (`contact_requests.id`) e o valor (`amount`).
- [ ] Criar a rota do aviso do fornecedor (webhook, com a assinatura verificada): pagamento confirmado → `app(Purchases::class)->confirm($pedido, $referenciaDoFornecedor)`. Não é preciso mexer em mais nada para o aluno receber o curso ou os minutos.
- [ ] Na compra, caixa de consentimento para a exceção dos 14 dias (o curso começado perde a devolução), conforme os documentos legais.
- [ ] Preços dos pacotes de minutos ainda provisórios (30 min 10 €, 60 min 18 €, 120 min 32 €): `config/services.php`, `tavus.packs`.

**Entrar com Google e Microsoft**
- [ ] Ainda não existe: instalar o Laravel Socialite (+ fornecedor Microsoft), criar as apps na Google Cloud e no Microsoft Entra com o endereço de retorno no domínio final, e pôr os botões na entrada (`resources/js/Pages/Auth/Entrada.jsx`).
- [ ] Decidir o que acontece se o email já tiver conta (ligar à conta existente) e manter o convite das empresas.

**Outros**
- [ ] Documentos legais (em revisão): criar as páginas de privacidade, termos e cookies, com links no rodapé e no registo.
- [ ] Curso AVAC: já está publicado (125 €) na base local; confirmar o preço com a direção e publicar no servidor (ver a secção 6).
- [ ] Avaliação com o avatar: a nota vem da outra plataforma (dos avatares), por uma API ainda por fazer; até lá a avaliação não fica concluída. O cálculo da nota final (40% módulos / 60% teste) depende disso.
- [ ] Certificado em PDF (hoje só existe o registo e o número). As colunas `pdf_url`, `expires_at` e `revoked_at` de `certificates` já existem para isso. Só pode haver um certificado por pessoa e curso: para reemitir, atualizar o que existe em vez de criar outro.

## Notas para quem mexe no código

- **Avatares:** o código chama-lhes "avatar" (`AvatarController`, `AvatarService`, tabelas `avatar_*`); o Alex é só o nome por omissão, e cada curso pode ter o seu (nome, PAL ID e FACE ID no passo Avatar do editor).
- **Apagar a conta (RGPD):** `App\Support\AccountEraser`. Se juntares tabelas com dados pessoais, acrescenta-as lá (há um teste: `DatabaseReviewTest`).
- **Os testes correm em SQLite**, que não impõe o tamanho das colunas: ao mudar um limite de validação (`max:`), confirmar que a coluna o guarda.
- **Migrações de 2026-12-17:** cursos «Brevemente», colunas alargadas (respostas até 300 caracteres, links de vídeo até 500), únicos (um certificado por pessoa e curso, um teste por aula, uma avaliação final por curso), título do curso guardado no pedido de compra, colunas sem uso apagadas, NIF cifrado (colunas TEXT).

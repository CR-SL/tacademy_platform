# t.academy · entrega para o servidor (2026-11-30, atualizado a 2026-12-28)

Laravel 12 + Inertia React + Tailwind, MySQL/MariaDB.
O Railway (`tacademyplatform.up.railway.app`) foi só para testes. No servidor novo (Ubuntu; em princípio um VPS da OVH, por confirmar) a plataforma **começa de novo**, com o domínio final (provavelmente `tacademy.pt`): as contas, os pedidos e o progresso dos testes não passam.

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
- [ ] **O tipo de servidor.** Este documento conta com um VPS com Ubuntu, onde se pode instalar tudo. Se for um alojamento partilhado, o passo a passo não serve: falar primeiro com quem o gere.
- [ ] **Como montar o servidor.** Escolher um caminho e seguir sempre esse:
  - **Caminho B: nginx e PHP-FPM (recomendado).** A montagem clássica num VPS. A configuração já está feita, na pasta [`servidor/`](servidor/nginx-tacademy.conf), e o passo a passo está já a seguir.
  - **Caminho A: Docker.** Só se quem mantém o servidor preferir Docker. O `servidor/Dockerfile` monta a plataforma com nginx e PHP-FPM, como no Railway. Precisa de um proxy à frente para o HTTPS, e o volume tem de guardar a pasta `storage/app` inteira.
- [ ] **Onde ficam os vídeos novos:** no Bunny (o que está decidido) ou no servidor. Ver a secção 8.

## Passo a passo: mudar para um servidor Ubuntu com nginx

Para o caminho B. Escrito para o **Ubuntu 24.04**, que traz o PHP 8.3 e a MariaDB 10.11. O Ubuntu 22.04 traz o PHP 8.1, que é antigo demais. Mudar sempre `<domínio>`, `<utilizador>` e `<ip>`. As secções 3 a 10 explicam cada parte com mais pormenor.

> As regras do nginx foram testadas a 2026-12-28 num computador com Windows (acessos, proteção dos vídeos, 100 vídeos ao mesmo tempo). A instalação no Ubuntu, com o certbot e o PHP-FPM, ainda não. Se um passo falhar, parar aí e ver a mensagem antes de continuar.

**Antes de começar, ter à mão:** o IP do servidor e um utilizador com `sudo`, o acesso ao DNS do domínio, e as contas do Resend, do Tavus e do Bunny. O Railway continua ligado até ao fim: se algo correr mal, nada se perde.

**1. No computador onde está o projeto: compilar e juntar tudo num ficheiro** (Git Bash, na pasta do projeto)
```
npm ci && npm run build
tar -czf ../tacademy.tar.gz --exclude=./.env --exclude=./.git --exclude=./.claude --exclude=./.agents --exclude=./.impeccable --exclude=./vendor --exclude=./node_modules --exclude=./public/storage --exclude=./public/landing-concepts --exclude=./bootstrap/cache/*.php --exclude=./database/*.sqlite --exclude=./.phpunit.result.cache --exclude=./storage/logs/* --exclude=./storage/framework --exclude=./storage/app/* .
scp ../tacademy.tar.gz <utilizador>@<ip>:~
```
Não leva o `.env` nem os vídeos. Se o curso for num ficheiro SQL (secção 6, B), copiar também a pasta `storage/app/public/cursos/`.

**2. No servidor: instalar os programas**
```
sudo apt update && sudo apt upgrade -y
sudo apt install -y nginx mariadb-server composer unzip certbot python3-certbot-nginx php8.3-fpm php8.3-cli php8.3-mysql php8.3-mbstring php8.3-xml php8.3-intl php8.3-gd php8.3-zip php8.3-bcmath php8.3-curl php8.3-opcache
sudo ufw allow OpenSSH && sudo ufw allow 'Nginx Full' && sudo ufw enable
```

**3. Pôr o projeto no sítio**
```
sudo mkdir -p /var/www/tacademy && sudo chown $USER:www-data /var/www/tacademy
tar -xzf ~/tacademy.tar.gz -C /var/www/tacademy && cd /var/www/tacademy
mkdir -p storage/logs storage/app/public storage/app/private storage/framework/{cache/data,sessions,views} bootstrap/cache
composer install --no-dev --optimize-autoloader
ln -s ../storage/app/public public/storage
```

**4. Criar a base de dados:** `sudo mariadb`, e lá dentro os três comandos SQL da secção 3.

**5. Preencher o `.env`**
```
cp .env.example .env
php artisan key:generate
nano .env
```
Os valores estão na secção 5. Guardar logo a `APP_KEY` num gestor de palavras-passe. Pôr também `COURSE_FILES_SENT_BY=nginx`: a configuração do passo 7 já o trata.

**6. Permissões:** o PHP lê tudo, mas só escreve em `storage` e `bootstrap/cache`
```
sudo chown -R $USER:www-data /var/www/tacademy
sudo chmod -R u=rwX,g=rX,o= /var/www/tacademy
sudo chmod -R g+w storage bootstrap/cache
sudo find storage bootstrap/cache -type d -exec chmod g+s {} +
```
Daqui para a frente, os comandos `php artisan` correm como o PHP: `sudo -u www-data php artisan …`.

**7. Ligar o nginx**
```
sudo cp servidor/nginx-tacademy.conf /etc/nginx/sites-available/tacademy
sudo sed -i 's/DOMINIO.PT/<domínio>/' /etc/nginx/sites-available/tacademy
sudo ln -s /etc/nginx/sites-available/tacademy /etc/nginx/sites-enabled/
sudo rm /etc/nginx/sites-enabled/default
sudo cp servidor/php-tacademy.ini /etc/php/8.3/fpm/conf.d/99-tacademy.ini
sudo nginx -t && sudo systemctl reload nginx && sudo systemctl restart php8.3-fpm
```
O `nginx -t` tem de dizer `syntax is ok`.

**8. Criar as tabelas, o primeiro admin e o curso:** secção 6, sempre com `sudo -u www-data` antes de `php artisan`. Acabar com `sudo -u www-data php artisan optimize`.

**9. Domínio e HTTPS:** no DNS, apontar o domínio para o IP do servidor (secção 8). Quando já responder:
```
sudo certbot --nginx -d <domínio> --redirect
sudo certbot renew --dry-run
```

**10. Tarefas automáticas:** `sudo crontab -u www-data -e`, com a linha da secção 7 e o caminho `/var/www/tacademy`.

**11. Processos do PHP:** quantos pedidos a plataforma trata ao mesmo tempo. Em `/etc/php/8.3/fpm/pool.d/www.conf`, mudar `pm.max_children` (vem com 5, que é pouco). Para começar: 20 com 4 GB de memória, 40 com 8 GB. Depois `sudo systemctl restart php8.3-fpm`, e acertar com o teste dos 100 alunos.

**12. O que falta:** emails, Tavus e Bunny (secção 8), cópias de segurança (secção 3), todos os testes da secção 9 e, só no fim, apagar o Railway (secção 10).

**Publicar uma versão nova, mais tarde:** repetir o passo 1 e copiar o ficheiro. Se o `servidor/` tiver mudado, acabar com `sudo nginx -t && sudo systemctl reload nginx`. No servidor, em `/var/www/tacademy`:
```
sudo -u www-data php artisan down
tar -xzf ~/tacademy.tar.gz -C /var/www/tacademy
composer install --no-dev --optimize-autoloader
```
Repetir o passo 6 (permissões) e acabar com:
```
sudo -u www-data php artisan migrate --force
sudo -u www-data php artisan db:seed --force
sudo -u www-data php artisan optimize
sudo systemctl reload php8.3-fpm
sudo -u www-data php artisan up
```

## 3. Preparar o servidor

- [ ] PHP 8.2 ou mais recente (só no caminho B; no A vem na imagem), com as extensões `pdo_mysql`, `mbstring`, `intl`, `gd`, `zip`, `bcmath`, `fileinfo`, `curl` e `openssl`.
- [ ] Composer e Node 20+ (só para compilar), ou compilar noutra máquina e copiar `public/build`.
- [ ] Firewall: só as portas 22 (SSH), 80 e 443 abertas.
- [ ] HTTPS com Let's Encrypt (certbot, ou o proxy no caminho A), renovado sozinho.
- [ ] Alerta de disco cheio. Os vídeos ocupam muito: cada um pode ter até 1 GB.

**Só no caminho B (nginx):** está tudo em [`servidor/nginx-tacademy.conf`](servidor/nginx-tacademy.conf), nas regras que ele inclui ([`servidor/nginx-regras.conf`](servidor/nginx-regras.conf)) e em [`servidor/php-tacademy.ini`](servidor/php-tacademy.ini). O que lá está e não se deve tirar:
- a raiz do site é `public/`, e só o `index.php` corre como PHP;
- outros domínios e o IP são recusados;
- os pedidos a `/storage/cursos/videos/` e `/storage/cursos/anexos/` vão sempre à plataforma. Não acrescentar regras gerais para `mp4` ou `pdf`;
- os cabeçalhos `X-Forwarded-*` que venham de fora são apagados. Se houver outro proxy à frente (Cloudflare, balanceador da OVH), isto tem de ser ajustado, e o `TRUSTED_PROXIES` também.

### Vídeos enviados pelo servidor web

Serve para os anexos e para os vídeos que estiverem neste servidor (os do Bunny não passam por aqui). Por defeito é o PHP que envia cada vídeo, e com muitos alunos a ver ao mesmo tempo os processos do PHP podem ficar todos ocupados e a plataforma parar. Com isto, o PHP só confirma que o aluno pode ver a aula e o servidor web envia o ficheiro. A proteção é a mesma.

- [ ] Já vem na configuração do nginx (`location /_ficheiros/`), nos dois caminhos. Se a pasta do projeto não for `/var/www/tacademy`, mudar lá o caminho.
- [ ] No `.env`: `COURSE_FILES_SENT_BY=nginx`, e `php artisan optimize` (no Docker já vem ligado). **Sem a configuração do servidor, os vídeos chegam vazios.** Para voltar atrás, deixar a variável vazia.
- [ ] Confirmar com os testes da secção 9.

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

> **A `APP_KEY` gera-se uma vez, na instalação, e depois não muda.** O NIF das pessoas, dos pedidos e das empresas fica cifrado com ela: se a chave se perder ou mudar, os NIF ficam ilegíveis e deixam de se encontrar pelo email os certificados de quem apagou a conta. Guarda-a logo num gestor de palavras-passe, fora do servidor. Para a trocar um dia, a antiga passa para `APP_PREVIOUS_KEYS`.
> Não é preciso a chave do Railway, porque nenhum NIF passa de lá.

- [ ] **O `.env` só se lê pelo utilizador do PHP:** `chmod 600 .env` com o PHP como dono, ou, como no passo a passo, `640` com o grupo `www-data`. Nunca vai para um repositório (já está no `.gitignore`).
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
| `COURSE_FILES_PRIVATE` | não pôr, se o volume guardar `storage/app` inteira | não pôr: fica ligado sozinho |

**Vídeos:**

| Variável | Valor |
|---|---|
| `COURSE_FILES_SENT_BY` | `nginx`, só com a configuração da secção 3 feita. Vazio: envia o PHP |
| `VIDEO_STORAGE` | `bunny` (o que está decidido), quando a conta estiver pronta. Até lá, `servidor`. Com `bunny`, o formador escolhe em cada vídeo novo entre qualidade Automática (Bunny, já selecionada) e Original (este servidor) |
| `BUNNY_LIBRARY_ID`, `BUNNY_API_KEY`, `BUNNY_CDN_HOST`, `BUNNY_TOKEN_KEY` | As quatro chaves do Bunny. Onde estão: [`docs/07-integracoes.md`](docs/07-integracoes.md#vídeos) |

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
- [ ] **Bunny Stream (vídeos novos):** é o caminho decidido. A plataforma já está preparada; falta criar a conta e pôr as chaves. Os passos estão em [`docs/07-integracoes.md`](docs/07-integracoes.md#vídeos). Antes de o ligar com alunos reais: assinar o acordo de tratamento de dados (DPA) e acrescentar o Bunny à política de privacidade.
- [ ] **Plataforma de avatares** (`avatar.tacademy.pt`): os links das aulas de avatar só abrem se forem desse site, do Tavus ou do Daily.

## 9. Verificar depois de ligar

Abrir `https://<domínio>` e confirmar:

- [ ] `https://<domínio>/up` responde.
- [ ] A entrada abre e dá para entrar com uma conta real.
- [ ] Com outro endereço (por exemplo o IP do servidor), a plataforma **não** abre (400 ou ligação recusada).
- [ ] **Emails:** validar email, "Esqueci-me da palavra-passe" (o link dura 60 minutos e aponta para `https://<domínio>`), convite de empresa, compra autorizada, pedido de contacto. Nenhum vai para o spam.
- [ ] **Vídeos:** um vídeo de uma aula aberto sem sessão manda para a entrada; com um aluno inscrito, o vídeo arranca e deixa avançar para o meio.
- [ ] **Anexos:** um PDF de uma aula abre dentro da aula.
- [ ] **Vídeos enviados pelo servidor web:** com um aluno inscrito, o vídeo responde com o tamanho certo e sem o cabeçalho `X-Accel-Redirect`, e `https://<domínio>/_ficheiros/public/cursos/` não abre.
- [ ] **100 alunos ao mesmo tempo:** com o cookie de uma conta de teste inscrita (copiado do browser), pôr 100 vídeos a tocar e, noutro terminal, confirmar que a plataforma continua a responder depressa (menos de 1 segundo):
  ```
  seq 100 | xargs -P100 -I{} curl -s -o /dev/null --max-time 60 --limit-rate 300k -b '<cookies>' https://<domínio>/storage/cursos/videos/<ficheiro>.mp4
  curl -s -o /dev/null -w '%{time_total}\n' https://<domínio>/login
  ```
- [ ] **Editor:** carregar um vídeo pequeno no editor e confirmar que fica na aula.
- [ ] **Avatar:** fazer uma conversa curta e confirmar em Administração › Registo que a conversa terminou (o aviso do Tavus chegou).
- [ ] **Certificados:** com um aluno que já concluiu um curso, a página Certificados mostra o certificado; «Descarregar PDF» abre o PDF e o código QR, lido com o telemóvel, abre a página que o confirma.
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
- [ ] Preços dos pacotes de minutos ainda provisórios (15 min 8 €, 30 min 15 €, 60 min 28 €): mudam-se em Administração > Formador IA.

**Entrar com Google e Microsoft**
- [ ] Ainda não existe: instalar o Laravel Socialite (+ fornecedor Microsoft), criar as apps na Google Cloud e no Microsoft Entra com o endereço de retorno no domínio final, e pôr os botões na entrada (`resources/js/Pages/Auth/Entrada.jsx`).
- [ ] Decidir o que acontece se o email já tiver conta (ligar à conta existente) e manter o convite das empresas.

**Outros**
- [ ] Documentos legais (em revisão): criar as páginas de privacidade, termos e cookies, com links no rodapé e no registo.
- [ ] Curso AVAC: já está publicado (125 €) na base local; confirmar o preço com a direção e publicar no servidor (ver a secção 6).
- [ ] Avaliação com o avatar: a nota vem da outra plataforma (dos avatares), por uma API ainda por fazer; até lá a avaliação não fica concluída. O cálculo da nota final (40% módulos / 60% teste) depende disso.
- [ ] Assinatura do formador e carimbo no certificado em PDF: o espaço está pronto, faltam as imagens (onde se põem: `docs/03-fluxos.md`, secção 7). Só pode haver um certificado por pessoa e curso: para reemitir, atualizar o que existe em vez de criar outro.

## Notas para quem mexe no código

- **Avatares:** o código chama-lhes "avatar" (`AvatarController`, `AvatarService`, tabelas `avatar_*`); o Alex é só o nome por omissão, e cada curso pode ter o seu (nome, PAL ID e FACE ID no passo Avatar do editor).
- **Apagar a conta (RGPD):** `App\Support\AccountEraser`. Se juntares tabelas com dados pessoais, acrescenta-as lá (há um teste: `DatabaseReviewTest`).
- **Os testes correm em SQLite**, que não impõe o tamanho das colunas: ao mudar um limite de validação (`max:`), confirmar que a coluna o guarda.
- **Migração de 2026-12-29:** nomes guardados em cada certificado (os que já existem ficam com os nomes de hoje) e a escolha de os guardar ao apagar a conta. O `composer install` traz duas bibliotecas novas: `dompdf/dompdf` e `bacon/bacon-qr-code`.
- **Migrações de 2026-12-17:** cursos «Brevemente», colunas alargadas (respostas até 300 caracteres, links de vídeo até 500), únicos (um certificado por pessoa e curso, um teste por aula, uma avaliação final por curso), título do curso guardado no pedido de compra, colunas sem uso apagadas, NIF cifrado (colunas TEXT).

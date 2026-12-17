# t.academy · entrega para o servidor (2026-11-30, atualizado a 2026-12-17)

Laravel 12 + Inertia React + Tailwind, MySQL/MariaDB. Código em `github.com/CR-SL/tacademy_platform` (branch `main`).
O Railway (`tacademy-platform-production.up.railway.app`) foi só para testes.

## 1. O que recebes

| O quê | Onde | Notas |
|---|---|---|
| Código | GitHub (clonar) | Tudo o que está no repositório |
| Configuração | `.env` (à parte, nunca por email) | Modelo em `.env.example`; os valores secretos (chaves do Resend e do Tavus) vêm por um gestor de palavras-passe |
| Ficheiros dos cursos | pasta `storage/app/public/cursos/` (~700 MB) | Capas, vídeos e anexos já carregados |
| Base de dados | exportação `mysqldump` | Tem o curso AVAC (publicado, 125 €) com os módulos e o teste final |

Não são precisos (geram-se ou são lixo local): `vendor/`, `node_modules/`, `public/build/`, `public/storage`, `storage/logs/`, `storage/framework/`, `storage/app/private/*-uploads/` (restos de envios), `public/landing-concepts/` (protótipos).

## 2. Instalar

Requisitos: PHP 8.2+ (extensões intl, zip, pdo_mysql, mbstring, fileinfo), Composer, Node 20+ (só para compilar), MySQL 8 ou MariaDB 10.6+, HTTPS.

```
composer install --no-dev --optimize-autoloader
cp .env.example .env            # preencher; depois: php artisan key:generate (só se for uma instalação nova sem dados)
npm ci && npm run build
php artisan migrate --force
php artisan db:seed --force     # só cria perfis e áreas; os dados de demonstração só com SEED_DEMO=true
php artisan storage:link
php artisan files:make-private --force   # com COURSE_FILES_PRIVATE=true: passa vídeos e anexos para a pasta privada
php artisan optimize
```

- **Cron:** `* * * * * php /caminho/artisan schedule:run` (limpa o registo de atividade todos os dias).
- **Uploads:** os vídeos vão aos pedaços de 1,5 MB (até 1 GB por vídeo); `upload_max_filesize`/`post_max_size` do PHP e `client_max_body_size` do nginx com pelo menos 10 MB. Contar com espaço em disco para os vídeos.
- **Avatares:** o código chama-lhes "avatar" (`AvatarController`, `AvatarService`, tabelas `avatar_*`); o Alex é só o nome por omissão, e cada curso pode ter o seu (nome, PAL ID e FACE ID no passo Avatar do editor). As variáveis antigas `ALEX_TRANSCRIPT_DAYS` e `TAVUS_ALEX_MINUTES` ainda funcionam, mas os nomes novos são `AVATAR_TRANSCRIPT_DAYS` e `TAVUS_AVATAR_MINUTES`.
- **Atenção à APP_KEY:** se importares a base de dados, usa a mesma `APP_KEY` que a gerou (vem no `.env`). O NIF fica cifrado com ela (desde 2026-12-17): sem a mesma chave, os NIF perdem-se. Guarda-a num gestor de palavras-passe, fora do servidor. Para a trocar, a antiga vai para `APP_PREVIOUS_KEYS`.

### Base de dados (revista a 2026-12-17)

- **Utilizador próprio**, nunca o `root`: só com acesso à base da plataforma e palavra-passe forte (gerada, no `.env`).
  ```sql
  CREATE DATABASE tacademy CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
  CREATE USER 'tacademy'@'localhost' IDENTIFIED BY '<gerada>';
  GRANT SELECT, INSERT, UPDATE, DELETE, CREATE, ALTER, DROP, INDEX, REFERENCES, LOCK TABLES ON tacademy.* TO 'tacademy'@'localhost';
  ```
- **Fechada à internet:** o MySQL só escuta no próprio servidor (`bind-address = 127.0.0.1`) e a porta 3306 fica fechada na firewall.
- **Cópias de segurança (hoje não há nenhuma, nem no Railway):**
  - uma por dia, por exemplo `mysqldump --single-transaction --routines tacademy | gzip > tacademy-AAAA-MM-DD.sql.gz` no cron;
  - guardadas **fora do servidor** (o armazenamento de backups da OVH ou outro sítio), cifradas, porque têm dados pessoais;
  - guardar 30 dias; a pasta `storage/app` (vídeos, capas, anexos) também entra na cópia;
  - **testar a reposição** numa base à parte antes de abrir e depois de vez em quando (uma cópia que nunca se repôs não conta).
  - O Railway também não tem cópias: as automáticas só existem no plano Pro. Se lá houver dados reais antes da mudança, fazer uma cópia à mão.
  - Ideia, se preferires que não dependa do servidor: um comando da plataforma que faz a cópia em PHP (sem `mysqldump`), comprime, cifra com uma chave própria e envia para um armazenamento S3 compatível (ex.: Cloudflare R2, 10 GB grátis). Guarda 30 dias, avisa por email se falhar e tem um comando para testar a reposição. Os ficheiros dos cursos (~700 MB) podem ir uma vez por semana.
- **Versão:** usar a mesma no computador de desenvolvimento e no servidor (MySQL 8.4 ou MariaDB 10.11/11.4). O XAMPP local tem a MariaDB 10.4, que já não tem atualizações.
- **Sessões cifradas:** `SESSION_ENCRYPT=true` no `.env` de produção.
- **NIF cifrado** (utilizadores, pedidos e empresas), com a `APP_KEY`: ver o aviso acima. A plataforma lê-o normalmente; na base de dados aparece ilegível.
- **Migrações de 2026-12-17** (correm com o `php artisan migrate --force` de sempre):
  - cursos «Brevemente» (estado `soon`, mês previsto e a lista de quem pediu aviso);
  - colunas alargadas (respostas dos testes até 300 caracteres, links de vídeo até 500);
  - **únicos:** um certificado por pessoa e curso, um teste por aula, uma avaliação final por curso. Se a base importada tiver repetidos, a migração **pára e diz quais** (não apaga nada): resolver à mão e correr outra vez;
  - o pedido de compra guarda o título do curso; compras pessoais antigas já concluídas e sem valor ficam com o preço atual do curso;
  - saem colunas sem uso (`users.level`, `users.streak_days`, `lesson_checks.ai_generated`);
  - o NIF é cifrado (as colunas passam a TEXT).
- **Apagar a conta (RGPD):** `App\Support\AccountEraser`. Tira também as opiniões, os avisos de «Brevemente», os convites e o email do registo de atividade. Se juntares tabelas com dados pessoais, acrescenta-as lá (há um teste: `DatabaseReviewTest`).
- **Os testes correm em SQLite**, que não impõe o tamanho das colunas: ao mudar um limite de validação (`max:`), confirmar que a coluna o guarda.

## 3. Por fazer

**Domínio**
- [ ] Apontar o domínio, HTTPS, e pôr o endereço em `APP_URL`.
- [ ] Os avisos do Tavus (`/webhooks/tavus`) só funcionam com https público.

**Emails**
- [ ] Verificar o domínio tacademy.pt no Resend (SPF e DKIM no DNS) e mudar `MAIL_FROM_ADDRESS` (no Railway ainda é `onboarding@resend.dev`). Em alternativa, SMTP do servidor (`MAIL_MAILER=smtp`).
- [ ] **`MAIL_ALWAYS_TO` vazio em produção** (em testes manda todos os emails para uma só caixa).
- [ ] **`ERROR_MAIL_TO`** com o email do dev: cada erro do servidor manda um email (no máximo um por hora para o mesmo erro) com o código `ERR-…` que o cliente vê na página de erro. Procura esse código nos registos para ver o erro completo.
- [ ] Testar: validar email, recuperar palavra-passe, convite de empresa, compra autorizada, pedido de contacto.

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

**Outros pendentes**
- [ ] Documentos legais (em revisão): criar as páginas de privacidade, termos e cookies, com links no rodapé e no registo.
- [ ] Curso AVAC: já está publicado (125 €) na base local; confirmar o preço com a direção e publicar no servidor.
- [ ] Avaliação com o avatar: a nota vem da outra plataforma (dos avatares), por uma API ainda por fazer; até lá a avaliação não fica concluída. O cálculo da nota final (40% módulos / 60% teste) depende disso.
- [ ] Certificado em PDF (hoje só existe o registo e o número). As colunas `pdf_url`, `expires_at` e `revoked_at` de `certificates` já existem para isso. Só pode haver um certificado por pessoa e curso: para reemitir, atualizar o que existe em vez de criar outro.
- [ ] Depois de uns dias sem avisos em `/csp-report` (incluindo uma conversa com o avatar), pôr `CSP_ENFORCE=true`.
- [ ] Quando o servidor estiver no ar, desligar o Railway.

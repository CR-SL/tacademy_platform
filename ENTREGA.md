# t.academy · entrega para o servidor (2026-11-30)

Laravel 12 + Inertia React + Tailwind, MySQL/MariaDB. Código em `github.com/CR-SL/tacademy_platform` (branch `main`).
O Railway (`tacademy-platform-production.up.railway.app`) foi só para testes.

## 1. O que recebes

| O quê | Onde | Notas |
|---|---|---|
| Código | GitHub (clonar) | Tudo o que está no repositório |
| Configuração | `.env` (à parte, nunca por email) | Modelo em `.env.example`; os valores secretos (chaves do Resend e do Tavus) vêm por um gestor de palavras-passe |
| Ficheiros dos cursos | pasta `storage/app/public/cursos/` (~700 MB) | Capas, vídeos e anexos já carregados |
| Base de dados | exportação `mysqldump` | Tem o curso AVAC (rascunho) com os módulos e o teste final |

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
- **Atenção à APP_KEY:** se importares a base de dados, usa a mesma `APP_KEY` que a gerou (vem no `.env`).

## 3. Por fazer

**Domínio**
- [ ] Apontar o domínio, HTTPS, e pôr o endereço em `APP_URL`.
- [ ] Os avisos do Tavus (`/webhooks/tavus`) só funcionam com https público.

**Emails**
- [ ] Verificar o domínio tacademy.pt no Resend (SPF e DKIM no DNS) e mudar `MAIL_FROM_ADDRESS` (no Railway ainda é `onboarding@resend.dev`). Em alternativa, SMTP do servidor (`MAIL_MAILER=smtp`).
- [ ] **`MAIL_ALWAYS_TO` vazio em produção** (em testes manda todos os emails para uma só caixa).
- [ ] Testar: validar email, recuperar palavra-passe, convite de empresa, compra autorizada, pedido de contacto.

**Compras na aplicação**
- [ ] Hoje não há pagamento: comprar cria um pedido "A aguardar pagamento" e o Gestor de Cursos autoriza à mão com a referência (`PurchaseController`, Pedidos). Falta escolher o fornecedor (cartão, MB Way, Multibanco) e marcar o pedido como pago pelo aviso do fornecedor.
- [ ] Na compra, caixa de consentimento para a exceção dos 14 dias (o curso começado perde a devolução), conforme os documentos legais.
- [ ] Créditos do Alex: a compra funciona como a dos cursos; preços dos pacotes provisórios (`config/services.php`, `tavus.packs`).

**Entrar com Google e Microsoft**
- [ ] Ainda não existe: instalar o Laravel Socialite (+ fornecedor Microsoft), criar as apps na Google Cloud e no Microsoft Entra com o endereço de retorno no domínio final, e pôr os botões na entrada (`resources/js/Pages/Auth/Entrada.jsx`).
- [ ] Decidir o que acontece se o email já tiver conta (ligar à conta existente) e manter o convite das empresas.

**Outros pendentes**
- [ ] Documentos legais (em revisão): criar as páginas de privacidade, termos e cookies, com links no rodapé e no registo.
- [ ] Curso AVAC: definir o preço e publicar.
- [ ] Avaliação com o Alex: a nota vem da outra plataforma (dos avatares), por uma API ainda por fazer; até lá a avaliação não fica concluída. O cálculo da nota final (40% módulos / 60% teste) depende disso.
- [ ] Certificado em PDF (hoje só existe o registo e o número).
- [ ] Depois de uns dias sem avisos em `/csp-report` (incluindo uma conversa com o Alex), pôr `CSP_ENFORCE=true`.
- [ ] Quando o servidor estiver no ar, desligar o Railway.

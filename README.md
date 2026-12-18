# t.academy

Plataforma de cursos online para o setor automóvel: catálogo e compras, aulas em vídeo com progresso real, testes, certificados, equipas de empresas e um avatar de IA (Tavus).

Laravel 12, React 18 com Inertia, Tailwind, MySQL/MariaDB.

## Pôr a correr no computador

Precisa de PHP 8.2+, Composer, Node 20+ e MySQL ou MariaDB (por exemplo o XAMPP).

```
composer install
npm install
cp .env.example .env
php artisan key:generate
```

No `.env`, para desenvolver: `APP_ENV=local`, `APP_DEBUG=true`, `APP_URL=http://localhost:8000` e os dados da base de dados local. Em `local`, o `--seed` cria também contas e cursos de exemplo.

```
php artisan migrate --seed
php artisan storage:link
php artisan serve
npm run dev
```

Testes: `php artisan test` (SQLite em memória, não mexe na base de dados local).

## Documentação

- [`docs/`](docs/README.md): como a plataforma funciona (perfis, fluxos, regras, código).
- [`ENTREGA.md`](ENTREGA.md): passar para o servidor e o que ainda falta fazer.
- [`DESIGN.md`](DESIGN.md) e [`PRODUCT.md`](PRODUCT.md): design system e produto.

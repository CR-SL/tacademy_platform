# A t.academy no Railway, com nginx e PHP-FPM em Ubuntu 24.04: o mesmo que no servidor final.
# Usado pelo railway.json. Para voltar ao servidor antigo (FrankenPHP), pôr lá "builder": "RAILPACK" e tirar o dockerfilePath.

# 1. Ubuntu com o nginx e o PHP
FROM ubuntu:24.04 AS base
RUN apt-get update \
 && DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends \
    ca-certificates nginx unzip php8.3-fpm php8.3-cli php8.3-mysql php8.3-mbstring php8.3-xml php8.3-intl \
    php8.3-gd php8.3-zip php8.3-bcmath php8.3-curl php8.3-opcache \
 && rm -rf /var/lib/apt/lists/* /etc/nginx/sites-enabled/default \
 && mkdir -p /run/php /var/www \
 && ln -s /app /var/www/tacademy \
 && ln -sf /dev/stdout /var/log/nginx/access.log \
 && ln -sf /dev/stderr /var/log/nginx/error.log
WORKDIR /app

# 2. As bibliotecas do PHP
FROM base AS bibliotecas
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY composer.json composer.lock ./
RUN COMPOSER_ALLOW_SUPERUSER=1 composer install --no-dev --no-scripts --no-autoloader --no-interaction --prefer-dist
COPY . .
RUN COMPOSER_ALLOW_SUPERUSER=1 composer dump-autoload --no-dev --optimize --no-scripts

# 3. Os ecrãs (React)
FROM node:22-slim AS ecras
WORKDIR /app
ARG VITE_APP_NAME="t.academy"
ENV VITE_APP_NAME=$VITE_APP_NAME
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
COPY --from=bibliotecas /app/vendor ./vendor
RUN npm run build

# 4. Tudo junto
FROM base
COPY --from=bibliotecas /app /app
COPY --from=ecras /app/public/build /app/public/build
COPY servidor/php-tacademy.ini /etc/php/8.3/fpm/conf.d/99-tacademy.ini
COPY servidor/php-railway-pool.conf /etc/php/8.3/fpm/pool.d/zz-railway.conf
RUN mkdir -p storage/logs storage/app/public storage/app/private storage/framework/cache/data storage/framework/sessions storage/framework/views bootstrap/cache \
 && rm -rf public/storage && ln -s ../storage/app/public public/storage \
 && chown -R www-data:www-data storage bootstrap/cache
# Os vídeos e os anexos são enviados pelo nginx, depois de a plataforma confirmar o acesso
ENV COURSE_FILES_SENT_BY=nginx
CMD ["bash", "/app/servidor/railway-arranque.sh"]

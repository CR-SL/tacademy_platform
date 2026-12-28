#!/bin/bash
# Arranque da plataforma no Railway (ver Dockerfile). As migrações correm antes, no preDeployCommand do railway.json.
set -e
cd /app

# O volume dos ficheiros carregados vem com outro dono: o PHP tem de poder escrever lá
mkdir -p storage/app/public
chown -R www-data:www-data storage bootstrap/cache

sed "s/PORTA/${PORT:-8080}/g" servidor/nginx-railway.conf > /etc/nginx/sites-enabled/tacademy
nginx -t
runuser -u www-data -- php artisan optimize

# Os dois programas; se um parar, para tudo e o Railway volta a arrancar
trap 'kill -QUIT $(jobs -p) 2>/dev/null; wait; exit 0' TERM INT
php-fpm8.3 --nodaemonize &
nginx -g 'daemon off;' &
wait -n || true
echo "O nginx ou o PHP parou: a reiniciar" >&2
kill $(jobs -p) 2>/dev/null
exit 1

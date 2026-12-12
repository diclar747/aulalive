#!/usr/bin/env bash
# Actualiza AulaLive en el servidor con lo último de GitHub.
# Uso (como el usuario aulalive, dentro de /opt/aulalive):  ./deploy/deploy.sh
set -euo pipefail
cd "$(dirname "$0")/.."

echo "→ Bajando cambios de GitHub"
git pull --ff-only

echo "→ Instalando dependencias"
npm ci

echo "→ Aplicando migraciones de la base de datos"
npx prisma migrate deploy

echo "→ Compilando"
npm run build

echo "→ Reiniciando el servicio"
sudo systemctl restart aulalive
sleep 3
systemctl --no-pager --lines=5 status aulalive
echo "✔ Listo"

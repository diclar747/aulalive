#!/usr/bin/env bash
# Respaldo diario: base de datos + archivos subidos (chat, pizarra, fotos de perfil).
# Programarlo con cron, por ejemplo a las 3:00:
#   0 3 * * * /opt/aulalive/deploy/backup.sh >> /var/log/aulalive-backup.log 2>&1
set -euo pipefail
cd "$(dirname "$0")/.."

DEST="${BACKUP_DIR:-/var/backups/aulalive}"
KEEP_DAYS="${KEEP_DAYS:-14}"
STAMP="$(date +%Y-%m-%d_%H%M)"
mkdir -p "$DEST"

# Lee DATABASE_URL y UPLOAD_DIR del .env
DATABASE_URL="$(grep -E '^DATABASE_URL=' .env | cut -d= -f2- | tr -d '"')"
UPLOAD_DIR="$(grep -E '^UPLOAD_DIR=' .env | cut -d= -f2- | tr -d '"')"
UPLOAD_DIR="${UPLOAD_DIR:-storage/uploads}"

pg_dump --format=custom --no-owner "${DATABASE_URL%%\?*}" > "$DEST/db_$STAMP.dump"
tar -czf "$DEST/uploads_$STAMP.tar.gz" -C "$(dirname "$UPLOAD_DIR")" "$(basename "$UPLOAD_DIR")"

find "$DEST" -type f -mtime +"$KEEP_DAYS" -delete
echo "✔ Respaldo $STAMP en $DEST"

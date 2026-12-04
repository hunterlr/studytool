#!/usr/bin/env bash
# 每天全量备份 MySQL，保留 14 天。凭据从 server/.env 读，避免写死在脚本里。
set -euo pipefail

APP_DIR="${APP_DIR:-/opt/studytool/server}"
BACKUP_DIR="${BACKUP_DIR:-/opt/studytool/backups}"
KEEP_DAYS="${KEEP_DAYS:-14}"

if [ ! -f "$APP_DIR/.env" ]; then
  echo "找不到 $APP_DIR/.env" >&2
  exit 1
fi

# 只取 DATABASE_URL=mysql://user:pass@host:port/db
DB_URL="$(grep -E '^DATABASE_URL=' "$APP_DIR/.env" | head -n1 | cut -d= -f2-)"
PROTO="$(echo "$DB_URL" | cut -d: -f1)"
if [ "$PROTO" != "mysql" ]; then
  echo "DATABASE_URL 不是 mysql 连接串" >&2
  exit 1
fi

REST="$(echo "$DB_URL" | sed -E 's#^mysql://##')"
USERPASS="${REST%%@*}"
HOSTDB="${REST#*@}"
DB_USER="${USERPASS%%:*}"
DB_PASS="${USERPASS#*:}"
HOSTPORT="${HOSTDB%%/*}"
DB_NAME="${HOSTDB#*/}"
DB_HOST="${HOSTPORT%%:*}"
DB_PORT="${HOSTPORT##*:}"
[ "$DB_PORT" = "$DB_HOST" ] && DB_PORT=3306

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

STAMP="$(date +%Y%m%d-%H%M%S)"
OUT="$BACKUP_DIR/studytool-$STAMP.sql.gz"

mysqldump \
  --host="$DB_HOST" --port="$DB_PORT" \
  --user="$DB_USER" --password="$DB_PASS" \
  --single-transaction --quick --default-character-set=utf8mb4 \
  "$DB_NAME" | gzip -9 > "$OUT"

chmod 600 "$OUT"
echo "备份完成：$OUT"

# 清理过期备份
find "$BACKUP_DIR" -name 'studytool-*.sql.gz' -type f -mtime +"$KEEP_DAYS" -delete
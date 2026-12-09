#!/bin/bash
# Only for running WITHOUT Docker. With Docker, backups are automatic (the "backup" service, scripts/backup-loop.sh).
# Daily database backup, keeps 14 days. Cron: 0 2 * * * cd /opt/leadengine && set -a && . ./.env && set +a && ./scripts/backup.sh
set -e; DIR=${BACKUP_DIR:-/var/backups/leadengine}; mkdir -p "$DIR"
pg_dump "$DATABASE_URL" | gzip > "$DIR/leads-$(date +%F).sql.gz"
find "$DIR" -name 'leads-*.sql.gz' -mtime +14 -delete
# Offsite copy (recommended): aws s3 cp "$DIR/leads-$(date +%F).sql.gz" s3://YOUR-PRIVATE-BACKUP-BUCKET/

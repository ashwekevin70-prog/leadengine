#!/bin/bash
# Runs inside the "backup" container (docker-compose.yml). Once a day it saves the whole database,
# compressed, to /var/backups/leadengine on the VPS, and keeps the last 14 days. You can download
# copies from Admin > Backups. Nothing to set up: it starts with the rest of Lead Engine.
set -uo pipefail
umask 077                     # only the server's admin (and the web app, to offer downloads) can read the files
KEEP=${KEEP_DAYS:-14}
mkdir -p /backups
while true; do
  F=/backups/leads-$(date +%F).sql.gz
  if [ ! -s "$F" ]; then
    if pg_dump -h db -U leads -d leads --no-owner --no-privileges | gzip > "$F.tmp" && gzip -t "$F.tmp" && [ "$(stat -c %s "$F.tmp")" -gt 200 ]; then
      mv "$F.tmp" "$F"; chown 1000:1000 "$F" 2>/dev/null; date -Is > /backups/last-ok; echo "$(date -Is) saved $F ($(stat -c %s "$F") bytes)"
    else
      rm -f "$F.tmp"; date -Is > /backups/last-fail; echo "$(date -Is) BACKUP FAILED, will try again in an hour"
    fi
    chown 1000:1000 /backups/last-* 2>/dev/null
    find /backups -name 'leads-*.sql.gz' -mtime +"$KEEP" -delete
  fi
  sleep 3600
done

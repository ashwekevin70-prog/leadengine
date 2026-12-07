#!/usr/bin/env bash
# Runs every 5 minutes on the VPS (installed by scripts/install-auto-update.sh).
# If there is a new version on GitHub, it installs it. If not, it does nothing.
# Your settings (.env) and data are never touched. If the new version fails to build, the old one keeps running.
set -uo pipefail
cd "$(dirname "$0")/.." || exit 1
LOG=/var/log/leadengine-update.log
exec 9>/tmp/leadengine-update.lock; flock -n 9 || exit 0          # never two at once
git fetch -q origin main 2>>"$LOG" || { echo "$(date -Is) could not reach GitHub, will try again" >> "$LOG"; exit 0; }
[ "$(git rev-parse HEAD)" = "$(git rev-parse origin/main)" ] && exit 0
OLD=$(git rev-parse --short HEAD)
if ! git merge -q --ff-only origin/main >>"$LOG" 2>&1; then
  echo "$(date -Is) STOPPED: files on the server were changed by hand, so the update was not installed. Ask Claude." >> "$LOG"; exit 1
fi
echo "$(date -Is) updating $OLD -> $(git rev-parse --short HEAD)" >> "$LOG"
if bash scripts/vps-setup.sh </dev/null >>"$LOG" 2>&1 && curl --noproxy '*' -fsS --retry 6 --retry-delay 5 --retry-all-errors http://127.0.0.1:3100/health >/dev/null 2>&1; then
  echo "$(date -Is) OK: $(git rev-parse --short HEAD) is live" >> "$LOG"
else
  echo "$(date -Is) PROBLEM: the update did not start properly. See the lines above, or ask Claude." >> "$LOG"; exit 1
fi

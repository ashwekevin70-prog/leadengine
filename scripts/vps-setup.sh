#!/usr/bin/env bash
# One-step setup on the VPS. From the leadengine folder run:  bash scripts/vps-setup.sh
# Safe to run again: it keeps your existing settings and data.
set -uo pipefail
cd "$(dirname "$0")/.."
if ! command -v docker >/dev/null; then
  echo "Docker is not installed yet. Installing it now (about 2 minutes)..."
  curl -fsSL https://get.docker.com | sh || { echo "Docker install failed. Send a screenshot of the lines above."; exit 1; }
fi
docker compose version >/dev/null 2>&1 || { echo "Docker Compose is missing. Run: apt-get update && apt-get install -y docker-compose-plugin"; exit 1; }
rnd() { openssl rand -hex 24 2>/dev/null || head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n'; }
setkv() { local v; v=$(printf '%s' "$2" | sed 's/[&|\\]/\\&/g'); grep -q "^$1=" .env && sed -i "s|^$1=.*|$1=$v|" .env || echo "$1=$2" >> .env; }

if [ ! -f .env ]; then
  cp .env.example .env
  setkv CLICK_SECRET "$(rnd)"; setkv DB_PASSWORD "$(rnd)"; setkv WEBHOOK_SECRET "$(rnd)"
  while :; do
    read -rsp "Choose a password for the admin area (at least 12 characters, it will not show as you type): " p; echo
    [ ${#p} -ge 12 ] && break; echo "Too short, try again."
  done
  setkv ADMIN_PASS "$p"
  echo "Settings file created (.env). The Amazon email keys are added later."
fi

# On the VPS the Academy's Caddy is the front door. If its network exists, join it (saved in .env, so every
# later "docker compose" command includes it too).
FRONT_NET=church-workers-academy_default
if docker network inspect "$FRONT_NET" >/dev/null 2>&1; then setkv COMPOSE_FILE "docker-compose.yml:docker-compose.front.yml"; fi

# The leads page moved from kevinashwe.com to join.kevinashwe.com.
grep -q '^SITE_URL=https://kevinashwe.com$' .env && setkv SITE_URL https://join.kevinashwe.com && echo "Web address updated to https://join.kevinashwe.com"
# The store lives on the main site: kevinashwe.com/store (admin and webhooks stay on join.kevinashwe.com).
grep -q '^SITE_URL=https://join.kevinashwe.com$' .env && ! grep -q '^STORE_URL=' .env && setkv STORE_URL https://kevinashwe.com && echo "Store address set to https://kevinashwe.com/store"

# Folder for event videos and live recordings (the app runs as user 1000; the recorder writes into recordings/).
# Only root may read the settings file: it holds every key.
chmod 600 .env 2>/dev/null
mkdir -p /var/lib/leadengine/media/recordings && chown 1000:1000 /var/lib/leadengine/media && chmod 777 /var/lib/leadengine/media/recordings
mkdir -p /var/lib/leadengine/media/covers /var/lib/leadengine/products && chown 1000:1000 /var/lib/leadengine/media/covers /var/lib/leadengine/products # store covers (public) and paid files (private)

CADDY=$(docker ps --format '{{.Names}}' | grep -m1 -E '^church-workers-academy-caddy')
if [ -n "$CADDY" ]; then
  mkdir -p /opt/caddy-sites && cp deploy/caddy/leadengine.caddy /opt/caddy-sites/leadengine.caddy
  # The temporary kevinashwe.com page: added when missing, updated only while it is still our placeholder (marker on line 1,
  # or the first version that redirected to the leads page). Never touches the future website's own settings.
  H=/opt/caddy-sites/kevinashwe-home.caddy
  if [ ! -f "$H" ] || head -1 "$H" | grep -q 'lead-engine-placeholder' || grep -q 'TEMPORARY settings for kevinashwe.com' "$H"; then cp deploy/caddy/home-placeholder.caddy "$H"; fi
  if docker exec "$CADDY" grep -q '/etc/caddy/sites' /etc/caddy/Caddyfile 2>/dev/null; then
    docker exec "$CADDY" caddy reload --config /etc/caddy/Caddyfile >/dev/null 2>&1 && echo "OK: kevinashwe.com is connected to the front door." || echo "The front door did not accept the settings. Run: docker logs --tail 30 $CADDY"
  else
    echo "Note: the Academy's Caddy does not read /opt/caddy-sites yet. It will after the Academy's next update."
  fi
fi

echo "Building and starting Lead Engine. The first time takes a few minutes..."
export GIT_SHA="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
# Updates without downtime: build the new version while the site keeps running, update the database, then restart
# the two copies of the web page one at a time. Caddy sends visitors to whichever copy is up (deploy/caddy/*.caddy).
# The very first install, or if the site is not running, simply starts everything.
healthy() { for i in $(seq 1 60); do docker exec "$1" node -e "fetch('http://localhost:3000/health').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))" >/dev/null 2>&1 && return 0; sleep 2; done; return 1; }
if docker ps --format '{{.Names}}' | grep -qx leadengine-web; then
  docker compose build || { echo "Build failed. The site keeps running the old version. Send a screenshot of the lines above."; exit 1; }
  docker compose up -d --no-build db backup || { echo "Start failed. Send a screenshot of the lines above."; exit 1; }
  docker compose run --rm -T migrate || { echo "Database update failed. The site keeps running the old version. Send a screenshot of the lines above."; exit 1; }
  docker compose up -d --no-deps --no-build web-standby && healthy leadengine-web-b || echo "The standby copy did not start. The update goes on, with a short pause for visitors."
  docker compose up -d --no-deps --no-build web && healthy leadengine-web || { echo "The web page did not start. Run: docker compose logs web"; exit 1; }
  docker compose up -d --no-deps --no-build worker ads || { echo "The workers did not start. Send a screenshot of the lines above."; exit 1; }
else
  docker compose up -d --build || { echo "Start failed. Send a screenshot of the lines above."; exit 1; }
fi
# The live video server, once it has been set up with scripts/video-setup.sh, is updated with the app.
if [ -f video/.ready ]; then docker compose -p leadengine-video -f docker-compose.video.yml up -d || echo "The video server did not start. Run: bash scripts/video-setup.sh"; fi

# Load the follow-up emails the first time only (while the placeholder emails are still there).
n=$(docker compose exec -T db psql -U leads -d leads -Atc "SELECT count(*) FROM sequence_steps WHERE body LIKE '%Edit this follow-up%'" 2>/dev/null || echo 0)
if [ "${n:-0}" -gt 0 ]; then docker compose exec -T db psql -U leads -d leads -q < sequence-starter.sql && echo "Follow-up emails loaded."; fi

# Give the front door our site settings, then ask it to reload. Caddy checks them first and keeps the old ones if anything is wrong.
sleep 5
docker compose ps --format 'table {{.Service}}\t{{.Status}}'
if curl -fsS http://127.0.0.1:3100/health >/dev/null 2>&1; then echo "OK: Lead Engine is running on this VPS."; else echo "Lead Engine is not answering yet. Run: docker compose logs web"; fi

echo; echo "===== Please send Claude a screenshot from here down ====="
echo "Web ports in use:"; (ss -tlnp 2>/dev/null | grep -E ':(80|443) ') || echo "  nothing is using ports 80 and 443"
echo "Running containers:"; docker ps --format '  {{.Names}} | {{.Image}} | {{.Ports}}'
command -v caddy >/dev/null && echo "Caddy is installed: $(caddy version | cut -d' ' -f1)" || echo "Caddy is not installed on the VPS itself"

#!/usr/bin/env bash
# Switches on live seminars and meeting rooms: starts our own video server (LiveKit) on this VPS.
# Pre-recorded events and replays already work without it.
#
# Before running: in your domain settings, point video.kevinashwe.com to this server's IP address (an "A" record),
# the same way join.kevinashwe.com is pointed. Then, from the leadengine folder, run:
#   bash scripts/video-setup.sh video.kevinashwe.com
# Safe to run again. It makes its own keys, saves them in .env and never shows them.
set -euo pipefail
cd "$(dirname "$0")/.."
get() { grep -s "^$1=" .env | head -1 | cut -d= -f2-; }
setkv() { local v; v=$(printf '%s' "$2" | sed 's/[&|\\]/\\&/g'); grep -q "^$1=" .env && sed -i "s|^$1=.*|$1=$v|" .env || echo "$1=$2" >> .env; }
DOMAIN=${1:-$(get VIDEO_DOMAIN)}
[ -n "$DOMAIN" ] || { echo "Please add the video address, for example:  bash scripts/video-setup.sh video.kevinashwe.com"; exit 1; }
[ -f .env ] || { echo "Run bash scripts/vps-setup.sh first."; exit 1; }
FRONT_NET=church-workers-academy_default
docker network inspect "$FRONT_NET" >/dev/null 2>&1 || { echo "The front door ($FRONT_NET) was not found. Run bash scripts/vps-setup.sh first."; exit 1; }

# Size check: live video with recording needs room to breathe.
CPUS=$(nproc); MEM=$(awk '/MemTotal/ {print int($2/1048576)}' /proc/meminfo)
if [ "$CPUS" -lt 4 ] || [ "$MEM" -lt 7 ]; then
  echo "Note: this server has $CPUS CPU cores and about ${MEM} GB of memory. Live sessions with recording need at least 4 cores and 8 GB (8 cores and 16 GB for large conferences)."
  [ "${FORCE:-}" = 1 ] || { echo "Stopping here. To set it up anyway, run: FORCE=1 bash scripts/video-setup.sh $DOMAIN"; exit 1; }
fi

KEY=$(get LIVEKIT_API_KEY); SECRET=$(get LIVEKIT_API_SECRET)
if [ -z "$KEY" ] || [ -z "$SECRET" ]; then KEY="API$(openssl rand -hex 6)"; SECRET="$(openssl rand -hex 32)"; fi
setkv VIDEO_DOMAIN "$DOMAIN"; setkv LIVEKIT_URL "wss://$DOMAIN"; setkv LIVEKIT_API_URL "http://leadengine-livekit:7880"
setkv LIVEKIT_API_KEY "$KEY"; setkv LIVEKIT_API_SECRET "$SECRET"

mkdir -p video /var/lib/leadengine/media/recordings
chmod 700 video; chown 1000:1000 /var/lib/leadengine/media; chmod 777 /var/lib/leadengine/media/recordings
for f in livekit egress ingress; do
  sed -e "s|__KEY__|$KEY|g" -e "s|__SECRET__|$SECRET|g" -e "s|__DOMAIN__|$DOMAIN|g" "deploy/video/$f.yaml" > "video/$f.yaml"
  chmod 644 "video/$f.yaml"
done

# Open the video ports if the firewall is on (web traffic already goes through Caddy).
if command -v ufw >/dev/null && ufw status | grep -q 'Status: active'; then
  ufw allow 7881/tcp >/dev/null; ufw allow 7882/udp >/dev/null; ufw allow 1935/tcp >/dev/null; echo "Firewall: opened ports 7881, 7882 (video) and 1935 (OBS)."
fi
echo "Note: if your hosting company has its own firewall (Hostinger hPanel > VPS > Firewall), allow TCP 7881, UDP 7882 and TCP 1935 there too."

echo "Starting the video server. The first time downloads about 2 GB..."
docker compose -f docker-compose.video.yml pull -q || true
docker compose -f docker-compose.video.yml up -d
touch video/.ready

# The app needs the new keys.
export GIT_SHA="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
docker compose up -d --force-recreate web worker >/dev/null

# Give the front door the video address.
CADDY=$(docker ps --format '{{.Names}}' | grep -m1 -E '^church-workers-academy-caddy' || true)
if [ -n "$CADDY" ]; then
  mkdir -p /opt/caddy-sites && sed "s|__DOMAIN__|$DOMAIN|g" deploy/caddy/video.caddy > /opt/caddy-sites/leadengine-video.caddy
  docker exec "$CADDY" caddy reload --config /etc/caddy/Caddyfile >/dev/null 2>&1 && echo "OK: $DOMAIN is connected to the front door." || echo "The front door did not accept the settings. Run: docker logs --tail 30 $CADDY"
fi

sleep 5
if docker exec leadengine-web node -e "fetch('http://leadengine-livekit:7880').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"; then
  echo "Done. Live seminars and meeting rooms are switched on. Open Admin > Events, create a test event and press Open the studio."
else
  echo "The app cannot reach the video server yet. Run: docker logs --tail 30 leadengine-livekit   and send a screenshot."
fi

#!/usr/bin/env bash
# Connects Facebook and Instagram (Meta) afresh. Run in /opt/leadengine:  bash scripts/meta-setup.sh
# It removes every old META_ setting, asks for the new ones (secrets stay hidden), restarts and checks the connection.
cd "$(dirname "$0")/.." || exit 1
[ -f .env ] || { echo "Please run this inside /opt/leadengine"; exit 1; }
b=".env.backup-$(date +%Y%m%d-%H%M%S)"; cp .env "$b"; chmod 600 "$b"
echo "Your old settings are saved in $b"
echo; echo "Paste each value and press Enter. Secret values do not show while you paste. That is normal."; echo
num() { local v; read -rp "$1: " v; printf '%s' "$v" | tr -cd '0-9'; }
sec() { local v; read -rsp "$1: " v; echo >&2; printf '%s' "$v" | tr -d '[:space:]'; }
TOKEN=$(sec "1/7 System user token (secret)")
ACCOUNT=$(num "2/7 Ad account ID (numbers only)")
PAGE=$(num "3/7 Facebook Page ID")
PIXEL=$(num "4/7 Pixel (dataset) ID")
IG=$(num "5/7 Instagram account ID (press Enter to skip)")
APPID=$(num "6/7 App ID")
APPSECRET=$(sec "7/7 App secret (secret)")
[ -n "$TOKEN" ] && [ -n "$ACCOUNT" ] && [ -n "$PAGE" ] || { echo "The token, ad account and Page are needed. Nothing was changed."; exit 1; }
VERIFY=$(grep -m1 '^META_VERIFY_TOKEN=' .env | cut -d= -f2-); [ -n "$VERIFY" ] || VERIFY=$(openssl rand -hex 12 2>/dev/null || date +%s%N | sha256sum | cut -c1-24)
sed -i '/^META_/d' .env
{ echo "META_ACCESS_TOKEN=$TOKEN"; echo "META_AD_ACCOUNT_ID=$ACCOUNT"; echo "META_PAGE_ID=$PAGE"; echo "META_PIXEL_ID=$PIXEL"; echo "META_IG_USER_ID=$IG"
  echo "META_API_VERSION=v23.0"; echo "META_APP_ID=$APPID"; echo "META_APP_SECRET=$APPSECRET"; echo "META_VERIFY_TOKEN=$VERIFY"; } >> .env
unset TOKEN APPSECRET
echo; echo "Saved. Restarting (about a minute)..."
docker compose up -d --force-recreate web worker ads >/dev/null 2>&1
for i in $(seq 1 30); do curl -fsS http://127.0.0.1:3100/health >/dev/null 2>&1 && break; sleep 2; done
echo; echo "===== Please send Claude a screenshot from here down ====="; echo
docker compose exec -T web node scripts/meta-check.js
# Show budgets in the ad account's own money (naira or dollars).
CUR=$(docker compose exec -T web node scripts/meta-check.js --currency 2>/dev/null | tr -d '[:space:]')
case "$CUR" in NGN) SYM='₦' ;; USD) SYM='$' ;; GBP) SYM='£' ;; EUR) SYM='€' ;; *) SYM='' ;; esac
if [ -n "$SYM" ]; then sed -i '/^ADS_CURRENCY_SYMBOL=/d' .env; echo "ADS_CURRENCY_SYMBOL=$SYM" >> .env; docker compose up -d --force-recreate web worker ads >/dev/null 2>&1; echo; echo "Ad money shown as $SYM ($CUR)."; fi
SITE=$(grep -m1 '^SITE_URL=' .env | cut -d= -f2-)
echo; echo "For lead forms, in your Meta app > Webhooks > Page:"
echo "  Callback URL:  ${SITE:-https://join.kevinashwe.com}/webhook/meta-leads"
echo "  Verify token:  $VERIFY"

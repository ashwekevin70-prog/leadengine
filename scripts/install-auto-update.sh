#!/usr/bin/env bash
# One time only, on the VPS:  bash /opt/leadengine/scripts/install-auto-update.sh
# After this, every change Claude pushes goes live by itself within about 5 minutes.
set -euo pipefail
DIR="$(cd "$(dirname "$0")/.." && pwd)"
cat > /etc/systemd/system/leadengine-update.service <<UNIT
[Unit]
Description=Install the latest Lead Engine version if there is one
After=network-online.target docker.service
[Service]
Type=oneshot
ExecStart=/usr/bin/bash $DIR/scripts/auto-update.sh
TimeoutStartSec=30min
UNIT
cat > /etc/systemd/system/leadengine-update.timer <<UNIT
[Unit]
Description=Check for a new Lead Engine version every 5 minutes
[Timer]
OnBootSec=3min
OnUnitActiveSec=5min
[Install]
WantedBy=timers.target
UNIT
systemctl daemon-reload
systemctl enable --now leadengine-update.timer
echo "DONE. Lead Engine now updates itself every 5 minutes."
echo "To see what it did:  tail -n 20 /var/log/leadengine-update.log"

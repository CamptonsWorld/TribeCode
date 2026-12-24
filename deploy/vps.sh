#!/bin/sh
# TribeCode Cloud on any small Linux server with Docker (docs/ONE-LINK-TRIBE.md "Always on").
# No domain, no open ports, no HTTPS setup: everything dials out to the TribeCode relay.
#
#   Everyone's tribes (TribeCode Cloud, server/farm.js), with "Start a tribe" at https://start.tribecode.org:
#     curl -fsSL https://raw.githubusercontent.com/CamptonsWorld/TribeCode/main/deploy/vps.sh | sh
#   One tribe only, at https://<name>.tribecode.org:
#     curl -fsSL https://raw.githubusercontent.com/CamptonsWorld/TribeCode/main/deploy/vps.sh | sh -s -- <name>
#
# Run the same line again to update. Tribes' files stay in /srv/tribecode/data.
set -e
NAME="$1"
command -v docker >/dev/null 2>&1 || { curl -fsSL https://get.docker.com | sh; }
command -v git >/dev/null 2>&1 || { (apt-get update && apt-get install -y git) || apk add git || dnf install -y git; }
mkdir -p /srv/tribecode/data
rm -rf /srv/tribecode/src && git clone --depth 1 https://github.com/CamptonsWorld/TribeCode /srv/tribecode/src
docker build -t tribecode /srv/tribecode/src
docker rm -f tribecode >/dev/null 2>&1 || true
if [ -z "$NAME" ]; then
  docker run -d --name tribecode --restart unless-stopped -e FARM_DIR=/data -v /srv/tribecode/data:/data tribecode node server/farm.js
  echo
  echo "TribeCode Cloud is starting. People start tribes at https://tribecode.org/start"
  echo "Watch it: docker logs -f tribecode"
  exit 0
fi
[ -f /srv/tribecode/env ] || {
  KEY=$(docker run --rm tribecode node scripts/dev/relay-key.js | cut -d= -f2-)
  CODE=$(head -c 12 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 12)
  printf 'TRIBE_RELAY_NAME=%s\nTRIBE_RELAY_KEY=%s\nTRIBE_SETUP_CODE=%s\nTRIBE_KEEP_AWAKE_HOURS=0\n' "$NAME" "$KEY" "$CODE" > /srv/tribecode/env
  chmod 600 /srv/tribecode/env
}
docker run -d --name tribecode --restart unless-stopped --env-file /srv/tribecode/env -v /srv/tribecode/data:/data tribecode
echo
echo "Your tribe is starting at https://tribecode.org/t/$NAME"
echo "Setup code (to claim it as host): $(grep TRIBE_SETUP_CODE /srv/tribecode/env | cut -d= -f2)"

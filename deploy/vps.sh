#!/bin/sh
# TribeCode tribe that never sleeps, on any small Linux server with Docker (docs/ONE-LINK-TRIBE.md "Always on").
# No domain, no open ports, no HTTPS setup: the tribe dials out to the TribeCode relay and is at https://<name>.tribecode.org.
# Usage (on the server):  curl -fsSL https://raw.githubusercontent.com/CamptonsWorld/TribeCode/main/deploy/vps.sh | sh -s -- <name>
set -e
NAME="${1:?give the tribe a name, e.g. ucps}"
command -v docker >/dev/null 2>&1 || { curl -fsSL https://get.docker.com | sh; }
mkdir -p /srv/tribecode
[ -f /srv/tribecode/env ] || {
  KEY=$(docker run --rm node:22-alpine node -e "console.log(require('crypto').generateKeyPairSync('ed25519').privateKey.export({type:'pkcs8',format:'der'}).toString('base64'))")
  CODE=$(head -c 12 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 12)
  printf 'TRIBE_RELAY_NAME=%s\nTRIBE_RELAY_KEY=%s\nTRIBE_SETUP_CODE=%s\nTRIBE_KEEP_AWAKE_HOURS=0\n' "$NAME" "$KEY" "$CODE" > /srv/tribecode/env
  chmod 600 /srv/tribecode/env
}
rm -rf /srv/tribecode/src && git clone --depth 1 https://github.com/CamptonsWorld/TribeCode /srv/tribecode/src 2>/dev/null || { apk add git 2>/dev/null || apt-get install -y git; git clone --depth 1 https://github.com/CamptonsWorld/TribeCode /srv/tribecode/src; }
docker build -t tribecode /srv/tribecode/src
docker rm -f tribecode 2>/dev/null || true
docker run -d --name tribecode --restart unless-stopped --env-file /srv/tribecode/env -v /srv/tribecode/data:/data tribecode
echo
echo "Your tribe is starting at https://$NAME.tribecode.org"
echo "Setup code (to claim it as host): $(grep TRIBE_SETUP_CODE /srv/tribecode/env | cut -d= -f2)"
echo "Update later: run this same line again. Your tribe's files stay in /srv/tribecode/data."

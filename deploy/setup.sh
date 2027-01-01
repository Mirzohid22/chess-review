#!/usr/bin/env bash
# First-time setup on the server: sudo bash ~/chess-review-deploy/setup.sh
# Needs the DNS record for chess.mirzohid.online to exist already.
set -euo pipefail

DOMAIN=chess.mirzohid.online
ROOT=/var/www/$DOMAIN
SITE=/etc/nginx/sites-available/$DOMAIN
PASSWORDS=/etc/nginx/chess-admin.htpasswd
HERE=$(cd "$(dirname "$0")" && pwd)
OWNER=${SUDO_USER:?Run this with sudo from your own account}

if ! getent ahostsv4 "$DOMAIN" >/dev/null; then
  echo "$DOMAIN has no DNS record yet. Add it, wait a few minutes, and run this again." >&2
  exit 1
fi

if [ ! -e "$PASSWORDS" ]; then
  echo "Choose a password for https://$DOMAIN/admin (user name: admin)."
  while true; do
    read -rsp "Password, at least 10 characters: " first; echo
    read -rsp "Again: " second; echo
    if [ "$first" != "$second" ]; then echo "Those differ. Try again."
    elif [ ${#first} -lt 10 ]; then echo "That is too short. Try again."
    else break; fi
  done
  hash=$(printf '%s' "$first" | openssl passwd -6 -stdin)
  unset first second
  install -m 640 -o root -g www-data /dev/null "$PASSWORDS"
  printf 'admin:%s\n' "$hash" > "$PASSWORDS"
fi

mkdir -p "$ROOT"
cp -r "$HERE/site/." "$ROOT/"
chown -R "$OWNER:$OWNER" "$ROOT"

# Once certbot has edited the live config, leave it alone.
if [ ! -e "$SITE" ]; then
  cp "$HERE/nginx.conf" "$SITE"
fi
ln -sfn "$SITE" "/etc/nginx/sites-enabled/$DOMAIN"
if ! nginx -t; then
  rm "/etc/nginx/sites-enabled/$DOMAIN"
  echo "nginx rejected the config, so the site was not enabled. Nothing else changed." >&2
  exit 1
fi
systemctl reload nginx

certbot --nginx --non-interactive --redirect -d "$DOMAIN"
echo "Live at https://$DOMAIN"

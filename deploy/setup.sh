#!/usr/bin/env bash
# First-time setup on the server, and changing the admin password: sudo bash ~/chess-review-deploy/setup.sh
# Needs the DNS record for chess.mirzohid.online to exist already.
set -euo pipefail

DOMAIN=chess.mirzohid.online
ROOT=/var/www/$DOMAIN
SITE=/etc/nginx/sites-available/$DOMAIN
OLD_PASSWORDS=/etc/nginx/chess-admin.htpasswd
HERE=$(cd "$(dirname "$0")" && pwd)
OWNER=${SUDO_USER:?Run this with sudo from your own account}

if ! getent ahostsv4 "$DOMAIN" >/dev/null; then
  echo "$DOMAIN has no DNS record yet. Add it, wait a few minutes, and run this again." >&2
  exit 1
fi

# Run again at any time to change the password.
echo "Choose a password for https://$DOMAIN/admin."
while true; do
  read -rsp "Password, at least 10 characters: " first; echo
  read -rsp "Again: " second; echo
  if [ "$first" != "$second" ]; then echo "Those differ. Try again."
  elif [ ${#first} -lt 10 ]; then echo "That is too short. Try again."
  else break; fi
done
printf '%s' "$first" | docker exec -i chess-review-stats-1 node set-password.js
unset first second

# Earlier versions let nginx ask for the password. Stop only once the service does.
if [ -e "$SITE" ] && grep -q auth_basic "$SITE"; then
  if [ "$(curl -s -o /dev/null -w '%{http_code}' "http://127.0.0.1:3500/admin/api/stats?days=7&offset=0")" != 401 ]; then
    echo "The statistics service is not asking for a password, so nginx still does. Run deploy/deploy.sh first." >&2
    exit 1
  fi
  cp "$SITE" "$SITE.old"
  sed -i -e 's/auth_basic "Chess admin";/proxy_set_header X-Real-IP $remote_addr;/' -e '/auth_basic_user_file/d' "$SITE"
  if ! nginx -t; then
    mv "$SITE.old" "$SITE"
    echo "nginx rejected the change, so it was undone." >&2
    exit 1
  fi
  systemctl reload nginx
  rm -f "$SITE.old" "$OLD_PASSWORDS"
fi

if [ -e "/etc/letsencrypt/live/$DOMAIN/fullchain.pem" ] && grep -q "managed by Certbot" "$SITE" 2>/dev/null; then
  echo "Done. Sign in at https://$DOMAIN/admin"
  exit 0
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

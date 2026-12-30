#!/bin/sh
set -eu
cd /opt/heart-wheel
status=0
if [ "${1:-}" != install ]; then
  /usr/bin/docker run --rm -v /opt/heart-wheel/acme:/etc/letsencrypt -v /opt/heart-wheel/challenges:/var/www/acme certbot/certbot@sha256:413b8d8eecba42541b89c2e0fa9bcc858ac110447371a7f4fd79b789283344dc renew --webroot --webroot-path /var/www/acme --non-interactive --quiet || status=$?
fi
changed=no
install_certificate(){
  if ! cmp -s "$1/fullchain.pem" "$2" || ! cmp -s "$1/privkey.pem" "$3"; then
    install -o 101 -g 101 -m 0400 "$1/privkey.pem" "$3"
    install -o 101 -g 101 -m 0444 "$1/fullchain.pem" "$2"
    changed=yes
  fi
}
install_certificate acme/live/192.0.2.10 tls/fullchain.pem tls/privkey.pem
install_certificate acme/live/example.invalid tls/domain.pem tls/domain-key.pem
if [ "$changed" = yes ] && [ "${1:-}" != install ]; then
  /usr/bin/docker exec heart-wheel nginx -t
  /usr/bin/docker exec heart-wheel nginx -s reload
fi
exit "$status"

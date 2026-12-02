#!/bin/sh
# Einmalige Einrichtung des bereits vorhandenen systemd-Dienstes.
set -eu
[ "$(id -u)" = 0 ] || { printf 'Als root mit sudo ausführen.\n' >&2; exit 2; }
unit=${1:-nodered.service}
case "$unit" in *[!a-zA-Z0-9_.@:-]*|.*|*..*) printf 'Ungültiger Dienstname.\n' >&2; exit 2 ;; esac
case "$unit" in *.service) ;; *) printf 'Einen .service-Dienst angeben.\n' >&2; exit 2 ;; esac
systemctl cat "$unit" >/dev/null
mkdir -p "/etc/systemd/system/$unit.d"
cat > "/etc/systemd/system/$unit.d/protocol-gateway-updates.conf" <<'CONFIG'
[Service]
Environment=PROTOCOL_GATEWAY_WEB_UPDATES=systemd
Restart=on-failure
CONFIG
systemctl daemon-reload
systemctl restart "$unit"
printf 'Web-Updates aktiviert. Dienst: %s\n' "$unit"

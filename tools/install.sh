#!/bin/sh
# Aus dem entpackten Release-ZIP als Besitzer des Node-RED-userDir aufrufen.
set -eu
umask 077
[ "$#" -eq 1 ] || { printf 'Aufruf: sh install.sh /absoluter/pfad/zum/userDir\n' >&2; exit 2; }
user_dir=$1
case "$user_dir" in /*) ;; *) printf 'Bitte einen absoluten userDir-Pfad angeben.\n' >&2; exit 2 ;; esac
[ -d "$user_dir" ] || { printf 'Das userDir existiert nicht.\n' >&2; exit 2; }
user_dir=$(CDPATH= cd -- "$user_dir" && pwd)
script_dir=$(CDPATH= cd -- "$(dirname -- "$0")" && pwd)
package_file="$script_dir/@PACKAGE@"
[ -f "$package_file" ] || { printf 'Die Paketdatei fehlt neben install.sh.\n' >&2; exit 2; }
command -v node >/dev/null 2>&1 || { printf 'Node.js fehlt im PATH.\n' >&2; exit 2; }
command -v npm >/dev/null 2>&1 || { printf 'npm fehlt im PATH.\n' >&2; exit 2; }
node -e 'const [major,minor]=process.versions.node.split(".").map(Number); if(major<22||(major===22&&minor<9))throw Error("Node.js ab 22.9 erforderlich"); if(process.platform!=="linux"||process.arch!=="@ARCH@")throw Error("Falsches Plattformpaket: Linux @ARCH@ erforderlich"); const g=process.report.getReport().header.glibcVersionRuntime;if(!g)throw Error("Linux mit glibc erforderlich");if(process.arch==="arm64"&&Number(g.split(".")[0])===2&&Number(g.split(".")[1])<36)throw Error("Raspberry Pi OS Bookworm 64 Bit oder neuer erforderlich (glibc ab 2.36)");'
[ "$(id -u)" = "$(stat -c '%u' "$user_dir")" ] || { printf 'Bitte als Besitzer des Node-RED-userDir ausführen.\n' >&2; exit 2; }
(cd "$script_dir" && sha256sum -c SHA256SUMS.txt)
backup_dir="$user_dir/protocol-gateway-install-backups/$(date -u +%Y%m%dT%H%M%SZ)-$$"
mkdir -p "$backup_dir"
tar --exclude=./protocol-gateway-install-backups -czf "$backup_dir/userDir.tar.gz" -C "$user_dir" .
cd "$user_dir"
npm install --offline --ignore-scripts --no-audit --no-fund "$package_file"
node -e 'const p=require("node-red-contrib-protocol-gateway/package.json");const native=require("node-red-contrib-protocol-gateway/vendor/iec60870");if(!native.gatewayLocalAddressSupport)throw Error("IEC-Bind-IP-Unterstützung fehlt");console.log("Installiert: "+p.name+" "+p.version);'
printf '\nSicherung: %s\nJetzt den bestehenden Node-RED-Dienst starten und die Gateway-Seite mit Strg+F5 neu laden.\n' "$backup_dir"

# Drittanbieter und Lizenzen

Der eigene Gateway-Code steht unter GPL-3.0-only. Dritthersteller behalten die Rechte und Lizenzbedingungen ihrer jeweiligen Komponenten.

## Native IEC-60870-Bibliothek

- Wrapper: `ih-lib60870-node`, Version 1.0.79, Amigo909090.
- Ausgangsstand: Commit `252ac7e7e6e194610378a04a0c54bf04e0eb3fb7`.
- Quellen: <https://github.com/Amigo909090/ih-lib60870-node/tree/252ac7e7e6e194610378a04a0c54bf04e0eb3fb7>.
- Enthaltene C-Bibliothek: `lib60870`, <https://github.com/mz-automation/lib60870>.
- Die nativen lib60870-Komponenten enthalten GPLv3-Lizenzhinweise. Die ursprünglichen Header und der vollständige GPL-Text bleiben erhalten.
- Upstream-Metadaten bezeichnen den Wrapper als MIT; das erhaltene Upstream-Paket enthält dazu keinen gesonderten MIT-Lizenztext. Dieser Umstand wird nicht durch eine erfundene Lizenzdatei ersetzt.

Die lokale Erweiterung ruft bei `IEC104Server.start({ip: ...})` die native Bind-IP-Funktion auf, meldet den tatsächlichen Listenerstatus und exportiert `gatewayLocalAddressSupport`. Die Anpassung liegt in `tools/patch-native.cjs`. Zu den vorhandenen Binärständen stehen zusätzliche Hinweise in `vendor/iec60870/NOTICE.md`.

Zugehörige native Quellen liegen unter `vendor/iec60870/source/`. Fremde Lizenz- und Urheberhinweise werden beim Formatieren nicht verändert. Die beiliegenden Bibliotheksarchive gehören zum erhaltenen Upstream-Buildstand; die Betriebssystem-Binärdateien sind keine eigenständigen Dienste.

## JavaScript-Abhängigkeiten

Die Hauptabhängigkeiten sind Express, modbus-serial, MQTT.js und tar für die Archivprüfung und Konfigurationssicherung. Ihre Versionen und transitiven Abhängigkeiten sind in `package-lock.json` festgehalten. Bei einem gebündelten TGZ bleiben die Lizenzdateien der installierten Abhängigkeiten enthalten.

Prettier, LinkeDOM und die ZIP-Bibliothek fflate dienen ausschließlich der Entwicklung und Prüfung. Sie werden nicht als Laufzeitabhängigkeiten in das Node-RED-Paket gebündelt.

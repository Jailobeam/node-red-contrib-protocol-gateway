# Drittanbieter und Lizenzen

Der eigene Gateway-Code steht unter GPL-3.0-only. Dritthersteller behalten die Rechte und Lizenzbedingungen ihrer jeweiligen Komponenten.

## Native IEC-60870-Bibliothek

- Wrapper: `ih-lib60870-node`, Version 1.0.79, Amigo909090.
- Ausgangsstand: Commit `252ac7e7e6e194610378a04a0c54bf04e0eb3fb7`.
- Quellen: <https://github.com/Amigo909090/ih-lib60870-node/tree/252ac7e7e6e194610378a04a0c54bf04e0eb3fb7>.
- Enthaltene C-Bibliothek: `lib60870`, <https://github.com/mz-automation/lib60870>.
- Entwicklung von lib60870-C: Michael Zillgith; Unterstützung und kommerzielle Lizenzoptionen: MZ Automation GmbH. Die jeweiligen Copyright-Angaben stehen in den Original-Quelldateien.
- Die nativen lib60870-Komponenten enthalten GPLv3-Lizenzhinweise. Die ursprünglichen Header und der vollständige GPL-Text bleiben erhalten.
- Der Wrapper ist in den Upstream-Metadaten als MIT ausgewiesen. Das Upstream-Paket enthält keinen separaten MIT-Lizenztext.

Die Bestätigung des Wrapper-Lizenztexts durch den Urheber ist offen. Der unter `vendor/iec60870/NODE-ADDON-API-LICENSE.md` enthaltene MIT-Text gilt für node-addon-api und ersetzt keinen gesonderten Lizenztext des Wrappers.

Die lokale Erweiterung ruft bei `IEC104Server.start({ip: ...})` die native Bind-IP-Funktion auf, meldet den tatsächlichen Listenerstatus und exportiert `gatewayLocalAddressSupport`. Die Anpassung liegt in `tools/patch-native.cjs`. Zu den vorhandenen Binärständen stehen zusätzliche Hinweise in `vendor/iec60870/NOTICE.md`.

Zugehörige native Quellen liegen unter `vendor/iec60870/source/`. Fremde Lizenz- und Urheberhinweise werden beim Formatieren nicht verändert. Die beiliegenden Bibliotheksarchive gehören zum erhaltenen Upstream-Buildstand; die Betriebssystem-Binärdateien sind keine eigenständigen Dienste.

Die zusätzliche IEC-Befehls-Schnittstelle ergänzt Empfangsmetadaten und korrekt gekennzeichnete Befehlsrückmeldungen. Erweiterte Quellen, Patch und lokale Buildnachweise stehen in [NATIVE-BEFEHLE.md](docs/NATIVE-BEFEHLE.md); Lizenz- und Urheberhinweise bleiben erhalten.

## JavaScript-Abhängigkeiten

Die Hauptabhängigkeiten sind Express, modbus-serial, MQTT.js und tar für die Archivprüfung und Konfigurationssicherung. Ihre Versionen und transitiven Abhängigkeiten sind in `package-lock.json` festgehalten. Bei einem gebündelten TGZ bleiben die Lizenzdateien der installierten Abhängigkeiten enthalten.

Prettier, LinkeDOM und die ZIP-Bibliothek fflate dienen ausschließlich der Entwicklung und Prüfung. Sie werden nicht als Laufzeitabhängigkeiten in das Node-RED-Paket gebündelt.

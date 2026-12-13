# Mitentwickeln

Beiträge und Fehlerberichte sind willkommen. Bitte Änderungen möglichst nach Fachbereich trennen: Modbus, MQTT, IEC, Oberfläche oder Dokumentation.

## Lokal vorbereiten

```sh
npm ci
npm test
npm run format:check
```

Die vollständigen Protokolltests benötigen die vorgesehene native Bibliothek. Für die reguläre Testumgebung wird Linux x64 verwendet. Oberflächen- und Formatlogik lässt sich getrennt prüfen; die unterstützte Plattform für ein Installationspaket muss im Paketnachweis stehen.

## Eine Änderung einreichen

1. Einen Branch vom aktuellen Entwicklungsstand anlegen.
2. Die Änderung im passenden Modul vornehmen; [die Architekturübersicht](docs/ARCHITEKTUR.md) zeigt die Zuständigkeiten.
3. Bei geänderten Berechnungen, Protokollabläufen oder Konfigurationen einen aussagekräftigen Test ergänzen.
4. `npm run format` ausführen, Tests prüfen und den passenden Changelog-Eintrag ergänzen. Danach `node tools/sync-readme-changelog.cjs` ausführen und die README formatieren. Das Skript aktualisiert nur den markierten, aufklappbaren Changelog-Bereich; die übrige README bleibt erhalten. Mit `node tools/sync-readme-changelog.cjs --check` die Synchronisierung prüfen.
5. Einen Pull Request mit Problem, neuem Verhalten und Prüfung öffnen.

Ein älterer Konfigurationsexport soll weiter importierbar bleiben. Neue optionale Felder benötigen neutrale Standardwerte. Bestehende MQTT-Topics, ASDU-/IOA-Zuordnungen und gespeicherte Passwörter dürfen nicht nebenbei verändert werden.

## Pakete und Lasttest

`npm run pack` erzeugt eine TGZ unter `release/`. `npm run dist` erstellt dort die ZIP für die jeweilige Linux-Architektur. Ein Versionstag `vX.Y.Z` veröffentlicht nach erfolgreichen Tests auf x64 und ARM64 automatisch beide ZIPs sowie die plattformspezifischen TGZs als GitHub Release. `npm run test:load` startet einen Simulator mit vielen TCP-Geräten; dieser Test gehört in eine passende Entwicklungsumgebung. Ergebnisse eines Simulators sind keine Leistungszusage für Feldgeräte.

Der Beschreibungstext eines GitHub Releases wird automatisch aus genau dem passenden Versionsabschnitt in `CHANGELOG.md` erzeugt. Fehlt dieser Abschnitt oder ist er doppelt, wird die Veröffentlichung abgebrochen.

In GitHub Releases bleiben die **aktuelle Version und zwei ältere Versionen** mit ihren ZIP- und TGZ-Paketen erhalten. Nach erfolgreicher Veröffentlichung werden ältere reguläre Releases automatisch entfernt. Git-Tags, Quellcode-Historie und der vollständige Changelog bleiben erhalten.

## Sprache und Lizenz

Die Anwenderdokumentation wird auf Deutsch mit Umlauten geschrieben. Technische Bezeichner im Code bleiben konsistent und überwiegend englisch. Beiträge zum eigenen Projektcode werden unter GPL-3.0-only eingebracht; die ursprünglichen Hinweise zu Drittanbieterdateien bleiben erhalten.

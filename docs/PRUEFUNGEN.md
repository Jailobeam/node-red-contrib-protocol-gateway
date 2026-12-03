# Prüfstand der GitHub-Fassung

Stand: 3. Dezember 2026, Version 0.9.2.

## Funktionsnachweise

- 67 automatisierte Tests der gesammelten Änderungen unter Linux x64 mit Node.js 22.23.5 bestanden; die Funktionen liefen vor der Veröffentlichung als unveröffentlichter Stand auf Basis von 0.9.1.
- Echte TCP-Tests für Modbus, MQTT und IEC 104, einschließlich Meldetypen, Adressierung, Ausfall und Wiederherstellung.
- ASDU Region 12 / Station 34 ergibt 3106; ein tatsächliches IEC-104-Telegramm enthält dafür die Bytes 34 und 12. Die IOA wird unabhängig davon geprüft.
- DOM-Tests für ASDU-Umrechnung in beide Richtungen, ungültige Eingaben, Profilbearbeitung und Profilladen. Gemeinsame ASDU-/IOA-Übernahme mit vollständigen Adressen und einzelnen Bytes; leere Teile und unterschiedliche Stationsadressen bleiben erhalten.
- Import älterer Konfigurationen, Formeln, Datentypen, Geräteprofile und MQTT-Nachrichtenformate geprüft.
- TGZ offline installiert, ZIP-Prüfsummen und Installationshelfer geprüft.
- Profilvorschau und gemeinsame Adressübernahme zusätzlich im Browser in einer Node-RED-Testumgebung kontrolliert. Die Testeingaben wurden verworfen; bestehende Konfigurationen und Flows blieben unverändert.

## Veröffentlichungsprüfung

Die GitHub-Matrix prüft jeden Stand auf Linux x64 und ARM64 mit Node.js 22 und 24: Installation mit npm ci, Formatprüfung, alle Tests, TGZ-/ZIP-Bau und Offline-Installation. Ein Release wird erst nach erfolgreichem Abschluss aller vier Kombinationen veröffentlicht.

Der Release-Text stammt aus dem passenden Versionsabschnitt der CHANGELOG.md. Nach erfolgreicher Veröffentlichung bleiben die aktuelle Version und zwei Vorgänger mit ihren Paketen erhalten. Git-Tags und Quellcode-Historie werden dabei nicht gelöscht.

## Web-Updates

In einer getrennten Node-RED-5-Instanz mit eigenem systemd-Dienst wurde der manuelle Ablauf ausgeführt: TGZ über HTTP hochladen, offline installieren, geschützte Sicherung erstellen, unveränderte Konfiguration bestätigen und per Web-Endpunkt den systemd-Neustart auslösen. Auch ein reales Online-Update von 0.9.0 auf 0.9.1 wurde erfolgreich durchgeführt. Erkannte Installationsfehler werden mit Wiederherstellung des bisherigen Modulstands geprüft.

## Grenzen

DOM-Tests sind kein Ersatz für eine vollständige visuelle Browserprüfung. Die ARM64-Prüfung läuft auf einem ARM64-Linux-Runner und ist keine Leistungsprüfung auf physischer Raspberry-Pi-Hardware. Der Lasttest verwendet simulierte TCP-Geräte und ist keine Leistungszusage für Feldgeräte.

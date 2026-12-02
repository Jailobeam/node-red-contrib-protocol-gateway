# Prüfstand der GitHub-Fassung

Stand: 2. Dezember 2026, Version 0.9.1.

## Ausgeführt

- 57 automatisierte Tests unter Linux x64 mit Node.js 22.23.5 bestanden.
- Echte TCP-Tests für Modbus, MQTT und IEC 104, einschließlich aller unterstützten IEC-Meldetypen, Adressierung, Ausfall und Wiederherstellung.
- Import älterer Konfigurationen, Geräteprofile, Formeln, Datentypen und MQTT-Nachrichtenformate geprüft.
- Zusätzliche DOM-Tests für die modulare Oberfläche: Nachrichteneditor mit Vorschau, strukturierte IOA, Formelhilfe sowie Abbruch und Bestätigung beim kaskadierenden Löschen.
- Formatierung mit der im Lockfile festgehaltenen Prettier-Version geprüft.
- TGZ gebaut und offline in ein getrenntes Node-RED-userDir installiert.
- Genau dieses Paket unter Node-RED 5 gestartet: Version 0.8.1, aktiver Gateway und laufender IEC-Prozess bestätigt.
- Alle 23 eingebundenen Browser-Skripte und neun importierten Stylesheets über die authentifizierte HTTP-Schnittstelle erfolgreich abgerufen.

## Grenzen der Nachweise

Die DOM-Tests prüfen die Bedienlogik, nicht die visuelle Darstellung in einem echten Browser. Der bestehende Lasttest arbeitet mit simulierten TCP-Geräten und ist keine Zusage für Feldgeräte oder eine bestimmte Hardware.

Nach dem Hochladen wurden auch die GitHub-Prüfungen für Node.js 22 und 24 erfolgreich abgeschlossen: Installation mit `npm ci`, Formatprüfung, Tests und Paketbau. [Prüflauf zur Veröffentlichung von 0.8.0](https://github.com/Jailobeam/node-red-contrib-protocol-gateway/actions/runs/46931450588).

Ab Version 0.8.1 prüft die GitHub-Matrix beide Architekturen x64 und ARM64 jeweils mit Node.js 22 und 24. Releases werden erst nach erfolgreicher Installation der Abhängigkeiten, Formatprüfung, allen Tests und Paketbau veröffentlicht. Beide ZIP-Pakete enthalten denselben aktuellen JavaScript-Funktionsstand. Die ARM64-Bibliothek mit Bind-IP-Erweiterung stammt aus dem zuvor geprüften Bookworm-Build; native Quellen sind enthalten.

Die ARM64-Prüfung läuft auf einem ARM64-Linux-Runner. Sie ersetzt keine Leistungsprüfung auf physischer Raspberry-Pi-Hardware.

## Web-Updates ab 0.9.0

Zusätzliche Prüfungen decken manuelle Vorbereitung ohne Internet, falsche Pakete und Architekturen, unzulässige Verknüpfungen, veraltete Bestätigungen, Sicherung und Wiederherstellung bei Installationsfehlern ab. Der ZIP-Installationstest validiert auch die tatsächlich gebaute TGZ durch dieselbe Archivprüfung wie die Weboberfläche.

In einer getrennten Node-RED-5-Instanz mit eigenem systemd-Dienst wurde außerdem der reale Ablauf ausgeführt: TGZ über HTTP hochladen, offline installieren, geschützte Sicherung erstellen, unveränderte Konfiguration bestätigen und per Web-Endpunkt den systemd-Neustart auslösen. Nach dem Wiederanlauf meldete die Oberfläche den abgeschlossenen Vorgang.

# Prüfstand der GitHub-Fassung

Stand: 13. Dezember 2026, Version 0.10.5.

## Funktionsnachweise

- 113 automatisierte Tests unter Linux x64 mit Node.js 22.23.5 bestanden.
- IEC-104-Schreibbefehle auf Modbus FC 5/6/16 einschließlich Schreibformeln, Bytefolge, Rücklesen und positiver/negativer IEC-Bestätigung mit tatsächlichen TCP-Verbindungen geprüft. Auswahl/Ausführen, Zeitstempel, Sollwertgrenzen, ungültige Befehle und Zeitüberschreitungen getestet; Schreibzugriffe werden nicht automatisch wiederholt.
- Geordnete Geräte-Warteschlange für Lesen/Schreiben, Abbruch veralteter Aufträge und Import alter Konfigurationen ohne Schreibfreigabe geprüft.
- Umschaltung strukturierter/unstrukturierter ASDU-/IOA-Eingaben für Meldung, Befehl und Profile durch DOM-Tests geprüft. Adressen bleiben numerisch erhalten; versteckte Felder werden bei der gemeinsamen Profilübernahme nicht angewendet.
- IEC-104-Wiederanlauf bei zunächst belegtem Port und Prozessabbruch mit Werteübernahme per Generalabfrage geprüft. Ein zweiter Listener bleibt verbunden; fehlende Bind-IP und Abbruch ausstehender Wiederholungen werden geprüft.
- Echte TCP-Tests für Modbus, MQTT und IEC 104, einschließlich Meldetypen, Adressierung, Ausfall und Wiederherstellung.
- ASDU Region 12 / Station 34 ergibt 3106; ein tatsächliches IEC-104-Telegramm enthält dafür die Bytes 34 und 12. Die IOA wird unabhängig davon geprüft.
- DOM-Tests für ASDU-Umrechnung in beide Richtungen, ungültige Eingaben, Profilbearbeitung und Profilladen. Gemeinsame ASDU-/IOA-Übernahme mit vollständigen Adressen und einzelnen Bytes; leere Teile und unterschiedliche Stationsadressen bleiben erhalten.
- Import älterer Konfigurationen, Formeln, Datentypen, Geräteprofile und MQTT-Nachrichtenformate geprüft.
- TGZ offline installiert, ZIP-Prüfsummen und Installationshelfer geprüft.
- JSON-/CSV-Profiltransfer einschließlich 50000 Datenpunkten, Dezimalkommas, eigener MQTT-Formate und bearbeiteter Defaults geprüft. Vorschau, Abbrechen und ergänzende Übernahme mit DOM-Tests nachgewiesen.
- Drag-and-drop für Geräte und Datenpunkte einschließlich Ablagerichtung, Abbruch, Gerätegrenzen, Suche und dauerhafter Speicherung geprüft. Settings-Navigation und Import-/Export-Popups durch DOM-Tests abgedeckt.
- Bearbeiten, Kopieren und Wiederherstellen der MQTT-Defaults geprüft. Die ursprünglichen Nutzdaten bleiben ohne Bearbeitung identisch; Geräteprofil-Exporte transportieren bearbeitete Defaults als unabhängige Nachrichtenprofile.
- Durchsatz aus tatsächlichen Modbus-Testverbindungen und Registerabfragen geprüft. Begrenztes Zählerfenster, Systemmetriken mit cgroup-v2-Limits, Rückfall ohne Linux-Dateien und sichere Darstellung in der Übersicht getestet.
- Bereitstellung in einer Node-RED-Testumgebung per Web-Updater geprüft: geschützte Sicherung, Dienstneustart und Live-Abfrage der Systemmetriken. Konfiguration, Flows und Zugangsdaten blieben laut SHA-256-Prüfung unverändert. Eine vollständige visuelle Browserprüfung dieser Änderungen wurde nicht durchgeführt.

- TCP-Lasttest mit 1000 Geräten und 50000 Datenpunkten bestanden: Minutenabfragen, Formel/Rundung und unabhängige MQTT-/IEC-TCP-Empfangsprüfung. Mindestens drei Modbus-/MQTT-Zyklen und zwei IEC-Zyklen je Punkt; Konfiguration und Flows danach anhand von SHA-256 unverändert bestätigt. [Messwerte und Grenzen](LASTTEST-50000.md).

- Lizenzseite, Zuordnung der Urheber und lokale Lizenzdatei-Verknüpfungen geprüft. Die Dateiauswahl ist auf enthaltene Lizenztexte begrenzt; beliebige Dateipfade werden abgewiesen. Offline-Paketprüfung bestätigt zusätzliche IEC-Lizenzdateien in der ZIP und vorhandene Texte in der installierten TGZ.

## Veröffentlichungsprüfung

Die GitHub-Matrix prüft jeden Stand auf Linux x64 und ARM64 mit Node.js 22 und 24: Installation mit npm ci, Formatprüfung, alle Tests, TGZ-/ZIP-Bau und Offline-Installation. Ein Release wird erst nach erfolgreichem Abschluss aller vier Kombinationen veröffentlicht.

Der Release-Text stammt aus dem passenden Versionsabschnitt der CHANGELOG.md. Nach erfolgreicher Veröffentlichung bleiben die aktuelle Version und zwei Vorgänger mit ihren Paketen erhalten. Git-Tags und Quellcode-Historie werden dabei nicht gelöscht.

## Web-Updates

In einer getrennten Node-RED-5-Instanz mit eigenem systemd-Dienst wurde der manuelle Ablauf ausgeführt: TGZ über HTTP hochladen, offline installieren, geschützte Sicherung erstellen, unveränderte Konfiguration bestätigen und per Web-Endpunkt den systemd-Neustart auslösen. Auch ein reales Online-Update von 0.9.0 auf 0.9.1 wurde erfolgreich durchgeführt. Erkannte Installationsfehler werden mit Wiederherstellung des bisherigen Modulstands geprüft.

## Grenzen

DOM-Tests sind kein Ersatz für eine vollständige visuelle Browserprüfung. Die ARM64-Prüfung läuft auf einem ARM64-Linux-Runner und ist keine Leistungsprüfung auf physischer Raspberry-Pi-Hardware. Der Lasttest verwendet simulierte TCP-Geräte und ist keine Leistungszusage für Feldgeräte.

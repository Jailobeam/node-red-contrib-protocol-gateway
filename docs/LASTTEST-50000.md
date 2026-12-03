# TCP-Lasttest mit 1.000 Geräten und 50.000 Datenpunkten

TCP-Lasttest für Version 0.10.0 mit 1.000 simulierten Modbus-TCP-Geräten und 50.000 Datenpunkten. Die Messung umfasst Formelverarbeitung, MQTT-Ausgabe und IEC-104-Ausgabe.

## Umgebung und Aufbau

- Debian 13, Linux x64, Node-RED 5, Node.js 22.23.5; 2 GiB RAM und 8 sichtbare CPU-Kerne.
- 1.000 unabhängige Modbus-TCP-Simulatoren auf Loopback, je 50 benachbarte Holding-Register. Simulierte Antwortverzögerung 20 ms, Abfragetakt 60 Sekunden, Registerbündelung und Scheduler mit 32 parallelen Geräteabfragen.
- Formel für jeden Punkt: `map(x, 0, 50000, 0, 100)`, Rundung auf zwei Nachkommastellen.
- Alle Punkte gleichzeitig über MQTT (QoS 0, MeasureValue) und den nativen IEC-104-Server (M_ME_NC_1) ausgegeben. Unabhängige TCP-Empfänger haben Topics, Adressen, Qualität und umgerechnete Nutzdaten überprüft.
- Simulatoren und Empfänger liefen in einem eigenen, zeitlich und im Speicher begrenzten Prozess. Das Gateway lief in einer Node-RED-Laufzeit. Die 22,6 MB große Testkonfiguration wurde über deren echte HTTP-Schnittstelle aktiviert.

## Ergebnis: bestanden

| Messung                                                        | Ergebnis                                   |
| -------------------------------------------------------------- | ------------------------------------------ |
| Gesamtdauer                                                    | 128,3 Sekunden                             |
| Aktivierung der Testkonfiguration                              | 1,18 Sekunden                              |
| Erster vollständiger Durchlauf, alle Geräte verbunden          | 3,29 Sekunden ab Aktivierungsbeginn        |
| Gültige Datenpunkte                                            | 50.000, keine ungültigen Werte am Prüfende |
| Mindestanzahl Abfragen je Gerät                                | 3                                          |
| Mindestanzahl korrekt empfangener MQTT-Werte je Punkt          | 3                                          |
| Mindestanzahl korrekt empfangener IEC-Werte je Punkt           | 2                                          |
| Modbus-Blockabfragen insgesamt                                 | 3.121                                      |
| Geprüfte MQTT-Nachrichten                                      | 156.000                                    |
| Geprüfte IEC-Messwerte                                         | 155.682                                    |
| Node-RED-Prozess, höchste gemessene RSS                        | 299,6 MiB                                  |
| Node-RED-Dienst einschließlich IEC-Unterprozess, cgroup-Spitze | 392,8 MiB                                  |
| Simulator-/Empfängerprozess, separate cgroup-Spitze            | 188 MiB                                    |
| Node-RED-CPU, Stichprobenmittel                                | 14,5 % eines CPU-Kerns                     |
| Node-RED-CPU, höchste Stichprobe                               | 85,5 % eines CPU-Kerns                     |
| Geringster verfügbarer Systemspeicher während der Stichproben  | 1.451,7 MiB                                |
| Kompakte Statusabfrage, 95. Perzentil / Maximum                | 35,7 ms / 75,0 ms                          |
| Kompakte Statusantwort bei 50.000 Punkten                      | 139.173 Bytes                              |
| Geräte-Detailantwort mit gezielt 50 Livewerten                 | 148.315 Bytes                              |
| Abstände nach dem Anlauf, gemessener Bereich                   | 58,4–60,1 Sekunden                         |

Die Mindestzyklen beziehen sich auf jeden einzelnen Punkt. Beim IEC-Verbindungsaufbau war der Client anfangs noch nicht für alle Werte aktiv; deswegen wurden mindestens zwei vollständige IEC-Empfangsrunden gefordert und nachgewiesen. Frühere Anlaufmeldungen zählen nicht als garantierter IEC-Zyklus.

CPU und RSS beziehen sich auf den Node-RED-Prozess. Der separate IEC-Prozess ist nur im zusätzlich angegebenen Dienst-Speichermaximum enthalten. Das CPU-Mittel ist ein Mittel der regelmäßig abgefragten Stichproben, keine integrale Messung der gesamten CPU-Zeit. Die Statusantwort enthält Geräteinformationen, begrenzte Ereignisse und Qualitätszahlen, aber nur ausdrücklich ausgewählte Datenpunktwerte.

## Wiederherstellung und Grenzen

Die Testbereinigung wurde per SHA-256 geprüft: Die Eingangsdateien für Konfiguration, Settings und Flows blieben identisch. Simulatoren und Testempfänger wurden nach Abschluss beendet.

Der Test prüft den realen Gateway mit simulierten Feldgeräten über lokale TCP-Verbindungen. Er ist kein Nachweis für 1.000 physische Geräte über ein reales Netzwerk, TLS, MQTT QoS 1/2, andere IEC-Meldetypen, ungünstig verteilte Register oder Langzeitstabilität über Tage. Ein kürzerer Abfragetakt wurde damit nicht geprüft.

Das opt-in-Testskript liegt unter `test/scale-live.cjs`. Zieladresse und Zugangsdaten werden über Umgebungsvariablen gesetzt; ein privates Ergebnisverzeichnis ist erforderlich. Ohne abweichende Zieladresse wird die lokale Instanz auf Port 1880 verwendet. Es sichert die bestehende Gateway-Konfiguration und stellt sie nach Abschluss oder behandelbarem Abbruch über die HTTP-Schnittstelle wieder her. Für einen harten Prozess-/Systemausfall bleibt die private Sicherungsdatei zur manuellen Wiederherstellung erhalten.

# Architektur und Modulgrenzen

## Laufzeit

`nodes/gateway.js` verbindet den Node-RED-Node mit der Gateway-Engine und stellt die HTTP-Schnittstellen bereit. `engine.js` ist die gemeinsame Steuerung für Konfiguration, Lebenszyklus und Zustand. Die bisherige Engine-Schnittstelle bleibt erhalten, damit Node-RED-Anbindung und Tests weiter funktionieren.

| Modul                   | Aufgabe                                                                                |
| ----------------------- | -------------------------------------------------------------------------------------- |
| `src/runtime/modbus.js` | Geräteverbindungen, Registerabfragen, Rückfall auf Einzelabfragen und Polling-Planung  |
| `src/runtime/mqtt.js`   | Broker-Lebenszyklus, Verbindungszustände und Veröffentlichung formatierter Werte       |
| `src/runtime/iec.js`    | Anbindung des isolierten IEC-Prozesses, Serverzustände und Fehlermeldungen             |
| `src/runtime/points.js` | Formel, Rundung, Qualität, letzter gültiger Zeitpunkt und Verteilung eines Datenpunkts |
| `config.js`             | Validierung und Standardwerte für alte Konfigurationen                                 |
| `decode.js`             | Modbus-Datentypen, Bytefolge und Stringdekodierung                                     |
| `modbus-plan.js`        | Registerblöcke und Erhaltung des Abfragetakts                                          |
| `poll-scheduler.js`     | Begrenzung der gleichzeitig aktiven Geräteabfragen                                     |
| `event-log.js`          | Begrenzter Verlauf, aktive Fehler und Wiederholungszähler                              |

Ein Datenpunkt wird dekodiert, skaliert und an `Engine.publish` übergeben. Die Datenpunkt-Laufzeit wendet Formel und Rundung an, aktualisiert den Zustand und übergibt das Ergebnis an MQTT, IEC und den Node-RED-Ausgang. Dieselbe Aufbereitung gilt dadurch für alle Ausgänge.

Die erste Geräteabfrage startet ohne Intervall-Startstaffel. Danach wird die ursprüngliche Phase für den regelmäßigen Takt verwendet. Ein einzelnes Gerät hat keine überlappenden Abfragen; verschiedene Geräte können parallel laufen. Beim Speichern schützt ein Generationszähler davor, dass alte asynchrone Antworten den neuen Zustand überschreiben.

## IEC-Prozess

`iec.js` startet je aktiviertem IEC-104-Server einen eigenen `iec-worker.js`-Unterprozess. Vor dem Start wird die Bind-Adresse mit einem kurz geöffneten TCP-Listener geprüft; dadurch werden fehlende lokale IPs und belegte Ports mit Betriebssystemfehlern erkennbar. Ein fehlgeschlagener Start oder Prozessabbruch löst nach fünf Sekunden einen neuen Versuch aus. Die asynchrone native Startphase hat eine eigene Bereitschaftsprüfung und erscheint als Warten. Laufende Server bleiben von Wiederholungen anderer Server unberührt. Letzte Datenpunktwerte werden beim Wiederanlauf erneut übertragen; Stoppen oder Deaktivieren beendet auch ausstehende Wiederholungen.

Die native Umsetzung liegt in `iec-native.js`; Datentypzuordnung und Wertebereiche liegen getrennt. Das Beenden oder Neustarten einer nativen Verbindung blockiert dadurch nicht den Node-RED-Deploy. Bestehende Einstiegspunkte im Projektverzeichnis bleiben erhalten.

## IEC-Schreibaufträge

`public/iec-write.js` definiert Befehlstypen und validiert die Einstellungen gemeinsam für Browser und Server. `src/runtime/iec-commands.js` ordnet Befehle unabhängig von Meldeadressen zu, prüft Auswahl, Grenzen und Schreibformel und führt den Modbus-Auftrag mit Rücklesen aus. `src/modbus-encode.js` kodiert Rohwerte als Register mit der gewählten Bytefolge. Die Leseumrechnung bleibt vom Schreibweg getrennt.

`src/device-queue.js` serialisiert Polling und Schreiben auf derselben Geräteverbindung. Jeder asynchrone Auftrag prüft den Konfigurationsstand. Schreibbefehle werden weder beim Polling noch beim Wiederanlauf erneut erzeugt. Die native Schnittstelle transportiert Befehlsmetadaten und Antworten über `iec-worker.js` und den zugehörigen Serverprozess. Details: [IEC-SCHREIBEN.md](IEC-SCHREIBEN.md).

## Browser-Oberfläche

Die Oberfläche verwendet direkt ladbare JavaScript-Module ohne Bundler. Fachmodule kapseln ihre internen Funktionen in einem eigenen Namensraum. Der bisherige gemeinsame Anwendungskontext ist in `public/app/core.js` zentral definiert; dieses Modul enthält Konfiguration, Zustand und gemeinsame Darstellungshelfer.

| Bereich                          | Dateien                                               |
| -------------------------------- | ----------------------------------------------------- |
| Ansichten                        | `public/app/views/`                                   |
| Geräte- und Datenpunktformulare  | `public/app/forms.js`                                 |
| Navigation und Modulverknüpfung  | `public/app/shell.js`                                 |
| Aktionen, Import und Aktivierung | `public/app/actions.js`                               |
| Start der Anwendung              | `public/app.js`                                       |
| Geräteprofile                    | `public/profile-ui.js`, `public/profiles.js`          |
| Nachrichtenformate               | `public/mqtt-format-ui.js`, `public/mqtt-formats.js`  |
| Diagnose                         | `public/log-ui.js`                                    |
| Styles                           | `public/styles/`, eingebunden über `public/style.css` |

`public/index.html` legt die Ladefolge fest: gemeinsame Definitionen, Fachmodule, Ansichten und Formulare, danach Aktionen und Start. Bestehende Fachmodule können die kleinen Kompatibilitätseinstiege aus `shell.js` verwenden. Der Umbau vermeidet einen gleichzeitigen Wechsel von Modulstruktur, Framework und Konfigurationsschema.

## Gemeinsame Logik

Formeln, MQTT-Nachrichtenformate, Adressberechnung und Geräteprofile sind als Browser-/CommonJS-Module geschrieben. Oberfläche und Server nutzen dieselbe Validierung und Berechnung. Ein Vorschauformat und seine tatsächliche MQTT-Ausgabe sollen deshalb dieselben Datentypen und Zeitstempelregeln verwenden.

## Daten und Abhängigkeiten

Betriebsdaten liegen ausschließlich im Node-RED-`userDir`. Geheimnisse werden nicht als neue Beispieldaten in das Repository übernommen. Laufzeitabhängigkeiten werden für Offline-TGZs gebündelt; Entwicklungsabhängigkeiten bleiben außerhalb des Installationspakets. Native Drittanbieterquellen und deren Lizenzen werden gesondert dokumentiert.

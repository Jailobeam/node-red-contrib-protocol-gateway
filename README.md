# Protokoll-Gateway für Node-RED 5

**Modbus TCP lesen, Messwerte über MQTT und IEC 104 bereitstellen und IEC-104-Befehle auf Modbus zurückschreiben.**

Geräte, Datenpunkte, Formeln, Nachrichtenformate und IEC-Adressen werden über eine deutsche Weboberfläche eingerichtet. Das Gateway läuft als Node-RED-Node im vorhandenen Flow.

[Downloads](https://github.com/Jailobeam/node-red-contrib-protocol-gateway/releases/latest) · [Installation](INSTALLATION.md) · [IEC-Schreibbefehle](docs/IEC-SCHREIBEN.md) · [Changelog](#changelog) · [Lizenz](#lizenz-und-drittanbieter)

```mermaid
flowchart LR
    M[Modbus-TCP-Geräte] -->|Messwerte| G[Protokoll-Gateway in Node-RED]
    G -->|Schreibaufträge| M
    G -->|Nachrichten| Q[MQTT-Broker]
    G -->|Messwerte und Status| L[Leitsystem als IEC-104-Client]
    L -->|Befehle und Sollwerte| G
```

## Funktionen

| Bereich                     | Möglichkeiten                                                                                                                                                         |
| --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Modbus TCP**              | Coils, Discrete Inputs, Holding- und Input-Register lesen; Geräte parallel abfragen und zusammenhängende Register bündeln.                                            |
| **Datenformate**            | Signed/Unsigned 8, 16, 32 und 64 Bit, Bool, Float, Double, exakte 64-Bit-Strings sowie Text-, UTF-16- und Hex-Formate. Gemeinsame Auswahl von Datentyp und Bytefolge. |
| **Wertaufbereitung**        | Faktor, Offset, Formeln und einstellbare Nachkommastellen; Formelhilfe mit Beispielen.                                                                                |
| **MQTT-Ausgabe**            | Broker zentral verwalten, Präfix je Gerät, Topic je Datenpunkt, QoS und Retain. JSON oder einzelne Feldwerte senden.                                                  |
| **MQTT-Nachrichtenprofile** | Felder und Datenquellen grafisch bearbeiten, Vorschau mit Beispiel- oder vorhandenen Messwerten, Profile kopieren und Defaults wiederherstellen.                      |
| **IEC-104-Meldungen**       | Messwerte und Status als IEC-104-Server bereitstellen. Das Leitsystem verbindet sich als Client.                                                                      |
| **IEC 104 → Modbus**        | Einzel- und Doppelbefehle sowie Sollwerte schreiben, mit eigener Schreibformel, Grenzen, Rücklesen und Befehlsbestätigung.                                            |
| **Adressierung**            | ASDU und IOA getrennt konfigurieren; zwischen strukturierter und unstrukturierter Eingabe umschalten. Nur die gewählten Felder werden angezeigt.                      |
| **Geräteverwaltung**        | Suche nach Gerätename, IP, MQTT-Präfix oder Topic; Datenpunkte kopieren und Geräte/Datenpunkte per Drag-and-drop sortieren.                                           |
| **Geräteprofile**           | Wiederverwendbare Vorlagen, JSON-/CSV-Import und -Export mit Vorschau sowie gemeinsame ASDU-/IOA-Übernahme.                                                           |
| **Diagnose**                | Gerätestatus als Datenpunkt, Fehler- und Ereignisprotokoll mit Suche, aktiven Störungen und Wiederholungszähler.                                                      |
| **Betriebsübersicht**       | Verbindungen, IEC-Clients, Datenpunktqualität, Durchsatz, CPU/RAM, Systeminformationen und Laufzeiten anzeigen.                                                       |
| **Sicherung und Updates**   | Vollständige Konfiguration als JSON sichern/importieren; Updates online aus GitHub oder offline per TGZ einspielen.                                                   |

Die Konfiguration unterstützt bis zu **1.000 Geräte und 50.000 Datenpunkte**. Ein TCP-Lasttest mit simulierten Geräten ist in [LASTTEST-50000.md](docs/LASTTEST-50000.md) beschrieben. Die erreichbare Abfragegeschwindigkeit hängt von Geräten, Registerplan, Netzwerk und Hardware ab.

## Voraussetzungen

| Bestandteil        | Voraussetzung                                                                            |
| ------------------ | ---------------------------------------------------------------------------------------- |
| Node-RED           | Version 5 oder neuer                                                                     |
| Node.js            | Ab Version 22.9; Prüfungen mit Node.js 22 und 24                                         |
| Linux x64          | Intel-/AMD-System mit glibc, beispielsweise Debian/Ubuntu, Bare Metal, VM oder Container |
| Raspberry Pi ARM64 | 64-Bit-System, Raspberry Pi OS Bookworm oder neuer; glibc ab 2.36                        |

Die Releases enthalten **separate Pakete für Linux x64 und ARM64** mit demselben Funktionsstand. Die native IEC-Bibliothek und die Laufzeitabhängigkeiten sind enthalten. 32-Bit-Pi-Systeme sind keine Zielplattform der regulären Pakete.

## Installation

1. Das passende ZIP unter [GitHub Releases](https://github.com/Jailobeam/node-red-contrib-protocol-gateway/releases/latest) herunterladen: **Linux-x86_64** oder **RaspberryPi-ARM64**.
2. ZIP entpacken und die enthaltene **TGZ-Datei** in Node-RED über **Menü → Palette verwalten → Installieren → Upload** installieren.
3. Bei der Erstinstallation einen `protocol-gateway`-Node anlegen oder den [Beispielflow](examples/Gateway.json) importieren. Zugangsdaten für die Weboberfläche im Node setzen und **Deploy** ausführen.
4. Die Oberfläche unter `/gateway/` öffnen. Bei einem eigenen `httpNodeRoot` liegt sie unter diesem Präfix.

Bei Updates den vorhandenen Gateway-Node behalten, Node-RED nach der Installation neu starten und die Oberfläche mit **Strg + F5** neu laden. Pro Node-RED-Instanz ist ein aktiver Gateway-Node vorgesehen.

Die ZIP enthält zusätzlich Anleitung, Installationshelfer, Beispielflow, Changelog, Lizenztexte und Prüfsummen. Weitere Installationswege stehen in [INSTALLATION.md](INSTALLATION.md).

## Einrichtung in der Weboberfläche

Unter **Modbus-Geräte** ein Gerät mit Adresse, Port, Unit-ID und Abfrageintervall anlegen. Anschließend die Datenpunkte mit 0-basierter Registeradresse, Funktionscode und Datenformat einrichten. MQTT-Broker und IEC-104-Server werden zentral unter **Settings** angelegt und den Datenpunkten zugeordnet.

**Änderungen aktivieren** übernimmt den Entwurf in den laufenden Betrieb. Die Messwerte stehen unter den jeweiligen Geräten; Fehler unter **Fehler & Ereignisse**. Die **Übersicht** zeigt den Betriebszustand und die Auslastung.

Zum Sortieren **Sortieren starten** neben **Gerät anlegen** wählen und die Ziehgriffe verwenden. Datenpunkte werden innerhalb ihres Geräts verschoben. Die Reihenfolge wird mit den übrigen Einstellungen gespeichert.

### Formeln und Nachkommastellen

Die Leseverarbeitung lautet: **Rohwert → Faktor/Offset → Formel → Rundung → Ausgabe**. `x` bezeichnet in der Leseformel den Wert nach Faktor und Offset. Die Aufbereitung gilt auch für gesendete MQTT- und IEC-Meldungen.

| Beispiel                                     | Leseformel                                   |
| -------------------------------------------- | -------------------------------------------- |
| Wertebereich 4000–20000 auf 0–100 % abbilden | `map(x, 4000, 20000, 0, 100)`                |
| Ergebnis zusätzlich auf 0–100 begrenzen      | `clamp(map(x, 4000, 20000, 0, 100), 0, 100)` |
| 0 und 1 vertauschen                          | `1-x`                                        |

Die Formelhilfe im Datenpunktdialog enthält die unterstützten Funktionen und weitere Beispiele. Die Einheit ist eine Beschriftung; das Ändern der Einheit rechnet den Wert nicht um.

### MQTT-Nachrichten

Gerätepräfix `Test/test/` und Datenpunkt-Topic `L1` ergeben beispielsweise **`Test/test/L1`**. Unter **Settings → MQTT-Nachrichtenprofile** lassen sich Feldnamen, Datenquellen, feste Werte und Zeitformat mit Vorschau bearbeiten. Das gewünschte Profil wird anschließend am Datenpunkt ausgewählt.

<details>
<summary>Beispiel für das Nachrichtenprofil MeasureValue</summary>

```json
{
  "type": "MeasureValue",
  "value": 21.268,
  "timestamp": "2026-12-02T12:52:00.618+01:00",
  "unit": "°C"
}
```

Die Vorgabe verwendet `Europe/Berlin` einschließlich Sommer-/Winterzeit und überspringt ungültige Messwerte. Eigene Profile können ein anderes Verhalten festlegen. Vorhandene Default-Profile sind bearbeitbar; **Default-Profile wiederherstellen** setzt nach Rückfrage die drei Vorgaben zurück.

</details>

### IEC-104-Befehle auf Modbus schreiben

Im Datenpunktdialog **IEC-104-Befehle auf dieses Modbus-Register schreiben** aktivieren. Melde- und Befehlsadresse werden unabhängig eingestellt. ASDU und IOA können jeweils als Zahl oder strukturiert eingegeben werden: **Region/Station** für ASDU, **High/Middle/Low** für IOA.

Schreibbare Coils verwenden **FC 5**, Holding-Register **FC 6 oder FC 16**. Unterstützt werden Einzel- und Doppelbefehle sowie normalisierte, skalierte und Float-Sollwerte, auch mit Zeitstempel. Das Befehlsverfahren ist direkt oder **Auswählen/Ausführen**.

Die **Schreibformel** erhält den IEC-Sollwert als `x` und erzeugt unmittelbar den Modbus-Rohwert. Beispiel: Ein Register mit Lesefaktor `0.1` zeigt aus `500` den Wert `50`. Die Schreibformel `round(x * 10)` schreibt bei einem Sollwert von `60` den Rohwert `600`.

Nach dem Schreiben wird zurückgelesen und mit einstellbarer Verzögerung und Rohwerttoleranz geprüft. Das Leitsystem erhält eine positive oder negative Rückmeldung. Der tatsächliche Rücklesewert wird über den vorhandenen Lesepfad gemeldet. Schreibaufträge werden bei Fehlern nicht automatisch wiederholt.

Bestehende Konfigurationen und kopierte Datenpunkte erhalten keine automatische Schreibfreigabe. Details zu Befehlen, Grenzen, Auswahlverfahren und Rückmeldungen stehen in [IEC-SCHREIBEN.md](docs/IEC-SCHREIBEN.md).

### Profile, Export und Sicherung

Unter **Settings → Geräteprofile** Vorlagen aus Geräten erstellen und mit neuen Geräteadressen laden. **Import / Export** bietet JSON für den Texteditor und CSV für Excel/LibreOffice. Dateien werden vor dem Import geprüft und in einer Vorschau angezeigt. [Dateiformate und Beispiele](docs/MODBUS-PROFILE.md).

Geräteprofile enthalten die Lesedefinitionen und Ausgabeparameter; IEC-Schreibzuordnungen werden je Datenpunkt eingerichtet. Die **vollständige JSON-Konfiguration** unter **Sicherung & Hilfe** enthält auch Schreibeinstellungen und MQTT-Nachrichtenprofile. Ältere Konfigurationsexporte bleiben importierbar. MQTT-Passwörter fehlen im Oberflächenexport und müssen auf einem neuen System ergänzt werden.

### Updates online und offline

Unter **Sicherung & Hilfe → Gateway aktualisieren** ein Release aus GitHub laden oder die **TGZ aus der entpackten Release-ZIP** manuell auswählen. Der manuelle Weg benötigt auf dem Gateway keinen Internetzugang.

Nach der Paketprüfung **Sichern und installieren**, anschließend **Node-RED jetzt neu starten** wählen. Das Gateway sichert den bisherigen Modulstand und die Konfiguration. Die Web-Installation muss einmalig für den vorhandenen Dienst eingerichtet werden. [Einrichtung, Sicherungen und Wiederherstellung](INSTALLATION.md#web-updates-einrichten).

## Dokumentation und Prüfungen

| Thema                                             | Dokument                                    |
| ------------------------------------------------- | ------------------------------------------- |
| Installation, Updates und Konfigurationsübernahme | [INSTALLATION.md](INSTALLATION.md)          |
| IEC-Schreibbefehle, Formeln und Rücklesen         | [IEC-SCHREIBEN.md](docs/IEC-SCHREIBEN.md)   |
| Geräteprofile als JSON/CSV                        | [MODBUS-PROFILE.md](docs/MODBUS-PROFILE.md) |
| Tests, unterstützte Plattformen und Grenzen       | [PRUEFUNGEN.md](docs/PRUEFUNGEN.md)         |
| Lasttest mit 50.000 Datenpunkten                  | [LASTTEST-50000.md](docs/LASTTEST-50000.md) |
| Aufbau und Modulgrenzen                           | [ARCHITEKTUR.md](docs/ARCHITEKTUR.md)       |
| Native IEC-Erweiterung und Buildnachweis          | [NATIVE-BEFEHLE.md](docs/NATIVE-BEFEHLE.md) |
| Beiträge und Entwicklung                          | [CONTRIBUTING.md](CONTRIBUTING.md)          |

Die Release-Prüfung umfasst Linux x64 und ARM64 mit Node.js 22 und 24: Tests, Formatprüfung, Paketbau und Offline-Installation. Die ARM64-Prüfung ist keine Leistungsprüfung auf physischer Raspberry-Pi-Hardware.

Das Ereignisprotokoll hält höchstens **2.000 historische Einträge** und fasst wiederholte aktive Störungen zusammen. Die Oberfläche ändert keine Betriebssystem-IP-Adressen, Firewall oder Routingregeln. Konfiguration und Betriebsdaten liegen im Node-RED-`userDir`.

## Entwicklung

```sh
npm ci
npm test
npm run format:check
npm run pack
```

`npm run pack` erstellt eine TGZ unter `release/`. `npm run dist` erzeugt unter Linux die plattformspezifischen ZIP-/TGZ-Pakete. Native Laufzeittests gehören auf die jeweilige Zielarchitektur. Das Paket wird über GitHub Releases verteilt und nicht mit `npm publish` veröffentlicht.

Die Laufzeit ist nach Modbus, MQTT, IEC und Datenpunktverarbeitung getrennt. Oberfläche und Styles sind in Fachmodule aufgeteilt; ein Frontend-Bundler ist nicht erforderlich. Einstieg: [Architektur](docs/ARCHITEKTUR.md) und [Beitragsleitfaden](CONTRIBUTING.md).

## Changelog

Der vollständige Verlauf bleibt in [CHANGELOG.md](CHANGELOG.md) und in der Weboberfläche über **Changelog** erreichbar. Auf dieser Seite sind die Einträge platzsparend eingeklappt.

<!-- CHANGELOG:START -->

<details>
<summary>Änderungsverlauf aufklappen</summary>

<details>
<summary>0.10.5 – IEC-104-Schreibbefehle und übersichtlichere Adressierung</summary>

- IEC-104-Befehle können auf Modbus-Coils und Holding-Register geschrieben werden. Unterstützt werden Einzel- und Doppelbefehle sowie normalisierte, skalierte und Float-Sollwerte, jeweils auch mit Zeitstempel.
- Schreibfunktion je Datenpunkt mit eigener Befehlsadresse, Sollwertgrenzen und Schreibformel konfigurieren.
- Direktbefehle und Auswahl/Ausführen unterstützen. Eine Auswahl ist 30 Sekunden gültig und an den jeweiligen Client und Originator gebunden.
- Modbus-Schreibfunktionen FC 5, FC 6 und FC 16 einschließlich Datentyp und Bytefolge unterstützen. Bei 8-Bit-Werten bleibt das andere Registerbyte erhalten.
- Geschriebene Werte anschließend zurücklesen und mit einstellbarer Verzögerung und Toleranz prüfen. Tatsächlich gelesene Werte über die bestehende Leseumrechnung zurückmelden.
- Annahme und Ausführung gegenüber dem Leitsystem bestätigen; ungültige Befehle, Schreibfehler und Rückleseabweichungen negativ zurückmelden.
- Lese- und Schreibzugriffe pro Modbus-Gerät geordnet abarbeiten. Schreibaufträge werden bei Fehlern oder Zeitüberschreitungen nicht automatisch wiederholt.
- Letzten Schreibstatus in der Geräteansicht sowie Befehlsannahme, Erfolg und Fehler im Ereignisprotokoll anzeigen.
- ASDU und IOA wahlweise strukturiert oder unstrukturiert eingeben. Nur die gewählte Darstellung anzeigen; die Adresse bleibt beim Umschalten erhalten. Die Auswahl gilt für Melde- und Befehlsadressen sowie die Profilbearbeitung und Profilübernahme. Bei gemeinsamer Übernahme gelten nur sichtbare, ausgefüllte Felder; einzelne strukturierte Teile bleiben separat ersetzbar.
- Bestehende Konfigurationen bleiben kompatibel und erhalten keine automatische Schreibfreigabe. Vollständige JSON-Konfigurationen enthalten die neuen Schreibeinstellungen; kopierte Datenpunkte übernehmen keine aktive Schreibfreigabe.
- Native Befehls-Schnittstelle für Linux x64 und ARM64 erweitern. TCP-Tests für Befehle, Formeln, Rücklesen, Ablehnung, Zeitüberschreitung und bestehende Leserichtungen ergänzen.

</details>

<details>
<summary>0.10.0 – Betriebsübersicht, Profiltransfer und 50.000 Datenpunkte</summary>

- IEC-104-Listener nach Startfehlern oder Prozessabbrüchen automatisch im Abstand von fünf Sekunden neu starten. Fehlende Bind-IP und belegten TCP-Port mit Ursache und Wiederholungshinweis anzeigen; die asynchrone Startphase als Warten darstellen.
- IEC-104-Server in getrennten Protokollprozessen überwachen, damit der Wiederanlauf eines Servers andere Listener nicht unterbricht. Letzte Datenpunktwerte beim Wiederanlauf übernehmen; ausstehende Wiederholungen beim Stoppen oder Deaktivieren beenden.
- Wiederanlauf mit zunächst belegtem Port, Prozessabbruch, Werteübernahme per Generalabfrage, unabhängigem zweitem Listener und fehlender Bind-IP durch TCP-Tests absichern.
- Manuelles Update: Dateiauswahl vor dem regelmäßigen Neuaufbau der Oberfläche schützen, damit die TGZ-Datei zuverlässig übertragen und zur Installation angezeigt wird. Abbrechen und erneutes Auswählen derselben Datei unterstützen.
- Textmarkierungen beim regelmäßigen Abruf des Betriebszustands erhalten, damit angezeigte Inhalte ausgewählt und kopiert werden können. Nach dem Aufheben der Markierung wird die Anzeige wieder aktualisiert.
- Lizenzseite in der Oberfläche mit Urhebern, Originalprojekten, enthaltenen Lizenztexten und Quellen ergänzt. IEC-Lizenz und Herkunftshinweise zusätzlich in die ZIP aufnehmen; fehlenden separaten MIT-Lizenztext des Wrappers als offenen Punkt kennzeichnen.
- Übersicht als Betriebsdashboard: offene Verbindungen und IEC-Clients, Durchsatz pro Sekunde, Scheduler, CPU/RAM für System und Node-RED sowie Systeminformationen und Laufzeiten. Begrenzte RAM-Zähler ohne dauerhafte Protokollierung; Linux-cgroup-v2-Limits berücksichtigen.
- Einführungskarten und Ereignisverlauf aus der Übersicht entfernt. Changelog auf eigener Seite über Link unten beim Node-RED-Flow, sämtliche Versionen vollständig aufgeklappt.
- Drei MQTT-Default-Profile als bearbeitbare Profile mit Vorschau und Wiederherstellen-Button; bestehende Formatzuordnungen und bisherige Nutzdaten bleiben kompatibel. Ausgabe wahlweise als JSON oder einzelner Feldwert; bearbeitete Defaults bei Geräteprofil-Exporten portabel mitführen.
- Geräteprofil-Import und Gesamtexport in einem Import-/Export-Popup bündeln; pro Geräteprofil ein Exportieren-Button mit Formatwahl JSON/CSV.
- Linke Navigation mit aufklappbarem Settings-Menü für MQTT-Server, IEC-104-Server, MQTT-Nachrichtenprofile und Geräteprofile. Aktiven Unterpunkt markieren und aufgeklappten Zustand bei der Liveaktualisierung beibehalten.
- Geräte und Datenpunkte je Gerät per Drag-and-drop sortieren: Sortieren starten/beenden platzsparend neben Gerät anlegen, breite Ziehgriffe direkt am Namen und sichtbare Ablagemarkierung. Tastaturbedienung über denselben Griff. Die Reihenfolge bleibt nach Aktivierung, Neustart und Konfigurationsexport erhalten; Gerätezuordnungen und Datenpunktwerte bleiben unverändert.
- Einzelne Modbus-Profile oder alle Profile als gut lesbare, eingerückte JSON-Dateien exportieren und nach manueller Bearbeitung wieder importieren.
- Import mit serverseitiger Prüfung und Vorschau; bestehende Profile, Geräte und laufende Abfragen bleiben erhalten. Neue IDs und eindeutige Profilnamen verhindern Überschreiben vorhandener Vorlagen.
- Verwendete eigene MQTT-Nachrichtenformate werden mitgenommen und beim Import neu zugeordnet. Zugangsdaten, IP-Adressen und aktive Verbindungsreferenzen gehören nicht zur Profildatei.
- Beispiel-JSON und deutsche Anleitung zum Bearbeiten im Texteditor ergänzt. Bisherige einzelne Profilobjekte, Profil-Arrays und Profile aus Konfigurationsexporten werden ebenfalls angenommen.
- Modbus-Profile zusätzlich als CSV für Excel/LibreOffice importieren und exportieren: eine Zeile pro Datenpunkt, strukturierte ASDU-/IOA-Spalten, Dezimalkomma, Formeln und eigene MQTT-Formate. Validierte Vorschau und CSV-Beispiel ergänzt.
- Bis zu 1000 Geräte und 50000 Datenpunkte unterstützen. Konfigurations-HTTP-Anfragen bis 64 MiB und JSON-/CSV-Profildateien bis 64 MiB bzw. 50000 Punkte.
- Kompakte Statusabfrage mit Qualitätszusammenfassung und gezielt angeforderten Geräte-/Datenpunktwerten. Oberfläche überträgt nicht mehr alle Livewerte im Zwei-Sekunden-Takt; bisherige vollständige Status-API bleibt kompatibel.
- Gleiche Formeln und Rundungseinstellungen beim Aktivieren gemeinsam kompilieren und zwischenspeichern.
- Opt-in-TCP-Lasttest in einer Testumgebung mit automatischer Konfigurationssicherung und Wiederherstellung vorbereitet.
- TCP-Lasttest bestanden: 1000 Geräte, 50000 Punkte, 60-s-Takt, Formel/Rundung und unabhängige MQTT-/IEC-TCP-Empfangsprüfung. Mindestens drei Modbus-/MQTT-Zyklen und zwei IEC-Zyklen je Punkt; Ergebnisse und Grenzen in LASTTEST-50000.md dokumentiert. Testbereinigung per SHA-256 verifiziert.
- Öffentliche Dokumentation und Beispiele auf technische Testbedingungen, Messwerte und reservierte Beispieladressen beschränken; automatisierte Inhaltsprüfung ergänzt.
- Statusfarben vereinheitlichen: verbunden grün, deaktiviert orange, Fehler rot und wartende Zustände gelb. Statusfarben in Modbus-Gerätezeilen korrekt anwenden und deaktivierte MQTT-/IEC-Verbindungen unabhängig vom letzten Laufzeitstatus kennzeichnen.
- Button „MeasureValue als Vorlage“ aus MQTT-Nachrichtenprofilen entfernen; vorhandene Profile können kopiert und Default-Profile wiederhergestellt werden.

</details>

<details>
<summary>0.9.2 – Strukturierte ASDU-Adressen und gemeinsame Profilübernahme</summary>

- ASDU/CASDU als Zahl sowie Region (High-Byte) und Station (Low-Byte) bearbeiten; beide Darstellungen sofort gegenseitig umrechnen: ASDU = Region × 256 + Station.
- Strukturierte ASDU-Eingabe im Datenpunktdialog, beim Bearbeiten von Profil-Datenpunkten und beim Laden neuer Geräte aus Profilen ergänzt.
- Profilvorschau und Profilübersicht zeigen neben der numerischen ASDU auch Region/Station; die bestehende IOA-Darstellung mit High/Middle/Low bleibt erhalten.
- Gemeinsamer Button „ASDU / IOA übernehmen“ wendet alle ausgefüllten Adressteile an: nur ASDU, nur IOA oder beide zusammen. Leere Teile behalten ihre Werte je Datenpunkt.
- Unterschiedliche ASDU-Adressen innerhalb eines Profils beim Laden erhalten, solange sie nicht ausdrücklich ersetzt werden. Einzelne Regions- oder Stations-Bytes können gemeinsam geändert werden, ohne den anderen Teil zu überschreiben.
- Bisheriges Konfigurationsformat beibehalten: Gespeichert wird weiterhin nur die numerische ASDU/CA. Alte Konfigurationen und Exporte bleiben importierbar.
- Umrechnung, Eingabeprüfung und kombinierte Übernahme mit Oberflächentests sowie tatsächlichen IEC-104-Telegrammen geprüft.
- Release-Beschreibungen automatisch aus dem Changelog der jeweiligen Version erzeugen; auf GitHub bleiben die aktuelle Version und zwei Vorgänger mit ihren Installationspaketen erhalten.

</details>

<details>
<summary>0.9.1 – Status nach der Update-Prüfung</summary>

- Nach erfolgreicher Online-Prüfung einen eindeutigen Abschlussstatus anzeigen; widersprüchliche Meldung „Noch kein Update geprüft“ entfernt.
- Oberflächentest für die abgeschlossene Update-Prüfung ergänzt.

</details>

<details>
<summary>0.9.0 – Updates über die Weboberfläche</summary>

- Update-Bereich unter „Sicherung & Hilfe“ ergänzt: GitHub Releases prüfen oder eine TGZ ohne Internet hochladen.
- Paketname, Version, Architektur, Archivpfade und SHA-256 vor der Installation prüfen; Online-Downloads zusätzlich mit der GitHub-Prüfsumme vergleichen.
- Konfiguration und bisherigen Modulstand sichern; bei Installationsfehlern den Modulstand automatisch wiederherstellen.
- Offline-Installation mit gebündelten Abhängigkeiten und anschließendem Neustart des vorhandenen Node-RED-Dienstes.
- Einmalige Aktivierung für Linux-Dienste vorgesehen; der Gateway-Prozess benötigt keine Root-Rechte.

</details>

<details>
<summary>0.8.1 – Changelog in der Übersicht und aktuelle Plattformpakete</summary>

- Vollständigen Änderungsverlauf direkt in der Übersicht ergänzt; die installierte Version ist aufgeklappt.
- Aufgeklappte Versionen und die Leseposition bleiben bei Live-Aktualisierungen erhalten.
- Getrennte ZIP-Installationspakete für Linux x86-64 und Raspberry Pi ARM64 mit demselben Funktionsstand eingeführt.
- Aktuelle ARM64-Bibliothek mit lokaler IEC-Bind-IP-Unterstützung übernommen und ARM64-Prüfungen in GitHub ergänzt.
- ZIP-Pakete enthalten die TGZ für die Palette, deutsche Anleitung, Installationshelfer, Beispielflow, Changelog, Lizenz und Prüfsummen.

</details>

<details>
<summary>0.8.0 – GitHub-Struktur und Modularisierung</summary>

- Modbus-Abfrage, MQTT-Verarbeitung, IEC-Anbindung und Datenpunkt-Veröffentlichung in eigenständige Laufzeitmodule getrennt.
- Zentrale Oberfläche in gemeinsamen Kontext, Ansichten, Formulare, Aktionen und einen kleinen Startpunkt aufgeteilt.
- Stylesheets nach Bereichen getrennt und nicht mehr in einer wachsenden Sammeldatei gepflegt.
- Deutsche README, Installationsanleitung, Architekturübersicht und Beitragsleitfaden mit Umlauten ergänzt.
- Historisches Changelog, GPL-3.0-Lizenz, Drittanbieterhinweise und nachvollziehbare native Quellen vorbereitet.
- Reproduzierbare Abhängigkeiten, Codeformatierung und GitHub-Prüfungen ergänzt.
- Bestehende Node-RED-Schnittstellen, Konfigurationsexporte und Protokollfunktionen beibehalten.

</details>

<details>
<summary>0.7.1 – Parallele Erstabfrage</summary>

- Erste Abfrage aller aktiven Geräte sofort eingeplant, mit weiterhin maximal 32 gleichzeitig laufenden Geräteabfragen.
- Bisherige Startstaffel über das gesamte Abfrageintervall entfernt. Bei drei Geräten mit 60 Sekunden Intervall entfällt die Wartefolge 0/20/40 Sekunden.
- Zeitliche Lastverteilung für spätere Abfragen erhalten; laufende Anfragen desselben Geräts bleiben geordnet.
- Status „frage ab“ ergänzt. Integrationstest mit drei Geräten und je 50 Datenpunkten hinzugefügt.

</details>

<details>
<summary>0.7.0-rpi.1 – Raspberry-Pi-Sonderbuild</summary>

- Einmaliges ARM64-Paket auf Basis von 0.7.0 für Raspberry Pi OS Bookworm 64 Bit oder neuer erstellt.
- Native IEC-Bibliothek für aarch64 mit Bind-IP-Korrektur neu gebaut.
- 44 Tests sowie Offline-Installation und Node-RED-Start unter ARM64-Emulation geprüft. Keine Leistungsprüfung auf echter Pi-Hardware.

</details>

<details>
<summary>0.7.0 – Grafische MQTT-Nachrichtenformate</summary>

- Eigene JSON-Nachrichtenformate mit Feldnamen, Datenquellen und typisierten festen Werten ergänzt.
- Sofortige Vorschau mit Beispieldaten oder einem vorhandenen Datenpunkt hinzugefügt.
- Formatauswahl und Nachrichtenvorschau je Datenpunkt ergänzt.
- Vorlage `MeasureValue` mit `type`, `value`, `timestamp` und `unit` hinzugefügt.
- Zeitzonen und Sommer-/Winterzeit sowie Verhalten bei ungültigen Werten konfigurierbar gemacht.
- Verschachtelte Feldpfade, Kopieren eigener Formate und Export der Definitionen ergänzt; bisherige Ausgaben erhalten.

</details>

<details>
<summary>0.6.1 – Gerät einschließlich Datenpunkten entfernen</summary>

- Entfernen eines Geräts mit zugeordneten Datenpunkten ermöglicht.
- Bestätigung mit Gerätename und Anzahl betroffener Datenpunkte ergänzt.
- Beim Bestätigen genau das Gerät und seine Datenpunkte aus dem Entwurf entfernt; andere Geräte und Profile bleiben erhalten.

</details>

<details>
<summary>0.6.0 – Profiladressen, sichere Bedienung und Formelhilfe</summary>

- ASDU gemeinsam für neue Profilgeräte und endgültige IOA je Datenpunkt bearbeitbar gemacht.
- Strukturierte High/Middle/Low-Eingabe und Zahlendarstellung gegenseitig synchronisiert.
- High, Middle oder Low optional gemeinsam ersetzen; leere Teile bleiben je Datenpunkt unverändert.
- Allgemeine IOA-Verschiebung aus der Profilladeoberfläche entfernt.
- Klickflächen und Abstände für Bearbeiten, Kopieren und Löschen vergrößert; Löschabfragen ergänzt.
- Formelhilfe mit allen unterstützten Funktionen und direkt übernehmbaren Beispielen hinzugefügt.

</details>

<details>
<summary>0.5.4 – Kompakte Profile</summary>

- Profile als aufklappbare Zeilen gestaltet; Tabellen erst beim Aufklappen aufgebaut.
- Schriftgrößen, Zeilenhöhen und Abstände an die Modbus-Geräteansicht angepasst.
- Profilformulare und Vorschau kompakter angeordnet.

</details>

<details>
<summary>0.5.3 – IEC-Typ in der Tabellenüberschrift</summary>

- Überschrift „IEC: ASDU / IOA · Typ“ ergänzt, damit beispielsweise `T36` als Typkennung erkennbar ist.

</details>

<details>
<summary>0.5.2 – Status benennen</summary>

- Schaltfläche „Statuspunkt“ in „Status“ umbenannt.

</details>

<details>
<summary>0.5.1 – Lesbarkeit</summary>

- Schrift in Modbus-Geräten und Fehlerprotokoll vergrößert, kompakte Darstellung beibehalten.

</details>

<details>
<summary>0.5.0 – Diagnose, Adressen und erweiterte Datentypen</summary>

- Bisherigen Livewerte-Reiter durch „Fehler & Ereignisse“ ersetzt; Messwerte bleiben unter den Geräten sichtbar.
- Begrenzten persistenten Verlauf, aktive Fehler, Suche, Filter und zusammengefasste Wiederholungen ergänzt.
- ASDU/CA und IOA getrennt dargestellt; IOA als Zahl sowie High/Middle/Low bearbeitbar gemacht.
- Kopieren und Einfügen neuer Datenpunkte mit eigener ID und vorgeschlagenen freien Adressen/Topics ergänzt.
- Gemeinsame Datentyp-/Bytefolgenauswahl hinzugefügt.
- Signed/Unsigned 8 und 64 Bit, exakte 64-Bit-Strings, Sign-extended 8 Bit sowie Text-, UTF-16- und Hex-Formate mit Registerlänge ergänzt.
- Bestehende Export- und Profileinstellungen kompatibel gehalten.

</details>

<details>
<summary>0.4.1 – Gerätesuche und kompaktere Datenpunkte</summary>

- Suche nach Gerätename, IP, MQTT-Präfix und vollständigem Topic ergänzt.
- Mehrere Suchbegriffe und Teilstrings ohne Beachtung der Groß-/Kleinschreibung unterstützt.
- Aufgeklappte Datenpunkttabellen verdichtet und Suchfokus bei Aktualisierungen erhalten.

</details>

<details>
<summary>0.4.0 – Gerätepräfixe und Umrechnung</summary>

- Kompakte, aufklappbare Modbus-Geräteansicht eingeführt.
- MQTT-Präfix je Gerät und Topic-Vorschau ergänzt.
- Gerätestatus als normal nutzbaren Datenpunkt mit Ausgabe über MQTT und IEC 104 ergänzt.
- Sichere Formelauswertung, Prozentabbildung, Begrenzung und einstellbare Nachkommastellen hinzugefügt.
- Formel und Rundung auf gesendete Werte angewendet; Geräteprofile und alte Importe angepasst.

</details>

<details>
<summary>0.3.0 – 10.000 Datenpunkte</summary>

- Konfigurationsgrenze auf 10.000 Datenpunkte erweitert.
- Zusammenhängende Register gebündelt, Geräteabfragen begrenzt parallelisiert und regelmäßige Abfragen zeitlich verteilt.
- Rückfall auf Einzelabfragen bei abgelehnten Registerblöcken ergänzt.
- Lasttests für 500 simulierte Geräte und 10.000 Werte sowie begrenzte Tabellendarstellung ergänzt.

</details>

<details>
<summary>0.2.1 – Erste belegte Paketversion</summary>

- Node-RED-5-Paket für Modbus TCP, MQTT und einen IEC-104-Server bereitgestellt.
- Deutsche Gateway-Oberfläche, Geräte- und Datenpunktverwaltung, Profile sowie JSON-Import/-Export enthalten.
- Native Linux-x64-Bibliothek mit expliziter lokaler IEC-Bind-IP und korrektem Listenerstatus gebündelt.
- Installation als TGZ mit Laufzeitabhängigkeiten und Node-RED-Beispielflow vorbereitet.

</details>

</details>

<!-- CHANGELOG:END -->

## Lizenz und Drittanbieter

Der eigene Projektcode steht unter **GPL-3.0-only**. Nutzung und Änderungen sind auch kommerziell möglich; bei Weitergabe gelten die GPL-Bedingungen. Der vollständige Text steht in [LICENSE](LICENSE). Abhängigkeiten behalten ihre jeweiligen Lizenzen.

| Komponente              | Urheber und Lizenzhinweise                                           | Quellen                                                                                                                                                              |
| ----------------------- | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| lib60870-C              | Michael Zillgith / MZ Automation GmbH; GPLv3 gemäß Originalhinweisen | [Originalprojekt](https://github.com/mz-automation/lib60870), [GPL-Text](vendor/iec60870/GPL-3.0.txt), [enthaltene Quellen](vendor/iec60870/source/)                 |
| ih-lib60870-node 1.0.79 | Wrapper von Amigo909090; Upstream-Metadaten nennen MIT               | [Ausgangsstand](https://github.com/Amigo909090/ih-lib60870-node/tree/252ac7e7e6e194610378a04a0c54bf04e0eb3fb7), [Herkunft und Änderungen](vendor/iec60870/NOTICE.md) |
| node-addon-api          | Node.js API collaborators; MIT                                       | [MIT-Lizenztext](vendor/iec60870/NODE-ADDON-API-LICENSE.md)                                                                                                          |

Die nativen Anpassungen ergänzen Bind-IP, Listenerstatus und die IEC-Befehls-Schnittstelle. Quellen, Patch- und Buildskripte sind enthalten. Die ZIP enthält zusätzlich `IEC60870-GPL-3.0.txt` und `IEC60870-NOTICE.md`.

**Offener Punkt beim Wrapper:** Im verwendeten Upstream-Paket fehlt ein separater MIT-Lizenztext für `ih-lib60870-node`. Die Bestätigung durch den Urheber ist offen. Der MIT-Text von node-addon-api gehört zu einer separaten Abhängigkeit.

Weitere Angaben stehen in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). In der Weboberfläche sind Herkunftshinweise und enthaltene Lizenztexte unter **Lizenzen** auch ohne Internet erreichbar.

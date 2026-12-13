# Changelog

Änderungsverlauf des Protokoll-Gateways ab Version **0.2.1**.

## 0.10.5 – IEC-104-Schreibbefehle und übersichtlichere Adressierung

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

## 0.10.0 – Betriebsübersicht, Profiltransfer und 50.000 Datenpunkte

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

## 0.9.2 – Strukturierte ASDU-Adressen und gemeinsame Profilübernahme

- ASDU/CASDU als Zahl sowie Region (High-Byte) und Station (Low-Byte) bearbeiten; beide Darstellungen sofort gegenseitig umrechnen: ASDU = Region × 256 + Station.
- Strukturierte ASDU-Eingabe im Datenpunktdialog, beim Bearbeiten von Profil-Datenpunkten und beim Laden neuer Geräte aus Profilen ergänzt.
- Profilvorschau und Profilübersicht zeigen neben der numerischen ASDU auch Region/Station; die bestehende IOA-Darstellung mit High/Middle/Low bleibt erhalten.
- Gemeinsamer Button „ASDU / IOA übernehmen“ wendet alle ausgefüllten Adressteile an: nur ASDU, nur IOA oder beide zusammen. Leere Teile behalten ihre Werte je Datenpunkt.
- Unterschiedliche ASDU-Adressen innerhalb eines Profils beim Laden erhalten, solange sie nicht ausdrücklich ersetzt werden. Einzelne Regions- oder Stations-Bytes können gemeinsam geändert werden, ohne den anderen Teil zu überschreiben.
- Bisheriges Konfigurationsformat beibehalten: Gespeichert wird weiterhin nur die numerische ASDU/CA. Alte Konfigurationen und Exporte bleiben importierbar.
- Umrechnung, Eingabeprüfung und kombinierte Übernahme mit Oberflächentests sowie tatsächlichen IEC-104-Telegrammen geprüft.
- Release-Beschreibungen automatisch aus dem Changelog der jeweiligen Version erzeugen; auf GitHub bleiben die aktuelle Version und zwei Vorgänger mit ihren Installationspaketen erhalten.

## 0.9.1 – Status nach der Update-Prüfung

- Nach erfolgreicher Online-Prüfung einen eindeutigen Abschlussstatus anzeigen; widersprüchliche Meldung „Noch kein Update geprüft“ entfernt.
- Oberflächentest für die abgeschlossene Update-Prüfung ergänzt.

## 0.9.0 – Updates über die Weboberfläche

- Update-Bereich unter „Sicherung & Hilfe“ ergänzt: GitHub Releases prüfen oder eine TGZ ohne Internet hochladen.
- Paketname, Version, Architektur, Archivpfade und SHA-256 vor der Installation prüfen; Online-Downloads zusätzlich mit der GitHub-Prüfsumme vergleichen.
- Konfiguration und bisherigen Modulstand sichern; bei Installationsfehlern den Modulstand automatisch wiederherstellen.
- Offline-Installation mit gebündelten Abhängigkeiten und anschließendem Neustart des vorhandenen Node-RED-Dienstes.
- Einmalige Aktivierung für Linux-Dienste vorgesehen; der Gateway-Prozess benötigt keine Root-Rechte.

## 0.8.1 – Changelog in der Übersicht und aktuelle Plattformpakete

- Vollständigen Änderungsverlauf direkt in der Übersicht ergänzt; die installierte Version ist aufgeklappt.
- Aufgeklappte Versionen und die Leseposition bleiben bei Live-Aktualisierungen erhalten.
- Getrennte ZIP-Installationspakete für Linux x86-64 und Raspberry Pi ARM64 mit demselben Funktionsstand eingeführt.
- Aktuelle ARM64-Bibliothek mit lokaler IEC-Bind-IP-Unterstützung übernommen und ARM64-Prüfungen in GitHub ergänzt.
- ZIP-Pakete enthalten die TGZ für die Palette, deutsche Anleitung, Installationshelfer, Beispielflow, Changelog, Lizenz und Prüfsummen.

## 0.8.0 – GitHub-Struktur und Modularisierung

- Modbus-Abfrage, MQTT-Verarbeitung, IEC-Anbindung und Datenpunkt-Veröffentlichung in eigenständige Laufzeitmodule getrennt.
- Zentrale Oberfläche in gemeinsamen Kontext, Ansichten, Formulare, Aktionen und einen kleinen Startpunkt aufgeteilt.
- Stylesheets nach Bereichen getrennt und nicht mehr in einer wachsenden Sammeldatei gepflegt.
- Deutsche README, Installationsanleitung, Architekturübersicht und Beitragsleitfaden mit Umlauten ergänzt.
- Historisches Changelog, GPL-3.0-Lizenz, Drittanbieterhinweise und nachvollziehbare native Quellen vorbereitet.
- Reproduzierbare Abhängigkeiten, Codeformatierung und GitHub-Prüfungen ergänzt.
- Bestehende Node-RED-Schnittstellen, Konfigurationsexporte und Protokollfunktionen beibehalten.

## 0.7.1 – Parallele Erstabfrage

- Erste Abfrage aller aktiven Geräte sofort eingeplant, mit weiterhin maximal 32 gleichzeitig laufenden Geräteabfragen.
- Bisherige Startstaffel über das gesamte Abfrageintervall entfernt. Bei drei Geräten mit 60 Sekunden Intervall entfällt die Wartefolge 0/20/40 Sekunden.
- Zeitliche Lastverteilung für spätere Abfragen erhalten; laufende Anfragen desselben Geräts bleiben geordnet.
- Status „frage ab“ ergänzt. Integrationstest mit drei Geräten und je 50 Datenpunkten hinzugefügt.

## 0.7.0-rpi.1 – Raspberry-Pi-Sonderbuild

- Einmaliges ARM64-Paket auf Basis von 0.7.0 für Raspberry Pi OS Bookworm 64 Bit oder neuer erstellt.
- Native IEC-Bibliothek für aarch64 mit Bind-IP-Korrektur neu gebaut.
- 44 Tests sowie Offline-Installation und Node-RED-Start unter ARM64-Emulation geprüft. Keine Leistungsprüfung auf echter Pi-Hardware.

## 0.7.0 – Grafische MQTT-Nachrichtenformate

- Eigene JSON-Nachrichtenformate mit Feldnamen, Datenquellen und typisierten festen Werten ergänzt.
- Sofortige Vorschau mit Beispieldaten oder einem vorhandenen Datenpunkt hinzugefügt.
- Formatauswahl und Nachrichtenvorschau je Datenpunkt ergänzt.
- Vorlage `MeasureValue` mit `type`, `value`, `timestamp` und `unit` hinzugefügt.
- Zeitzonen und Sommer-/Winterzeit sowie Verhalten bei ungültigen Werten konfigurierbar gemacht.
- Verschachtelte Feldpfade, Kopieren eigener Formate und Export der Definitionen ergänzt; bisherige Ausgaben erhalten.

## 0.6.1 – Gerät einschließlich Datenpunkten entfernen

- Entfernen eines Geräts mit zugeordneten Datenpunkten ermöglicht.
- Bestätigung mit Gerätename und Anzahl betroffener Datenpunkte ergänzt.
- Beim Bestätigen genau das Gerät und seine Datenpunkte aus dem Entwurf entfernt; andere Geräte und Profile bleiben erhalten.

## 0.6.0 – Profiladressen, sichere Bedienung und Formelhilfe

- ASDU gemeinsam für neue Profilgeräte und endgültige IOA je Datenpunkt bearbeitbar gemacht.
- Strukturierte High/Middle/Low-Eingabe und Zahlendarstellung gegenseitig synchronisiert.
- High, Middle oder Low optional gemeinsam ersetzen; leere Teile bleiben je Datenpunkt unverändert.
- Allgemeine IOA-Verschiebung aus der Profilladeoberfläche entfernt.
- Klickflächen und Abstände für Bearbeiten, Kopieren und Löschen vergrößert; Löschabfragen ergänzt.
- Formelhilfe mit allen unterstützten Funktionen und direkt übernehmbaren Beispielen hinzugefügt.

## 0.5.4 – Kompakte Profile

- Profile als aufklappbare Zeilen gestaltet; Tabellen erst beim Aufklappen aufgebaut.
- Schriftgrößen, Zeilenhöhen und Abstände an die Modbus-Geräteansicht angepasst.
- Profilformulare und Vorschau kompakter angeordnet.

## 0.5.3 – IEC-Typ in der Tabellenüberschrift

- Überschrift „IEC: ASDU / IOA · Typ“ ergänzt, damit beispielsweise `T36` als Typkennung erkennbar ist.

## 0.5.2 – Status benennen

- Schaltfläche „Statuspunkt“ in „Status“ umbenannt.

## 0.5.1 – Lesbarkeit

- Schrift in Modbus-Geräten und Fehlerprotokoll vergrößert, kompakte Darstellung beibehalten.

## 0.5.0 – Diagnose, Adressen und erweiterte Datentypen

- Bisherigen Livewerte-Reiter durch „Fehler & Ereignisse“ ersetzt; Messwerte bleiben unter den Geräten sichtbar.
- Begrenzten persistenten Verlauf, aktive Fehler, Suche, Filter und zusammengefasste Wiederholungen ergänzt.
- ASDU/CA und IOA getrennt dargestellt; IOA als Zahl sowie High/Middle/Low bearbeitbar gemacht.
- Kopieren und Einfügen neuer Datenpunkte mit eigener ID und vorgeschlagenen freien Adressen/Topics ergänzt.
- Gemeinsame Datentyp-/Bytefolgenauswahl hinzugefügt.
- Signed/Unsigned 8 und 64 Bit, exakte 64-Bit-Strings, Sign-extended 8 Bit sowie Text-, UTF-16- und Hex-Formate mit Registerlänge ergänzt.
- Bestehende Export- und Profileinstellungen kompatibel gehalten.

## 0.4.1 – Gerätesuche und kompaktere Datenpunkte

- Suche nach Gerätename, IP, MQTT-Präfix und vollständigem Topic ergänzt.
- Mehrere Suchbegriffe und Teilstrings ohne Beachtung der Groß-/Kleinschreibung unterstützt.
- Aufgeklappte Datenpunkttabellen verdichtet und Suchfokus bei Aktualisierungen erhalten.

## 0.4.0 – Gerätepräfixe und Umrechnung

- Kompakte, aufklappbare Modbus-Geräteansicht eingeführt.
- MQTT-Präfix je Gerät und Topic-Vorschau ergänzt.
- Gerätestatus als normal nutzbaren Datenpunkt mit Ausgabe über MQTT und IEC 104 ergänzt.
- Sichere Formelauswertung, Prozentabbildung, Begrenzung und einstellbare Nachkommastellen hinzugefügt.
- Formel und Rundung auf gesendete Werte angewendet; Geräteprofile und alte Importe angepasst.

## 0.3.0 – 10.000 Datenpunkte

- Konfigurationsgrenze auf 10.000 Datenpunkte erweitert.
- Zusammenhängende Register gebündelt, Geräteabfragen begrenzt parallelisiert und regelmäßige Abfragen zeitlich verteilt.
- Rückfall auf Einzelabfragen bei abgelehnten Registerblöcken ergänzt.
- Lasttests für 500 simulierte Geräte und 10.000 Werte sowie begrenzte Tabellendarstellung ergänzt.

## 0.2.1 – Erste belegte Paketversion

- Node-RED-5-Paket für Modbus TCP, MQTT und einen IEC-104-Server bereitgestellt.
- Deutsche Gateway-Oberfläche, Geräte- und Datenpunktverwaltung, Profile sowie JSON-Import/-Export enthalten.
- Native Linux-x64-Bibliothek mit expliziter lokaler IEC-Bind-IP und korrektem Listenerstatus gebündelt.
- Installation als TGZ mit Laufzeitabhängigkeiten und Node-RED-Beispielflow vorbereitet.

Vor dieser Paketversion gab es Entwicklungsstände ohne hier belegte Release-Historie. Die vorliegende Git-Historie wird beim Import des Projekts begonnen; dieses Changelog ist keine Behauptung über ursprüngliche Git-Tags oder Commit-Zeitpunkte.

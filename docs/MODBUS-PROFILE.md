# Modbus-Profile als JSON oder CSV bearbeiten

## CSV für Massenänderungen

Mit **Exportieren → CSV** je Profil oder **Import / Export → Alle Profile als CSV** wird eine UTF-8-Datei mit BOM, Semikolon als Trennzeichen und einer Zeile pro Datenpunkt heruntergeladen. Die [CSV-Beispieldatei](../examples/Modbus-Profil.csv) zeigt die Spalten. In Excel oder LibreOffice bei Bedarf „UTF-8“, „Semikolon“ und für Textspalten den Typ „Text“ auswählen. Nach der Bearbeitung wieder als CSV in UTF-8 speichern und **Import / Export → Profile importieren** wählen. Prüfung, Vorschau und Übernahme funktionieren wie bei JSON.

- `Profil_Nr` ordnet Zeilen einem Profil zu; ohne diese Spalte gruppiert der Import nach `Profil`. Für ein neues Profil eine neue Nummer vergeben. Profilname, Präfix und Geräteeinstellungen gelten für das ganze Profil: entweder in allen zugehörigen Zeilen gleich ändern oder nur in der ersten Zeile ausfüllen und darunter leer lassen. Widersprüche werden abgewiesen.
- `Registeradresse`, `Funktionscode`, `Datentyp`, `Bytefolge`, `Faktor`, `Offset`, `Formel`, `Nachkommastellen` und `Einheit` gelten je Datenpunkt. Weitere Zeilen anlegen, um neue Datenpunkte hinzuzufügen. Modbus-Adressen sind nullbasiert.
- `ASDU_Region` und `ASDU_Station` sowie `IOA_High`, `IOA_Middle`, `IOA_Low` sind Bytes von 0 bis 255. Zusammengehörige Bytes vollständig angeben. Alternativ die jeweiligen Byte-Spalten entfernen und eine Spalte `ASDU` bzw. `IOA` mit der unstrukturierten Adresse verwenden. Werden beide Formen angegeben, müssen sie übereinstimmen.
- Dezimalzahlen dürfen Komma oder Punkt verwenden; keine Tausendertrennzeichen. Der Export verwendet Dezimalkommas. Schalter akzeptieren `true`/`false`, `ja`/`nein`, `wahr`/`falsch` oder `1`/`0`.
- Leere optionale Felder verwenden dieselben Standardwerte wie JSON. `Profil` und `Datenpunkt` sind Pflichtspalten. Unbekannte oder doppelte Spalten werden abgewiesen. Komma- und Tabulator-Dateien sowie eine Excel-Zeile `sep=;` werden ebenfalls erkannt.
- Text mit führendem `=`, `+`, `-` oder `@` bekommt beim Export ein schützendes Apostroph, damit Excel ihn als Text behandelt. Der Import entfernt dieses Schutzzeichen wieder. Ein bereits führendes Apostroph wird verdoppelt. Formeln beziehen sich weiterhin auf `x`, beispielsweise `-x` oder `map(x, 4000, 20000, 0, 100)`.
- Eigene MQTT-Nachrichtenformate werden in `MQTT_Format_JSON` einmal pro Format mitgeführt; die zugehörigen Datenpunkte verweisen über `MQTT_Format` darauf. Diese Definition beim Kopieren einer Datei mitnehmen.
- Maximal 64 MiB und 50000 Datenpunkte pro Datei. Importe ergänzen neue Profile; sie überschreiben keine bestehenden Profile oder bereits geladenen Geräte. Zum Ersetzen die alte Vorlage nach Prüfung gezielt entfernen.

## JSON im Texteditor

Unter **Profile** lässt sich jede Vorlage mit **Exportieren → JSON** als JSON-Datei speichern. **Import / Export → Alle Profile als JSON** schreibt mehrere Vorlagen in eine Datei. Die Dateien sind mit zwei Leerzeichen eingerückt und verwenden UTF-8, sodass Umlaute und Einheiten wie °C erhalten bleiben.

Die [Beispieldatei](../examples/Modbus-Profil.json) zeigt das vollständige Format. In der Oberfläche steht sie ebenfalls zum Herunterladen bereit.

1. Profil exportieren und die JSON-Datei in einem Texteditor öffnen.
2. Gewünschte Angaben ändern. Weitere Datenpunkte als zusätzliche Objekte in `points` einfügen; die Objekte mit Kommas trennen.
3. Als UTF-8 mit Endung `.json` speichern und unter **Profile importieren** auswählen.
4. Die Vorschau prüfen und **Profile hinzufügen** wählen. Bestehende Profile werden beibehalten; gleiche Namen erhalten einen Zusatz.
5. **Änderungen aktivieren** speichert die Vorlagen dauerhaft. Es wird dabei noch kein neues Modbus-Gerät angelegt. Dafür später **Als Gerät laden** wählen und die IP-Adresse sowie Zielverbindungen einstellen.

## Wichtige Felder

| Feld                                     | Bedeutung                                                                                         |
| ---------------------------------------- | ------------------------------------------------------------------------------------------------- |
| `name`, `description`                    | Profilname und Beschreibung                                                                       |
| `topicPrefix`                            | MQTT-Präfix für neue Geräte                                                                       |
| `device.port`, `unitId`                  | TCP-Port und Modbus-Unit-ID                                                                       |
| `device.interval`, `timeout`             | Abfrageintervall und Timeout in Millisekunden                                                     |
| `points[].address`                       | Registeradresse ab 0; Herstellerangaben gegebenenfalls umrechnen                                  |
| `fc`                                     | Funktionscode 1, 2, 3 oder 4                                                                      |
| `dataType`, `order`                      | Datentyp und Bytefolge, z. B. `uint16` oder `float32`, Reihenfolge `ABCD`, `BADC`, `CDAB`, `DCBA` |
| `scale`, `offset`, `formula`, `decimals` | Faktor, Verschiebung, Formel und Nachkommastellen                                                 |
| `mqtt.topic`, `mqtt.format`              | Topic-Suffix und Nachrichtenformat, z. B. `measurevalue`                                          |
| `output.ca`                              | Numerische ASDU, z. B. 3106 für Region 12 / Station 34                                            |
| `output.ioa`                             | Numerische IOA, z. B. 66051 für High 1 / Middle 2 / Low 3                                         |
| `output.type`                            | IEC-Meldetyp, z. B. `M_ME_NC_1` für Float-Messwerte                                               |

JSON verwendet einen Punkt als Dezimalzeichen, Zahlen ohne Anführungszeichen und Schalter als `true` oder `false`. Formeln stehen als Text in Anführungszeichen. Kommentare und ein Komma hinter dem letzten Eintrag sind in JSON nicht erlaubt.

Eigene MQTT-Nachrichtenformate werden unter `mqttFormats` mit exportiert, soweit sie von den ausgewählten Profilen verwendet werden. Die zugehörigen Verweise werden beim Import automatisch auf neue IDs angepasst. Profil- und Datenpunkt-IDs müssen nicht von Hand gepflegt werden; beim Import werden neue IDs erzeugt.

Profile enthalten keine Geräte-IP, Broker-Zugangsdaten oder Verweise auf aktive Verbindungen. Geräte und Verbindungen werden beim Laden der Vorlage gewählt. Neben dem neuen Dateiformat lassen sich auch bisherige einzelne Profilobjekte, Profil-Arrays und die Profilliste aus einem älteren Konfigurationsexport importieren.

Pro Datei gelten maximal 64 MiB, 1000 Profile, insgesamt 50000 Datenpunkte und 100 eigene Nachrichtenformate. Ungültige Register, Formeln oder Adressen werden vor dem Hinzufügen gemeldet.

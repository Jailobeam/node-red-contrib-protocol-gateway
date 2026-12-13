# IEC-104-Befehle auf Modbus schreiben

Im Datenpunktdialog unter **IEC-104-Befehle auf dieses Modbus-Register schreiben** aktivieren. Vorhandene Konfigurationen bleiben ohne Schreibfreigabe. Melde- und Befehlsadresse werden unabhängig eingestellt; dieselbe ASDU/IOA darf für Meldung und Befehl verwendet werden. Zwei Schreibziele mit derselben Befehlsadresse am selben IEC-Server sind nicht zulässig.

## Einstellungen

- **Ziel:** Das bereits zugeordnete Modbus-Gerät, dieselbe 0-basierte Adresse, Datentyp und Bytefolge wie beim Lesen. Coils benötigen FC 5, einzelne Holding-Register FC 6 oder FC 16, mehrere Register FC 16. Discrete Inputs, Input-Register und Textformate sind nicht beschreibbar. Das Register muss laut Gerätedokumentation schreibbar sein.
- **Befehlstyp:** Einzelbefehl (T45/T58), Doppelbefehl (T46/T59), normalisierter Sollwert (T48/T61), skalierter Sollwert (T49/T62) oder Float-Sollwert (T50/T63). Zeitgestempelte Varianten benötigen einen Zeitstempel innerhalb von ±60 Sekunden zur Gateway-Zeit. Befehlsqualifizierer 0 wird unterstützt.
- **Befehlsverfahren:** Direkt ausführen oder Auswählen/Ausführen. Eine Auswahl ist 30 Sekunden gültig, gehört zum jeweiligen Client und Originator und gilt nur für dieselbe Adresse, Typkennung und denselben Wert. Sie wird beim Ausführen verbraucht. Abwahl und Verbindungsabbruch verwerfen die Auswahl.
- **Sollwertgrenzen:** Optionales Minimum/Maximum vor der Schreibumrechnung. Werte außerhalb der Grenzen werden abgelehnt.
- **Schreibformel:** `x` ist der empfangene IEC-Sollwert. Beim Doppelbefehl wird AUS (1) zu `x = 0`, EIN (2) zu `x = 1`. Das Formelergebnis ist unmittelbar der Modbus-Rohwert. Lesefaktor, Offset, Leseformel und Nachkommastellen werden beim Schreiben nicht zusätzlich angewendet. Leer bedeutet unverändert. Ganzzahlregister benötigen eine Ganzzahl; eine Rundung muss ausdrücklich in der Formel stehen.
- **Rücklesen:** Nach der Modbus-Schreibbestätigung wird dasselbe Register gelesen. Optional 0–5000 ms Verzögerung einstellen. Die Toleranz gilt in Modbus-Rohwerten; 0 verlangt exakte Übereinstimmung mit dem tatsächlich kodierten Schreibwert. Bei Float32 wird dadurch die Float32-Darstellung verglichen. 8-Bit-Werte erhalten das andere Byte durch Lesen/Ändern/Schreiben. Andere Modbus-Master können einen solchen Vorgang beeinflussen; er ist keine atomare Operation über mehrere Clients.

## Beispiel

Das Holding-Register enthält `500`, die Leseeinstellungen Faktor `0.1`, Offset `0` zeigen `50 %`. Als Schreibformel `round(x * 10)` wählen. Ein IEC-Sollwert von `60` schreibt `600`. Rücklesen liefert `600`; der normale Lesepfad meldet daraus `60 %`.

Andere Beispiele: `1-x` für eine invertierte 0/1-Zuordnung, `x / 1000` für einen Float-Rohwert, `clamp(round(x * 10), 0, 1000)` für eine ausdrücklich begrenzende Schreibumrechnung. Eine beliebige Leseformel wird nicht automatisch invertiert.

## Rückmeldungen und Ablauf

1. Ziel, Befehlsmodus, Typ, Flags, Grenzen, Formel und darstellbaren Rohwert prüfen. Unbekannte, deaktivierte oder ungültige Ziele werden negativ bestätigt. Test-ASDUs und ASDUs mit mehreren Befehlsobjekten lösen keine Schreibzugriffe aus.
2. Der Ausführungsauftrag erhält eine positive Aktivierungsbestätigung (COT 7). Lesen und Schreiben teilen sich eine geordnete Geräte-Warteschlange. Ein Auftrag, der länger als 30 Sekunden wartet, wird nicht mehr ausgeführt. Gleichzeitig sind höchstens 128 Befehle und je Datenpunkt ein Ausführungsauftrag zulässig.
3. Einmalig schreiben und anschließend zurücklesen. Schreibzugriffe werden bei Fehlern, Zeitüberschreitungen oder Wiederanlauf nicht automatisch wiederholt.
4. Nach erfolgreicher Prüfung folgt die Ausführungsbestätigung (COT 10). Fehler nach Annahme liefern COT 10 mit negativem Kennzeichen. Eine Auswahl erhält lediglich COT 7 und führt noch keinen Schreibzugriff aus.

Der tatsächliche Rücklesewert wird über den vorhandenen Lesepfad inklusive Faktor, Offset und Leseformel veröffentlicht. Auch ein vom Sollwert abweichender, gültig gelesener Wert bleibt ein tatsächlicher Messwert; der Schreibauftrag wird separat als Fehler gekennzeichnet. Die Geräteansicht zeigt den letzten Schreibstatus, das Ereignisprotokoll Annahme, Erfolg und Fehler. Eine Modbus-Schreibbestätigung oder passender Registerinhalt beweist keine mechanische Ausführung eines angeschlossenen Antriebs.

Ein neuer oder kopierter Datenpunkt erhält keine automatisch aktivierte Schreibfreigabe. Vollständige JSON-Konfigurationen enthalten die Schreibeinstellungen. Geräteprofile und deren JSON-/CSV-Austausch enthalten in dieser Ausbaustufe weiterhin die bisherigen Lesedefinitionen; Schreibzuordnungen werden pro Datenpunkt eingerichtet.

## Unterstützte Plattformen

Ab Version 0.10.5 enthalten die Linux-x64- und ARM64-Bibliotheken die erweiterte Befehls-Schnittstelle; andere mitgelieferte Plattformbibliotheken bleiben unverändert. Ohne passende Bibliothek wird eine aktivierte Schreibverbindung mit einer eindeutigen Meldung abgelehnt. Buildnachweis: [Native Befehls-Schnittstelle](NATIVE-BEFEHLE.md).

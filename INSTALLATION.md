# Installation und Updates

## Über die Node-RED-Palette

Vorausgesetzt sind Node-RED 5 und Node.js ab 22.9. Für das reguläre Paket wird Linux x64 mit glibc verwendet. Das Raspberry-Pi-ARM64-Paket hat denselben Funktionsstand und benötigt Raspberry Pi OS Bookworm 64 Bit oder neuer (glibc ab 2.36).

1. Unter [GitHub Releases](https://github.com/Jailobeam/node-red-contrib-protocol-gateway/releases/latest) die ZIP für Linux x86-64 oder Raspberry Pi ARM64 herunterladen und entpacken. Die enthaltene TGZ-Datei ist das Node-RED-Modul.
2. Im Editor **Menü → Palette verwalten → Installieren → Upload** wählen.
3. Die TGZ-Datei hochladen und nach einem Update den bestehenden Node-RED-Dienst neu starten.
4. Die Gateway-Seite mit **Strg+F5** neu laden.

Bei einem Update den bestehenden Gateway-Node behalten. Eine Erstinstallation benötigt einen `protocol-gateway`-Node, Zugangsdaten im Node und einen Deploy. Der Ausgang liefert Messwerte an den übrigen Flow. Der [Beispielflow](examples/Gateway.json) enthält keine produktiven Zugangsdaten.

## ZIP-Pakete und Installationshelfer

Jedes Release enthält zwei fertige ZIP-Installationspakete: `Linux-x86_64` für einen normalen Intel-/AMD-Linux-Rechner, eine VM oder einen Container, und `RaspberryPi-ARM64` für ein 64-Bit-System auf dem Raspberry Pi. `uname -m` zeigt entsprechend `x86_64` oder `aarch64`. Eine 32-Bit-x86-Installation und ein 32-Bit-Pi sind nicht diese Zielplattformen.

Neben der TGZ enthält die ZIP eine Kurzanleitung, Changelog, Lizenz, Prüfsummen und den Beispielflow. Nur bei der Erstinstallation den Beispielflow importieren.

Als Alternative zum Palette-Upload Node-RED stoppen und `sh install.sh /absoluter/pfad/zum/userDir` als Besitzer dieses Verzeichnisses aufrufen. Der Helfer prüft die Architektur und legt eine vollständige Sicherung im geschützten Unterordner `protocol-gateway-install-backups` an. Danach den vorhandenen Node-RED-Dienst wieder starten. Der Helfer verändert keine Dienste und installiert keine zweite Node-RED-Instanz.

## Aus dem Repository ein Paket bauen

Im ausgecheckten Projektverzeichnis:

```sh
npm ci
npm test
npm run format:check
npm run pack
```

Das Paket entsteht unter `release/`. Dieses Verzeichnis ist vom Git-Repository ausgeschlossen. `npm run pack` veröffentlicht nichts in einer Registry. Das Paket ist absichtlich als `private` markiert; die GPL-Lizenz ist davon unabhängig.

## Offline in ein vorhandenes userDir installieren

Als Benutzer des laufenden Node-RED im tatsächlichen `userDir` ausführen:

```sh
npm install --offline --ignore-scripts --no-audit --no-fund /pfad/zum/paket.tgz
```

Danach den bestehenden Node-RED-Dienst neu starten. Abhängigkeiten und die vorgesehene native Bibliothek sind im gebauten Paket gebündelt. Es wird keine zweite Node-RED-Instanz installiert.

## Bestehende Konfiguration übernehmen

Auf dem Quellsystem unter **Sicherung & Hilfe → JSON exportieren** sichern. Auf dem Ziel importieren, Geräteadressen und lokale Bind-Adressen prüfen und anschließend **Änderungen aktivieren** wählen. MQTT-Passwörter fehlen im Oberflächenexport und müssen auf einer neuen Instanz erneut eingetragen werden. Auf derselben Instanz werden hinterlegte Passwörter anhand der Broker-ID beibehalten, wenn der Import keinen neuen Passwortwert enthält.

Neue Felder sind optional. Alte Exporte behalten ihre bisherigen Topics, Skalierungen und Adressen. Eigene MQTT-Nachrichtenformate werden in aktuellen Exporten mitgesichert.

## Datenspeicherung

Die Laufzeit verwendet `protocol-gateway/gateway.json` und `protocol-gateway/events.json` unter dem Node-RED-`userDir`. Flows, Credentials und `settings.js` werden von Node-RED verwaltet. Vor einem Update das vollständige `userDir` sichern; diese Dateien gehören nicht in Git.

## Native Bibliothek

Die Pakete für Linux x64 und ARM64 enthalten die passende native IEC-Bibliothek mit Bind-IP- und Schreibbefehls-Unterstützung. Bei der Installation ist kein eigener Build erforderlich. Quellen, Änderungsnachweise und Buildhinweise stehen unter [vendor/iec60870](vendor/iec60870), in [NATIVE-BEFEHLE.md](docs/NATIVE-BEFEHLE.md) und in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

## Web-Updates einrichten

Ab Version 0.9.0 zeigt „Sicherung & Hilfe“ den Bereich „Gateway aktualisieren“. Die Update-Funktion muss für die Installation einmalig freigeschaltet werden. Bei einem vorhandenen systemd-Dienst als Administrator aus dem entpackten Release-ZIP ausführen:

```sh
sudo sh web-updates-aktivieren.sh nodered.service
```

Den tatsächlichen Dienstnamen verwenden, falls er anders heißt. Der Helfer ergänzt eine systemd-Drop-in-Datei mit `PROTOCOL_GATEWAY_WEB_UPDATES=systemd` und `Restart=on-failure`, lädt die Dienstkonfiguration und startet den vorhandenen Dienst neu. Es werden keine Root-Rechte an den Gateway vergeben. Voraussetzung ist, dass das Gateway im beschreibbaren Node-RED-userDir installiert ist und `node` sowie `npm` im Dienst-PATH stehen.

Unter einem anderen Prozessbetreuer kann der Administrator `PROTOCOL_GATEWAY_WEB_UPDATES=manual` setzen. Dann funktioniert die Installation, der Neustart erfolgt über den jeweiligen Prozessbetreuer. Ohne Freischaltung bleibt die Installation im Web deaktiviert.

### Online und ohne Internet

Online „Auf Updates prüfen“ und danach „Version herunterladen“ wählen. Es werden ausschließlich reguläre Releases aus diesem GitHub-Repository verwendet; der SHA-256-Wert wird mit der GitHub-Angabe verglichen.

Offline die Release-ZIP auf einem Rechner mit Internet herunterladen, auf das Ziel übertragen und entpacken. Im Gateway die enthaltene TGZ unter „Manuelles Update“ auswählen. Prüfsumme mit `SHA256SUMS.txt` aus der ZIP beziehungsweise dem Release vergleichen. Dieser Weg fragt GitHub nicht ab. Auch npm arbeitet bei der Installation ausschließlich offline und führt keine Installationsskripte aus.

Nach der Paketprüfung ausdrücklich „Sichern und installieren“ wählen. Nicht aktivierte Konfigurationsänderungen vorher speichern. Das Gateway hält seine Geräteabfrage an, sichert den bisherigen Modulstand und die Konfiguration, installiert und wartet anschließend auf „Node-RED jetzt neu starten“. Beim Neustart sind alle Node-RED-Flows kurz unterbrochen.

### Sicherungen und Fehler

Eigene Update-Sicherungen liegen geschützt unter `userDir/protocol-gateway-updates/backups/`. Jede enthält den bisherigen Modulstand, die bisherigen npm-Metadaten, die Konfiguration als `configuration.tgz` und das verwendete Installationspaket. Andere Node-RED-Module sind nicht in dieser Sicherung enthalten. Es müssen mindestens 512 MiB plus Platz für das Paket frei sein. Die Sicherungen werden nicht automatisch gelöscht.

Bei einem erkannten Installationsfehler werden der bisherige Gateway-Modulstand und die npm-Metadaten wiederhergestellt; die Geräteabfrage wird wieder gestartet. Wenn der Rechner während der Installation ausfällt oder die Wiederherstellung scheitert, den Dienst stoppen und die angezeigte Sicherung auf dem Host prüfen. `previous-module` enthält den zuvor installierten Gateway; `package.json` und gegebenenfalls `package-lock.json` gehören zurück in das userDir. Danach den vorhandenen Dienst starten.

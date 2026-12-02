# Installation und Updates

## Über die Node-RED-Palette

Vorausgesetzt sind Node-RED 5 und Node.js ab 22.9. Für das reguläre Paket wird Linux x64 mit glibc verwendet. Das Raspberry-Pi-ARM64-Paket ist ein gesonderter Build; seine Systemanforderungen stehen in der beiliegenden Anleitung.

1. Die passende TGZ-Datei verwenden. Eine ZIP mit Anleitungen ist kein Node-RED-Modul.
2. Im Editor **Menü → Palette verwalten → Installieren → Upload** wählen.
3. Die TGZ-Datei hochladen und nach einem Update den bestehenden Node-RED-Dienst neu starten.
4. Die Gateway-Seite mit **Strg+F5** neu laden.

Bei einem Update den bestehenden Gateway-Node behalten. Eine Erstinstallation benötigt einen `protocol-gateway`-Node, Zugangsdaten im Node und einen Deploy. Der Ausgang liefert Messwerte an den übrigen Flow. Der [Beispielflow](examples/Gateway.json) enthält keine produktiven Zugangsdaten.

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

Die reguläre Linux-x64-Bibliothek wurde für die lokale IEC-Bind-IP angepasst. Andere Architekturen benötigen einen eigenen Build. Quellen, Änderungsnachweise und Buildhinweise stehen unter [vendor/iec60870](vendor/iec60870) und in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

# Native IEC-Befehls-Schnittstelle

Buildstand vom 13. Dezember 2026 für Version 0.10.5.

## Quellen und Änderungen

Ausgangsstand des Wrappers: `ih-lib60870-node`, Commit `252ac7e7e6e194610378a04a0c54bf04e0eb3fb7`. Die vorhandenen Lizenz- und Urheberhinweise gelten weiter. Zusätzlich zur bestehenden Bind-IP-Erweiterung enthält `vendor/iec60870/source/src/cs104_server.cc`:

- Empfangene COT, Originator, Test-/Negativkennzeichen und Anzahl der Informationsobjekte an JavaScript weiterreichen.
- Test-/Negativkennzeichen und Originator beim Senden einer Rückmeldung setzen.
- Normalisierten Sollwert C_SE_NA_1 auch als Antwort kodieren.

`src/iec60870.cc` exportiert die Fähigkeit `gatewayCommandSupport`. Der reproduzierbare Patch liegt in `tools/patch-command-native.cjs`; `tools/patch-native.cjs` ruft ihn ebenfalls auf. Die C-Bibliotheksarchive und ihre Quellen bleiben unverändert. Drittanbieterquellen wurden nicht automatisch formatiert.

## Lokaler Cross-Build

Die beiden Linux-Bindings wurden auf dem Entwicklungsrechner mit Zig 0.13.0, Node.js-22.14.0-Headern und node-addon-api 8.3.1 aus den erweiterten Wrapper-Quellen gebaut. Verwendet werden die vorhandenen Linux-C-Archive für die jeweilige Architektur. Ziel: `x86_64-linux-gnu.2.31` bzw. `aarch64-linux-gnu.2.31`. Optimierung `-O1`, Symbole entfernt, Quellpfade mit `-ffile-prefix-map` neutralisiert.

Voraussetzungen im Build-Verzeichnis: `node-v22.14.0/include/node` aus dem offiziellen Node-Headerarchiv und `node_modules/node-addon-api` in Version 8.3.1. Aufruf von der Projektwurzel:

```powershell
./tools/build-native-cross.ps1 -Zig /pfad/zu/zig.exe -BuildDirectory /pfad/zum/build -Arch x64
./tools/build-native-cross.ps1 -Zig /pfad/zu/zig.exe -BuildDirectory /pfad/zum/build -Arch arm64
```

| Binding     | SHA-256                                                            |
| ----------- | ------------------------------------------------------------------ |
| Linux x64   | `a1ee9bcc50a7b73252d9d432e7b2f720d8d0562850e24d64a298607cab09bbda` |
| Linux ARM64 | `e63760734b6f27b63f0a168731eee6c6611aebd3c4ffcccde5b8e9b44fab817f` |

Die Dateien liegen in den bisherigen `vendor/iec60870/builds/linux_x64`- bzw. `linux_arm64`-Verzeichnissen. Andere Plattformbindungen wurden nicht ersetzt. Compiler und Header werden zur Installation nicht benötigt.

## Lokale Prüfung und Grenzen

Die erweiterten Wrapper-Quellen wurden zusätzlich als Windows-Testbinding mit Zig und lib60870-C 2.3.2 aus dem offiziellen Quellstand gebaut. Dieser Testbuild bleibt außerhalb des Pakets; für die lokalen Tests wird er per Node-Preload geladen. Tests mit tatsächlichen IEC-104-/Modbus-TCP-Verbindungen prüfen FC 5/6/16, Schreibformeln, Bytefolge, Rücklesen, Originator, positive/negative Rückmeldungen, Auswahl/Ausführen und bestehende Meldetypen. Unter Linux x64 mit Node.js 22.23.5 bestehen 113 Tests. Die Release-Prüfung umfasst zusätzlich die Ausführung auf Linux x64 und ARM64 mit Node.js 22 und 24 sowie Paketbau und Offline-Installation. Die Veröffentlichung ist an den erfolgreichen Abschluss aller vier Kombinationen gebunden; eine Leistungsprüfung auf physischer Raspberry-Pi-Hardware ist damit nicht verbunden.

Für einen regulären Linux-Build kann weiterhin der bisherige Buildweg mit `tools/build-native.sh` genutzt werden. Dabei müssen `patch-native.cjs` und `patch-command-native.cjs` zusammen verfügbar sein. Binärdateien aus unterschiedlichen Compilerwegen müssen nicht dieselbe Prüfsumme haben.

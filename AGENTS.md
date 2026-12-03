# Entwicklungshinweise

- Änderungen lokal entwickeln und prüfen. Bereitstellung auf Testsystemen und Veröffentlichungen nur nach Freigabe. Vor einer Veröffentlichung sämtliche Änderungen im Changelog zusammenfassen.
- Versionsnummern bis zur Veröffentlichungsfreigabe unverändert lassen. Änderungen in `docs/UNVEROEFFENTLICHT.md` sammeln und bei der Veröffentlichung in Changelog und README übernehmen.

- `README.md`, `docs/ARCHITEKTUR.md` und `CONTRIBUTING.md` beschreiben Einstieg und Modulgrenzen.
- Bestehende Konfigurationsexporte kompatibel halten. Änderungen nicht stillschweigend auf produktive Instanzen übertragen.
- Fachlogik in den zugehörigen Modulen ergänzen. `public/app.js` bleibt ein kleiner Startpunkt.
- Anwendertexte auf Deutsch mit Umlauten schreiben.
- Bei Protokoll- oder Datenmodelländerungen passende Tests ausführen; vor Abschluss `npm test` und `npm run format:check` prüfen.
- `vendor/` nicht automatisch umformatieren. Native Änderungen mit zugehörigen Quellen, Buildnachweis und Lizenzhinweisen dokumentieren.
- Betriebsdaten, Zugangsdaten, Flows und lokale Sicherungen nicht in Git aufnehmen.

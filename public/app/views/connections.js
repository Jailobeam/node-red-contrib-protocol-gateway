'use strict';
const GatewayConnections = (() => {
  function brokers() {
    return (
      toolbar(
        'brokers',
        'MQTT-Verbindungen zentral verwalten und in beliebig vielen Datenpunkten verwenden.',
      ) +
      (config.brokers.length
        ? table(
            ['Broker', 'Adresse', 'Anmeldung', 'Status', ''],
            config.brokers.map(
              (b) =>
                `<tr><td><strong>${esc(b.name)}</strong><small>${b.enabled ? 'Aktiviert' : 'Deaktiviert'}</small></td><td class="mono">${esc(b.url)}</td><td>${esc(b.username || 'Ohne Benutzername')}<small>${b.hasPassword ? 'Passwort hinterlegt' : ''}</small></td><td>${badge(b.enabled ? state.brokers[b.id]?.status || 'warte' : 'deaktiviert')}<small>${esc(state.brokers[b.id]?.detail || '')}</small></td><td>${actions('brokers', b.id)}</td></tr>`,
            ),
          )
        : empty(
            'brokers',
            'Noch keine MQTT-Broker',
            'Hinterlege den Server, auf dem deine Messwerte veröffentlicht werden sollen.',
          ))
    );
  }
  function iec() {
    return (
      toolbar(
        'iec',
        'IEC-104-Server für euer Leitsystem. Die Leitstelle verbindet sich als Client.',
      ) +
      (config.iec.length
        ? table(
            ['Verbindung', 'Rolle', 'Adresse', 'Status', ''],
            config.iec.map(
              (c) =>
                `<tr><td><strong>${esc(c.name)}</strong><small>${c.enabled ? 'Aktiviert' : 'Deaktiviert'}</small></td><td><span class="badge">SERVER</span><small>Leitstelle verbindet sich</small></td><td class="mono">${esc(c.host)}:${c.port}</td><td>${badge(c.enabled ? state.iec[c.id]?.status || 'warte' : 'deaktiviert')}<small>${esc(c.enabled ? state.iec[c.id]?.detail || '' : '')}</small></td><td>${actions('iec', c.id)}</td></tr>`,
            ),
          )
        : empty(
            'iec',
            'Noch keine IEC-104-Verbindungen',
            'IEC-104-Server für die Verbindung mit eurem Leitsystem anlegen.',
          )) +
      '<div class="hint">Modbus-Messwerte werden als <b>IEC-104-Server</b> bereitgestellt. Euer Leitsystem ist der Client und empfängt die Messwerte. Stationsadresse und IOA werden je Datenpunkt eingestellt.</div>'
    );
  }

  return { brokers, iec };
})();

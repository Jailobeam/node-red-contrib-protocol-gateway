'use strict';
const GatewaySettings = (() => {
  function settings() {
    return `${GatewayUpdates.render()}<div class="help-grid"><div class="card"><h2>Konfiguration sichern</h2><p>Exportiert Geräte, Verbindungen und Datenpunkte. MQTT-Passwörter sind im Export nicht enthalten und müssen auf einer neuen Instanz erneut hinterlegt werden.</p><a href="api/export" download><button>JSON exportieren ↓</button></a><p>Ein Import ersetzt den Entwurf. Erst „Änderungen aktivieren“ übernimmt ihn in den laufenden Betrieb.</p><button id="import">JSON importieren ↑</button></div><div class="card"><h2>Node-RED-Flow</h2><p>Der Gateway-Node läuft im Flow „Protokoll-Konverter“. Sein Ausgang liefert <code>msg.payload</code>, <code>msg.topic</code> und Qualität sowie Zeitstempel in <code>msg.gateway</code>.</p><a data-editor-link hidden target="_blank" rel="noopener"><button>Node-RED öffnen ↗</button></a></div><div class="card"><h2>Modbus-Datentypen</h2><p>Uint16 / Int16: 1 Register.<br>Uint32 / Int32 / Float32: 2 Register.<br>Float64 / Int64 / Uint64: 4 Register.<br>Int8 / Uint8: 1 Register (BE: Low-Byte, LE: High-Byte).<br>Strings: einstellbare Registerlänge; Ausgabe als Text über MQTT/Node-RED.<br>Wert = Rohwert × Faktor + Offset.<br>Bool liest eine Meldung oder prüft ein Register auf ungleich 0.</p><p>ABCD: Standard · BADC: Bytes tauschen<br>CDAB: Registerreihenfolge umkehren<br>DCBA: Bytes und Registerreihenfolge umkehren</p></div><div class="card"><h2>IEC-104-Meldetypen</h2><p>${Object.keys(
      typeInfo,
    )
      .map((type) => esc(typeLabel(type)) + ': ' + esc(typeInfo[type].label))
      .join(
        '<br>',
      )}<br>Die Typen 30 bis 36 enthalten einen CP56-Zeitstempel.</p><p>Diese erste Version überträgt Messwerte. Steuerbefehle und Modbus-Schreibzugriffe sind nicht eingerichtet.</p></div></div>`;
  }
  function network() {
    const address = config.network?.clientAddress || '';
    return (
      '<div class="toolbar"><div><h2>Netzwerkschnittstellen</h2><p>Quell-IP für Modbus/MQTT und Bind-IP des IEC-104-Servers getrennt einstellen.</p></div><button data-network-edit>Modbus/MQTT-IP bearbeiten</button></div><div class="card"><h2>Modbus und MQTT</h2><p class="sub">Ausgehende TCP-Verbindungen verwenden diese lokale Quell-IP.</p><strong class="mono">' +
      esc(address || 'Automatisch gemäß Routingtabelle') +
      '</strong></div><div class="card"><h2>IEC-104-Server</h2><p class="sub">Die Bind-Adresse wird unter IEC 104 für jeden Server eingestellt. Für getrennte Netze die konkrete IP der IEC-Schnittstelle wählen.</p>' +
      table(
        ['Server', 'Bind-IP', 'Port'],
        config.iec.map(
          (i) =>
            '<tr><td>' +
            esc(i.name) +
            '</td><td class="mono">' +
            esc(i.host) +
            '</td><td>' +
            i.port +
            '</td></tr>',
        ),
      ) +
      '<p><button data-nav="iec">IEC-104-Server konfigurieren →</button></p></div><div class="card"><h2>Lokale IPv4-Adressen dieses Systems</h2>' +
      table(
        ['Schnittstelle', 'IP-Adresse', 'Netzmaske'],
        (gatewayMeta.interfaces || []).map(
          (i) =>
            '<tr><td>' +
            esc(i.name) +
            '</td><td class="mono">' +
            esc(i.address) +
            '</td><td class="mono">' +
            esc(i.netmask) +
            '</td></tr>',
        ),
      ) +
      '</div><div class="hint">Die Adressen müssen auf dem Zielsystem vorhanden sein. Das Gateway ändert keine Netzwerkschnittstellen, Routingregeln, Firewall oder IP-Forwarding-Einstellungen.</div>'
    );
  }

  return { render: settings, network };
})();

'use strict';
const GatewayOverview = (() => {
  const number = (v, d = 0) =>
    Number.isFinite(v) ? v.toLocaleString('de-DE', { maximumFractionDigits: d }) : '—';
  const bytes = (v) =>
    Number.isFinite(v)
      ? v / 1024 / 1024 / 1024 >= 1
        ? number(v / 1024 / 1024 / 1024, 2) + ' GiB'
        : number(v / 1024 / 1024, 1) + ' MiB'
      : '—';
  const uptime = (v) =>
    Number.isFinite(v)
      ? Math.floor(v / 86400) +
        ' T ' +
        Math.floor((v % 86400) / 3600) +
        ' Std ' +
        Math.floor((v % 3600) / 60) +
        ' Min'
      : '—';
  const stat = (title, value, detail) =>
    `<div class="stat"><span class="caption">${esc(title)}</span><strong>${esc(value)}</strong><small>${esc(detail)}</small></div>`;
  const row = (title, value) => `<div><dt>${esc(title)}</dt><dd>${esc(value ?? '—')}</dd></div>`;
  function meter(title, value, detail) {
    return `<div class="resource-meter"><div><span>${esc(title)}</span><strong>${Number.isFinite(value) ? number(value, 1) + ' %' : 'Messung läuft …'}</strong></div><progress max="100" value="${Number.isFinite(value) ? Math.min(100, Math.max(0, value)) : 0}" aria-label="${esc(title)}" ${Number.isFinite(value) ? '' : 'hidden'}></progress><small>${esc(detail)}</small></div>`;
  }
  function render() {
    const system = state.system || {},
      memory = system.memory || {},
      nodeMemory = system.nodeMemory || {},
      rates = state.traffic?.rates || {},
      connections = state.connections || {};
    const good =
      state.pointSummary?.good ??
      Object.values(state.points).filter((p) => p.quality === 'good').length;
    const invalid =
      state.pointSummary?.invalid ??
      Object.values(state.points).filter((p) => p.quality === 'invalid').length;
    return `<div class="stats overview-stats">${stat('Modbus-Geräte', number(connections.modbus), config.devices.filter((d) => d.enabled).length + ' aktiviert / ' + config.devices.length + ' angelegt')}${stat('MQTT-Verbindungen', number(connections.mqtt), config.brokers.length + ' Server hinterlegt')}${stat('IEC-104-Clients', number(connections.iec), config.iec.filter((c) => c.enabled).length + ' Server aktiviert')}${stat('Datenpunkte', number(config.points.length), good + ' gültig · ' + invalid + ' ungültig')}</div><section class="card"><h2>Aktueller Durchsatz</h2><p class="sub">Pro Sekunde, gleitender Mittelwert über bis zu 10 Sekunden. Bestehende TCP-Verbindungen bleiben offen; Abfragen sind keine neuen Verbindungen.</p><div class="stats throughput-stats">${stat('Verbindungsaufbauten/s', number(rates.connections || 0, 1), 'Erfolgreich · Modbus TCP + MQTT')}${stat('Modbus-Abfragen/s', number(rates.modbusRequests || 0, 1), 'Registerblöcke einschließlich Wiederholungen')}${stat('Verarbeitete Werte/s', number(rates.values || 0, 1), 'Eingehende Messwerte und Statuswerte')}${stat('MQTT-Nachrichten/s', number(rates.mqttMessages || 0, 1), 'Erfolgreiche Publish-Rückmeldungen')}</div><div class="scheduler-status">${row('Parallele Geräteabfragen', (state.scheduler?.active ?? 0) + ' / ' + (state.scheduler?.limit ?? 32))}${row('In Warteschlange', state.scheduler?.queued ?? 0)}${row('Geplante Abfragen', state.scheduler?.scheduled ?? 0)}</div></section><div class="overview-grid"><section class="card"><h2>Auslastung</h2>${meter('CPU · sichtbares System', system.cpuPercent, 'Bei begrenztem Linux-Container bezogen auf dessen CPU-Zuteilung.')}${meter('RAM · ' + (memory.scope || 'System'), memory.total ? (memory.used / memory.total) * 100 : null, bytes(memory.used) + ' belegt / ' + bytes(memory.total) + ' gesamt · ' + bytes(memory.available) + ' verfügbar')}${meter('CPU · Node-RED', system.nodeCpuPercent, '100 % entspricht einem CPU-Kern; der gesamte Node-RED-Prozess kann mehrere Kerne nutzen.')}<dl class="system-details">${row('RAM · Node-RED', bytes(nodeMemory.rss))}${row('JavaScript-Heap', bytes(nodeMemory.heapUsed) + ' / ' + bytes(nodeMemory.heapTotal))}</dl><p class="sub">Node-RED-Werte umfassen alle Flows im Prozess. Der separate IEC-Prozess ist darin nicht enthalten. RAM-Belegung berücksichtigt verfügbaren Cache.</p></section><section class="card"><h2>System</h2><dl class="system-details">${row('Hostname', system.hostname)}${row('Betriebssystem', system.os)}${row('Kernel', system.kernel)}${row('Architektur', system.architecture)}${row('Prozessor', system.cpuModel)}${row('Verfügbare CPU-Kerne', number(system.cpuCores, 2))}${row('Node.js', system.node)}${row('Gateway', gatewayMeta.version + (gatewayMeta.unreleased ? ' · unveröffentlicht' : ''))}${row('Systemlaufzeit', uptime(system.systemUptime))}${row('Node-RED-Laufzeit', uptime(system.nodeUptime))}</dl><p class="sub">Angezeigt wird die Umgebung, in der Node-RED läuft. Bei einer VM oder einem Container sind dies die dort sichtbaren Ressourcen.</p></section></div>`;
  }
  return { render };
})();

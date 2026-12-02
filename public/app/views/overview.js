'use strict';
const GatewayOverview = (() => {
  function changelog() {
    const releases = gatewayMeta.changelog || [];
    const inline = (text) => esc(text).replace(/`([^`]+)`/g, '<code>$1</code>');
    return `<section class="card changelog-card" aria-labelledby="changelog-title"><h2 id="changelog-title">Changelog</h2><p class="sub">Installierte Version: <strong>${esc(gatewayMeta.version)}</strong> · Änderungen ab der ersten erhaltenen Version 0.2.1.</p><div class="changelog-history">${releases.map((release) => `<details class="changelog-release" data-release-version="${esc(release.version)}" ${release.version === gatewayMeta.version ? 'open' : ''}><summary><strong>${esc(release.version)}</strong><span>${esc(release.title)}</span>${release.version === gatewayMeta.version ? '<small>Installiert</small>' : ''}</summary><ul>${release.items.map((item) => `<li>${inline(item)}</li>`).join('')}</ul></details>`).join('') || '<p>Für diese Version liegt kein Änderungsverlauf vor.</p>'}</div><p class="sub">Ältere Einträge wurden aus erhaltenen Paketen rekonstruiert.</p></section>`;
  }
  function capture() {
    const history = $('.changelog-history');
    if (!history) return null;
    return {
      scroll: history.scrollTop,
      open: Array.from(history.querySelectorAll('details'))
        .filter((el) => el.open)
        .map((el) => el.dataset.releaseVersion),
    };
  }
  function restore(saved) {
    if (!saved) return;
    const history = $('.changelog-history');
    if (!history) return;
    history.querySelectorAll('details').forEach((el) => {
      el.open = saved.open.includes(el.dataset.releaseVersion);
    });
    history.scrollTop = saved.scroll;
  }
  function overview() {
    const good = Object.values(state.points).filter((p) => p.quality === 'good').length;
    return `<div class="stats"><div class="stat"><span class="caption">Modbus-Geräte</span><strong>${config.devices.length}</strong><small>${config.devices.filter((d) => d.enabled).length} aktiviert</small></div><div class="stat"><span class="caption">Datenpunkte</span><strong>${config.points.length}</strong><small>${good} mit gültigem Livewert</small></div><div class="stat"><span class="caption">MQTT-Broker</span><strong>${config.brokers.length}</strong><small>${Object.values(state.brokers).filter((b) => b.status === 'verbunden').length} verbunden</small></div><div class="stat"><span class="caption">IEC-104-Verbindungen</span><strong>${config.iec.length}</strong><small>${config.iec.filter((i) => i.enabled).length} Server aktiviert</small></div></div><div class="card"><h2>Ein Messwert. Mehrere Wege.</h2><p class="sub">Geräte abfragen, Werte umrechnen und über die gewählten Protokolle bereitstellen.</p><div class="flow-strip"><div class="flow-box"><b>Modbus TCP</b><small>Geräte & Register</small></div><span class="arrow">→</span><div class="flow-box"><b>Node-RED</b><small>Skalierung & Zuordnung</small></div><span class="arrow">→</span><div class="outputs"><div class="flow-box"><b>MQTT</b><small>Broker & Topic</small></div><div class="flow-box"><b>IEC 104 Server</b><small>Stationsadresse & IOA</small></div></div></div><div class="hint">Euer Leitsystem verbindet sich als IEC-104-Client mit diesem Gateway. Stationsadresse und IOA werden je Modbus-Datenpunkt eingestellt.</div></div><div class="card"><h2>In drei Schritten starten</h2><p class="sub">1. Zielverbindungen unter MQTT-Broker oder IEC 104 anlegen.<br>2. Modbus-Gerät anlegen und direkt darunter seine Datenpunkte einrichten; gewünschte Ausgänge anhaken.<br>3. Oben „Änderungen aktivieren“ wählen und unter Modbus-Geräte prüfen; Störungen stehen unter Fehler &amp; Ereignisse.</p><button data-nav="devices">Erstes Gerät anlegen →</button></div>${changelog()}${logs()}`;
  }
  function logs() {
    return `<div class="card"><h2>Ereignisse</h2>${
      state.logs
        .slice(0, 8)
        .map(
          (l) =>
            `<div class="log"><time>${esc(time(l.time))}</time><span>${esc(l.message)}</span></div>`,
        )
        .join('') || '<p class="sub">Noch keine Ereignisse.</p>'
    }</div>`;
  }

  return { render: overview, capture, restore };
})();

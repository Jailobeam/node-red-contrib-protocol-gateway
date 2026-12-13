'use strict';
const GatewayDevices = (() => {
  function devicePoints(device) {
    const points = pointsForDevice(device.id);
    if (!points.length) return '<div class="device-points-empty">Noch keine Datenpunkte.</div>';
    return (
      '<div class="dense-points">' +
      table(
        ['Datenpunkt', 'Quelle', 'Wert', 'MQTT-Topic', 'IEC: ASDU / IOA · Typ', ''],
        points.map((p) => {
          const st = state.points[p.id] || {},
            source = p.source === 'connection' ? 'Status' : 'FC' + p.fc + ' · ' + p.address;
          const details =
            (p.source === 'connection'
              ? 'Gerätestatus: 1 = erreichbar, 0 = gestört'
              : p.dataType + ' · ' + p.order) +
            ' · Faktor ' +
            p.scale +
            ' · Offset ' +
            p.offset +
            (p.formula ? ' · Formel: ' + p.formula : '') +
            (Number.isInteger(p.decimals) ? ' · ' + p.decimals + ' Nachkommastellen' : '');
          const topic = p.mqtt?.enabled ? GatewayTopics.topic(device, p) : '',
            output = p.output?.enabled ? p.output : null;
          const quality = !p.enabled
              ? 'inactive'
              : st.quality === 'good'
                ? 'good'
                : st.quality === 'invalid'
                  ? 'bad'
                  : 'warn',
            qualityText =
              (!p.enabled
                ? 'Deaktiviert'
                : st.quality === 'good'
                  ? 'Gültig'
                  : st.quality === 'invalid'
                    ? 'Ungültig'
                    : 'Wartet') + (st.detail ? ' · ' + st.detail : '');
          return (
            '<tr class="' +
            (p.enabled ? '' : 'disabled-row') +
            '" data-order-point="' +
            esc(p.id) +
            '">' +
            '<td class="point-name" title="' +
            esc(p.name) +
            '">' +
            GatewayOrderingUI.controls('points', p) +
            esc(p.name) +
            (p.formula
              ? ' <span class="formula-mark" title="' + esc(p.formula) + '">ƒ</span>'
              : '') +
            '</td><td class="point-source" title="' +
            esc(details) +
            '">' +
            esc(source) +
            '</td><td class="point-value"><span class="quality-dot ' +
            quality +
            '" title="' +
            esc(qualityText) +
            '" aria-label="' +
            esc(qualityText) +
            '"></span>' +
            formatValue(st.value, p) +
            (p.unit ? ' <span class="point-unit">' + esc(p.unit) + '</span>' : '') +
            (p.write?.enabled
              ? '<small title="' +
                esc(st.write?.detail || 'Schreibauftrag mit anschließendem Rücklesen') +
                '">Schreiben: ' +
                esc(st.write?.status || 'bereit') +
                '</small>'
              : '') +
            '</td><td class="point-topic mono" title="' +
            esc(topic ? name('brokers', p.mqtt.broker) + ' · ' + topic : 'MQTT aus') +
            '">' +
            esc(topic || '—') +
            '</td><td class="point-iec mono" title="' +
            esc(
              output
                ? name('iec', output.connection) +
                    ' · CA ' +
                    output.ca +
                    ' · IOA ' +
                    output.ioa +
                    ' · H/M/L ' +
                    Object.values(GatewayIecAddress.split(output.ioa)).join('/') +
                    ' · ' +
                    typeLabel(output.type)
                : 'IEC 104 aus',
            ) +
            '">' +
            (output
              ? output.ca +
                ' / ' +
                output.ioa +
                ' · T' +
                esc(typeInfo[output.type]?.id || output.type)
              : '—') +
            (p.write?.enabled
              ? '<small>Befehl: ' +
                esc(p.write.ca) +
                ' / ' +
                esc(p.write.ioa) +
                ' · T' +
                esc(GatewayIecWrite.types[p.write.type]?.id) +
                '</small>'
              : '') +
            '</td><td class="point-actions"><span class="point-action-buttons"><button data-edit="points" data-id="' +
            esc(p.id) +
            '" title="Datenpunkt bearbeiten" aria-label="Datenpunkt bearbeiten: ' +
            esc(p.name) +
            '">✎</button><button data-copy-point="' +
            esc(p.id) +
            '" title="Datenpunkt kopieren" aria-label="Datenpunkt kopieren: ' +
            esc(p.name) +
            '">⧉</button><button class="danger" data-delete="points" data-id="' +
            esc(p.id) +
            '" title="Datenpunkt entfernen" aria-label="Datenpunkt entfernen: ' +
            esc(p.name) +
            '">×</button></span></td></tr>'
          );
        }),
      ) +
      '</div>'
    );
  }
  function deviceCards(list) {
    return list
      .map((d) => {
        const count = pointsForDevice(d.id).length,
          opened = expandedDevices.has(d.id),
          status = state.devices[d.id];
        return (
          '<section class="device-card compact-card" data-device-card="' +
          esc(d.id) +
          '" data-order-device="' +
          esc(d.id) +
          '"><details class="device-details" data-device="' +
          esc(d.id) +
          '" ' +
          (opened ? 'open' : '') +
          '><summary><span class="device-row-name" title="' +
          esc(d.name) +
          '">' +
          GatewayOrderingUI.controls('devices', d) +
          esc(d.name) +
          '</span><span class="device-row-address mono">' +
          esc(d.host) +
          ':' +
          d.port +
          '<small title="' +
          esc('Unit ' + d.unitId + (d.mqttPrefix ? ' · MQTT-Präfix: ' + d.mqttPrefix : '')) +
          '">' +
          esc(d.mqttPrefix || 'Unit ' + d.unitId) +
          '</small></span><span class="device-row-count">' +
          count +
          ' Werte</span>' +
          badge(d.enabled ? status?.status || 'nicht aktiv' : 'deaktiviert') +
          '<span class="device-row-actions">' +
          actions('devices', d.id) +
          '<button data-status="' +
          esc(d.id) +
          '" title="Verbindungsstatus als Datenpunkt">Status</button><button data-profile-create data-device="' +
          esc(d.id) +
          '">Profil</button></span></summary><div class="device-meta"><span>Takt: <b>' +
          d.interval +
          ' ms</b></span><span>Timeout: <b>' +
          d.timeout +
          ' ms</b></span><span>MQTT: <b class="mono">' +
          esc(d.mqttPrefix || 'ohne Präfix') +
          '</b></span>' +
          (status?.durationMs !== undefined
            ? '<span>' + status.durationMs + ' ms · ' + status.requests + ' Anfragen</span>'
            : '') +
          '<button class="primary" data-add="points" data-device="' +
          esc(d.id) +
          '">+ Datenpunkt</button><button data-paste-point="' +
          esc(d.id) +
          '" ' +
          (!pointClipboard ? 'disabled' : '') +
          ' title="Kopierten Datenpunkt hier als neuen Punkt einfügen">Einfügen</button></div>' +
          (status?.detail ? '<p class="device-error">' + esc(status.detail) + '</p>' : '') +
          '<div class="device-points">' +
          (opened ? devicePoints(d) : '') +
          '</div></details></section>'
        );
      })
      .join('');
  }
  function filteredDevices() {
    return GatewayDeviceSearch.filter(config.devices, deviceQuery, pointsByDevice);
  }
  function deviceSearchResults(list) {
    return (
      deviceCards(list) ||
      (config.devices.length
        ? '<div class="device-search-empty">Keine passenden Geräte. Suche nach Name, IP, MQTT-Präfix oder Topic.</div>'
        : empty('devices', 'Noch keine Geräte', 'Lege ein Modbus-Gerät an.'))
    );
  }
  function updateDeviceSearch() {
    const list = filteredDevices(),
      results = $('#device-results');
    if (results) results.innerHTML = deviceSearchResults(list);
    const count = $('#device-result-count');
    if (count) count.textContent = list.length + ' / ' + config.devices.length + ' Geräte';
    const clear = $('[data-clear-device-search]');
    if (clear) clear.disabled = !deviceQuery;
  }
  function devices() {
    const list = filteredDevices();
    return (
      toolbar(
        'devices',
        GatewayOrderingUI.enabled()
          ? 'Am Griff ⠿ ziehen und an der Markierung ablegen. Danach „Änderungen aktivieren“. Liveanzeige nach dem Sortieren wieder aktiv.'
          : 'Gerät aufklappen, um Datenpunkte zu bearbeiten.',
        `<button data-order-toggle aria-pressed="${GatewayOrderingUI.enabled()}">${GatewayOrderingUI.enabled() ? 'Sortieren beenden' : 'Sortieren starten'}</button>`,
      ) +
      '<div class="device-filter"><input type="search" id="device-search" aria-label="Geräte nach Name, IP oder MQTT-Präfix suchen" placeholder="Name, IP, MQTT-Präfix oder Topic suchen …" value="' +
      esc(deviceQuery) +
      '" autocomplete="off"><span id="device-result-count">' +
      list.length +
      ' / ' +
      config.devices.length +
      ' Geräte</span><button data-clear-device-search ' +
      (!deviceQuery ? 'disabled' : '') +
      '>Zurücksetzen</button></div><div id="device-results">' +
      deviceSearchResults(list) +
      '</div>'
    );
  }

  return { render: devices, points: devicePoints, updateSearch: updateDeviceSearch };
})();

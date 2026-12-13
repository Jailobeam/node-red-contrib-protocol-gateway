'use strict';
const GatewayForms = (() => {
  function addressList() {
    return (
      '<datalist id="gateway-local-addresses">' +
      (gatewayMeta.interfaces || [])
        .map(
          (i) =>
            '<option value="' +
            esc(i.address) +
            '">' +
            esc(i.name) +
            ' · ' +
            esc(i.netmask) +
            '</option>',
        )
        .join('') +
      '</datalist>'
    );
  }
  function localAddressField(key, label, value, hint) {
    return field(key, label, value, 'text', hint).replace(
      '<input ',
      '<input list="gateway-local-addresses" ',
    );
  }
  function openNetworkForm() {
    editing = { network: true };
    $('#dialog-title').textContent = 'Modbus/MQTT: lokale Quell-IP';
    $('#fields').innerHTML =
      '<div class="grid">' +
      localAddressField(
        'clientAddress',
        'Lokale Quell-IP für Modbus und MQTT',
        config.network?.clientAddress || '',
        'IP der Modbus/MQTT-Schnittstelle wählen. Leer: automatische Auswahl durch die Routingtabelle.',
      ) +
      '</div>' +
      addressList();
    $('#form-error').textContent = '';
    $('#dialog').showModal();
  }
  function routeFields(prefix, r) {
    let bytes = { high: '', middle: '', low: '' };
    try {
      bytes = GatewayIecAddress.split(r.ioa);
    } catch {}
    const structured =
      '<div class="ioa-fields" data-address-group data-address-kind="ioa" data-ioa-prefix="' +
      esc(prefix) +
      '">' +
      GatewayAddressMode.choice('ioa') +
      field(prefix + '.ioa', 'IOA (0–16777215)', r.ioa, 'number').replace(
        '<label ',
        '<label data-address-view="number" ',
      ) +
      [
        ['high', 'High'],
        ['middle', 'Middle'],
        ['low', 'Low'],
      ]
        .map(
          ([key, label]) =>
            '<label class="field" data-address-view="structured">IOA ' +
            label +
            ' (0–255)<input id="ioa-' +
            (prefix === 'write' ? 'write-' : '') +
            key +
            '" data-ioa-byte="' +
            key +
            '" type="number" min="0" max="255" step="1" required value="' +
            bytes[key] +
            '"></label>',
        )
        .join('') +
      '<div class="ioa-hint">Die Adresse bleibt beim Umschalten erhalten.</div></div>';
    return (
      select(prefix + '.connection', 'IEC-104-Server', r.connection, choices(config.iec)) +
      GatewayCaFields.render(
        prefix + '.ca',
        r.ca,
        'Gemeinsame Stationsadresse; getrennt von der IOA.',
      ) +
      structured +
      select(
        prefix + '.type',
        prefix === 'write' ? 'Befehlstyp (Typkennung)' : 'Meldetyp (Typkennung)',
        r.type,
        prefix === 'write'
          ? Object.entries(GatewayIecWrite.types).map(([key, t]) => [
              key,
              'T' + t.id + ' – ' + t.label,
            ])
          : types,
      ) +
      (prefix === 'write'
        ? ''
        : '<div class="span2" data-double>' +
          select(
            prefix + '.doubleMode',
            'Wertzuordnung der Doppelmeldung',
            r.doubleMode || 'direct',
            [
              ['direct', 'Registerwert 0–3 direkt übernehmen'],
              ['boolean', '0 / false → AUS (1), ungleich 0 / true → EIN (2)'],
            ],
          ) +
          '<p class="sub">0 = Zwischenstellung · 1 = AUS · 2 = EIN · 3 = unbestimmte Stellung.</p></div>')
    );
  }
  function syncIoaInput(target) {
    const group =
      target?.closest?.('.ioa-fields') ||
      Array.from(document.querySelectorAll('.ioa-fields')).find(
        (g) => target?.name === g.dataset.ioaPrefix + '.ioa',
      );
    if (!group) return;
    const f = $('#form'),
      numeric = f.elements[group.dataset.ioaPrefix + '.ioa'];
    if (!numeric) return;
    const inputs = ['high', 'middle', 'low'].map((k) =>
      group.querySelector('[data-ioa-byte="' + k + '"]'),
    );
    if (target === numeric) {
      try {
        const bytes = GatewayIecAddress.split(numeric.value);
        inputs.forEach((input, i) => (input.value = Object.values(bytes)[i]));
        numeric.setCustomValidity('');
      } catch (e) {
        if (!numeric.value) inputs.forEach((input) => (input.value = ''));
        numeric.setCustomValidity(e.message);
      }
    } else if (target?.hasAttribute('data-ioa-byte')) {
      try {
        numeric.value = GatewayIecAddress.join(...inputs.map((input) => input.value));
        numeric.setCustomValidity('');
      } catch (e) {
        numeric.setCustomValidity(e.message);
      }
    }
  }
  function checkIoaForm() {
    const f = $('#form');
    GatewayCaFields.validate(f);
    for (const group of document.querySelectorAll('.ioa-fields')) {
      if (!f.elements[group.dataset.ioaPrefix + '.enabled']?.checked) continue;
      const numeric = f.elements[group.dataset.ioaPrefix + '.ioa'];
      const joined = GatewayIecAddress.join(
        ...['high', 'middle', 'low'].map(
          (k) => group.querySelector('[data-ioa-byte="' + k + '"]').value,
        ),
      );
      GatewayIecAddress.split(numeric.value);
      if (joined !== Number(numeric.value))
        throw Error('IOA und High/Middle/Low passen nicht zusammen');
    }
  }
  function pastePoint(deviceId) {
    if (!pointClipboard) return;
    try {
      const copied = GatewayPointCopy.create(config, pointClipboard, deviceId, uid);
      openForm('points', undefined, deviceId, undefined, copied);
      editing.isCopy = true;
      $('#dialog-title').textContent = 'Kopie als neuen Datenpunkt anlegen';
      $('#form button[type="submit"]').textContent = 'Als neuen Datenpunkt speichern';
      $('#fields').insertAdjacentHTML(
        'afterbegin',
        '<div class="hint">Neue Kopie: IOA und gegebenenfalls MQTT-Topic wurden auf freie Werte vorgeschlagen. Vor dem Aktivieren prüfen.</div>',
      );
    } catch (e) {
      message(e.message, true);
    }
  }
  function defaults(list) {
    const common = { id: uid(), name: '', enabled: true };
    return {
      ...common,
      ...{
        devices: {
          host: '',
          port: 502,
          unitId: 1,
          interval: 1000,
          timeout: 2000,
          batchReads: true,
          mqttPrefix: '',
        },
        brokers: { url: 'mqtt://', username: '', clientId: '' },
        iec: { role: 'server', host: '0.0.0.0', port: 2404 },
        points: {
          source: 'modbus',
          device: config.devices[0]?.id || '',
          address: 0,
          fc: 3,
          dataType: 'uint16',
          order: 'ABCD',
          scale: 1,
          offset: 0,
          unit: '',
          formula: '',
          decimals: '',
          mqtt: {
            enabled: false,
            broker: config.brokers[0]?.id || '',
            topic: '',
            qos: 0,
            retain: false,
            format: 'json',
          },
          output: {
            enabled: false,
            connection: config.iec.find((i) => i.role === 'server')?.id || '',
            ca: 1,
            ioa: 1,
            type: 'M_ME_NC_1',
          },
        },
      }[list],
    };
  }
  function openForm(list, id, deviceId, source, preset) {
    $('#form button[type="submit"]').textContent = 'Übernehmen';
    const obj = structuredClone(preset || config[list].find((x) => x.id === id) || defaults(list));
    if (list === 'points') {
      obj.write = {
        enabled: false,
        connection: obj.output?.connection || config.iec[0]?.id || '',
        ca: obj.output?.ca || 1,
        ioa: obj.output?.ioa ?? 1,
        type: 'C_SE_NC_1',
        mode: 'direct',
        formula: '',
        fc:
          obj.fc === 1
            ? 5
            : ['bool', 'uint8', 'int8', 'int8extended', 'uint16', 'int16'].includes(obj.dataType)
              ? 6
              : 16,
        min: '',
        max: '',
        readbackDelayMs: 0,
        tolerance: 0,
        ...obj.write,
      };
      if (!id) {
        obj.device = deviceId;
        if (source === 'connection') {
          obj.source = 'connection';
          obj.name = 'Verbunden';
          obj.output.type = 'M_SP_NA_1';
          obj.mqtt.topic = 'Verbunden';
        }
      }
      if (!config.devices.some((d) => d.id === obj.device)) {
        page = 'devices';
        render();
        message('Lege den Datenpunkt direkt unter seinem Modbus-Gerät an.');
        return;
      }
    }
    editing = { list, obj };
    $('#dialog-title').textContent =
      `${id ? 'Bearbeiten' : 'Neu'}: ${list === 'devices' ? 'Modbus-Gerät' : list === 'points' ? 'Datenpunkt' : list === 'brokers' ? 'MQTT-Broker' : 'IEC-104-Verbindung'}`;
    $('#form-error').textContent = '';
    let html = `<div class="checkline">${check('enabled', 'Aktiviert', obj.enabled)}</div><div class="grid">${field('name', 'Name', obj.name)}`;
    if (list === 'devices')
      html +=
        field('host', 'IP-Adresse / Hostname', obj.host) +
        field('port', 'TCP-Port', obj.port, 'number') +
        field('unitId', 'Unit-ID', obj.unitId, 'number') +
        field('interval', 'Abfrageintervall (ms)', obj.interval, 'number') +
        field('timeout', 'Timeout (ms)', obj.timeout, 'number') +
        field(
          'mqttPrefix',
          'MQTT-Präfix für dieses Gerät',
          obj.mqttPrefix || '',
          'text',
          'Beispiel: Test/test/ + Datenpunkt-Topic L1 → Test/test/L1',
        ) +
        '<div>' +
        check(
          'batchReads',
          'Zusammenhängende Register gemeinsam abfragen',
          obj.batchReads !== false,
        ) +
        '</div>';
    if (list === 'brokers')
      html +=
        field('url', 'Broker-URL', obj.url, 'text', 'mqtt://192.0.2.20:1883 oder mqtts://…:8883') +
        field('username', 'Benutzername', obj.username) +
        field(
          'password',
          'Passwort',
          '',
          'password',
          obj.hasPassword ? 'Leer lassen, um das hinterlegte Passwort zu behalten.' : '',
        ) +
        field('clientId', 'Client-ID (optional)', obj.clientId) +
        `<div>${check('clearPassword', 'Passwort entfernen', false)}</div>`;
    if (list === 'iec')
      html +=
        localAddressField(
          'host',
          'IEC-104: lokale Bind-Adresse',
          obj.host,
          'IP der IEC-104-Schnittstelle. 0.0.0.0 lauscht auf allen Schnittstellen.',
        ) + field('port', 'TCP-Port', obj.port, 'number');
    if (list === 'points')
      html +=
        select('source', 'Datenquelle', obj.source, [
          ['modbus', 'Modbus-Register'],
          ['connection', 'Gerätestatus: 1 = erreichbar, 0 = gestört'],
        ]) +
        field('unit', 'Einheit (optional)', obj.unit) +
        field('scale', 'Faktor', obj.scale, 'number') +
        field('offset', 'Offset', obj.offset, 'number') +
        '<div class="formula-field">' +
        field(
          'formula',
          'Formel (optional)',
          obj.formula || '',
          'text',
          'x = Wert nach Faktor/Offset. Beispiel: clamp(map(x, 4000, 20000, 0, 100), 0, 100). Dezimalpunkt verwenden.',
        ) +
        '<button type="button" data-formula-help>Formelhilfe &amp; Beispiele</button></div>' +
        select('decimals', 'Nachkommastellen', obj.decimals ?? '', [
          ['', 'Automatisch / nicht runden'],
          ...Array.from({ length: 11 }, (_, n) => [n, String(n)]),
        ]) +
        '</div><section class="form-section" data-source="modbus"><h3>Modbus-Eingang</h3><div class="grid">' +
        '<div class="field device-assignment"><span>Zugeordnetes Gerät</span><strong>' +
        esc(name('devices', obj.device)) +
        '</strong><small>Der Datenpunkt wird unter diesem Gerät gespeichert.</small></div>' +
        field('address', 'Registeradresse (0-basiert)', obj.address, 'number') +
        select('fc', 'Funktionscode', obj.fc, [
          [1, 'FC 1 – Coils'],
          [2, 'FC 2 – Discrete Inputs'],
          [3, 'FC 3 – Holding Registers'],
          [4, 'FC 4 – Input Registers'],
        ]) +
        '<label class="field span2">Modbus-Datenformat<select id="modbus-format">' +
        GatewayModbusFormats.options
          .map(
            ([value, label]) =>
              '<option value="' +
              value +
              '" ' +
              (value === GatewayModbusFormats.key(obj.dataType, obj.order) ? 'selected' : '') +
              '>' +
              label +
              '</option>',
          )
          .join('') +
        '</select><small>Datentyp und Byte-Reihenfolge gemeinsam wählen. String-Formate erhalten Text/Ziffern unverändert; für MQTT/Node-RED, ohne Formel, Rundung oder IEC-104-Ausgabe.</small></label><input type="hidden" name="dataType" value="' +
        esc(obj.dataType) +
        '"><input type="hidden" name="order" value="' +
        esc(obj.order) +
        '"><label class="field" data-string-length>String-Länge (16-Bit-Register)<input name="registerCount" type="number" min="1" max="125" step="1" required value="' +
        (obj.registerCount ?? 8) +
        '"><small>1–125 Register. 8-Bit-Text: bis zu 2 Zeichen/Register, String 16 Bit: 1 UTF-16-Codeeinheit/Register. Null beendet den Text.</small></label>' +
        '</div></section><section class="form-section"><h3>' +
        check('mqtt.enabled', 'An MQTT weiterleiten', obj.mqtt.enabled) +
        '</h3><div class="grid" data-toggle="mqtt.enabled">' +
        select('mqtt.broker', 'MQTT-Broker', obj.mqtt.broker, choices(config.brokers)) +
        field(
          'mqtt.topic',
          'MQTT-Topic / Suffix',
          obj.mqtt.topic,
          'text',
          'Wird an das Geräte-Präfix angehängt. Leer = Datenpunktname.',
        ) +
        '<div class="field"><span>Vollständiger MQTT-Topic</span><strong class="mono" id="mqtt-topic-preview"></strong></div>' +
        select('mqtt.qos', 'QoS', obj.mqtt.qos, [
          [0, '0 – höchstens einmal'],
          [1, '1 – mindestens einmal'],
          [2, '2 – genau einmal'],
        ]) +
        select(
          'mqtt.format',
          'Nachrichtenformat',
          obj.mqtt.format,
          GatewayMqttFormats.choices(config),
        ) +
        '<div class="field"><small>Eigene JSON-Vorlagen unter MQTT-Nachrichtenformate erstellen. MeasureValue verwendet Europe/Berlin mit Sommer-/Winterzeit.</small><button type="button" data-message-preview>Nachrichtenvorschau</button></div>' +
        `<div>${check('mqtt.retain', 'Retain', obj.mqtt.retain)}</div>` +
        '</div></section><section class="form-section"><h3>' +
        check('output.enabled', 'Als IEC 104 bereitstellen', obj.output.enabled) +
        '</h3><div class="grid" data-toggle="output.enabled">' +
        routeFields('output', obj.output, 'server') +
        '</div></section><section class="form-section" data-source="modbus"><h3>' +
        check(
          'write.enabled',
          'IEC-104-Befehle auf dieses Modbus-Register schreiben',
          obj.write.enabled,
        ) +
        '</h3><div class="grid" data-toggle="write.enabled">' +
        '<p class="span2 sub">Schreibt auf dieselbe Registeradresse mit dem oben gewählten Datentyp und der Bytefolge. Nur Coils und Holding-Register sind schreibbar. Nach jedem Auftrag wird zurückgelesen. Doppelbefehle: AUS (1) → x = 0, EIN (2) → x = 1.</p>' +
        routeFields('write', obj.write) +
        select('write.mode', 'Befehlsverfahren', obj.write.mode, [
          ['direct', 'Direkt ausführen'],
          ['select', 'Auswählen und Ausführen (Auswahl 30 s gültig)'],
        ]) +
        select('write.fc', 'Modbus-Schreibfunktion', obj.write.fc, [
          [5, 'FC 5 – Einzelne Coil'],
          [6, 'FC 6 – Ein Holding-Register'],
          [16, 'FC 16 – Mehrere Holding-Register'],
        ]) +
        field(
          'write.formula',
          'Schreibformel (optional)',
          obj.write.formula,
          'text',
          'x = IEC-Sollwert. Ergebnis = Modbus-Rohwert, ohne Lesefaktor/Offset. Beispiel: x * 10 oder round(x * 100). Leer = unverändert.',
        ) +
        field('write.min', 'IEC-Sollwert Minimum (optional)', obj.write.min, 'number') +
        field('write.max', 'IEC-Sollwert Maximum (optional)', obj.write.max, 'number') +
        field(
          'write.readbackDelayMs',
          'Wartezeit vor Rücklesen (ms, 0–5000)',
          obj.write.readbackDelayMs,
          'number',
        ) +
        field(
          'write.tolerance',
          'Rücklesetoleranz (Modbus-Rohwert, ≥ 0)',
          obj.write.tolerance,
          'number',
        ) +
        '<p class="span2 sub">Ausführung wird erst nach erfolgreichem Rücklesen bestätigt. Bei Abweichung wird der tatsächlich gelesene Wert gemeldet und der Schreibauftrag als fehlgeschlagen protokolliert. Schreibaufträge werden nicht automatisch wiederholt.</p>';
    html += '</div>';
    if (list === 'points') html += '</section>';
    $('#fields').innerHTML = html + addressList();
    updateVisibility();
    $('#dialog').showModal();
  }
  function updateTopicPreview() {
    const preview = $('#mqtt-topic-preview');
    if (!preview || !editing?.obj) return;
    const f = $('#form');
    preview.textContent = GatewayTopics.topic(
      config.devices.find((d) => d.id === editing.obj.device),
      {
        name: f.elements.name?.value || '',
        mqtt: { topic: f.elements['mqtt.topic']?.value || '' },
      },
    );
  }
  function updateVisibility(event) {
    const f = $('#form');
    if (f.elements['output.ioa']) {
      const i = f.elements['output.ioa'];
      i.required = !!f.elements['output.enabled']?.checked;
      i.min = '0';
      i.max = '16777215';
      i.step = '1';
    }
    if (f.elements['output.ca']) {
      const c = f.elements['output.ca'];
      c.required = !!f.elements['output.enabled']?.checked;
      c.min = '1';
      c.max = '65534';
      c.step = '1';
    }
    if (
      event?.target?.name === 'source' &&
      f.elements.source?.value === 'connection' &&
      f.elements['output.type']?.value === 'M_ME_NC_1'
    )
      f.elements['output.type'].value = 'M_SP_NA_1';
    document.querySelectorAll('[data-source]').forEach((el) => {
      el.hidden = f.elements.source?.value !== el.dataset.source;
      el.querySelectorAll('input,select').forEach((input) => (input.disabled = el.hidden));
    });
    updateTopicPreview();
    document.querySelectorAll('[data-double]').forEach((el) => {
      el.hidden = typeInfo[f.elements['output.type']?.value]?.kind !== 'double';
    });
    document.querySelectorAll('[data-toggle]').forEach((el) => {
      const enabled =
        f.elements[el.dataset.toggle]?.checked && !el.closest('[data-source]')?.hidden;
      el.style.opacity = enabled ? '1' : '.45';
      el.querySelectorAll('input,select').forEach((i) => (i.disabled = !enabled));
    });
    const length = document.querySelector('[data-string-length]');
    if (length) {
      const show = GatewayModbusFormats.needsLength(f.elements.dataType?.value);
      length.hidden = !show;
      length.querySelector('input').disabled = !show || f.elements.source?.value !== 'modbus';
    }
    GatewayAddressMode.refresh();
  }
  $('#form').addEventListener('change', (event) => {
    if (editing?.profileAction) ProfileUI.change(event);
    else {
      if (event.target.id === 'modbus-format') {
        const format = GatewayModbusFormats.parse(event.target.value);
        $('#form').elements.dataType.value = format.dataType;
        $('#form').elements.order.value = format.order;
      }
      updateVisibility(event);
    }
  });
  $('#form').addEventListener('input', (event) => {
    if (editing?.profileAction) ProfileUI.preview(event);
    else {
      syncIoaInput(event.target);
      GatewayCaFields.sync(event.target);
      updateTopicPreview();
    }
  });
  $('#form').addEventListener('submit', (event) => {
    event.preventDefault();
    if (editing?.network) {
      config.network = { clientAddress: $('#form').elements.clientAddress.value.trim() };
      setDirty();
      $('#dialog').close();
      render();
      return;
    }
    if (editing?.profileAction) {
      ProfileUI.submit();
      return;
    }
    const { list, obj } = editing,
      copy = structuredClone(obj);
    for (const input of $('#fields').querySelectorAll('[name]')) {
      if (input.disabled) continue;
      let v =
        input.type === 'checkbox'
          ? input.checked
          : input.type === 'number'
            ? Number(input.value)
            : input.value;
      if (input.name === 'password' && !v) continue;
      if (input.name === 'clearPassword') continue;
      if (['fc', 'mqtt.qos'].includes(input.name)) v = Number(v);
      if (input.name === 'decimals') v = v === '' ? '' : Number(v);
      if (['write.fc'].includes(input.name)) v = Number(v);
      if (['output.ca', 'output.ioa', 'write.ca', 'write.ioa'].includes(input.name)) v = Number(v);
      if (['write.min', 'write.max'].includes(input.name) && input.value === '') v = '';
      const parts = input.name.split('.');
      let t = copy;
      while (parts.length > 1) t = t[parts.shift()];
      t[parts[0]] = v;
    }
    if (list === 'points') {
      try {
        GatewayFormula.compile(copy.formula);
        if (copy.source !== 'modbus') copy.write.enabled = false;
        GatewayIecWrite.validate(copy, config.iec);
        checkIoaForm();
        if (copy.source === 'modbus' && GatewayModbusFormats.isText(copy.dataType)) {
          if (
            copy.scale !== 1 ||
            copy.offset !== 0 ||
            String(copy.formula || '').trim() ||
            !(copy.decimals === undefined || copy.decimals === null || copy.decimals === '') ||
            copy.output?.enabled
          )
            throw Error(
              'String-Formate: Faktor 1, Offset 0, keine Formel/Rundung und keine IEC-104-Ausgabe verwenden.',
            );
        }
      } catch (e) {
        $('#form-error').textContent = e.message;
        return;
      }
    }
    if (!copy.name.trim()) {
      $('#form-error').textContent = 'Bitte einen Namen eingeben.';
      return;
    }
    if (list === 'brokers' && $('#form').elements.clearPassword.checked) copy.password = '';

    if (list === 'devices') expandedDevices.add(copy.id);
    if (list === 'points') expandedDevices.add(copy.device);
    const idx = config[list].findIndex((x) => x.id === copy.id);
    if (idx < 0) config[list].push(copy);
    else config[list][idx] = copy;
    setDirty();
    $('#dialog').close();
    render();
  });
  $('#close').onclick = $('#cancel').onclick = () => $('#dialog').close();

  return { open: openForm, pastePoint, openNetwork: openNetworkForm };
})();

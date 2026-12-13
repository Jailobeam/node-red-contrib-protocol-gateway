'use strict';
const ProfileUI = (() => {
  const expandedProfiles = new Set();
  const profiles = () => config.profiles || (config.profiles = []);
  const listOptions = (list) => [['', 'Nicht verwenden'], ...list.map((x) => [x.id, x.name])];
  const get = (n) => $('#form').elements.namedItem(n);
  const val = (n) => get(n)?.value || '';
  const number = (n) => Number(val(n));
  function render() {
    const header = `<div class="toolbar"><div><h2>Geräteprofile</h2><p>Modbus-Gerät einmal einrichten und mit anderer IP sowie eigenen Topics wiederverwenden.</p></div><div class="toolbar-actions"><button data-profile-transfer-menu>Import / Export</button><button class="primary" data-profile-create>+ Profil erstellen</button></div></div><p class="sub">Profile als JSON im Texteditor oder als CSV in Excel/LibreOffice gesammelt bearbeiten. <a href="api/profiles/example" download>JSON-Beispiel</a> · <a href="api/profiles/example.csv" download>CSV-Beispiel</a></p>`;
    const cards = profiles()
      .map(
        (p) =>
          '<section class="device-card compact-card profile-card"><details class="profile-details" data-profile="' +
          esc(p.id) +
          '" ' +
          (expandedProfiles.has(p.id) ? 'open' : '') +
          '><summary><span class="profile-row-name" title="' +
          esc(p.name) +
          '">' +
          esc(p.name) +
          '</span><span class="profile-row-prefix mono" title="' +
          esc(p.topicPrefix || 'ohne Präfix') +
          '">' +
          esc(p.topicPrefix || 'ohne Präfix') +
          '</span><span class="profile-row-count">' +
          p.points.length +
          ' Werte</span><span class="profile-row-actions"><button data-profile-edit="' +
          esc(p.id) +
          '">Bearbeiten</button><button class="primary" data-profile-load="' +
          esc(p.id) +
          '">Als Gerät laden</button><button data-profile-export-menu="' +
          esc(p.id) +
          '">Exportieren</button><button class="danger" data-profile-delete="' +
          esc(p.id) +
          '">Entfernen</button></span></summary><div class="profile-body">' +
          (expandedProfiles.has(p.id) ? contents(p) : '') +
          '</div></details></section>',
      )
      .join('');
    return (
      header +
      (cards ||
        '<div class="card empty"><div class="empty-mark">▧</div><h3>Noch keine Profile</h3><p>Wähle ein eingerichtetes Modbus-Gerät als Vorlage.<br>Seine Register und Datenpunkte werden in das Profil kopiert.</p><button class="primary" data-profile-create>+ Profil aus Gerät erstellen</button></div>') +
      '<div class="hint">Beim Laden wird ein neues Gerät mit eigenen Datenpunkten erstellt. IP-Adresse und Verbindungen werden für jede Kopie gewählt. Profile enthalten keine Broker-Passwörter. Bereits angelegte Geräte bleiben unabhängige Kopien.</div>'
    );
  }
  function contents(p) {
    return (
      '<div class="device-meta"><span>Port <b>' +
      p.device.port +
      '</b> · Unit-ID <b>' +
      p.device.unitId +
      '</b></span><span>Takt: <b>' +
      p.device.interval +
      ' ms</b></span><span>Timeout: <b>' +
      p.device.timeout +
      ' ms</b></span>' +
      (p.description ? '<span class="profile-description">' + esc(p.description) + '</span>' : '') +
      '</div><div class="dense-points profile-points">' +
      table(
        ['Datenpunkt', 'Quelle', 'Modbus-Datenformat', 'Topic im Profil', 'IEC: ASDU / IOA · Typ'],
        p.points.map((point) => {
          const type =
              GatewayModbusFormats.options.find(
                ([key]) => key === GatewayModbusFormats.key(point.dataType, point.order),
              )?.[1] || point.dataType,
            source =
              point.source === 'connection' ? 'Status' : 'FC' + point.fc + ' · ' + point.address,
            iec = point.output.enabled
              ? point.output.ca +
                ' / ' +
                point.output.ioa +
                ' · T' +
                (typeInfo[point.output.type]?.id || point.output.type) +
                ' · Region/Station ' +
                Object.values(GatewayIecAddress.splitCa(point.output.ca)).join('/')
              : '—',
            topic = point.mqtt.enabled ? point.mqtt.topic || point.name : '—';
          return (
            '<tr><td class="point-name" title="' +
            esc(point.name + (point.unit ? ' · ' + point.unit : '')) +
            '">' +
            esc(point.name) +
            (point.unit ? ' <span class="point-unit">' + esc(point.unit) + '</span>' : '') +
            '</td><td class="point-source">' +
            esc(source) +
            '</td><td class="profile-format" title="' +
            esc(
              type +
                ' · Faktor ' +
                point.scale +
                ' · Offset ' +
                point.offset +
                (point.formula ? ' · Formel ' + point.formula : ''),
            ) +
            '">' +
            esc(point.source === 'connection' ? '0 / 1' : type) +
            '</td><td class="point-topic mono" title="' +
            esc(topic) +
            '">' +
            esc(topic) +
            '</td><td class="point-iec mono" title="' +
            esc(iec + (point.output.enabled ? ' · ' + typeLabel(point.output.type) : '')) +
            '">' +
            esc(iec) +
            '</td></tr>'
          );
        }),
      ) +
      '</div>'
    );
  }
  document.addEventListener(
    'toggle',
    (event) => {
      const el = event.target;
      if (!el.isConnected || !el.matches?.('.profile-details')) return;
      if (el.open) {
        expandedProfiles.add(el.dataset.profile);
        const p = profiles().find((p) => p.id === el.dataset.profile);
        if (p) el.querySelector('.profile-body').innerHTML = contents(p);
      } else {
        expandedProfiles.delete(el.dataset.profile);
        el.querySelector('.profile-body').innerHTML = '';
      }
    },
    true,
  );
  function dialog(action, title, html, profile) {
    $('#form button[type="submit"]').textContent = 'Übernehmen';
    editing = { profileAction: action, profile };
    $('#dialog-title').textContent = title;
    $('#fields').innerHTML = html;
    $('#form-error').textContent = '';
    $('#dialog').showModal();
    preview();
  }
  function create(sourceId) {
    if (!config.devices.length) {
      page = 'devices';
      renderApp();
      message('Lege zuerst ein Modbus-Gerät und dessen Datenpunkte an.');
      return;
    }
    const device = config.devices.find((d) => d.id === sourceId) || config.devices[0];
    const prefix =
      device.mqttPrefix ??
      GatewayProfiles.commonPrefix(config.points.filter((p) => p.device === device.id));
    dialog(
      'create',
      'Profil aus Modbus-Gerät erstellen',
      '<div class="grid">' +
        select('profileSource', 'Quellgerät', device.id, choices(config.devices)) +
        field('profileName', 'Profilname', device.name + ' – Profil') +
        field('profileDescription', 'Beschreibung (optional)', '') +
        field(
          'profilePrefix',
          'Topic-Präfix des Quellgeräts',
          prefix,
          'text',
          'Präfix für die Topics neuer Gerätekopien. Beim Laden kannst du es ersetzen.',
        ) +
        '</div><div class="hint">Die Geräteparameter und alle Datenpunkte werden als unabhängige Vorlage übernommen. IP-Adresse und Zugangsdaten werden nicht in das Profil kopiert.</div>',
    );
  }
  function addressFields(p, i, offset) {
    const ioa = p.output.ioa + offset,
      parts = GatewayIecAddress.split(ioa);
    return (
      '<div class="ioa-fields profile-ioa" data-address-group data-address-kind="ioa">' +
      GatewayAddressMode.choice('ioa') +
      '<label class="field" data-address-view="number">IOA (0–16777215)<input type="number" name="pointIoa-' +
      i +
      '" data-profile-address="' +
      i +
      '" data-part="ioa" min="0" max="16777215" step="1" value="' +
      ioa +
      '"></label>' +
      ['high', 'middle', 'low']
        .map(
          (k) =>
            '<label class="field" data-address-view="structured">IOA ' +
            { high: 'High', middle: 'Middle', low: 'Low' }[k] +
            ' (0–255)<input type="number" data-profile-address="' +
            i +
            '" data-part="' +
            k +
            '" min="0" max="255" step="1" value="' +
            parts[k] +
            '"></label>',
        )
        .join('') +
      '<small class="ioa-hint">Die Adresse bleibt beim Umschalten erhalten.</small></div>'
    );
  }
  function topicRows(profile, load, offset = 0) {
    return profile.points
      .map(
        (p, i) =>
          '<div class="profile-point"><h3>' +
          esc(p.name) +
          '</h3><p class="sub">' +
          (p.source === 'connection'
            ? 'Status'
            : 'FC ' + p.fc + ' · Register ' + p.address + ' · ' + esc(p.dataType)) +
          ' · ' +
          esc(p.unit) +
          '</p><div class="grid">' +
          (load
            ? ''
            : '<div>' +
              check('pointMqtt-' + i, 'MQTT verwenden', p.mqtt.enabled) +
              '</div><div>' +
              check('pointIec-' + i, 'IEC 104 verwenden', p.output.enabled) +
              '</div>') +
          field('pointTopic-' + i, 'Topic / Suffix', p.mqtt.topic) +
          GatewayCaFields.render('pointCa-' + i, p.output.ca) +
          addressFields(p, i, p.output.enabled ? offset : 0) +
          '</div><div class="profile-preview"><span>MQTT: <code data-topic-preview="' +
          i +
          '"></code></span><span>IEC 104: <code data-ioa-preview="' +
          i +
          '"></code></span></div></div>',
      )
      .join('');
  }
  function addressInputs(i) {
    return [...document.querySelectorAll('[data-profile-address="' + i + '"]')];
  }
  function setAddress(i, ioa) {
    const parts = GatewayIecAddress.split(ioa);
    for (const el of addressInputs(i)) {
      el.value = el.dataset.part === 'ioa' ? ioa : parts[el.dataset.part];
      el.setCustomValidity('');
    }
  }
  function syncAddress(target) {
    if (!target?.hasAttribute('data-profile-address')) return;
    const i = target.dataset.profileAddress,
      inputs = addressInputs(i);
    try {
      const ioa =
        target.dataset.part === 'ioa'
          ? Number(target.value)
          : GatewayIecAddress.join(
              ...['high', 'middle', 'low'].map(
                (k) => inputs.find((el) => el.dataset.part === k).value,
              ),
            );
      if (target.value === '') throw Error('Bitte eine IOA eingeben');
      GatewayIecAddress.split(ioa);
      setAddress(i, ioa);
      $('#form-error').textContent = '';
    } catch (e) {
      target.setCustomValidity(e.message);
    }
  }
  function checkAddresses() {
    GatewayCaFields.validate();
    editing.profile.points.forEach((p, i) => {
      const enabled =
        editing.profileAction === 'load'
          ? !!val('loadIec') && p.output.enabled
          : get('pointIec-' + i)?.checked;
      if (!enabled) return;
      const inputs = addressInputs(i),
        n = get('pointIoa-' + i).value,
        joined = GatewayIecAddress.join(
          ...['high', 'middle', 'low'].map((k) => inputs.find((el) => el.dataset.part === k).value),
        );
      GatewayIecAddress.split(n);
      if (Number(n) !== joined)
        throw Error(p.name + ': IOA und High/Middle/Low stimmen nicht überein');
    });
  }
  function edit(profile) {
    dialog(
      'edit',
      'Profil bearbeiten',
      '<div class="grid">' +
        field('profileName', 'Profilname', profile.name) +
        field('profileDescription', 'Beschreibung (optional)', profile.description) +
        field('profilePrefix', 'Standard-Topic-Präfix', profile.topicPrefix) +
        '</div><div class="hint">Die Topics werden aus Präfix und dem jeweiligen Topic/Suffix zusammengesetzt. Die Registervorlage bleibt erhalten; Änderungen gelten für zukünftige Gerätekopien.</div>' +
        topicRows(profile, false),
      structuredClone(profile),
    );
  }
  function load(profile) {
    const d = profile.device,
      first = profile.points.find((p) => p.output.enabled),
      connection = first ? config.iec[0]?.id || '' : '';
    const broker = profile.points.some((p) => p.mqtt.enabled) ? config.brokers[0]?.id || '' : '';
    dialog(
      'load',
      'Neues Gerät aus Profil: ' + profile.name,
      '<div class="grid">' +
        field('newName', 'Neuer Gerätename', profile.name + ' 2') +
        field('newHost', 'Neue IP-Adresse / Hostname', '') +
        field('newPort', 'Modbus-TCP-Port', d.port, 'number') +
        field('newUnit', 'Unit-ID', d.unitId, 'number') +
        field('newInterval', 'Abfrageintervall (ms)', d.interval, 'number') +
        field('newTimeout', 'Timeout (ms)', d.timeout, 'number') +
        '<div>' +
        check('newEnabled', 'Gerät aktivieren', true) +
        '</div></div><section class="form-section"><h3>MQTT für das neue Gerät</h3><div class="grid">' +
        select('loadBroker', 'MQTT-Broker', broker, listOptions(config.brokers)) +
        field(
          'profilePrefix',
          'Topic-Präfix',
          profile.topicPrefix,
          'text',
          'Beispiel: energie/wechselrichter2. Pro Gerät ein eigenes Präfix verwenden.',
        ) +
        '</div></section><section class="form-section"><h3>IEC 104 für das neue Gerät</h3><div class="grid">' +
        select('loadIec', 'IEC-104-Server', connection, listOptions(config.iec)) +
        '</div>' +
        bulkAddressFields() +
        '</section><section class="form-section"><h3>Datenpunkte und Vorschau</h3>' +
        topicRows(profile, true) +
        '</section><div class="hint">„Übernehmen“ legt das neue Gerät als Entwurf an. Erst „Änderungen aktivieren“ startet seine Abfragen.</div>',
      structuredClone(profile),
    );
  }
  function bulkAddressFields() {
    return (
      '<fieldset class="ioa-fields profile-bulk-address"><legend>ASDU / IOA für alle IEC-Datenpunkte</legend>' +
      GatewayCaFields.render(
        'loadCa',
        '',
        'Optional: Nur ausgefüllte Teile werden übernommen. Leere Teile bleiben je Datenpunkt unverändert.',
        { partial: true },
      ) +
      '<div class="ioa-fields profile-ioa" data-address-group data-address-kind="ioa" data-address-optional data-bulk-ioa>' +
      GatewayAddressMode.choice('ioa') +
      '<label class="field" data-address-view="number">IOA für alle (optional)<input type="number" name="bulk-ioa" min="0" max="16777215" step="1" placeholder="unverändert"></label>' +
      ['high', 'middle', 'low']
        .map(
          (k) =>
            '<label class="field" data-address-view="structured">' +
            { high: 'High', middle: 'Middle', low: 'Low' }[k] +
            ' für alle (optional)<input type="number" name="bulk-' +
            k +
            '" min="0" max="255" step="1" placeholder="unverändert"></label>',
        )
        .join('') +
      '<small class="ioa-hint">Nur sichtbare, ausgefüllte Felder werden übernommen. Strukturiert können auch einzelne Teile ersetzt werden. Leer = unverändert.</small></div><button type="button" class="primary" data-profile-apply-address>ASDU / IOA übernehmen</button><span class="ioa-hint" id="profile-bulk-result" role="status"></span></fieldset>'
    );
  }
  function bulkFilled() {
    return [...document.querySelectorAll('[data-ca-name="loadCa"] input, [name^="bulk-"]')].some(
      (input) => input.value !== '' && !input.closest('[data-address-view]')?.hidden,
    );
  }
  function applyBulkAddress() {
    try {
      if (!val('loadIec')) throw Error('Zuerst einen IEC-104-Server auswählen');
      const parts = {},
        caParts = {};
      const ioaGroup = document.querySelector('[data-bulk-ioa]');
      if (GatewayAddressMode.structured(ioaGroup))
        for (const k of ['high', 'middle', 'low']) {
          const raw = val('bulk-' + k);
          if (raw !== '') {
            const value = Number(raw);
            if (!Number.isInteger(value) || value < 0 || value > 255)
              throw Error('High / Middle / Low: ganze Zahlen von 0 bis 255');
            parts[k] = value;
          }
        }
      else if (val('bulk-ioa') !== '')
        Object.assign(parts, GatewayIecAddress.split(val('bulk-ioa')));
      const group = document.querySelector('[data-ca-name="loadCa"]');
      if (GatewayAddressMode.structured(group))
        for (const k of ['region', 'station']) {
          const raw = group.querySelector('[data-ca-part="' + k + '"]').value;
          if (raw !== '') {
            const value = Number(raw);
            if (!Number.isInteger(value) || value < 0 || value > 255)
              throw Error('Region / Station: ganze Zahlen von 0 bis 255');
            caParts[k] = value;
          }
        }
      if (!GatewayAddressMode.structured(group) && val('loadCa') !== '') {
        const ca = Number(val('loadCa'));
        if (!Number.isInteger(ca) || ca < 1 || ca > 65534)
          throw Error('ASDU: ganze Zahl von 1 bis 65534');
        Object.assign(caParts, GatewayIecAddress.splitCa(ca));
      }
      if (!Object.keys(parts).length && !Object.keys(caParts).length)
        throw Error(
          'Mindestens einen ASDU- oder IOA-Teil ausfüllen; leere Teile bleiben unverändert',
        );
      const values = editing.profile.points.map((p, i) => {
        if (!p.output.enabled) return null;
        const ioa = { ...GatewayIecAddress.split(get('pointIoa-' + i).value), ...parts };
        const ca = { ...GatewayIecAddress.splitCa(get('pointCa-' + i).value), ...caParts };
        const value = GatewayIecAddress.joinCa(ca.region, ca.station);
        if (value < 1 || value > 65534)
          throw Error(p.name + ': ASDU muss zwischen 1 und 65534 liegen');
        return { ca: value, ioa: GatewayIecAddress.join(ioa.high, ioa.middle, ioa.low) };
      });
      values.forEach((value, i) => {
        if (!value) return;
        setAddress(i, value.ioa);
        get('pointCa-' + i).value = value.ca;
        GatewayCaFields.sync(get('pointCa-' + i));
      });
      preview();
      $('#form-error').textContent = '';
      $('#profile-bulk-result').textContent =
        values.filter(Boolean).length +
        ' Datenpunkte: ASDU / IOA übernommen. Leere Teile bleiben unverändert.';
      return true;
    } catch (e) {
      $('#form-error').textContent = e.message;
      return false;
    }
  }
  function preview(event) {
    syncBulkIoa(event?.target);
    syncAddress(event?.target);
    GatewayCaFields.sync(event?.target);
    if (!editing?.profileAction) return;
    const profile = editing.profile;
    if (!profile) return;
    const ca = get('loadCa');
    if (ca) {
      GatewayCaFields.enabled('loadCa', !!val('loadIec'));
      ca.disabled = !val('loadIec');
      ca.required = false;
      ca.min = '1';
      ca.max = '65534';
      ca.step = '1';
    }
    profile.points.forEach((p, i) => {
      const on =
        editing.profileAction === 'load'
          ? !!val('loadIec') && p.output.enabled
          : get('pointIec-' + i)?.checked;
      for (const el of addressInputs(i)) {
        el.disabled = !on;
        el.required = !!on;
      }
      GatewayCaFields.enabled('pointCa-' + i, on);
    });
    document.querySelectorAll('[data-topic-preview]').forEach((el) => {
      const i = Number(el.dataset.topicPreview);
      const on =
        editing.profileAction === 'load'
          ? !!val('loadBroker') && profile.points[i].mqtt.enabled
          : get('pointMqtt-' + i)?.checked;
      el.textContent = on
        ? GatewayProfiles.joinTopic(val('profilePrefix'), val('pointTopic-' + i))
        : 'deaktiviert';
    });
    document.querySelectorAll('[data-ioa-preview]').forEach((el) => {
      const i = Number(el.dataset.ioaPreview);
      const on =
        editing.profileAction === 'load'
          ? !!val('loadIec') && profile.points[i].output.enabled
          : get('pointIec-' + i)?.checked;
      el.textContent = on
        ? 'ASDU ' +
          number('pointCa-' + i) +
          ' · Region/Station ' +
          Object.values(GatewayIecAddress.splitCa(number('pointCa-' + i))).join('/') +
          ' · IOA ' +
          number('pointIoa-' + i) +
          ' · H/M/L ' +
          addressInputs(i)
            .filter((el) => el.dataset.part !== 'ioa')
            .map((el) => el.value)
            .join('/')
        : 'deaktiviert';
    });
    GatewayAddressMode.refresh();
  }
  function syncBulkIoa(target) {
    const group = target?.closest?.('[data-bulk-ioa]');
    if (!group || target.matches?.('[data-address-mode]')) return;
    const numeric = get('bulk-ioa'),
      inputs = ['high', 'middle', 'low'].map((k) => get('bulk-' + k));
    try {
      if (target === numeric) {
        const parts = numeric.value === '' ? null : GatewayIecAddress.split(numeric.value);
        inputs.forEach((input, i) => {
          input.value = parts ? Object.values(parts)[i] : '';
        });
      } else {
        inputs.forEach((input) => {
          if (
            input.value !== '' &&
            (!Number.isInteger(Number(input.value)) ||
              Number(input.value) < 0 ||
              Number(input.value) > 255)
          )
            throw Error('High / Middle / Low: ganze Zahlen von 0 bis 255');
        });
        numeric.value = inputs.some((input) => input.value === '')
          ? ''
          : GatewayIecAddress.join(...inputs.map((input) => input.value));
      }
      target.setCustomValidity('');
    } catch (e) {
      target.setCustomValidity(e.message);
    }
  }
  function change(event) {
    if (!editing?.profileAction) return;
    if (editing.profileAction === 'create' && event.target.name === 'profileSource') {
      const d = config.devices.find((d) => d.id === val('profileSource'));
      if (d) {
        get('profilePrefix').value =
          d.mqttPrefix ??
          GatewayProfiles.commonPrefix(config.points.filter((p) => p.device === d.id));
        get('profileName').value = d.name + ' – Profil';
      }
    }

    preview();
  }
  function submit() {
    if (editing?.profileAction === 'import') return ProfileTransferUI.submit();
    try {
      const action = editing.profileAction;
      if (action === 'load' && val('loadIec') && bulkFilled() && !applyBulkAddress()) return;
      if (action === 'load' || action === 'edit') checkAddresses();
      if (action === 'create') {
        if (!val('profileName').trim()) throw Error('Profilname fehlt');
        const profile = GatewayProfiles.fromDevice(
          config,
          val('profileSource'),
          {
            name: val('profileName').trim(),
            description: val('profileDescription'),
            stripPrefix: val('profilePrefix'),
          },
          uid,
        );
        if (!profile.points.length) throw Error('Das Quellgerät hat noch keine Datenpunkte');
        profiles().push(profile);
        page = 'profiles';
      }
      if (action === 'edit') {
        if (!val('profileName').trim()) throw Error('Profilname fehlt');
        const profile = structuredClone(editing.profile);
        profile.name = val('profileName').trim();
        profile.description = val('profileDescription');
        profile.topicPrefix = val('profilePrefix');
        profile.points.forEach((p, i) => {
          p.mqtt.topic = val('pointTopic-' + i);
          p.mqtt.enabled = get('pointMqtt-' + i).checked;
          p.output.ioa = number('pointIoa-' + i);
          if (get('pointIec-' + i).checked) p.output.ca = number('pointCa-' + i);
          p.output.enabled = get('pointIec-' + i).checked;
        });
        config.profiles = config.profiles.map((p) => (p.id === profile.id ? profile : p));
      }
      if (action === 'load') {
        const p = editing.profile;
        const result = GatewayProfiles.instantiate(
          config,
          p,
          {
            name: val('newName'),
            host: val('newHost'),
            port: number('newPort'),
            unitId: number('newUnit'),
            interval: number('newInterval'),
            timeout: number('newTimeout'),
            enabled: get('newEnabled').checked,
            broker: val('loadBroker'),
            connection: val('loadIec'),
            cas: p.points.map((_, i) => number('pointCa-' + i)),
            ioaOffset: 0,
            topicPrefix: val('profilePrefix'),
            topics: p.points.map((_, i) => val('pointTopic-' + i)),
            ioas: p.points.map((_, i) => number('pointIoa-' + i)),
          },
          uid,
        );
        if (
          !Number.isInteger(result.device.port) ||
          result.device.port < 1 ||
          result.device.port > 65535 ||
          !Number.isInteger(result.device.unitId) ||
          result.device.unitId < 0 ||
          result.device.unitId > 255 ||
          !Number.isInteger(result.device.interval) ||
          result.device.interval < 250 ||
          result.device.interval > 3600000 ||
          !Number.isInteger(result.device.timeout) ||
          result.device.timeout < 100 ||
          result.device.timeout > 30000
        )
          throw Error('Modbus-Port, Unit-ID, Intervall oder Timeout sind ungültig');
        config.devices.push(result.device);
        config.points.push(...result.points);
        expandedDevices.add(result.device.id);
        page = 'devices';
      }
      setDirty();
      $('#dialog').close();
      renderApp();
      message(
        action === 'load'
          ? 'Gerät aus Profil angelegt. IP, Topics und IEC-Adressen prüfen und anschließend Änderungen aktivieren.'
          : 'Profil übernommen. Zum dauerhaften Speichern oben Änderungen aktivieren.',
      );
    } catch (e) {
      $('#form-error').textContent = e.message;
    }
  }
  function click(button) {
    if (ProfileTransferUI.click(button)) return true;
    if (button.hasAttribute('data-profile-apply-address')) {
      applyBulkAddress();
      return true;
    }
    if (button.hasAttribute('data-profile-create')) {
      create(button.dataset.device);
      return true;
    }
    for (const [key, fn] of [
      ['profileEdit', edit],
      ['profileLoad', load],
    ])
      if (button.dataset[key]) {
        const profile = profiles().find((p) => p.id === button.dataset[key]);
        if (profile) fn(profile);
        return true;
      }
    if (button.dataset.profileDelete) {
      config.profiles = profiles().filter((p) => p.id !== button.dataset.profileDelete);
      setDirty();
      renderApp();
      return true;
    }
    return false;
  }
  // Keep the application render function separate from this tab's render method.
  const renderApp = () => window.gatewayRender();
  return { render, click, change, preview, submit };
})();

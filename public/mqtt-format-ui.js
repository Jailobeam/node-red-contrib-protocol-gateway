'use strict';
const MqttFormatUI = (() => {
  const labels = {
    constant: 'Fester Wert',
    value: 'Messwert',
    rawValue: 'Wert vor Formel',
    timestamp: 'Zeitstempel mit Zeitzone',
    time: 'Zeitstempel UTC',
    unixMs: 'Zeit als Unix-Millisekunden',
    unit: 'Einheit',
    name: 'Datenpunktname',
    id: 'Datenpunkt-ID',
    quality: 'Qualität',
    device: 'Gerätename',
    topic: 'Vollständiger MQTT-Topic',
  };
  let draft = null,
    sampleId = '',
    sampleQuery = '';
  const formats = () => config.mqttFormats || (config.mqttFormats = []);
  const allFormats = () => [...GatewayMqttFormats.defaults(config), ...formats()];
  function render() {
    return (
      '<div class="toolbar"><div><h2>MQTT-Nachrichtenprofile</h2><p>JSON grafisch zusammenstellen und anschließend im Datenpunkt auswählen.</p></div><div class="toolbar-actions"><button data-mf-new>+ Eigenes Format</button><button data-mf-restore>Default-Profile wiederherstellen</button><button class="primary" data-mf-preset>MeasureValue als Vorlage</button></div></div>' +
      allFormats()
        .map(
          (f) =>
            '<section class="card mqtt-format-card"><div><h3>' +
            esc(f.name) +
            '</h3><p>' +
            (f.defaultKey ? 'Default-Profil · ' : '') +
            f.fields.length +
            ' Felder · ' +
            esc(f.timezone) +
            '</p></div><div class="toolbar-actions"><button data-mf-default="' +
            esc(f.defaultKey || '') +
            '" data-mf-edit="' +
            esc(f.id) +
            '">Bearbeiten & Vorschau</button><button data-mf-default="' +
            esc(f.defaultKey || '') +
            '" data-mf-copy="' +
            esc(f.id) +
            '">Kopieren</button><button class="danger" data-mf-delete="' +
            esc(f.id) +
            '" ' +
            (f.defaultKey ? 'hidden' : '') +
            '>Entfernen</button></div></section>',
        )
        .join('') +
      '<div class="hint">Im Datenpunkt unter MQTT → Nachrichtenformat auswählen. Neue oder geänderte Formate werden mit „Änderungen aktivieren“ dauerhaft gespeichert und für die Ausgabe verwendet.</div>'
    );
  }
  function typeOf(value) {
    return value === null
      ? 'null'
      : typeof value === 'object'
        ? 'json'
        : typeof value === 'boolean'
          ? 'boolean'
          : typeof value === 'number'
            ? 'number'
            : 'text';
  }
  function rows() {
    return draft.fields
      .map((f, i) => {
        const kind = typeOf(f.value),
          value =
            kind === 'json'
              ? JSON.stringify(f.value)
              : kind === 'null'
                ? ''
                : String(f.value ?? '');
        return (
          '<div class="mf-field" data-mf-row="' +
          i +
          '"><label>JSON-Feldname<input data-mf-path aria-label="Feldname ' +
          (i + 1) +
          '" value="' +
          esc(f.path) +
          '" placeholder="z. B. value oder data.value"></label><label>Datenquelle<select data-mf-source aria-label="Datenquelle ' +
          (i + 1) +
          '">' +
          GatewayMqttFormats.sources
            .map(
              (s) =>
                '<option value="' +
                s +
                '" ' +
                (s === f.source ? 'selected' : '') +
                '>' +
                labels[s] +
                '</option>',
            )
            .join('') +
          '</select></label><button type="button" class="danger" data-mf-remove="' +
          i +
          '" aria-label="Feld ' +
          (i + 1) +
          ' entfernen">×</button><div class="mf-constant" ' +
          (f.source === 'constant' ? '' : 'hidden') +
          '><label>Datentyp<select data-mf-kind aria-label="Datentyp ' +
          (i + 1) +
          '">' +
          [
            ['text', 'Text'],
            ['number', 'Zahl'],
            ['boolean', 'Boolean (true/false)'],
            ['null', 'Null'],
            ['json', 'JSON-Objekt / Liste'],
          ]
            .map(
              ([v, n]) =>
                '<option value="' +
                v +
                '" ' +
                (v === kind ? 'selected' : '') +
                '>' +
                n +
                '</option>',
            )
            .join('') +
          '</select></label><label>Fester Wert<input data-mf-value aria-label="Fester Wert ' +
          (i + 1) +
          '" value="' +
          esc(value) +
          '" placeholder="Text, Zahl, true/false oder JSON"></label></div></div>'
        );
      })
      .join('');
  }
  function read() {
    const d = document.getElementById('mqtt-format-dialog'),
      result = {
        id: draft.id,
        ...(draft.defaultKey ? { defaultKey: draft.defaultKey } : {}),
        output: d.querySelector('[data-mf-output]').value,
        name: d.querySelector('[data-mf-name]').value.trim(),
        timezone: d.querySelector('[data-mf-zone]').value.trim(),
        invalid: d.querySelector('[data-mf-invalid]').value,
        fields: [],
      };
    for (const row of d.querySelectorAll('[data-mf-row]')) {
      const f = {
        path: row.querySelector('[data-mf-path]').value,
        source: row.querySelector('[data-mf-source]').value,
      };
      if (f.source === 'constant') {
        const kind = row.querySelector('[data-mf-kind]').value,
          text = row.querySelector('[data-mf-value]').value;
        if (kind === 'text') f.value = text;
        else if (kind === 'null') f.value = null;
        else if (kind === 'number') {
          if (text.trim() === '' || !Number.isFinite(Number(text)))
            throw Error('Fester Wert muss eine gültige Zahl sein');
          f.value = Number(text);
        } else if (kind === 'boolean') {
          if (!['true', 'false'].includes(text.trim()))
            throw Error('Boolean: true oder false eingeben');
          f.value = text.trim() === 'true';
        } else {
          try {
            f.value = JSON.parse(text);
          } catch {
            throw Error('Fester JSON-Wert ist ungültig');
          }
        }
      }
      result.fields.push(f);
    }
    return result;
  }
  function samples() {
    const select = document.querySelector('[data-mf-sample]');
    if (!select) return;
    const q = sampleQuery.toLocaleLowerCase('de-DE'),
      points = config.points
        .filter((p) =>
          [p.name, config.devices.find((d) => d.id === p.device)?.name]
            .join(' ')
            .toLocaleLowerCase('de-DE')
            .includes(q),
        )
        .slice(0, 100);
    const current = config.points.find((p) => p.id === sampleId);
    if (current && !points.some((p) => p.id === current.id)) points.unshift(current);
    select.innerHTML =
      '<option value="">Beispieldaten · 21.268 °C</option>' +
      points
        .map(
          (p) =>
            '<option value="' +
            esc(p.id) +
            '" ' +
            (p.id === sampleId ? 'selected' : '') +
            '>' +
            esc((config.devices.find((d) => d.id === p.device)?.name || '') + ' / ' + p.name) +
            '</option>',
        )
        .join('');
    select.value = sampleId;
  }
  function preview() {
    const out = document.querySelector('[data-mf-preview]');
    if (!out) return;
    try {
      const f = read(),
        point = config.points.find((p) => p.id === sampleId) || {
          id: 'beispiel',
          name: 'Temperatur 1 Intern',
          unit: '°C',
        },
        s = sampleId
          ? state.points[sampleId] || {
              value: null,
              quality: 'waiting',
              time: new Date().toISOString(),
            }
          : { value: 21.268, rawValue: 21.268, quality: 'good', time: new Date().toISOString() },
        topic = GatewayTopics.topic(
          config.devices.find((d) => d.id === point.device),
          point,
        ),
        payload = GatewayMqttFormats.compile({ ...f, name: f.name || 'Vorschau' })(point, s, {
          device: config.devices.find((d) => d.id === point.device),
          topic,
        });
      out.textContent =
        payload === null
          ? 'Keine Nachricht: Der Beispiel-/Livewert hat keine gültige Qualität und dieses Format überspringt solche Werte.'
          : f.output === 'text'
            ? payload
            : JSON.stringify(JSON.parse(payload), null, 2);
      out.classList.remove('invalid');
    } catch (e) {
      out.textContent = e.message;
      out.classList.add('invalid');
    }
  }
  function show(format) {
    draft = structuredClone(format);
    sampleId = '';
    sampleQuery = '';
    let d = document.getElementById('mqtt-format-dialog');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'mqtt-format-dialog';
      document.body.appendChild(d);
    }
    d.innerHTML =
      '<form id="mqtt-format-editor"><div class="dialog-head"><h2>MQTT-Nachrichtenformat erstellen</h2><button type="button" data-mf-close aria-label="Nachrichtenformat schließen">×</button></div><div class="mf-layout"><section class="mf-editor"><div class="grid"><label class="field">Name<input data-mf-name required maxlength="150" value="' +
      esc(draft.name) +
      '"></label><label class="field">Zeitzone<input data-mf-zone required list="mf-zones" value="' +
      esc(draft.timezone) +
      '"><datalist id="mf-zones"><option value="Europe/Berlin"><option value="UTC"><option value="Europe/Vienna"><option value="Europe/Zurich"></datalist></label><label class="field span2">Bei gestörten oder ungültigen Werten<select data-mf-invalid>' +
      [
        ['skip', 'Nicht senden'],
        ['null', 'Senden, Messwert auf null setzen'],
        ['send', 'Senden, Qualität bei Bedarf als Feld ergänzen'],
      ]
        .map(
          ([v, n]) =>
            '<option value="' +
            v +
            '" ' +
            (v === draft.invalid ? 'selected' : '') +
            '>' +
            n +
            '</option>',
        )
        .join('') +
      '</select></label><label class="field">Ausgabe<select data-mf-output><option value="json" ' +
      (draft.output !== 'text' ? 'selected' : '') +
      '>JSON-Objekt</option><option value="text" ' +
      (draft.output === 'text' ? 'selected' : '') +
      '>Nur Feldwert (ein Feld)</option></select></label></div><h3>Nachrichtenfelder</h3><p class="sub">Feldnamen selbst wählen. Ein Punkt erzeugt ein Unterobjekt, z. B. <code>data.value</code>.</p><div data-mf-fields>' +
      rows() +
      '</div><button type="button" data-mf-add>+ Feld hinzufügen</button></section><section class="mf-preview-panel"><h3>Live-Vorschau</h3><label class="field">Datenpunkt suchen<input type="search" data-mf-sample-search placeholder="Gerät oder Datenpunkt"></label><label class="field">Vorschau mit<select data-mf-sample></select></label><pre data-mf-preview aria-live="polite"></pre><p>Zahlen, Boolean und null behalten ihren JSON-Datentyp. „Einheit“ kommt aus dem Datenpunkt; ein fester Text kann sie bei Bedarf ersetzen.</p></section></div><p data-mf-error class="mf-error" role="alert"></p><div class="dialog-foot"><button type="button" data-mf-close>Abbrechen</button><button type="submit" class="primary">Format übernehmen</button></div></form>';
    samples();
    preview();
    d.showModal();
    d.querySelector('form').onsubmit = (event) => {
      event.preventDefault();
      try {
        const value = read();
        GatewayMqttFormats.validate(value);
        if (value.defaultKey) {
          config.mqttDefaults ||= {};
          config.mqttDefaults[value.defaultKey] = value;
        } else {
          const list = formats(),
            index = list.findIndex((f) => f.id === value.id);
          if (index < 0) {
            if (list.length >= 100) throw Error('Maximal 100 Nachrichtenformate');
            list.push(value);
          } else list[index] = value;
        }
        setDirty();
        d.close();
        window.gatewayRender();
        message('Nachrichtenformat übernommen. Mit „Änderungen aktivieren“ speichern.');
      } catch (e) {
        d.querySelector('[data-mf-error]').textContent = e.message;
      }
    };
  }
  function pointPreview() {
    const f = document.querySelector('#form'),
      key = f.elements['mqtt.format']?.value;
    if (!key) return;
    let d = document.getElementById('mqtt-point-preview');
    if (!d) {
      d = document.createElement('dialog');
      d.id = 'mqtt-point-preview';
      document.body.appendChild(d);
    }
    let text;
    try {
      const point = {
          ...(config.points.find((p) => p.id === editing?.obj?.id) || {}),
          id: editing?.obj?.id || 'beispiel',
          name: f.elements.name.value,
          unit: f.elements.unit.value,
          decimals:
            f.elements.decimals.value === '' ? undefined : Number(f.elements.decimals.value),
        },
        s = state.points[point.id] || {
          value: 21.268,
          rawValue: 21.268,
          quality: 'good',
          time: new Date().toISOString(),
        },
        payload = GatewayMqttFormats.renderer(config, key)(point, s, {
          device: config.devices.find((v) => v.id === point.device),
          topic: document.getElementById('mqtt-topic-preview')?.textContent || '',
        });
      text =
        payload === null
          ? 'Keine Nachricht bei ungültiger Qualität.'
          : GatewayMqttFormats.isText(config, key)
            ? payload
            : JSON.stringify(JSON.parse(payload), null, 2);
    } catch (e) {
      text = e.message;
    }
    d.innerHTML =
      '<div class="dialog-head"><h2>MQTT-Nachrichtenvorschau</h2><button type="button" data-mf-preview-close>Schließen</button></div><div class="formula-help-content"><p>Vorhandener Livewert oder Beispieldaten. Änderungen an Formel und Skalierung werden erst nach dem Speichern angewendet.</p><pre class="mf-payload">' +
      esc(text) +
      '</pre></div>';
    d.showModal();
  }
  document.addEventListener('input', (event) => {
    if (!event.target.closest('#mqtt-format-dialog')) return;
    if (event.target.hasAttribute('data-mf-sample-search')) {
      sampleQuery = event.target.value;
      samples();
    }
    preview();
  });
  document.addEventListener('change', (event) => {
    if (!event.target.closest('#mqtt-format-dialog')) return;
    const row = event.target.closest('[data-mf-row]');
    if (row)
      row.querySelector('.mf-constant').hidden =
        row.querySelector('[data-mf-source]').value !== 'constant';
    if (event.target.hasAttribute('data-mf-sample')) {
      sampleId = event.target.value;
      const id = sampleId;
      if (id)
        api('state?view=summary&points=' + encodeURIComponent(JSON.stringify([id])))
          .then((next) => {
            if (sampleId === id) {
              Object.assign(state.points, next.points);
              preview();
            }
          })
          .catch((e) => message(e.message, true));
    }
    preview();
  });
  document.addEventListener('click', (event) => {
    const b = event.target.closest('button');
    if (!b) return;
    if (b.hasAttribute('data-mf-restore')) {
      if (
        confirm(
          'Die drei Default-Profile auf den Auslieferungszustand zurücksetzen? Eigene Profile bleiben erhalten. Die Änderung wird mit „Änderungen aktivieren“ gespeichert.',
        )
      ) {
        config.mqttDefaults = {};
        setDirty();
        window.gatewayRender();
      }
      return;
    }
    if (b.hasAttribute('data-mf-new'))
      show({
        id: uid(),
        name: '',
        timezone: 'Europe/Berlin',
        invalid: 'skip',
        fields: [{ path: 'value', source: 'value' }],
      });
    if (b.hasAttribute('data-mf-preset'))
      show({ ...GatewayMqttFormats.preset(), id: uid(), name: 'MeasureValue – eigenes Format' });
    for (const key of ['mfEdit', 'mfCopy'])
      if (b.dataset[key]) {
        const f = b.dataset.mfDefault
          ? GatewayMqttFormats.defaults(config).find((f) => f.defaultKey === b.dataset.mfDefault)
          : formats().find((f) => f.id === b.dataset[key]);
        if (f)
          show(
            key === 'mfCopy'
              ? { ...f, defaultKey: undefined, id: uid(), name: f.name + ' (Kopie)' }
              : f,
          );
      }
    if (b.hasAttribute('data-mf-close')) document.getElementById('mqtt-format-dialog').close();
    if (b.hasAttribute('data-mf-preview-close'))
      document.getElementById('mqtt-point-preview').close();
    if (b.hasAttribute('data-message-preview')) pointPreview();
    if (b.hasAttribute('data-mf-add') || b.hasAttribute('data-mf-remove'))
      try {
        draft = read();
        if (b.hasAttribute('data-mf-add')) {
          if (draft.fields.length >= 64) throw Error('Maximal 64 Felder');
          draft.fields.push({
            path: 'feld' + (draft.fields.length + 1),
            source: 'constant',
            value: '',
          });
        } else draft.fields.splice(Number(b.dataset.mfRemove), 1);
        document.querySelector('[data-mf-fields]').innerHTML = rows();
        preview();
      } catch (e) {
        document.querySelector('[data-mf-error]').textContent = e.message;
      }
    if (b.dataset.mfDelete) {
      const key = 'custom:' + b.dataset.mfDelete;
      if (
        config.points.some((p) => p.mqtt?.format === key) ||
        (config.profiles || []).some((p) => p.points.some((v) => v.mqtt?.format === key))
      ) {
        message(
          'Das Nachrichtenformat wird noch von Datenpunkten oder Geräteprofilen verwendet.',
          true,
        );
        return;
      }
      config.mqttFormats = formats().filter((f) => f.id !== b.dataset.mfDelete);
      setDirty();
      window.gatewayRender();
    }
  });
  return { render };
})();

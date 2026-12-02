(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GatewayMqttFormats = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const sources = [
    'constant',
    'value',
    'rawValue',
    'timestamp',
    'time',
    'unixMs',
    'unit',
    'name',
    'id',
    'quality',
    'device',
    'topic',
  ];
  const forbidden = new Set(['__proto__', 'prototype', 'constructor']);
  function preset() {
    return {
      id: 'measurevalue',
      name: 'MeasureValue',
      timezone: 'Europe/Berlin',
      invalid: 'skip',
      fields: [
        { path: 'type', source: 'constant', value: 'MeasureValue' },
        { path: 'value', source: 'value' },
        { path: 'timestamp', source: 'timestamp' },
        { path: 'unit', source: 'unit' },
      ],
    };
  }
  function validate(format) {
    if (!format || typeof format.id !== 'string' || !format.id.trim() || format.id.length > 100)
      throw Error('Nachrichtenformat: ungültige ID');
    if (typeof format.name !== 'string' || !format.name.trim() || format.name.length > 150)
      throw Error('Nachrichtenformat: Name fehlt oder ist zu lang');
    if (typeof format.timezone !== 'string' || format.timezone.length > 100)
      throw Error('Zeitzone fehlt');
    try {
      new Intl.DateTimeFormat('en-GB', { timeZone: format.timezone });
    } catch {
      throw Error('Ungültige Zeitzone, z. B. Europe/Berlin oder UTC');
    }
    if (!['skip', 'null', 'send'].includes(format.invalid))
      throw Error('Ungültiges Verhalten bei gestörten Werten');
    if (!Array.isArray(format.fields) || !format.fields.length || format.fields.length > 64)
      throw Error('Ein Nachrichtenformat benötigt 1–64 Felder');
    if (JSON.stringify(format).length > 65536)
      throw Error('Nachrichtenformat ist zu groß (maximal 64 KB)');
    const paths = [];
    function safe(value, depth = 0) {
      if (depth > 12) throw Error('Fester JSON-Wert ist zu tief verschachtelt');
      if (value && typeof value === 'object')
        for (const [k, v] of Object.entries(value)) {
          if (forbidden.has(k)) throw Error('Reservierter JSON-Feldname');
          safe(v, depth + 1);
        }
      else if (typeof value === 'number' && !Number.isFinite(value))
        throw Error('Feste Zahl muss endlich sein');
    }
    for (const field of format.fields) {
      if (typeof field.path !== 'string' || field.path.length > 200)
        throw Error('Ungültiger JSON-Feldname');
      const parts = field.path.split('.');
      if (parts.length > 8 || parts.some((k) => !k.trim() || k !== k.trim() || forbidden.has(k)))
        throw Error('Ungültiger Feldpfad: ' + field.path);
      if (
        paths.some(
          (p) =>
            p === field.path || p.startsWith(field.path + '.') || field.path.startsWith(p + '.'),
        )
      )
        throw Error('Doppelter oder überlappender Feldpfad: ' + field.path);
      paths.push(field.path);
      if (!sources.includes(field.source)) throw Error('Unbekannte Datenquelle');
      if (field.source === 'constant') {
        if (!Object.hasOwn(field, 'value') || field.value === undefined)
          throw Error('Fester Wert fehlt');
        safe(field.value);
      }
    }
    return format;
  }
  function dateFormatter(zone) {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: zone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
      timeZoneName: 'longOffset',
    });
    return (time) => {
      const d = new Date(time);
      if (!Number.isFinite(d.getTime())) throw Error('Ungültiger Zeitstempel');
      const p = Object.fromEntries(fmt.formatToParts(d).map((x) => [x.type, x.value]));
      const offset = p.timeZoneName.replace(/^GMT/, '') || '+00:00';
      return (
        p.year +
        '-' +
        p.month +
        '-' +
        p.day +
        'T' +
        p.hour +
        ':' +
        p.minute +
        ':' +
        p.second +
        '.' +
        String(d.getUTCMilliseconds()).padStart(3, '0') +
        offset
      );
    };
  }
  function compile(format) {
    validate(format);
    const timestamp = dateFormatter(format.timezone),
      fields = format.fields.map((f) => ({
        ...f,
        parts: f.path.split('.'),
        ...(f.source === 'constant' ? { value: JSON.parse(JSON.stringify(f.value)) } : {}),
      }));
    return (point, state, context = {}) => {
      if (state.quality !== 'good' && format.invalid === 'skip') return null;
      const vars = {
        value: state.quality !== 'good' && format.invalid === 'null' ? null : state.value,
        rawValue: state.quality !== 'good' && format.invalid === 'null' ? null : state.rawValue,
        timestamp: null,
        time: state.time,
        unixMs: new Date(state.time).getTime(),
        unit: point.unit || '',
        name: point.name,
        id: point.id,
        quality: state.quality,
        device: context.device?.name || '',
        topic: context.topic || '',
      };
      const result = {};
      for (const field of fields) {
        let target = result;
        for (const part of field.parts.slice(0, -1)) {
          if (!Object.hasOwn(target, part)) target[part] = {};
          target = target[part];
        }
        if (field.source === 'timestamp' && vars.timestamp === null)
          vars.timestamp = timestamp(state.time);
        target[field.parts.at(-1)] =
          field.source === 'constant' ? field.value : (vars[field.source] ?? null);
      }
      return JSON.stringify(result);
    };
  }
  function choices(config) {
    return [
      ['json', 'JSON mit Qualität und Zeitstempel (bisherig)'],
      ['value', 'Nur Wert'],
      ['measurevalue', 'MeasureValue · Wert, Zeitstempel, Einheit'],
      ...(config.mqttFormats || []).map((f) => ['custom:' + f.id, f.name]),
    ];
  }
  function renderer(config, key) {
    if (key === 'json')
      return (p, s) =>
        JSON.stringify({
          id: p.id,
          name: p.name,
          value: s.value,
          quality: s.quality,
          time: s.time,
          unit: p.unit || '',
        });
    if (key === 'value')
      return (p, s) =>
        s.quality === 'good'
          ? typeof s.value === 'number' && Number.isInteger(p.decimals)
            ? s.value.toFixed(p.decimals)
            : String(s.value)
          : null;
    if (key === 'measurevalue') return compile(preset());
    const f = (config.mqttFormats || []).find((f) => 'custom:' + f.id === key);
    if (!f) throw Error('MQTT-Nachrichtenformat fehlt');
    return compile(f);
  }
  return { sources, preset, validate, compile, choices, renderer };
});

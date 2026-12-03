(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GatewayProfileFile = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  const FORMAT = 'protocol-gateway-modbus-profiles';
  const MAX_BYTES = 64 * 1024 * 1024;
  function record(value, label) {
    if (!value || typeof value !== 'object' || Array.isArray(value))
      throw Error(label + ': JSON-Objekt erwartet');
    return value;
  }
  function pick(value, keys) {
    const result = {};
    for (const key of keys)
      if (Object.hasOwn(value, key)) result[key] = JSON.parse(JSON.stringify(value[key]));
    return result;
  }
  function cleanProfile(value) {
    const p = record(value, 'Profil'),
      device = record(p.device, 'Gerätevorlage');
    if (!Array.isArray(p.points) || !p.points.length || p.points.length > 50000)
      throw Error('Ein Profil benötigt 1–50000 Datenpunkte');
    return {
      name: p.name,
      description: p.description ?? '',
      topicPrefix: p.topicPrefix ?? '',
      ...(p.topicMode !== undefined ? { topicMode: p.topicMode } : {}),
      device: {
        port: 502,
        unitId: 1,
        interval: 1000,
        timeout: 2000,
        batchReads: true,
        ...pick(device, ['port', 'unitId', 'interval', 'timeout', 'batchReads']),
      },
      points: p.points.map((value) => {
        const point = record(value, 'Datenpunkt');
        return {
          name: point.name,
          enabled: true,
          source: 'modbus',
          address: 0,
          fc: 3,
          dataType: 'uint16',
          order: 'ABCD',
          scale: 1,
          offset: 0,
          unit: '',
          ...pick(point, [
            'enabled',
            'source',
            'address',
            'fc',
            'dataType',
            'order',
            'registerCount',
            'scale',
            'offset',
            'formula',
            'decimals',
            'unit',
          ]),
          mqtt: {
            enabled: false,
            topic: point.name,
            qos: 0,
            retain: false,
            format: 'json',
            ...pick(record(point.mqtt ?? {}, 'MQTT-Einstellungen'), [
              'enabled',
              'topic',
              'qos',
              'retain',
              'format',
            ]),
          },
          output: {
            enabled: false,
            ca: 1,
            ioa: 1,
            type: 'M_ME_NC_1',
            doubleMode: 'direct',
            ...pick(record(point.output ?? {}, 'IEC-Einstellungen'), [
              'enabled',
              'ca',
              'ioa',
              'type',
              'doubleMode',
            ]),
          },
        };
      }),
    };
  }
  function cleanFormat(value) {
    const f = record(value, 'Nachrichtenformat');
    if (!Array.isArray(f.fields)) throw Error('Nachrichtenformat enthält keine Felder');
    return {
      ...pick(f, ['id', 'name', 'timezone', 'invalid', 'output']),
      fields: f.fields.map((v) => pick(record(v, 'Nachrichtenfeld'), ['path', 'source', 'value'])),
    };
  }
  function document(profiles, formats = [], defaults = {}) {
    const result = profiles.map(cleanProfile);
    formats = [...formats];
    for (const key of ['json', 'value', 'measurevalue']) {
      if (!defaults[key] || !result.some((p) => p.points.some((v) => v.mqtt.format === key)))
        continue;
      let id = 'export-default-' + key;
      while (formats.some((f) => f.id === id)) id += '-copy';
      formats.push({ ...defaults[key], id });
      for (const p of result)
        for (const point of p.points)
          if (point.mqtt.format === key) point.mqtt.format = 'custom:' + id;
    }
    const used = new Set(
      result
        .flatMap((p) => p.points.map((point) => point.mqtt.format))
        .filter((key) => typeof key === 'string' && key.startsWith('custom:'))
        .map((key) => key.slice(7)),
    );
    const included = formats.filter((f) => used.has(f.id)).map(cleanFormat);
    for (const id of used)
      if (!included.some((f) => f.id === id)) throw Error('Nachrichtenformat fehlt: ' + id);
    return { format: FORMAT, formatVersion: 1, profiles: result, mqttFormats: included };
  }
  function parse(input, newId) {
    let data = input;
    if (typeof input === 'string') {
      if (new TextEncoder().encode(input).length > MAX_BYTES)
        throw Error('Profildatei ist größer als 64 MiB');
      try {
        data = JSON.parse(input.replace(/^\uFEFF/, ''));
      } catch (e) {
        throw Error('Ungültige JSON-Datei: ' + e.message);
      }
    }
    if (!Array.isArray(data)) record(data, 'Profildatei');
    if (data.format !== undefined && data.format !== FORMAT)
      throw Error('Unbekanntes Profil-Dateiformat');
    if (data.formatVersion !== undefined && data.formatVersion !== 1)
      throw Error('Nicht unterstützte Profil-Dateiversion');
    const list = Array.isArray(data)
      ? data
      : (data.profiles ?? (data.device && data.points ? [data] : null));
    if (!Array.isArray(list) || !list.length || list.length > 1000)
      throw Error('Die Datei muss 1–1000 Profile enthalten');
    const profiles = list.map(cleanProfile);
    if (profiles.reduce((sum, p) => sum + p.points.length, 0) > 50000)
      throw Error('Maximal 50000 Datenpunkte pro Profildatei');
    if (
      data.mqttFormats !== undefined &&
      (!Array.isArray(data.mqttFormats) || data.mqttFormats.length > 100)
    )
      throw Error('Maximal 100 Nachrichtenformate pro Datei');
    const seen = new Set(),
      mapping = new Map();
    const mqttFormats = (data.mqttFormats || []).map((value) => {
      const f = cleanFormat(value);
      if (typeof f.id !== 'string' || !f.id.trim() || seen.has(f.id))
        throw Error('Fehlende oder doppelte Nachrichtenformat-ID');
      seen.add(f.id);
      const id = newId();
      mapping.set(f.id, id);
      return { ...f, id };
    });
    for (const p of profiles) {
      p.id = newId();
      for (const point of p.points) {
        point.id = newId();
        if (typeof point.mqtt.format === 'string' && point.mqtt.format.startsWith('custom:')) {
          const oldId = point.mqtt.format.slice(7);
          if (!mapping.has(oldId)) throw Error('Nachrichtenformat fehlt in der Datei: ' + oldId);
          point.mqtt.format = 'custom:' + mapping.get(oldId);
        }
      }
    }
    return { profiles, mqttFormats };
  }
  function merge(config, imported) {
    if ((config.profiles?.length || 0) + imported.profiles.length > 1000)
      throw Error('Maximal 1000 Profile');
    if ((config.mqttFormats?.length || 0) + imported.mqttFormats.length > 100)
      throw Error('Maximal 100 MQTT-Nachrichtenformate');
    const names = new Set((config.profiles || []).map((p) => p.name));
    const profiles = imported.profiles.map((p) => {
      let name = p.name,
        suffix = 2;
      while (names.has(name)) name = p.name.slice(0, 480) + ' (Import ' + suffix++ + ')';
      names.add(name);
      return { ...p, name };
    });
    return {
      profiles: [...(config.profiles || []), ...profiles],
      mqttFormats: [...(config.mqttFormats || []), ...imported.mqttFormats],
    };
  }
  return { FORMAT, MAX_BYTES, document, parse, merge };
});

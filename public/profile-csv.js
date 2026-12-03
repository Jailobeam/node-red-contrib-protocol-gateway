(function (root, factory) {
  if (typeof module === 'object' && module.exports)
    module.exports = factory(require('./profile-file'));
  else root.GatewayProfileCsv = factory(root.GatewayProfileFile);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (File) {
  'use strict';
  // Column name, object path, kind. Metadata is repeated to make spreadsheet editing easy.
  const metadata = [
    ['Profil', 'name'],
    ['Beschreibung', 'description'],
    ['MQTT_Praefix', 'topicPrefix'],
    ['Topic_Modus', 'topicMode'],
    ['Port', 'device.port', 'number'],
    ['Unit_ID', 'device.unitId', 'number'],
    ['Intervall_ms', 'device.interval', 'number'],
    ['Timeout_ms', 'device.timeout', 'number'],
    ['Registerbuendelung', 'device.batchReads', 'bool'],
  ];
  const fields = [
    ['Datenpunkt', 'name'],
    ['Aktiv', 'enabled', 'bool'],
    ['Quelle', 'source'],
    ['Registeradresse', 'address', 'number'],
    ['Funktionscode', 'fc', 'number'],
    ['Datentyp', 'dataType'],
    ['Bytefolge', 'order'],
    ['Registeranzahl', 'registerCount', 'number'],
    ['Faktor', 'scale', 'number'],
    ['Offset', 'offset', 'number'],
    ['Formel', 'formula'],
    ['Nachkommastellen', 'decimals', 'number'],
    ['Einheit', 'unit'],
    ['MQTT_aktiv', 'mqtt.enabled', 'bool'],
    ['MQTT_Topic', 'mqtt.topic'],
    ['MQTT_QoS', 'mqtt.qos', 'number'],
    ['MQTT_Retain', 'mqtt.retain', 'bool'],
    ['MQTT_Format', 'mqtt.format'],
    ['IEC_aktiv', 'output.enabled', 'bool'],
    ['IEC_Typ', 'output.type'],
    ['Doppelmeldung', 'output.doubleMode'],
  ];
  const parts = ['ASDU_Region', 'ASDU_Station', 'IOA_High', 'IOA_Middle', 'IOA_Low'];
  const headers = [
    'Profil_Nr',
    ...metadata.map((v) => v[0]),
    ...fields.map((v) => v[0]),
    ...parts,
    'MQTT_Format_JSON',
  ];
  const get = (o, path) => path.split('.').reduce((v, k) => v?.[k], o);
  function set(o, path, value) {
    const keys = path.split('.');
    for (const k of keys.slice(0, -1)) o = o[k] ??= {};
    o[keys.at(-1)] = value;
  }
  function text(value) {
    const s = String(value ?? '');
    return s.startsWith("'") || /^\s*[=+\-@]/.test(s) ? "'" + s : s;
  }
  function untext(s) {
    return s.startsWith("''") || /^'\s*[=+\-@]/.test(s) ? s.slice(1) : s;
  }
  function stringify(profiles, formats = [], defaults = {}) {
    const doc = File.document(profiles, formats, defaults),
      seen = new Set();
    const rows = [headers];
    doc.profiles.forEach((p, index) =>
      p.points.forEach((point) => {
        const values = [String(index + 1)];
        for (const [object, defs] of [
          [p, metadata],
          [point, fields],
        ])
          for (const [, path, kind] of defs) {
            const v = get(object, path);
            values.push(
              kind ? String(v ?? '').replace(kind === 'number' ? '.' : /$^/, ',') : text(v),
            );
          }
        const ca = point.output.ca,
          ioa = point.output.ioa;
        values.push(
          String(ca >>> 8),
          String(ca & 255),
          String(ioa >>> 16),
          String((ioa >>> 8) & 255),
          String(ioa & 255),
        );
        const id = point.mqtt.format.startsWith('custom:') ? point.mqtt.format.slice(7) : null;
        values.push(
          id && !seen.has(id) ? text(JSON.stringify(doc.mqttFormats.find((f) => f.id === id))) : '',
        );
        if (id) seen.add(id);
        rows.push(values);
      }),
    );
    const result =
      '\uFEFF' +
      rows
        .map((row) =>
          row.map((v) => (/[;"\r\n]/.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v)).join(';'),
        )
        .join('\r\n') +
      '\r\n';
    if (new TextEncoder().encode(result).length > File.MAX_BYTES)
      throw Error('CSV-Datei ist größer als 64 MiB');
    return result;
  }
  function read(input) {
    if (typeof input !== 'string' || new TextEncoder().encode(input).length > File.MAX_BYTES)
      throw Error('CSV-Datei ist größer als 64 MiB oder ungültig');
    let s = input.replace(/^\uFEFF/, ''),
      delimiter;
    const sep = /^sep=([;,\t])\r?\n/i.exec(s);
    if (sep) {
      delimiter = sep[1];
      s = s.slice(sep[0].length);
    }
    if (!delimiter) {
      const line = s.split(/\r?\n/, 1)[0];
      delimiter = [';', '\t', ','].sort((a, b) => line.split(b).length - line.split(a).length)[0];
    }
    const rows = [];
    let row = [],
      cell = '',
      quoted = false,
      closed = false,
      line = 1,
      start = 1;
    function finishCell() {
      row.push(cell);
      cell = '';
      closed = false;
      if (row.length > 128) throw Error('Zu viele CSV-Spalten');
    }
    function finishRow() {
      finishCell();
      if (row.some((v) => v !== '')) rows.push({ cells: row, line: start });
      if (rows.length > 50001) throw Error('Maximal 50000 CSV-Datenzeilen');
      row = [];
      start = line + 1;
    }
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (quoted) {
        if (c === '"') {
          if (s[i + 1] === '"') {
            cell += '"';
            i++;
          } else {
            quoted = false;
            closed = true;
          }
        } else {
          cell += c;
          if (c === '\n') line++;
        }
      } else if (c === delimiter) finishCell();
      else if (c === '\n' || c === '\r') {
        if (c === '\r' && s[i + 1] === '\n') i++;
        finishRow();
        line++;
      } else if (c === '"' && !cell && !closed) quoted = true;
      else {
        if (closed || c === '"') throw Error('CSV-Zeile ' + line + ': ungültige Anführungszeichen');
        cell += c;
      }
      if (cell.length > 131072) throw Error('CSV-Feld ist zu lang');
    }
    if (quoted) throw Error('CSV-Zeile ' + start + ': Anführungszeichen nicht geschlossen');
    if (cell || row.length || closed) finishRow();
    return rows;
  }
  function parse(input) {
    const rows = read(input),
      header = rows.shift()?.cells;
    if (!header) throw Error('Leere CSV-Datei');
    const allowed = new Set([...headers, 'ASDU', 'IOA']);
    if (new Set(header).size !== header.length || header.some((k) => !allowed.has(k)))
      throw Error('Unbekannte oder doppelte CSV-Spalten');
    if (!header.includes('Profil') || !header.includes('Datenpunkt'))
      throw Error('CSV benötigt die Spalten Profil und Datenpunkt');
    const profiles = new Map(),
      formats = new Map();
    for (const { cells, line } of rows) {
      const fail = (message) => {
        throw Error('CSV-Zeile ' + line + ': ' + message);
      };
      if (cells.length !== header.length)
        fail('Spaltenzahl stimmt nicht mit der Kopfzeile überein');
      const values = Object.fromEntries(header.map((k, i) => [k, cells[i]]));
      function value(key, kind) {
        const raw = values[key];
        if (raw === undefined || raw === '') return undefined;
        if (!kind) return untext(raw);
        const s = raw.trim();
        if (kind === 'bool') {
          if (/^(true|1|ja|wahr)$/i.test(s)) return true;
          if (/^(false|0|nein|falsch)$/i.test(s)) return false;
          fail(key + ': true/false oder ja/nein erwartet');
        }
        if (
          !/^[+-]?(?:\d+(?:[.,]\d*)?|[.,]\d+)(?:e[+-]?\d+)?$/i.test(s) ||
          !Number.isFinite(Number(s.replace(',', '.')))
        )
          fail(key + ': ungültige Zahl');
        return Number(s.replace(',', '.'));
      }
      const key = values.Profil_Nr || values.Profil;
      let p = profiles.get(key);
      if (!p) {
        p = { device: {}, points: [] };
        profiles.set(key, p);
      }
      for (const [col, path, kind] of metadata) {
        const v = value(col, kind);
        if (v === undefined) continue;
        if (get(p, path) !== undefined && get(p, path) !== v)
          fail(col + ': widersprüchliche Einstellungen innerhalb desselben Profils');
        set(p, path, v);
      }
      const point = {};
      for (const [col, path, kind] of fields) {
        const v = value(col, kind);
        if (v !== undefined) set(point, path, v);
      }
      if (!p.name || !point.name) fail('Profilname und Datenpunktname fehlen');
      function address(name, columns) {
        const numeric = value(name, 'number'),
          bytes = columns.map((c) => value(c, 'number'));
        if (bytes.some((v) => v !== undefined)) {
          if (bytes.some((v) => !Number.isInteger(v) || v < 0 || v > 255))
            fail(columns.join('/') + ': alle Bytes im Bereich 0–255 angeben');
          const n = bytes.reduce((a, b) => a * 256 + b, 0);
          if (numeric !== undefined && numeric !== n)
            fail(name + ': strukturierte und unstrukturierte Adresse widersprechen sich');
          return n;
        }
        return numeric;
      }
      const ca = address('ASDU', parts.slice(0, 2)),
        ioa = address('IOA', parts.slice(2));
      if (ca !== undefined) set(point, 'output.ca', ca);
      if (ioa !== undefined) set(point, 'output.ioa', ioa);
      p.points.push(point);
      const json = value('MQTT_Format_JSON');
      if (json) {
        let f;
        try {
          f = JSON.parse(json);
        } catch {
          fail('MQTT_Format_JSON: ungültiges JSON');
        }
        if (!f || typeof f.id !== 'string') fail('MQTT_Format_JSON: Format-ID fehlt');
        if (formats.has(f.id) && JSON.stringify(formats.get(f.id)) !== JSON.stringify(f))
          fail('Widersprüchliche Nachrichtenformate: ' + f.id);
        formats.set(f.id, f);
      }
    }
    return {
      format: File.FORMAT,
      formatVersion: 1,
      profiles: [...profiles.values()],
      mqttFormats: [...formats.values()],
    };
  }
  return { stringify, parse };
});

'use strict';
const { widths, sizeOf, isText } = require('./decode');
const net = require('node:net');
const Formula = require('./public/formula'),
  Topics = require('./public/topics');
const MqttFormats = require('./public/mqtt-formats');
const types = Object.keys(require('./public/iec-types'));
function validate(c) {
  if (c.mqttDefaults !== undefined) {
    if (
      !c.mqttDefaults ||
      typeof c.mqttDefaults !== 'object' ||
      Array.isArray(c.mqttDefaults) ||
      Object.keys(c.mqttDefaults).some((k) => !['json', 'value', 'measurevalue'].includes(k))
    )
      throw Error('Ungültige MQTT-Default-Profile');
    for (const f of Object.values(c.mqttDefaults)) MqttFormats.validate(f);
  }
  if (c.mqttFormats === undefined) c.mqttFormats = [];
  if (!Array.isArray(c.mqttFormats) || c.mqttFormats.length > 100)
    throw Error('Maximal 100 MQTT-Nachrichtenformate');
  const formatIds = new Set();
  for (const f of c.mqttFormats) {
    MqttFormats.validate(f);
    if (formatIds.has(f.id)) throw Error('Doppelte Nachrichtenformat-ID');
    formatIds.add(f.id);
  }
  const mqttFormatKeys = new Set(MqttFormats.choices(c).map(([id]) => id));
  if (c.profiles === undefined) c.profiles = [];
  if (c.network === undefined) c.network = { clientAddress: '' };
  const fail = (m) => {
    throw Error(m);
  };
  const num = (v, min, max, label) => {
    if (!Number.isInteger(v) || v < min || v > max) fail(`${label}: ${min} bis ${max}`);
  };
  const str = (v, label) => {
    if (typeof v !== 'string' || !v.trim() || v.length > 500)
      fail(`${label} fehlt oder ist zu lang`);
  };
  if (
    !c.network ||
    typeof c.network.clientAddress !== 'string' ||
    (c.network.clientAddress && net.isIP(c.network.clientAddress) !== 4) ||
    c.network.clientAddress === '0.0.0.0'
  )
    fail('Modbus/MQTT-Quelladresse muss leer oder eine konkrete lokale IPv4-Adresse sein');
  for (const k of ['devices', 'brokers', 'iec', 'points', 'profiles']) {
    const limit = k === 'points' ? 50000 : 1000;
    if (!Array.isArray(c[k]) || c[k].length > limit)
      fail(`Ungültige Liste: ${k} (maximal ${limit})`);
    const ids = new Set();
    for (const x of c[k]) {
      str(x.id, 'ID');
      str(x.name, 'Name');
      if (ids.has(x.id)) fail('Doppelte ID');
      ids.add(x.id);
    }
  }
  const devices = new Map(c.devices.map((d) => [d.id, d]));
  for (const d of c.devices) {
    str(d.host, 'Modbus-Host');
    num(d.port, 1, 65535, 'Port');
    num(d.unitId, 0, 255, 'Unit-ID');
    num(d.interval, 250, 3600000, 'Intervall in ms');
    num(d.timeout, 100, 30000, 'Timeout');
    if (d.batchReads !== undefined && typeof d.batchReads !== 'boolean')
      fail('Register-Bündelung muss aktiviert oder deaktiviert sein');
    if (
      d.mqttPrefix !== undefined &&
      (typeof d.mqttPrefix !== 'string' ||
        d.mqttPrefix.length > 500 ||
        /[+#\u0000]/.test(d.mqttPrefix))
    )
      fail('Ungültiges MQTT-Präfix am Gerät');
  }
  for (const b of c.brokers) {
    let u;
    try {
      u = new URL(b.url);
    } catch {
      fail('Ungültige MQTT-URL');
    }
    if (!['mqtt:', 'mqtts:'].includes(u.protocol))
      fail('MQTT-URL muss mqtt:// oder mqtts:// verwenden');
    if (u.username || u.password) fail('Zugangsdaten in die Benutzer-/Passwortfelder eintragen');
  }
  const binds = new Set();
  for (const i of c.iec) {
    if (i.role !== 'server') fail('Nur IEC-104-Server werden unterstützt');
    str(i.host, 'IEC-Host');
    if (net.isIP(i.host) !== 4) fail('IEC-Server benötigen eine lokale IPv4-Bind-Adresse');
    num(i.port, 1, 65535, 'IEC-Port');
    if (i.enabled) {
      for (const previous of binds) {
        if (
          previous.port === i.port &&
          (previous.host === i.host || previous.host === '0.0.0.0' || i.host === '0.0.0.0')
        )
          fail('IEC-Server-Bind-Adresse und Port sind bereits belegt');
      }
      if (i.port === 1880) fail('Port 1880 ist für die Weboberfläche reserviert');
      binds.add(i);
    }
  }
  const ioas = new Set();
  const commands = new Set();
  const formulas = new Set();
  const route = (r, role) => {
    const conn = c.iec.find((i) => i.id === r.connection && i.role === role);
    if (!conn) fail(`IEC-${role} fehlt`);
    num(r.ca, 1, 65534, 'Stationsadresse');
    num(r.ioa, 0, 16777215, 'IOA');
    if (!types.includes(r.type)) fail('Ungültiger IEC-Meldetyp');
  };
  for (const p of c.points) {
    require('./public/iec-write').validate(p, c.iec);
    if (p.write?.enabled) {
      const key = [p.write.connection, p.write.ca, p.write.ioa].join(':');
      if (commands.has(key)) fail('Doppelte IEC-Befehlsadresse');
      commands.add(key);
    }
    if (p.source === 'modbus') {
      if (!c.devices.some((d) => d.id === p.device)) fail('Modbus-Gerät fehlt');
      num(p.address, 0, 65535, 'Registeradresse');
      if (![1, 2, 3, 4].includes(p.fc)) fail('Ungültiger Funktionscode');
      if (!Object.hasOwn(widths, p.dataType)) fail('Ungültiger Datentyp');
      if (['string', 'string16', 'rawhex'].includes(p.dataType))
        num(p.registerCount ?? 1, 1, 125, 'String-Registeranzahl');
      if (p.address + sizeOf(p) > 65536) fail('Registerbereich überschritten');
      if ([1, 2].includes(p.fc) && p.dataType !== 'bool') fail('Coils und Eingänge benötigen bool');
      if (!['ABCD', 'BADC', 'CDAB', 'DCBA'].includes(p.order)) fail('Ungültige Bytefolge');
    } else if (p.source === 'connection') {
      if (!devices.has(p.device)) fail('Modbus-Gerät für Statuspunkt fehlt');
    } else fail('Als Eingang werden Modbus TCP und Gerätestatus unterstützt');
    if (!Number.isFinite(p.scale) || !Number.isFinite(p.offset)) fail('Ungültige Skalierung');
    if (!formulas.has(p.formula)) {
      Formula.compile(p.formula);
      formulas.add(p.formula);
    }
    if (p.decimals !== undefined && p.decimals !== null && p.decimals !== '')
      num(p.decimals, 0, 10, 'Nachkommastellen');
    if (p.source === 'modbus' && isText(p.dataType)) {
      if (
        p.scale !== 1 ||
        p.offset !== 0 ||
        String(p.formula || '').trim() ||
        !(p.decimals === undefined || p.decimals === null || p.decimals === '')
      )
        fail('String-Formate: Faktor 1, Offset 0, keine Formel oder Rundung verwenden');
      if (p.output?.enabled)
        fail('String-Formate können an MQTT/Node-RED, aber nicht an IEC-104 ausgegeben werden');
    }
    if (p.mqtt?.enabled) {
      if (!c.brokers.some((b) => b.id === p.mqtt.broker)) fail('MQTT-Broker fehlt');
      if (p.mqtt.topic !== undefined && typeof p.mqtt.topic !== 'string')
        fail('Ungültiger MQTT-Topic');
      const topic = Topics.topic(devices.get(p.device), p);
      str(topic, 'MQTT-Topic');
      if (/[+#\u0000]/.test(topic)) fail('MQTT-Publish-Topic darf keine Wildcards enthalten');
      num(p.mqtt.qos, 0, 2, 'QoS');
      if (!mqttFormatKeys.has(p.mqtt.format)) fail('MQTT-Format ungültig');
    }
    if (p.output?.enabled) {
      route(p.output, 'server');
      if (p.output.doubleMode !== undefined && !['direct', 'boolean'].includes(p.output.doubleMode))
        fail('Ungültige Doppelmeldungs-Zuordnung');
      const key = [p.output.connection, p.output.ca, p.output.ioa].join(':');
      if (ioas.has(key)) fail('Doppelte IEC-Ausgangsadresse');
      ioas.add(key);
    }
  }
  for (const profile of c.profiles) {
    if (typeof profile.description !== 'string' || profile.description.length > 2000)
      fail('Profilbeschreibung ist ungültig');
    if (
      typeof profile.topicPrefix !== 'string' ||
      profile.topicPrefix.length > 500 ||
      /[+#\u0000]/.test(profile.topicPrefix)
    )
      fail('Ungültiges Topic-Präfix im Profil');
    if (!profile.device || !Array.isArray(profile.points))
      fail('Profil enthält keine gültige Gerätevorlage');
    // Profiles carry register definitions and routing preferences, never credentials
    // or live connection references. Validate against temporary local placeholders.
    const points = profile.points.map((p) => ({
      ...p,
      source: p.source || 'modbus',
      device: 'template',
      mqtt: { ...p.mqtt, broker: 'template-mqtt' },
      output: { ...p.output, connection: 'template-iec' },
    }));
    validate({
      devices: [{ ...profile.device, id: 'template', name: profile.name, host: '127.0.0.1' }],
      points,
      mqttFormats: c.mqttFormats,
      brokers: [{ id: 'template-mqtt', name: 'Template', url: 'mqtt://127.0.0.1' }],
      iec: [{ id: 'template-iec', name: 'Template', role: 'server', host: '0.0.0.0', port: 2404 }],
      profiles: [],
    });
  }
  return c;
}
module.exports = { validate, types };

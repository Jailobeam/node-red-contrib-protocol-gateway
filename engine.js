'use strict';
const fs = require('fs');
const path = require('path');
const EventEmitter = require('events');
const { isDeepStrictEqual } = require('node:util');
const { validate } = require('./config');
const Formula = require('./public/formula'),
  Topics = require('./public/topics');
const EventLog = require('./event-log');
const MqttFormats = require('./public/mqtt-formats');
const ModbusRuntime = require('./src/runtime/modbus');
const MqttRuntime = require('./src/runtime/mqtt');
const IecRuntime = require('./src/runtime/iec');
const PointRuntime = require('./src/runtime/points');
class Engine extends EventEmitter {
  constructor(dir) {
    super();
    this.dir = dir;
    this.file = path.join(dir, 'gateway.json');
    this.state = { points: {}, devices: {}, brokers: {}, iec: {}, logs: [] };
    this.clients = new Map();
    this.traffic = new (require('./src/traffic'))();
    this.loops = [];
    this.generation = 0;
    this.config = fs.existsSync(this.file)
      ? validate(JSON.parse(fs.readFileSync(this.file)))
      : { devices: [], brokers: [], iec: [], points: [] };
    this.journal = new EventLog(path.join(dir, 'events.json'));
    this.state.logs = this.journal.entries.slice(0, 100);
  }
  log(message, level = 'info', component = 'System', context = {}) {
    this.journal.note(level, component, message, context);
    this.state.logs = this.journal.entries.slice(0, 100);
  }
  issue(key, level, component, message, context = {}) {
    this.journal.issue(key, level, component, message, context);
    this.state.logs = this.journal.entries.slice(0, 100);
  }
  resolved(key, message) {
    if (this.journal.active.has(key)) {
      this.journal.resolve(key, message);
      this.state.logs = this.journal.entries.slice(0, 100);
    }
  }
  pointContext(p) {
    const d = this.deviceIndex?.get(p.device) || this.config.devices.find((d) => d.id === p.device);
    return {
      deviceId: p.device,
      device: d?.name,
      host: d?.host,
      prefix: d?.mqttPrefix,
      pointId: p.id,
      point: p.name,
      register: p.source === 'modbus' ? p.address : undefined,
      fc: p.source === 'modbus' ? p.fc : undefined,
    };
  }
  deviceState(d, next) {
    const previous = this.state.devices[d.id];
    this.state.devices[d.id] = next;
    const context = { deviceId: d.id, device: d.name, host: d.host, prefix: d.mqttPrefix };
    if (next.status === 'Fehler')
      this.issue(
        'device:' + d.id,
        'error',
        'Modbus',
        next.detail || 'Gerät antwortet nicht',
        context,
      );
    else {
      const wasFault = this.journal.active.has('device:' + d.id);
      this.resolved('device:' + d.id, 'Modbus-Verbindung wiederhergestellt');
      if (!wasFault && ['warte', 'frage ab'].includes(previous?.status))
        this.log('Modbus-Gerät antwortet', 'info', 'Modbus', context);
    }
  }
  publicConfig() {
    const c = structuredClone(this.config);
    c.brokers.forEach((b) => {
      b.hasPassword = !!b.password;
      delete b.password;
    });
    return c;
  }
  async save(input) {
    if (this.saving) throw Error('Konfiguration wird gerade gespeichert');
    this.saving = true;
    try {
      const c = structuredClone(input);
      c.brokers?.forEach((b) => {
        if (b.password === undefined)
          b.password = this.config.brokers.find((old) => old.id === b.id)?.password || '';
        delete b.hasPassword;
      });
      validate(c);
      const runtime = (x) => [
        x.devices,
        x.brokers,
        x.iec,
        x.points,
        x.mqttFormats || [],
        x.mqttDefaults || {},
        x.network?.clientAddress || '',
      ];
      const changed = !isDeepStrictEqual(runtime(c), runtime(this.config));
      const tmp = this.file + '.tmp';
      fs.writeFileSync(tmp, JSON.stringify(c, null, 2), { mode: 0o600 });
      fs.renameSync(tmp, this.file);
      this.config = c;
      if (changed) await this.restart();
      else this.log('Profile und Konfiguration gespeichert');
      return this.publicConfig();
    } finally {
      this.saving = false;
    }
  }
  sendIEC(data) {
    if (data.action === 'value') this.iec?.publish(data.id, data.value, data.quality);
  }
  publishMqtt(p, s) {
    return MqttRuntime.publish(this, p, s);
  }
  publishConnection(device, connected, detail = '') {
    return PointRuntime.publishConnection(this, device, connected, detail);
  }
  publish(p, value, quality = 'good', detail = '', options = {}) {
    return PointRuntime.publish(this, p, value, quality, detail, options);
  }
  async stop() {
    this.generation++;
    this.scheduler?.stop();
    for (const t of this.loops) clearTimeout(t);
    this.loops = [];
    for (const c of this.clients.values()) c.end(true);
    this.clients.clear();
    for (const c of this.modbus || [])
      try {
        c.destroy(() => {});
      } catch {}
    this.modbus = [];
    await this.iec?.stop();
    this.iec = null;
    this.bridgeReady = false;
    this.journal.flush();
  }
  async restart() {
    await this.stop();
    this.state.points = {};
    this.state.devices = {};
    this.state.brokers = {};
    this.state.iec = {};
    const gen = this.generation;
    const devices = new Map(this.config.devices.map((d) => [d.id, d]));
    this.deviceIndex = devices;
    const pointIds = new Map(this.config.points.map((p) => [p.id, p])),
      brokerIds = new Map(this.config.brokers.map((b) => [b.id, b])),
      iecIds = new Map(this.config.iec.map((c) => [c.id, c]));
    this.journal.prune((c, e) => {
      if (c.deviceId && devices.get(c.deviceId)?.enabled !== true) return false;
      if (c.pointId) {
        const p = pointIds.get(c.pointId);
        if (!p?.enabled) return false;
        if (e.component === 'MQTT' && !p.mqtt?.enabled) return false;
        if (e.component === 'IEC 104' && !p.output?.enabled) return false;
      }
      if (c.brokerId && brokerIds.get(c.brokerId)?.enabled !== true) return false;
      if (c.connectionId && iecIds.get(c.connectionId)?.enabled !== true) return false;
      if (e.component === 'IEC 104' && !this.config.iec.some((i) => i.enabled)) return false;
      return true;
    });
    const renderers = new Map();
    const mqttRender = (p) => {
      if (!p.mqtt?.enabled) return null;
      const key = p.mqtt.format;
      if (!renderers.has(key)) renderers.set(key, MqttFormats.renderer(this.config, key));
      return renderers.get(key);
    };
    const transforms = new Map();
    const transform = (p) => {
      const key = JSON.stringify([p.formula || '', p.decimals ?? null]);
      if (!transforms.has(key))
        transforms.set(key, Formula.transform({ formula: p.formula, decimals: p.decimals }));
      return transforms.get(key);
    };
    this.pointRuntime = new Map(
      this.config.points.map((p) => [
        p.id,
        {
          transform: transform(p),
          mqttRender: mqttRender(p),
          topic: p.mqtt?.enabled ? Topics.topic(devices.get(p.device), p) : '',
        },
      ]),
    );
    MqttRuntime.start(this);
    const enabled = this.config.points.filter((p) => p.enabled);
    for (const p of enabled)
      this.state.points[p.id] = {
        value: null,
        quality: 'waiting',
        detail: 'Warte auf ersten Wert',
      };
    const byDevice = new Map();
    this.statusPoints = new Map();
    for (const p of enabled) {
      const index = p.source === 'connection' ? this.statusPoints : byDevice;
      if (!index.has(p.device)) index.set(p.device, []);
      index.get(p.device).push(p);
    }
    if (this.config.iec.some((i) => i.enabled)) this.startBridge(gen);
    ModbusRuntime.start(this, byDevice);
    this.log('Konfiguration aktiviert');
  }
  startBridge(gen) {
    return IecRuntime.start(this, gen);
  }
}
module.exports = Engine;

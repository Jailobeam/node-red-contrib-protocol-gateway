'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  net = require('node:net'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const Formula = require('../public/formula'),
  Topics = require('../public/topics'),
  Profiles = require('../public/profiles'),
  { validate } = require('../config'),
  Engine = require('../engine');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn) {
  for (let i = 0; i < 240; i++) {
    if (fn()) return;
    await sleep(25);
  }
  throw Error('Feature test timeout');
}
const register = (id, extra = {}) => ({
  id,
  name: id,
  source: 'modbus',
  device: 'd',
  enabled: true,
  address: 0,
  fc: 3,
  dataType: 'uint16',
  order: 'ABCD',
  scale: 1,
  offset: 0,
  mqtt: { enabled: false },
  output: { enabled: false },
  ...extra,
});
const fixture = () => ({
  devices: [
    {
      id: 'd',
      name: 'Device',
      host: '127.0.0.1',
      port: 502,
      unitId: 1,
      interval: 250,
      timeout: 100,
      enabled: true,
    },
  ],
  points: [],
  brokers: [],
  iec: [],
  profiles: [],
});
test('bounded formulas map/clamp percentages, precedence and rounding; no JavaScript execution', () => {
  const map = Formula.compile('clamp(map(x, 4000, 20000, 0, 100), 0, 100)');
  assert.equal(map(4000), 0);
  assert.equal(map(12000), 50);
  assert.equal(map(20000), 100);
  assert.equal(map(-1), 0);
  assert.equal(map(22000), 100);
  assert.equal(Formula.compile('2^3^2')(0), 512);
  assert.equal(Formula.compile('-2^2')(0), -4);
  assert.equal(Formula.compile('1-x')(1), 0);
  assert.equal(Formula.transform({ formula: 'x / 3', decimals: 2 })(100), 33.33);
  assert.equal(Formula.transform({})(true), true);
  for (const s of [
    'process.exit()',
    'x.constructor',
    'constructor(x)',
    '__proto__',
    'x=1',
    'x;1',
    '(()=>1)()',
    'Math.max(x,1)',
    'map(x,1)',
  ])
    assert.throws(() => Formula.compile(s), /Formel/);
  assert.throws(() => Formula.compile('x/0')(1), /Division/);
  assert.throws(() => Formula.compile('sqrt(x)')(-1), /NaN/);
});
test('device prefix + point suffix, default point name, legacy absolute topics and config validation', () => {
  assert.equal(
    Topics.topic({ mqttPrefix: 'Test/test/' }, { name: 'L1', mqtt: { topic: 'L1' } }),
    'Test/test/L1',
  );
  assert.equal(
    Topics.topic({ mqttPrefix: '/Test/test/' }, { name: 'L1', mqtt: { topic: '/L1/' } }),
    'Test/test/L1',
  );
  assert.equal(
    Topics.topic({ mqttPrefix: 'Test/test/' }, { name: 'L1', mqtt: { topic: '' } }),
    'Test/test/L1',
  );
  assert.equal(Topics.topic({}, { name: 'L1', mqtt: { topic: '/legacy/full' } }), '/legacy/full');
  const c = fixture();
  c.points = [
    register('p', { formula: 'map(x,0,1000,0,100)', decimals: 2 }),
    register('status', { source: 'connection' }),
  ];
  validate(c);
  c.points[0].formula = 'process.exit()';
  assert.throws(() => validate(c), /Formel/);
  c.points[0].formula = 'x';
  c.points[0].decimals = 11;
  assert.throws(() => validate(c), /Nachkommastellen/);
  c.points[0].decimals = 2;
  c.devices[0].mqttPrefix = 'invalid/#';
  assert.throws(() => validate(c), /Präfix/);
});
test('profiles keep status source, formulas, precision and device prefixes without doubling topics', () => {
  const c = fixture();
  c.devices[0].mqttPrefix = 'Test/test/';
  c.points = [
    register('p', { formula: 'x/10', decimals: 2, mqtt: { enabled: false, topic: 'L1' } }),
    register('status', {
      source: 'connection',
      formula: '1-x',
      mqtt: { enabled: false, topic: 'Online' },
    }),
  ];
  let n = 0;
  const profile = Profiles.fromDevice(
    c,
    'd',
    { name: 'Profile', description: '', stripPrefix: 'Test/test/' },
    () => String(++n),
  );
  c.profiles = [profile];
  validate(c);
  assert.equal(profile.topicMode, 'device-prefix');
  const result = Profiles.instantiate(
    c,
    profile,
    {
      name: 'Copy',
      host: '127.0.0.2',
      port: 502,
      unitId: 1,
      interval: 60000,
      timeout: 1000,
      enabled: false,
      ioaOffset: 0,
      ca: 1,
      topicPrefix: 'New/root/',
    },
    () => String(++n),
  );
  assert.equal(result.device.mqttPrefix, 'New/root');
  assert.equal(result.points[0].mqtt.topic, 'L1');
  assert.equal(Topics.topic(result.device, result.points[0]), 'New/root/L1');
  assert.equal(result.points[0].formula, 'x/10');
  assert.equal(result.points[0].decimals, 2);
  assert.equal(result.points[1].source, 'connection');
  assert.equal(result.points[1].formula, '1-x');
});
test('bad formula result marks a point invalid instead of sending a fabricated numeric value', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-formula-')),
    engine = new Engine(dir),
    p = register('p', { formula: 'x/0' });
  engine.publish(p, 10);
  assert.equal(engine.state.points.p.quality, 'invalid');
  assert.equal(engine.state.points.p.value, null);
  assert.match(engine.state.points.p.detail, /Division/);
  fs.rmSync(dir, { recursive: true, force: true });
});
test('real TCP: prefixed/rounded formula values and connection/alarm points reach MQTT and IEC; outage and recovery', async (t) => {
  const sockets = new Set(),
    servers = [];
  let online = true;
  const messages = [],
    frames = [];
  async function server(handler) {
    const s = net.createServer((socket) => {
      sockets.add(socket);
      socket.on('error', () => {});
      socket.on('close', () => sockets.delete(socket));
      handler(socket);
    });
    servers.push(s);
    await new Promise((r) => s.listen(0, '127.0.0.1', r));
    return s.address().port;
  }
  const modbus = await server((socket) => {
    let b = Buffer.alloc(0);
    socket.on('data', (data) => {
      if (!online) {
        socket.destroy();
        return;
      }
      b = Buffer.concat([b, data]);
      while (b.length >= 12) {
        const n = b.readUInt16BE(4) + 6;
        if (b.length < n) return;
        const req = b.subarray(0, n);
        b = b.subarray(n);
        const reply = Buffer.concat([req.subarray(0, 7), Buffer.from([3, 2, 0x2e, 0xe0])]);
        reply.writeUInt16BE(5, 4);
        socket.write(reply);
      }
    });
  });
  const mqtt = await server((socket) => {
    let b = Buffer.alloc(0);
    socket.on('data', (data) => {
      b = Buffer.concat([b, data]);
      while (b.length > 1) {
        let n = 0,
          m = 1,
          i = 1,
          v;
        do {
          if (i >= b.length) return;
          v = b[i++];
          n += (v & 127) * m;
          m *= 128;
        } while (v & 128);
        if (b.length < i + n) return;
        const p = b.subarray(i, i + n),
          type = b[0] >> 4;
        b = b.subarray(i + n);
        if (type === 1) socket.write(Buffer.from([0x20, 2, 0, 0]));
        if (type === 12) socket.write(Buffer.from([0xd0, 0]));
        if (type === 3) {
          const len = p.readUInt16BE(0);
          messages.push({
            topic: p.toString('utf8', 2, len + 2),
            value: p.toString('utf8', len + 2),
          });
        }
      }
    });
  });
  const reserve = net.createServer();
  await new Promise((r) => reserve.listen(0, '127.0.0.1', r));
  const iec = reserve.address().port;
  await new Promise((r) => reserve.close(r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-feature-')),
    engine = new Engine(dir);
  t.after(async () => {
    await engine.stop();
    for (const s of sockets) s.destroy();
    await Promise.all(servers.map((s) => new Promise((r) => s.close(r))));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const route = (ioa) => ({
    enabled: true,
    connection: 's',
    ca: 1,
    ioa,
    type: ioa === 1 ? 'M_ME_NC_1' : 'M_SP_NA_1',
  });
  const mq = (topic) => ({
    enabled: true,
    broker: 'b',
    topic,
    qos: 0,
    retain: true,
    format: 'value',
  });
  const c = fixture();
  c.devices[0] = { ...c.devices[0], port: modbus, mqttPrefix: 'Test/test/' };
  c.brokers = [{ id: 'b', name: 'Broker', url: 'mqtt://127.0.0.1:' + mqtt, enabled: true }];
  c.iec = [{ id: 's', name: 'IEC', host: '127.0.0.1', port: iec, role: 'server', enabled: true }];
  c.points = [
    register('percent', {
      formula: 'clamp(map(x, 4000, 20000, 0, 100), 0, 100)',
      decimals: 2,
      mqtt: mq('L1'),
      output: route(1),
    }),
    register('connected', { source: 'connection', mqtt: mq('Online'), output: route(2) }),
    register('alarm', {
      source: 'connection',
      formula: '1-x',
      mqtt: mq('Alarm'),
      output: route(3),
    }),
  ];
  await engine.save(c);
  await until(
    () =>
      engine.bridgeReady && messages.some((m) => m.topic === 'Test/test/L1' && m.value === '50.00'),
  );
  assert.equal(engine.state.points.percent.value, 50);
  assert.equal(engine.state.points.connected.value, 1);
  assert.equal(engine.state.points.alarm.value, 0);
  const client = net.connect(iec, '127.0.0.1');
  sockets.add(client);
  client.on('error', () => {});
  let pending = Buffer.alloc(0);
  client.on('data', (data) => {
    pending = Buffer.concat([pending, data]);
    while (pending.length >= 2) {
      const n = pending[1] + 2;
      if (pending.length < n) return;
      const f = Buffer.from(pending.subarray(0, n));
      pending = pending.subarray(n);
      frames.push(f);
      if ((f[2] & 1) === 0) {
        const ack = Buffer.from([0x68, 4, 1, 0, 0, 0]);
        ack.writeUInt16LE(((f.readUInt16LE(2) >> 1) + 1) * 2, 4);
        client.write(ack);
      }
    }
  });
  await new Promise((r) => client.once('connect', r));
  client.write(Buffer.from([0x68, 4, 7, 0, 0, 0]));
  await until(() => frames.some((f) => f[2] === 0x0b));
  await until(() =>
    frames.some(
      (f) => f.length >= 20 && f[6] === 13 && f.readUIntLE(12, 3) === 1 && f.readFloatLE(15) === 50,
    ),
  );
  online = false;
  await until(
    () => engine.state.points.connected.value === 0 && engine.state.points.alarm.value === 1,
  );
  assert(
    engine.journal
      .query({ active: true, search: 'Test/test/' })
      .entries.some((e) => e.component === 'Modbus' && e.context.deviceId === 'd'),
  );
  await until(
    () =>
      messages.some((m) => m.topic === 'Test/test/Online' && m.value === '0') &&
      messages.some((m) => m.topic === 'Test/test/Alarm' && m.value === '1'),
  );
  await until(
    () =>
      frames.some(
        (f) => f.length >= 16 && f[6] === 1 && f.readUIntLE(12, 3) === 2 && f[15] === 0,
      ) &&
      frames.some((f) => f.length >= 16 && f[6] === 1 && f.readUIntLE(12, 3) === 3 && f[15] === 1),
  );
  assert.equal(engine.state.points.connected.quality, 'good');
  assert.equal(engine.state.points.percent.quality, 'invalid');
  const count = messages.length;
  online = true;
  await until(
    () =>
      messages.slice(count).some((m) => m.topic === 'Test/test/Online' && m.value === '1') &&
      engine.state.points.percent.value === 50,
  );
  assert(!engine.journal.active.has('device:d'));
  assert(engine.journal.entries.some((e) => e.recovery && e.context.deviceId === 'd'));
  const restored = new Engine(dir);
  assert.equal(restored.config.devices[0].mqttPrefix, 'Test/test/');
  assert.equal(restored.config.points[0].decimals, 2);
});
test('a status-only device probes Modbus; exception response still proves reachability', async () => {
  const peers = new Set(),
    server = net.createServer((socket) => {
      peers.add(socket);
      socket.on('error', () => {});
      socket.on('close', () => peers.delete(socket));
      socket.on('data', (request) => {
        const out = Buffer.concat([request.subarray(0, 7), Buffer.from([0x83, 2])]);
        out.writeUInt16BE(3, 4);
        socket.write(out);
      });
    });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-status-')),
    engine = new Engine(dir),
    c = fixture();
  c.devices[0].port = server.address().port;
  c.points = [register('status', { source: 'connection' })];
  try {
    await engine.save(c);
    await until(() => engine.state.points.status.value === 1);
    assert.equal(engine.state.points.status.quality, 'good');
  } finally {
    await engine.stop();
    for (const p of peers) p.destroy();
    await new Promise((r) => server.close(r));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

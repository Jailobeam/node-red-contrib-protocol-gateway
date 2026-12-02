'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const Formats = require('../public/mqtt-formats'),
  { validate } = require('../config'),
  Profiles = require('../public/profiles');
const point = {
  id: 'p',
  name: 'Temperatur 1 Intern',
  unit: '°C',
  source: 'modbus',
  device: 'd',
  enabled: true,
  address: 0,
  fc: 3,
  dataType: 'uint16',
  order: 'ABCD',
  scale: 1,
  offset: 0,
  mqtt: { enabled: true, broker: 'b', topic: 'L1', format: 'measurevalue', qos: 0 },
  output: { enabled: false },
};
const state = { value: 21.268, rawValue: 21268, quality: 'good', time: '2026-12-02T11:52:00.618Z' };
const config = () => ({
  devices: [
    {
      id: 'd',
      name: 'Device',
      enabled: false,
      host: '127.0.0.1',
      port: 502,
      unitId: 1,
      interval: 250,
      timeout: 100,
    },
  ],
  points: [structuredClone(point)],
  brokers: [{ id: 'b', name: 'Broker', enabled: false, url: 'mqtt://127.0.0.1' }],
  iec: [],
  profiles: [],
});
test('MeasureValue emits exactly four typed fields and Berlin timestamps including summer time', () => {
  const render = Formats.renderer({}, 'measurevalue');
  assert.deepEqual(JSON.parse(render(point, state)), {
    type: 'MeasureValue',
    value: 21.268,
    timestamp: '2026-12-02T12:52:00.618+01:00',
    unit: '°C',
  });
  assert.equal(
    JSON.parse(render(point, { ...state, time: '2026-07-02T11:52:00.618Z' })).timestamp,
    '2026-07-02T13:52:00.618+02:00',
  );
  assert.equal(render(point, { ...state, quality: 'invalid' }), null);
});
test('graphical fields retain JSON types, nested paths and explicit invalid-value behavior', () => {
  const f = {
    ...Formats.preset(),
    timezone: 'UTC',
    invalid: 'null',
    fields: [
      { path: 'data.reading', source: 'value' },
      { path: 'data.online', source: 'constant', value: false },
      { path: 'unit', source: 'unit' },
      { path: 'meta', source: 'constant', value: { list: [1, 'a', null] } },
      { path: 'quality', source: 'quality' },
      { path: 'timestamp', source: 'timestamp' },
    ],
  };
  const render = Formats.compile(f);
  assert.deepEqual(JSON.parse(render(point, state)).data, { reading: 21.268, online: false });
  assert.equal(JSON.parse(render(point, state)).timestamp, '2026-12-02T11:52:00.618+00:00');
  const bad = JSON.parse(render(point, { ...state, quality: 'invalid' }));
  assert.equal(bad.data.reading, null);
  assert.equal(bad.quality, 'invalid');
  f.invalid = 'send';
  assert.equal(
    JSON.parse(
      Formats.compile(f)(point, { ...state, value: '18446744073709551615', quality: 'invalid' }),
    ).data.reading,
    '18446744073709551615',
  );
});
test('field validation rejects ambiguous/prototype paths, invalid zones and oversized formats', () => {
  for (const path of ['__proto__.polluted', 'data.constructor.x', 'a..b', ' a', 'a.'])
    assert.throws(() =>
      Formats.validate({ ...Formats.preset(), fields: [{ path, source: 'value' }] }),
    );
  assert.throws(
    () =>
      Formats.validate({
        ...Formats.preset(),
        fields: [
          { path: 'a', source: 'value' },
          { path: 'a.b', source: 'value' },
        ],
      }),
    /überlappend/,
  );
  assert.throws(
    () => Formats.validate({ ...Formats.preset(), timezone: 'unknown-zone' }),
    /Zeitzone/,
  );
  assert.throws(() =>
    Formats.validate({
      ...Formats.preset(),
      fields: Array.from({ length: 65 }, (_, i) => ({ path: 'f' + i, source: 'value' })),
    }),
  );
  assert.throws(() =>
    Formats.validate({
      ...Formats.preset(),
      fields: [
        { path: 'a', source: 'constant', value: JSON.parse('{"__proto__":{"polluted":true}}') },
      ],
    }),
  );
  assert.equal({}.polluted, undefined);
});
test('legacy payloads and exports stay compatible; custom formats survive device profiles and import', () => {
  assert.equal(
    Formats.renderer({}, 'json')(point, state),
    JSON.stringify({
      id: 'p',
      name: point.name,
      value: 21.268,
      quality: 'good',
      time: state.time,
      unit: '°C',
    }),
  );
  assert.equal(Formats.renderer({}, 'value')({ ...point, decimals: 2 }, state), '21.27');
  const c = config();
  c.points[0].mqtt.format = 'json';
  validate(c);
  assert.deepEqual(c.mqttFormats, []);
  c.mqttFormats = [{ ...Formats.preset(), id: 'custom-1', name: 'Leitsystem' }];
  c.points[0].mqtt.format = 'custom:custom-1';
  let n = 0;
  c.profiles = [
    Profiles.fromDevice(c, 'd', { name: 'Template', description: '', stripPrefix: '' }, () =>
      String(++n),
    ),
  ];
  validate(c);
  validate(JSON.parse(JSON.stringify(c)));
  assert.equal(c.profiles[0].points[0].mqtt.format, 'custom:custom-1');
  c.mqttFormats = [];
  assert.throws(() => validate(c), /Format/);
});
test('real MQTT wire: transformed values use selected format; editing a format refreshes runtime cache', async (t) => {
  const net = require('node:net'),
    fs = require('node:fs'),
    os = require('node:os'),
    path = require('node:path'),
    Engine = require('../engine'),
    peers = new Set(),
    messages = [];
  const server = net.createServer((socket) => {
    peers.add(socket);
    socket.on('error', () => {});
    socket.on('close', () => peers.delete(socket));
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
          kind = b[0] >> 4;
        b = b.subarray(i + n);
        if (kind === 1) socket.write(Buffer.from([0x20, 2, 0, 0]));
        if (kind === 12) socket.write(Buffer.from([0xd0, 0]));
        if (kind === 3) {
          const len = p.readUInt16BE(0);
          messages.push(JSON.parse(p.toString('utf8', len + 2)));
        }
      }
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-message-')),
    engine = new Engine(dir);
  t.after(async () => {
    await engine.stop();
    for (const p of peers) p.destroy();
    await new Promise((r) => server.close(r));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  async function until(fn) {
    for (let i = 0; i < 200; i++) {
      if (fn()) return;
      await new Promise((r) => setTimeout(r, 25));
    }
    throw Error('MQTT format timeout');
  }
  const c = config();
  c.brokers[0].enabled = true;
  c.brokers[0].url = 'mqtt://127.0.0.1:' + server.address().port;
  c.mqttFormats = [{ ...Formats.preset(), id: 'custom-1' }];
  c.points[0].mqtt.format = 'custom:custom-1';
  c.points[0].formula = 'x/1000';
  c.points[0].unit = 'kW';
  await engine.save(c);
  await until(() => engine.clients.get('b')?.connected);
  engine.publish(engine.config.points[0], 6668.548583984375);
  await until(() => messages.length === 1);
  assert.equal(messages[0].value, 6.668548583984375);
  assert.equal(messages[0].type, 'MeasureValue');
  assert.equal(messages[0].unit, 'kW');
  assert.match(messages[0].timestamp, /\d{4}-\d{2}-\d{2}T.*[+-]\d{2}:\d{2}$/);
  c.mqttFormats[0].fields[0].value = 'Updated';
  await engine.save(c);
  await until(() => engine.clients.get('b')?.connected);
  engine.publish(engine.config.points[0], 1000);
  await until(() => messages.length === 2);
  assert.equal(messages[1].type, 'Updated');
  assert.equal(messages[1].value, 1);
});

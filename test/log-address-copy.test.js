'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const Address = require('../public/iec-address'),
  Copy = require('../public/point-copy'),
  EventLog = require('../event-log');
test('IOA High/Middle/Low round-trip and independent IEC wire-order fixture', () => {
  assert.equal(Address.join(1, 2, 3), 66051);
  assert.deepEqual(Address.split(66051), { high: 1, middle: 2, low: 3 });
  for (const n of [0, 1, 255, 256, 65535, 65536, 16777215]) {
    const v = Address.split(n);
    assert.equal(Address.join(v.high, v.middle, v.low), n);
  }
  assert.equal(Address.join('255', '255', '255'), 16777215);
  const wire = Buffer.alloc(3);
  wire.writeUIntLE(Address.join(1, 2, 3), 0, 3);
  assert.deepEqual([...wire], [3, 2, 1]);
  for (const args of [
    [256, 0, 0],
    [0, -1, 0],
    [0, 0, 1.5],
    ['', 0, 0],
  ])
    assert.throws(() => Address.join(...args));
  for (const n of [-1, 16777216, '', 1.5]) assert.throws(() => Address.split(n));
});
test('point copy preserves data/formulas, proposes unique MQTT and IEC addresses and leaves original unchanged', () => {
  const p = {
    id: 'p',
    name: 'L1',
    device: 'a',
    source: 'modbus',
    address: 619,
    fc: 3,
    dataType: 'int16',
    order: 'ABCD',
    scale: 0.1,
    offset: 2,
    formula: 'x/10',
    decimals: 2,
    enabled: true,
    mqtt: { enabled: true, broker: 'b', topic: 'L1' },
    output: { enabled: true, connection: 's', ca: 7, ioa: 100, type: 'M_ME_NC_1' },
  };
  const c = {
    devices: [
      { id: 'a', mqttPrefix: 'Test/test/' },
      { id: 'other', mqttPrefix: 'Other/' },
    ],
    points: [
      p,
      {
        ...p,
        id: 'occupied',
        name: 'Reserved',
        mqtt: { enabled: false },
        output: { ...p.output, ioa: 101 },
      },
    ],
  };
  const before = JSON.stringify(p),
    q = Copy.create(c, p, 'a', () => 'new');
  assert.equal(q.name, 'L1 (Kopie)');
  assert.equal(q.output.ioa, 102);
  assert.equal(q.mqtt.topic, 'L1-kopie');
  assert.equal(q.formula, p.formula);
  assert.equal(q.decimals, 2);
  assert.equal(q.address, 619);
  assert.equal(JSON.stringify(p), before);
  c.points.push(q);
  const next = Copy.create(c, p, 'a', () => 'new2');
  assert.equal(next.name, 'L1 (Kopie 2)');
  assert.equal(next.mqtt.topic, 'L1-kopie-2');
  assert.equal(next.output.ioa, 103);
  const other = Copy.create(c, p, 'other', () => 'other-new');
  assert.equal(other.device, 'other');
  assert.equal(other.mqtt.topic, 'L1');
  assert.equal(JSON.stringify(p), before);
  assert.throws(
    () => Copy.create({ ...c, points: Array(10000).fill(p) }, p, 'a', () => ''),
    /10.000/,
  );
});
test('event log coalesces repeated faults, resolves active state and filters by device/prefix/level', () => {
  const log = new EventLog();
  for (let i = 0; i < 20; i++)
    log.issue('device:a', 'error', 'Modbus', 'Timeout', {
      deviceId: 'a',
      device: 'Meter',
      host: '192.0.2.1',
      prefix: 'Test/test/',
    });
  assert.equal(log.entries.length, 1);
  assert.equal(log.entries[0].count, 20);
  assert.equal(log.query({ active: true, search: 'TEST/TEST timeout', level: 'error' }).total, 1);
  log.resolve('device:a', 'Verbindung wiederhergestellt');
  assert.equal(log.active.size, 0);
  assert.equal(log.query({ active: true }).total, 0);
  assert.equal(log.entries[0].recovery, true);
  log.issue('point:p', 'warn', 'Modbus', 'Registerfehler', { deviceId: 'gone', point: 'L1' });
  log.prune((c) => c.deviceId !== 'gone');
  assert.equal(log.active.size, 0);
});
test('event history is bounded, persisted, and does not restore stale active alarms after restart', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-journal-')),
    file = path.join(dir, 'events.json'),
    log = new EventLog(file, 3);
  try {
    for (let i = 0; i < 10; i++) log.note('info', 'System', 'Event ' + i);
    log.issue('a', 'error', 'Modbus', 'Timeout');
    log.flush();
    assert.equal(log.entries.length, 3);
    const resumed = new EventLog(file, 3);
    assert.equal(resumed.entries.length, 3);
    assert.equal(resumed.active.size, 0);
    assert.equal(resumed.query({ search: 'Timeout' }).total, 1);
    resumed.flush();
  } finally {
    clearTimeout(log.timer);
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test('event messages and contexts do not retain credentials', () => {
  const log = new EventLog();
  log.note(
    'error',
    'MQTT',
    'password=topsecret token="mytoken" mqtt://user:othersecret@example.test',
    { password: 'contextsecret' },
  );
  const text = JSON.stringify(log.entries);
  for (const secret of ['topsecret', 'mytoken', 'othersecret', 'contextsecret'])
    assert(!text.includes(secret));
});

'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const { validate } = require('../config'),
  Formula = require('../public/formula'),
  Topics = require('../public/topics'),
  Engine = require('../engine');
function legacy() {
  return {
    devices: [
      {
        id: 'd',
        name: 'Legacy meter',
        host: '192.0.2.10',
        port: 502,
        unitId: 3,
        interval: 60000,
        timeout: 2000,
        enabled: false,
      },
    ],
    brokers: [
      {
        id: 'b',
        name: 'Broker',
        url: 'mqtt://192.0.2.20:1883',
        enabled: false,
        username: 'legacy-user',
        hasPassword: true,
      },
    ],
    iec: [{ id: 's', name: 'IEC', host: '192.0.2.30', port: 2404, role: 'server', enabled: false }],
    points: [
      {
        id: 'p',
        name: 'Legacy measurement',
        source: 'modbus',
        device: 'd',
        address: 619,
        fc: 3,
        dataType: 'int16',
        order: 'ABCD',
        scale: 0.1,
        offset: -2,
        enabled: true,
        unit: 'W',
        mqtt: {
          enabled: true,
          broker: 'b',
          topic: 'Test/old/L1',
          qos: 1,
          retain: true,
          format: 'json',
        },
        output: { enabled: true, connection: 's', ca: 7, ioa: 100, type: 'M_ME_NC_1' },
      },
    ],
  };
}
test('pre-profile/network export imports with neutral defaults; values, topics and IEC addresses unchanged', () => {
  const c = legacy(),
    original = structuredClone(c);
  validate(c);
  assert.deepEqual(c.profiles, []);
  assert.deepEqual(c.network, { clientAddress: '' });
  assert.deepEqual(c.devices, original.devices);
  assert.deepEqual(c.points, original.points);
  assert.equal(Topics.topic(c.devices[0], c.points[0]), 'Test/old/L1');
  assert.equal(Formula.transform(c.points[0])(12.3456789), 12.3456789);
  c.points[0].mqtt.topic = ' /legacy/topic with spaces/ ';
  assert.equal(Topics.topic(c.devices[0], c.points[0]), ' /legacy/topic with spaces/ ');
});
test('0.3 export with profiles/batching reloads and round-trips without changing routing or credentials', async () => {
  const c = legacy();
  c.network = { clientAddress: '' };
  c.devices[0].batchReads = false;
  c.profiles = [];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-legacy-')),
    engine = new Engine(dir);
  try {
    c.brokers[0].password = 'stored-test-password';
    await engine.save(c);
    const exported = engine.publicConfig();
    assert.equal(exported.brokers[0].password, undefined);
    const points = JSON.stringify(exported.points),
      devices = JSON.stringify(exported.devices);
    await engine.save(exported);
    assert.equal(JSON.stringify(engine.config.points), points);
    assert.equal(JSON.stringify(engine.config.devices), devices);
    assert.equal(engine.config.brokers[0].password, 'stored-test-password');
    const loaded = new Engine(dir);
    assert.equal(loaded.config.devices[0].batchReads, false);
    assert.equal(loaded.config.points[0].output.ca, 7);
    assert.equal(loaded.config.points[0].output.ioa, 100);
    assert.equal(Topics.topic(loaded.config.devices[0], loaded.config.points[0]), 'Test/old/L1');
  } finally {
    await engine.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

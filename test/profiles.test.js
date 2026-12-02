'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const Profiles = require('../public/profiles'),
  { validate } = require('../config');
const ids = () => {
  let n = 0;
  return () => `new-${++n}`;
};
function fixture() {
  return {
    devices: [
      {
        id: 'd',
        name: 'Deye',
        host: '192.0.2.10',
        port: 502,
        unitId: 1,
        interval: 60000,
        timeout: 2000,
        enabled: false,
      },
    ],
    brokers: [
      {
        id: 'b',
        name: 'Broker',
        url: 'mqtt://127.0.0.1',
        username: 'private-user',
        password: 'private-password',
        enabled: false,
      },
    ],
    iec: [
      { id: 's', name: 'Leitstelle', host: '0.0.0.0', port: 2404, role: 'server', enabled: false },
    ],
    points: [
      {
        id: 'p',
        device: 'd',
        name: 'Leistung',
        source: 'modbus',
        enabled: true,
        address: 619,
        fc: 3,
        dataType: 'int16',
        order: 'ABCD',
        scale: 0.1,
        offset: 0,
        unit: 'W',
        mqtt: {
          enabled: true,
          broker: 'b',
          topic: 'energie/deye1/leistung',
          qos: 1,
          retain: true,
          format: 'json',
        },
        output: { enabled: true, connection: 's', ca: 1, ioa: 100, type: 'M_ME_NC_1' },
      },
    ],
    profiles: [],
  };
}
const snapshot = (c) =>
  Profiles.fromDevice(
    c,
    'd',
    {
      name: 'Deye-Profil',
      description: 'Registervorlage',
      stripPrefix: Profiles.commonPrefix(c.points),
    },
    ids(),
  );
const options = {
  name: 'Deye 2',
  host: '192.0.2.11',
  port: 502,
  unitId: 2,
  interval: 1000,
  timeout: 2000,
  enabled: false,
  broker: 'b',
  connection: 's',
  ca: 1,
  ioaOffset: 1,
  topicPrefix: 'energie/deye2',
};
test('profile snapshot omits credentials and source IP; instance has independent registers, topics and IEC addresses', () => {
  const c = fixture(),
    profile = snapshot(c),
    original = structuredClone(c);
  assert.equal(profile.topicPrefix, 'energie/deye1');
  assert.equal(profile.points[0].mqtt.topic, 'leistung');
  const text = JSON.stringify(profile);
  for (const secret of ['192.0.2.10', 'private-password', 'private-user'])
    assert(!text.includes(secret));
  assert.equal(profile.points[0].mqtt.broker, undefined);
  assert.equal(profile.points[0].output.connection, undefined);
  const result = Profiles.instantiate(c, profile, options, ids());
  assert.equal(result.device.host, '192.0.2.11');
  assert.equal(result.device.unitId, 2);
  assert.notEqual(result.points[0].id, 'p');
  assert.equal(result.points[0].device, result.device.id);
  assert.equal(result.points[0].address, 619);
  assert.equal(result.points[0].scale, 0.1);
  assert.equal(result.points[0].mqtt.topic, 'energie/deye2/leistung');
  assert.equal(result.points[0].output.ioa, 101);
  c.devices.push(result.device);
  c.points.push(...result.points);
  c.profiles.push(profile);
  validate(c);
  result.points[0].address = 777;
  assert.equal(profile.points[0].address, 619);
  assert.equal(original.points[0].address, 619);
});
test('profile loading checks duplicate IEC addresses, range limits, omitted outputs and topic overrides', () => {
  const c = fixture(),
    p = snapshot(c);
  assert.equal(Profiles.suggestOffset(c, p, 's', 1), 1);
  assert.throws(
    () => Profiles.instantiate(c, p, { ...options, ioaOffset: 0 }, ids()),
    /bereits belegt/,
  );
  assert.throws(
    () => Profiles.instantiate(c, p, { ...options, ioaOffset: 16777215 }, ids()),
    /ungültige IEC-Adresse/,
  );
  assert.throws(
    () => Profiles.instantiate(c, p, { ...options, topics: ['bad/#'] }, ids()),
    /MQTT-Topic/,
  );
  const result = Profiles.instantiate(
    c,
    p,
    { ...options, broker: '', connection: '', topics: ['neu/leistung'] },
    ids(),
  );
  assert.equal(result.points[0].mqtt.enabled, false);
  assert.equal(result.points[0].output.enabled, false);
  assert.equal(result.points[0].mqtt.topic, 'energie/deye2/neu/leistung');
  assert.deepEqual(p, snapshot(c));
});
test('legacy configs remain valid and malformed profile register definitions are rejected', () => {
  const c = fixture();
  delete c.profiles;
  validate(c);
  assert.deepEqual(c.profiles, []);
  c.profiles.push(snapshot(c));
  c.profiles[0].points[0].address = 65535;
  c.profiles[0].points[0].dataType = 'float64';
  assert.throws(() => validate(c), /Registerbereich/);
});
test('profiles persist without restarting active runtime or changing source devices', async () => {
  const Engine = require('../engine'),
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-profile-test-'));
  const engine = new Engine(dir);
  try {
    await engine.save(fixture());
    const generation = engine.generation,
      devices = JSON.stringify(engine.config.devices),
      points = JSON.stringify(engine.config.points);
    const input = engine.publicConfig();
    input.profiles = [snapshot(input)];
    await engine.save(input);
    assert.equal(engine.generation, generation, 'profile-only update must not restart connections');
    assert.equal(JSON.stringify(engine.config.devices), devices);
    assert.equal(JSON.stringify(engine.config.points), points);
    const restored = new Engine(dir);
    assert.equal(restored.config.profiles[0].name, 'Deye-Profil');
    assert.equal(restored.config.profiles[0].points[0].mqtt.topic, 'leistung');
    assert(!JSON.stringify(restored.publicConfig()).includes('private-password'));
  } finally {
    await engine.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

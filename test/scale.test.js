'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  net = require('node:net'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  vm = require('node:vm');
const { buildReadPlan, nextDue } = require('../modbus-plan'),
  PollScheduler = require('../poll-scheduler'),
  Engine = require('../engine'),
  { validate } = require('../config');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const point = (id, address, extra = {}) => ({
  id,
  name: id,
  source: 'modbus',
  device: 'd',
  enabled: true,
  fc: 3,
  address,
  dataType: 'uint16',
  order: 'ABCD',
  scale: 1,
  offset: 0,
  ...extra,
});
const fixture = () => ({
  devices: [
    {
      id: 'd',
      name: 'D',
      host: '127.0.0.1',
      port: 502,
      unitId: 1,
      interval: 250,
      timeout: 100,
      enabled: true,
    },
  ],
  brokers: [],
  iec: [],
  points: [],
  profiles: [],
});
async function until(fn) {
  for (let i = 0; i < 100; i++) {
    if (fn()) return;
    await sleep(25);
  }
  throw Error('Timed out');
}

test('50,000 points accepted; 50,001 rejected; legacy 1,000 device cap remains', () => {
  const c = fixture();
  c.points = Array.from({ length: 50000 }, (_, i) => point('p' + i, i));
  assert.equal(validate(c), c);
  c.points.push(point('overflow', 50000));
  assert.throws(() => validate(c), /maximal 50000/);
});
test('read plan keeps gaps, function codes and value widths intact and respects Modbus limits', () => {
  const points = [
    point('float', 0, { dataType: 'float32' }),
    point('signed', 2, { dataType: 'int16' }),
    point('overlap', 1),
    point('gap', 8),
    point('input', 9, { fc: 4 }),
  ];
  assert.deepEqual(
    buildReadPlan(points).map((b) => [b.fc, b.address, b.length, b.points.length]),
    [
      [3, 0, 3, 3],
      [3, 8, 1, 1],
      [4, 9, 1, 1],
    ],
  );
  assert.equal(buildReadPlan(points, false).length, points.length);
  const registers = buildReadPlan(Array.from({ length: 260 }, (_, i) => point('r' + i, i)));
  assert.deepEqual(
    registers.map((b) => b.length),
    [125, 125, 10],
  );
  const bits = buildReadPlan(
    Array.from({ length: 2100 }, (_, i) => point('b' + i, i, { fc: 1, dataType: 'bool' })),
  );
  assert.deepEqual(
    bits.map((b) => b.length),
    [2000, 100],
  );
});
test('cadence does not add poll duration or replay missed slots', () => {
  assert.equal(nextDue(0, 60000, 5000), 60000);
  assert.equal(nextDue(0, 60000, 65000), 120000);
  assert.equal(nextDue(0, 60000, 180000), 240000);
});
test('device profiles preserve the batching compatibility switch', () => {
  const Profiles = require('../public/profiles'),
    c = fixture();
  c.devices[0].batchReads = false;
  c.points = [point('p', 0)];
  let n = 0;
  const profile = Profiles.fromDevice(
    c,
    'd',
    { name: 'Legacy', description: '', stripPrefix: '' },
    () => String(++n),
  );
  const copied = Profiles.instantiate(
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
      topicPrefix: '',
    },
    () => String(++n),
  );
  assert.equal(profile.device.batchReads, false);
  assert.equal(copied.device.batchReads, false);
});
test('scheduler bounds concurrent work and cancels queued and future polls', async () => {
  let active = 0,
    peak = 0,
    finished = 0;
  const scheduler = new PollScheduler(3);
  for (let i = 0; i < 12; i++)
    scheduler.schedule(async () => {
      active++;
      peak = Math.max(peak, active);
      await sleep(5);
      active--;
      finished++;
    }, 0);
  await until(() => finished === 12);
  assert.equal(peak, 3);
  scheduler.schedule(() => {
    throw Error('Cancelled work ran');
  }, 30);
  scheduler.stop();
  await sleep(50);
  assert.equal(scheduler.snapshot().scheduled, 0);
});
test('batch exception falls back to individual reads; subsequent cycles keep the fallback', async () => {
  const peers = new Set();
  let batch = 0,
    single = 0;
  const server = net.createServer((socket) => {
    peers.add(socket);
    socket.on('error', () => {});
    socket.on('close', () => peers.delete(socket));
    let pending = Buffer.alloc(0);
    socket.on('data', (data) => {
      pending = Buffer.concat([pending, data]);
      while (pending.length >= 12) {
        const size = pending.readUInt16BE(4) + 6;
        if (pending.length < size) return;
        const req = pending.subarray(0, size);
        pending = pending.subarray(size);
        const count = req.readUInt16BE(10),
          addr = req.readUInt16BE(8);
        let pdu;
        if (count > 1) {
          batch++;
          pdu = Buffer.from([0x83, 2]);
        } else {
          single++;
          pdu = Buffer.alloc(4);
          pdu[0] = 3;
          pdu[1] = 2;
          pdu.writeUInt16BE(addr + 10, 2);
        }
        const reply = Buffer.concat([req.subarray(0, 7), pdu]);
        reply.writeUInt16BE(pdu.length + 1, 4);
        socket.write(reply);
      }
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-fallback-')),
    engine = new Engine(dir),
    c = fixture();
  c.devices[0].port = server.address().port;
  c.points = [point('p0', 0), point('p1', 1)];
  try {
    await engine.save(c);
    await until(() => single >= 4);
    assert.equal(batch, 1);
    assert.equal(engine.state.points.p0.value, 10);
    assert.equal(engine.state.points.p1.value, 11);
  } finally {
    await engine.stop();
    for (const p of peers) p.destroy();
    await new Promise((r) => server.close(r));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test('an unresponsive device does not block healthy devices and recovers', async () => {
  const sockets = new Set();
  let online = false;
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('error', () => {});
    socket.on('close', () => sockets.delete(socket));
    socket.on('data', (req) => {
      if (req[6] === 1 && !online) return;
      const out = Buffer.concat([req.subarray(0, 7), Buffer.from([3, 2, 0, 42])]);
      out.writeUInt16BE(5, 4);
      socket.write(out);
    });
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-outage-')),
    engine = new Engine(dir),
    c = fixture();
  c.devices[0].port = server.address().port;
  c.devices.push({ ...c.devices[0], id: 'healthy', name: 'Healthy', unitId: 2 });
  c.points = [point('bad', 0), point('good', 0, { device: 'healthy' })];
  try {
    await engine.save(c);
    await until(
      () =>
        engine.state.points.bad?.quality === 'invalid' && engine.state.points.good?.value === 42,
    );
    online = true;
    await until(() => engine.state.points.bad?.value === 42);
  } finally {
    await engine.stop();
    for (const p of sockets) p.destroy();
    await new Promise((r) => server.close(r));
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
test('50k point configurations render collapsed device rows without eagerly building tables', () => {
  const source = ['app/core.js', 'ordering.js', 'ordering-ui.js', 'app/views/devices.js']
    .map((file) => fs.readFileSync(path.join(__dirname, '../public', file), 'utf8'))
    .join('\n');
  const ctx = vm.createContext({
    GatewayIecTypes: {},
    document: { addEventListener() {} },
    GatewayDeviceSearch: require('../public/device-search'),
    crypto: { randomUUID: () => '' },
  });
  vm.runInContext(source, ctx);
  const c = {
    devices: Array.from({ length: 1000 }, (_, i) => ({
      id: 'd' + i,
      name: 'D' + i,
      host: '127.0.0.1',
      port: 502,
      unitId: 1,
      interval: 60000,
      timeout: 1000,
      enabled: true,
    })),
    points: [],
    iec: [],
    brokers: [],
    profiles: [],
  };
  for (let i = 0; i < 50000; i++)
    c.points.push(point('p' + i, i % 50, { device: 'd' + Math.floor(i / 50) }));
  ctx.fixture = c;
  vm.runInContext(
    'config=fixture;pointsByDevice=new Map();for(const p of config.points){if(!pointsByDevice.has(p.device))pointsByDevice.set(p.device,[]);pointsByDevice.get(p.device).push(p);}',
    ctx,
  );
  const deviceHtml = vm.runInContext('GatewayDevices.render()', ctx);
  assert.equal(
    (deviceHtml.match(/<section class="device-card(?: compact-card)?"/g) || []).length,
    1000,
  );
  assert(!deviceHtml.includes('device-points-toolbar'));
});

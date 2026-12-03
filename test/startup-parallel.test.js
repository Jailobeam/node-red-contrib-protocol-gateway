'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  net = require('node:net'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const Engine = require('../engine');
test('three devices with 50 points start together despite 60-second polling cadence', async (t) => {
  const sockets = new Set(),
    servers = [],
    seen = new Set(),
    requestTimes = [],
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-warmup-')),
    engine = new Engine(dir);
  let release;
  const barrier = new Promise((r) => (release = r));
  const config = { devices: [], points: [], brokers: [], iec: [], profiles: [] };
  for (let i = 0; i < 3; i++) {
    const server = net.createServer((socket) => {
      sockets.add(socket);
      socket.on('error', () => {});
      socket.on('close', () => sockets.delete(socket));
      let pending = Buffer.alloc(0);
      socket.on('data', (data) => {
        pending = Buffer.concat([pending, data]);
        while (pending.length >= 12) {
          const n = pending.readUInt16BE(4) + 6;
          if (pending.length < n) return;
          const req = Buffer.from(pending.subarray(0, n));
          pending = pending.subarray(n);
          const count = req.readUInt16BE(10);
          assert.equal(count, 50);
          requestTimes.push(performance.now());
          seen.add(i);
          if (seen.size === 3) release();
          barrier.then(() => {
            if (socket.destroyed) return;
            const pdu = Buffer.alloc(2 + count * 2);
            pdu[0] = 3;
            pdu[1] = count * 2;
            for (let j = 0; j < count; j++) pdu.writeUInt16BE(i * 100 + j, 2 + j * 2);
            const reply = Buffer.concat([req.subarray(0, 7), pdu]);
            reply.writeUInt16BE(pdu.length + 1, 4);
            socket.write(reply);
          });
        }
      });
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    servers.push(server);
    config.devices.push({
      id: 'd' + i,
      name: 'Device ' + i,
      enabled: true,
      host: '127.0.0.1',
      port: server.address().port,
      unitId: 1,
      interval: 60000,
      timeout: 2000,
    });
    for (let j = 0; j < 50; j++)
      config.points.push({
        id: 'p' + i + '-' + j,
        name: 'Point ' + j,
        device: 'd' + i,
        source: 'modbus',
        enabled: true,
        address: j,
        fc: 3,
        dataType: 'uint16',
        order: 'ABCD',
        scale: 1,
        offset: 0,
        mqtt: { enabled: false },
        output: { enabled: false },
      });
  }
  t.after(async () => {
    release();
    await engine.stop();
    for (const s of sockets) s.destroy();
    await Promise.all(servers.map((s) => new Promise((r) => s.close(r))));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  const started = performance.now();
  await engine.save(config);
  for (
    let i = 0;
    i < 100 &&
    Object.values(engine.state.devices).filter((d) => d.status === 'verbunden').length !== 3;
    i++
  )
    await new Promise((r) => setTimeout(r, 20));
  assert.equal(seen.size, 3, 'all devices must request data before any server responds');
  assert.equal(
    Object.values(engine.state.devices).filter((d) => d.status === 'verbunden').length,
    3,
  );
  assert.equal(Object.values(engine.state.points).filter((p) => p.quality === 'good').length, 150);
  assert(
    performance.now() - started < 2000,
    'initial poll must not wait for 20/40-second cadence phases',
  );
  assert(Math.max(...requestTimes) - Math.min(...requestTimes) < 1000);
  await new Promise((r) => setTimeout(r, 80));
  assert.equal(requestTimes.length, 3, 'warm-up must not trigger immediate duplicate polls');
  assert.equal(engine.scheduler.limit, 32);
  assert.equal(engine.state.points['p2-49'].value, 249);
  const rates = engine.traffic.snapshot().rates;
  assert.equal(rates.values / rates.modbusRequests, 50);
  assert.equal(rates.connections, rates.modbusRequests);
});

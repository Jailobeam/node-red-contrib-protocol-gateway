'use strict';
// Real TCP simulator: 500 independent device sockets, 20 adjacent registers each.
const net = require('node:net'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  { performance, monitorEventLoopDelay } = require('node:perf_hooks');
const Engine = require('../engine');
const servers = [],
  sockets = new Set(),
  counts = new Map(),
  values = new Map();
let totalRequests = 0;
const interval = Number(process.env.LOAD_INTERVAL_MS || 60000),
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-10k-load-')),
  engine = new Engine(dir),
  lag = monitorEventLoopDelay({ resolution: 20 });
lag.enable();
const cpuStart = process.cpuUsage();
let ticker;
async function main() {
  const c = {
    devices: [],
    points: [],
    brokers: [],
    iec: [],
    profiles: [],
    network: { clientAddress: '' },
  };
  for (let d = 0; d < 500; d++) {
    const server = net.createServer((socket) => {
      sockets.add(socket);
      socket.on('error', () => {});
      socket.on('close', () => sockets.delete(socket));
      let pending = Buffer.alloc(0);
      socket.on('data', (data) => {
        pending = Buffer.concat([pending, data]);
        while (pending.length >= 12) {
          const size = pending.readUInt16BE(4) + 6;
          if (pending.length < size) return;
          const request = pending.subarray(0, size);
          pending = pending.subarray(size);
          const address = request.readUInt16BE(8),
            quantity = request.readUInt16BE(10);
          assert.equal(quantity, 20);
          totalRequests++;
          const pdu = Buffer.alloc(2 + quantity * 2);
          pdu[0] = 3;
          pdu[1] = quantity * 2;
          for (let i = 0; i < quantity; i++) pdu.writeUInt16BE(d * 20 + address + i, i * 2 + 2);
          const reply = Buffer.concat([request.subarray(0, 7), pdu]);
          reply.writeUInt16BE(pdu.length + 1, 4);
          setTimeout(() => {
            if (!socket.destroyed) socket.write(reply);
          }, 20);
        }
      });
    });
    await new Promise((r) => server.listen(0, '127.0.0.1', r));
    servers.push(server);
    c.devices.push({
      id: 'd' + d,
      name: 'Device ' + d,
      host: '127.0.0.1',
      port: server.address().port,
      unitId: 1,
      interval,
      timeout: 1000,
      enabled: true,
    });
    for (let i = 0; i < 20; i++)
      c.points.push({
        id: 'p' + (d * 20 + i),
        name: 'Value ' + (d * 20 + i),
        source: 'modbus',
        device: 'd' + d,
        enabled: true,
        fc: 3,
        address: i,
        dataType: 'uint16',
        order: 'ABCD',
        scale: 1,
        offset: 0,
        formula: 'map(x, 0, 10000, 0, 100)',
        decimals: 2,
        mqtt: { enabled: false },
        output: { enabled: false },
      });
  }
  engine.on('value', (msg) => {
    assert.equal(msg.gateway.quality, 'good');
    counts.set(msg.gateway.id, (counts.get(msg.gateway.id) || 0) + 1);
    values.set(msg.gateway.id, msg.payload);
  });
  const epoch = performance.now();
  await engine.save(c);
  ticker = setInterval(
    () =>
      console.log(
        'Load progress: ' +
          counts.size +
          '/10000 values; ' +
          totalRequests +
          ' TCP block reads; ' +
          Math.round((performance.now() - epoch) / 1000) +
          ' s',
      ),
    20000,
  );
  const end = performance.now() + interval * 2 + 15000;
  while (performance.now() < end) {
    if (counts.size === 10000 && [...counts.values()].every((n) => n >= 2)) break;
    await new Promise((r) => setTimeout(r, 100));
  }
  assert.equal(counts.size, 10000);
  assert(
    [...counts.values()].every((n) => n >= 2),
    'Every point must complete two minute cycles',
  );
  for (let i = 0; i < 10000; i++) assert.equal(values.get('p' + i), i / 100);
  const elapsed = performance.now() - epoch,
    cpu = process.cpuUsage(cpuStart);
  const result = {
    devices: 500,
    points: 10000,
    intervalMs: interval,
    cyclesPerPoint: Math.min(...counts.values()),
    requests: totalRequests,
    expectedRequestsPerCycle: 500,
    elapsedSeconds: Number((elapsed / 1000).toFixed(2)),
    rssMB: Number((process.memoryUsage().rss / 1048576).toFixed(1)),
    cpuSeconds: Number(((cpu.user + cpu.system) / 1e6).toFixed(2)),
    eventLoopP99Ms: Number((lag.percentile(99) / 1e6).toFixed(2)),
    eventLoopMaxMs: Number((lag.max / 1e6).toFixed(2)),
  };
  console.log('LOAD PASS ' + JSON.stringify(result));
  fs.mkdirSync(path.join(__dirname, '../release'), { recursive: true });
  fs.writeFileSync(
    path.join(__dirname, '../release/scale-formula-load-results-' + interval + '.json'),
    JSON.stringify(result, null, 2) + '\n',
  );
}
main()
  .catch((e) => {
    console.error(e.stack);
    process.exitCode = 1;
  })
  .finally(async () => {
    clearInterval(ticker);
    lag.disable();
    await engine.stop();
    for (const s of sockets) s.destroy();
    await Promise.all(servers.map((s) => new Promise((r) => s.close(r))));
    fs.rmSync(dir, { recursive: true, force: true });
  });

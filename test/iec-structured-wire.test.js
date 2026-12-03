'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  net = require('node:net'),
  fs = require('node:fs'),
  path = require('node:path'),
  os = require('node:os');
const Engine = require('../engine'),
  Address = require('../public/iec-address');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn) {
  for (let i = 0; i < 240; i++) {
    if (fn()) return;
    await sleep(25);
  }
  throw Error('IEC structured-address timeout');
}
test('structured IOA 1/2/3 is sent as IOA 66051 with separate ASDU Region 12 / Station 34 in real IEC-104 telegrams', async () => {
  const reserve = net.createServer();
  await new Promise((r) => reserve.listen(0, '127.0.0.1', r));
  const port = reserve.address().port;
  await new Promise((r) => reserve.close(r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-ioa-')),
    engine = new Engine(dir);
  let client;
  try {
    await engine.save({
      devices: [
        {
          id: 'd',
          name: 'Disabled test device',
          host: '192.0.2.1',
          port: 502,
          unitId: 1,
          interval: 60000,
          timeout: 1000,
          enabled: false,
        },
      ],
      brokers: [],
      profiles: [],
      iec: [{ id: 's', name: 'IEC', host: '127.0.0.1', port, role: 'server', enabled: true }],
      points: [
        {
          id: 'p',
          name: 'Online',
          source: 'connection',
          device: 'd',
          enabled: true,
          scale: 1,
          offset: 0,
          mqtt: { enabled: false },
          output: {
            enabled: true,
            connection: 's',
            ca: Address.joinCa(12, 34),
            ioa: Address.join(1, 2, 3),
            type: 'M_SP_NA_1',
          },
        },
      ],
    });
    await until(() => engine.state.iec.s?.status === 'lauscht');
    const frames = [];
    client = net.connect(port, '127.0.0.1');
    client.on('error', () => {});
    let pending = Buffer.alloc(0);
    client.on('data', (data) => {
      pending = Buffer.concat([pending, data]);
      while (pending.length >= 2) {
        const n = pending[1] + 2;
        if (pending.length < n) return;
        frames.push(Buffer.from(pending.subarray(0, n)));
        pending = pending.subarray(n);
      }
    });
    await new Promise((r) => client.once('connect', r));
    client.write(Buffer.from([0x68, 4, 7, 0, 0, 0]));
    await until(() => frames.some((f) => f[2] === 0x0b));
    const interrogation = Buffer.from([0x68, 14, 0, 0, 0, 0, 100, 1, 6, 0, 34, 12, 0, 0, 0, 20]);
    client.write(interrogation);
    await until(() => frames.some((f) => f.length >= 16 && f[6] === 1 && f[8] === 20));
    const frame = frames.find((f) => f.length >= 16 && f[6] === 1 && f[8] === 20);
    assert.equal(frame.readUInt16LE(10), 3106);
    assert.deepEqual([...frame.subarray(10, 12)], [34, 12]);
    assert.equal(frame.readUIntLE(12, 3), 66051);
    assert.deepEqual([...frame.subarray(12, 15)], [3, 2, 1]);
  } finally {
    client?.destroy();
    await engine.stop();
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

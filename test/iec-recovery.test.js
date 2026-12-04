'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  net = require('node:net');
const IEC = require('../iec');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(fn, timeout = 16000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (fn()) return;
    await sleep(25);
  }
  throw Error('IEC recovery timeout');
}
async function reserve() {
  const server = net.createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}
const connection = (id, port, host = '127.0.0.1') => ({
  id,
  name: id,
  host,
  port,
  enabled: true,
  role: 'server',
});

test('occupied IEC port recovers automatically without interrupting another listener; cached values survive worker restart', async (t) => {
  const blocked = await reserve(),
    free = await reserve();
  const blockedPort = blocked.address().port,
    freePort = free.address().port;
  await new Promise((resolve) => free.close(resolve));
  const events = [],
    sockets = [];
  const stack = new IEC(
    {
      iec: [connection('blocked', blockedPort), connection('healthy', freePort)],
      points: [
        {
          id: 'p',
          enabled: true,
          output: { enabled: true, connection: 'blocked', ca: 1, ioa: 1, type: 'M_ME_NC_1' },
        },
      ],
    },
    (e) => events.push(e),
  );
  let state = {};
  const originalEmit = stack.emit;
  stack.emit = (e) => {
    if (e.event === 'status') state = e.connections;
    originalEmit(e);
  };
  t.after(async () => {
    sockets.forEach((s) => s.destroy());
    await stack.stop();
    if (blocked.listening) await new Promise((resolve) => blocked.close(resolve));
  });
  stack.start();
  stack.publish('p', 42.5, 'good');
  await until(() => state.blocked?.status === 'Fehler' && state.healthy?.status === 'lauscht');
  assert.match(state.blocked.detail, /EADDRINUSE/);
  assert.match(state.blocked.detail, /5 s/);
  assert(!events.some((e) => e.event === 'status' && e.connections.healthy?.status === 'Fehler'));
  const healthyWorker = stack.servers.get('healthy').child;
  const healthyClient = net.connect(freePort, '127.0.0.1');
  sockets.push(healthyClient);
  await new Promise((resolve, reject) => {
    healthyClient.once('connect', resolve);
    healthyClient.once('error', reject);
  });
  await new Promise((resolve) => blocked.close(resolve));
  await until(() => state.blocked?.status === 'lauscht');
  // A crash must also restart just this listener and replay its last value.
  const oldWorker = stack.servers.get('blocked').child;
  oldWorker.kill('SIGKILL');
  await until(() => state.blocked?.status === 'Fehler');
  await until(
    () => state.blocked?.status === 'lauscht' && stack.servers.get('blocked').child !== oldWorker,
  );
  assert.equal(stack.servers.get('healthy').child, healthyWorker);
  assert(!healthyClient.destroyed);
  const frames = [],
    client = net.connect(blockedPort, '127.0.0.1');
  sockets.push(client);
  let buffer = Buffer.alloc(0);
  client.on('data', (data) => {
    buffer = Buffer.concat([buffer, data]);
    while (buffer.length >= 2 && buffer.length >= buffer[1] + 2) {
      const length = buffer[1] + 2;
      frames.push(buffer.subarray(0, length));
      buffer = buffer.subarray(length);
    }
  });
  await new Promise((resolve, reject) => {
    client.once('connect', resolve);
    client.once('error', reject);
  });
  client.write(Buffer.from([0x68, 4, 7, 0, 0, 0]));
  await until(() => frames.some((f) => f[2] === 11));
  // General interrogation: M_ME_NC_1 must contain the replayed value.
  client.write(Buffer.from([0x68, 14, 0, 0, 0, 0, 100, 1, 6, 0, 1, 0, 0, 0, 0, 20]));
  await until(() =>
    frames.some((f) => f.length >= 20 && f[6] === 13 && f.readFloatLE(15) === 42.5),
  );
});

test('missing bind address is diagnosed and stopping cancels subsequent retries', async () => {
  const events = [];
  const stack = new IEC({ iec: [connection('missing', 2404, '192.0.2.123')], points: [] }, (e) =>
    events.push(e),
  );
  stack.start();
  await until(() => events.some((e) => e.connections?.missing?.status === 'Fehler'));
  const fault = events.find((e) => e.connections?.missing?.status === 'Fehler');
  assert.match(fault.connections.missing.detail, /EADDRNOTAVAIL/);
  assert.match(fault.connections.missing.detail, /Bind-IP/);
  await stack.stop();
  const count = events.length;
  await sleep(5200);
  assert.equal(events.length, count);
  assert(!stack.servers.get('missing').child);
});

'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  net = require('node:net'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const Engine = require('../engine'),
  { decode } = require('../decode'),
  { validate } = require('../config');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn, ms = 12000) {
  const start = Date.now();
  while (Date.now() - start < ms) {
    if (fn()) return;
    await sleep(50);
  }
  throw Error('Timeout waiting for protocol result');
}
async function listen(server) {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return server.address().port;
}
function wire(socket, onFrame) {
  let b = Buffer.alloc(0);
  socket.on('data', (d) => {
    b = Buffer.concat([b, d]);
    while (b.length >= 2) {
      if (b[0] !== 0x68) {
        socket.destroy();
        return;
      }
      const n = b[1] + 2;
      if (b.length < n) return;
      const f = b.subarray(0, n);
      b = b.subarray(n);
      onFrame(f);
    }
  });
}
function iFrame(asdu, seq = 0, ack = 0) {
  const f = Buffer.alloc(6 + asdu.length);
  f[0] = 0x68;
  f[1] = f.length - 2;
  f.writeUInt16LE(seq * 2, 2);
  f.writeUInt16LE(ack * 2, 4);
  asdu.copy(f, 6);
  return f;
}
function asdu(type, ca, ioa, value, cot = 3) {
  const b = Buffer.alloc(type === 100 ? 10 : 14);
  b[0] = type;
  b[1] = 1;
  b[2] = cot;
  b.writeUInt16LE(ca, 4);
  b.writeUIntLE(ioa, 6, 3);
  if (type === 100) b[9] = value;
  else {
    b.writeFloatLE(value, 9);
    b[13] = 0;
  }
  return b;
}
test('Modbus decoding matches independent IEEE754 and signed register fixtures', () => {
  assert.equal(decode([0x42f6, 0xe979], 'float32', 'ABCD'), 123.45600128173828);
  assert.equal(decode([0xe979, 0x42f6], 'float32', 'CDAB'), 123.45600128173828);
  assert.equal(decode([0x79e9, 0xf642], 'float32', 'DCBA'), 123.45600128173828);
});
test('reject duplicate IEC addresses and invalid Modbus register spans', () => {
  const c = {
    devices: [
      {
        id: 'd',
        name: 'D',
        host: '127.0.0.1',
        port: 502,
        unitId: 1,
        interval: 1000,
        timeout: 1000,
      },
    ],
    brokers: [],
    iec: [],
    points: [
      {
        id: 'p',
        name: 'P',
        source: 'modbus',
        device: 'd',
        address: 65535,
        fc: 3,
        dataType: 'float32',
        order: 'ABCD',
        scale: 1,
        offset: 0,
      },
    ],
  };
  assert.throws(() => validate(c), /Registerbereich/);
  c.points = [];
  c.iec = [{ id: 's', name: 'S', role: 'client', host: '127.0.0.1', port: 2404 }];
  assert.throws(() => validate(c), /Nur IEC-104-Server/);
  c.iec[0] = { ...c.iec[0], role: 'server', host: '0.0.0.0' };
  const point = {
    id: 'a',
    name: 'A',
    source: 'modbus',
    device: 'd',
    address: 0,
    fc: 3,
    dataType: 'uint16',
    order: 'ABCD',
    scale: 1,
    offset: 0,
    output: { enabled: true, connection: 's', ca: 1, ioa: 1, type: 'M_ME_NC_1' },
  };
  c.points = [point, { ...point, id: 'b' }];
  assert.throws(() => validate(c), /Doppelte IEC-Ausgangsadresse/);
});
test('real Modbus TCP → MQTT + IEC104 server; general interrogation and outage quality', async (t) => {
  const sockets = new Set(),
    servers = [];
  const cleanupServer = (server) => {
    servers.push(server);
    server.on('connection', (s) => {
      sockets.add(s);
      s.on('error', () => {});
      s.on('close', () => sockets.delete(s));
    });
    return server;
  };
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-test-'));
  const engine = new Engine(dir);
  t.after(async () => {
    await engine.stop();
    for (const s of sockets) s.destroy();
    for (const s of servers) await new Promise((r) => s.close(r));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  let modbusOnline = true,
    modbusPeer,
    mqttPeer;
  const mb = cleanupServer(
    net.createServer((socket) => {
      modbusPeer = socket.remoteAddress;
      let b = Buffer.alloc(0);
      socket.on('data', (d) => {
        b = Buffer.concat([b, d]);
        while (b.length >= 7) {
          const len = b.readUInt16BE(4) + 6;
          if (b.length < len) return;
          const req = b.subarray(0, len);
          b = b.subarray(len);
          if (!modbusOnline) {
            socket.destroy();
            return;
          }
          const data = Buffer.alloc(4);
          data.writeFloatBE(12.5);
          const res = Buffer.concat([req.subarray(0, 7), Buffer.from([3, 4]), data]);
          res.writeUInt16BE(7, 4);
          socket.write(res);
        }
      });
    }),
  );
  const mbPort = await listen(mb);
  const mqttMessages = [];
  const broker = cleanupServer(
    net.createServer((socket) => {
      mqttPeer = socket.remoteAddress;
      let b = Buffer.alloc(0);
      socket.on('data', (d) => {
        b = Buffer.concat([b, d]);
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
          const packet = b.subarray(i, i + n),
            type = b[0] >> 4;
          b = b.subarray(i + n);
          if (type === 1) socket.write(Buffer.from([0x20, 2, 0, 0]));
          if (type === 12) socket.write(Buffer.from([0xd0, 0]));
          if (type === 3) {
            const size = packet.readUInt16BE(0),
              topic = packet.toString('utf8', 2, size + 2);
            mqttMessages.push({ topic, payload: JSON.parse(packet.toString('utf8', size + 2)) });
          }
        }
      });
    }),
  );
  const mqttPort = await listen(broker);
  const temp = net.createServer();
  const serverPort = await listen(temp);
  await new Promise((r) => temp.close(r));
  const p = {
    id: 'power',
    name: 'Leistung',
    enabled: true,
    source: 'modbus',
    device: 'meter',
    address: 0,
    fc: 3,
    dataType: 'float32',
    order: 'ABCD',
    scale: 2,
    offset: 1,
    unit: 'W',
    mqtt: {
      enabled: true,
      broker: 'mqtt',
      topic: 'test/power',
      qos: 0,
      retain: false,
      format: 'json',
    },
    output: { enabled: true, connection: 'server', ca: 1, ioa: 100, type: 'M_ME_NC_1' },
  };
  await engine.save({
    network: { clientAddress: '127.0.0.3' },
    devices: [
      {
        id: 'meter',
        name: 'Testgerät',
        host: '127.0.0.1',
        port: mbPort,
        unitId: 1,
        interval: 250,
        timeout: 300,
        enabled: true,
      },
    ],
    brokers: [
      { id: 'mqtt', name: 'Testbroker', url: `mqtt://127.0.0.1:${mqttPort}`, enabled: true },
    ],
    iec: [
      {
        id: 'server',
        name: 'Testserver',
        role: 'server',
        host: '127.0.0.2',
        port: serverPort,
        enabled: true,
      },
    ],
    points: [p],
  });
  await until(() => mqttMessages.some((m) => m.topic === 'test/power' && m.payload.value === 26));
  await until(() => engine.state.iec.server?.status === 'lauscht');
  assert.equal(modbusPeer, '127.0.0.3', 'Modbus must use the selected source interface');
  assert.equal(mqttPeer, '127.0.0.3', 'MQTT must use the selected source interface');
  await new Promise((resolve, reject) => {
    const blocked = net.connect(serverPort, '127.0.0.1');
    blocked.on('connect', () => {
      blocked.destroy();
      reject(Error('IEC server exposed on wrong interface'));
    });
    blocked.on('error', (e) => {
      assert.equal(e.code, 'ECONNREFUSED');
      resolve();
    });
  });
  const frames = [];
  const client = net.connect(serverPort, '127.0.0.2');
  sockets.add(client);
  client.on('error', () => {});
  wire(client, (f) => frames.push(f));
  await new Promise((r) => client.once('connect', r));
  client.write(Buffer.from([0x68, 4, 7, 0, 0, 0]));
  await until(() => frames.some((f) => f[2] === 0x0b));
  client.write(iFrame(asdu(100, 1, 0, 20, 6)));
  await until(() =>
    frames.some((f) => f.length >= 20 && f[6] === 13 && f[8] === 20 && f.readFloatLE(15) === 26),
  );
  await until(() => frames.some((f) => f[6] === 100 && f[8] === 10));
  modbusOnline = false;
  await until(() =>
    mqttMessages.some(
      (m) =>
        m.topic === 'test/power' && m.payload.quality === 'invalid' && m.payload.value === null,
    ),
  );
  await until(() => frames.some((f) => f.length >= 20 && f[6] === 13 && f[19] & 128));
  assert.equal(engine.state.points.power.quality, 'invalid');
  const publicConfig = engine.publicConfig();
  assert.equal(publicConfig.points.length, 1);
  await engine.save(engine.config);
  await until(() => engine.bridgeReady);
  await engine.stop();
  const restored = new Engine(dir);
  assert.equal(restored.config.points[0].output.ioa, 100);
});

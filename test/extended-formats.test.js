'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { decode, sizeOf } = require('../decode'),
  { buildReadPlan } = require('../modbus-plan'),
  { validate } = require('../config'),
  Formats = require('../public/modbus-formats');
test('combined data formats preserve legacy datatype/order and cover signed, swapped and string variants', () => {
  assert.deepEqual(Formats.parse('int32:CDAB'), { dataType: 'int32', order: 'CDAB' });
  assert.equal(Formats.key('uint16', 'DCBA'), 'uint16:BADC');
  for (const key of [
    'uint8:ABCD',
    'int8:BADC',
    'int8extended:ABCD',
    'float32:CDAB',
    'float32:BADC',
    'float64:DCBA',
    'uint64string:ABCD',
    'int64string:DCBA',
    'string:BADC',
    'string16:ABCD',
    'rawhex:ABCD',
  ])
    assert(
      Formats.options.some((o) => o[0] === key),
      key,
    );
});
test('8-bit values select the low byte for BE and high byte for LE; sign-extended reads tolerate pad bytes', () => {
  assert.equal(decode([0x1280], 'uint8', 'ABCD'), 128);
  assert.equal(decode([0x1280], 'uint8', 'BADC'), 18);
  assert.equal(decode([0x12fb], 'int8', 'ABCD'), -5);
  assert.equal(decode([0xfb12], 'int8', 'BADC'), -5);
  assert.equal(decode([0xfffb], 'int8extended', 'ABCD'), -5);
  assert.equal(decode([0xfbff], 'int8extended', 'BADC'), -5);
  assert.equal(decode([0x55fb], 'int8extended', 'ABCD'), -5);
});
test('64-bit integer strings retain every digit; numeric variants reject unsafe integer precision', () => {
  assert.equal(decode([65535, 65535, 65535, 65535], 'uint64string'), '18446744073709551615');
  assert.equal(decode([0x8000, 0, 0, 0], 'int64string'), '-9223372036854775808');
  assert.equal(decode([65535, 65535, 65535, 65535], 'int64string'), '-1');
  assert.equal(decode([0, 1, 2, 3], 'uint64'), 4295098371);
  assert.equal(decode([0x0300, 0x0200, 0x0100, 0], 'uint64', 'DCBA'), 4295098371);
  assert.throws(() => decode([65535, 65535, 65535, 65535], 'uint64'), /sicheren Zahlenbereichs/);
});
test('8-bit zero-ended strings, UTF-16 strings, LE byte order and raw hexadecimal buffers', () => {
  assert.equal(decode([0x4142, 0x4300, 0x4445], 'string', 'ABCD'), 'ABC');
  assert.equal(decode([0x4241, 0x0043, 0x4544], 'string', 'BADC'), 'ABC');
  assert.equal(decode([0x0041, 0x00e4, 0, 0x0042], 'string16'), 'Aä');
  assert.equal(decode([0x4100, 0xe400, 0, 0x4200], 'string16', 'BADC'), 'Aä');
  assert.equal(decode([0xd83d, 0xde00], 'string16'), '😀');
  assert.equal(decode([0x00ab, 0xcdef], 'rawhex'), '00ABCDEF');
  assert.throws(() => decode([1], 'float32'), /zu kurz/);
  assert.throws(() => decode([1], 'string', 'ABCD', 1, 0, 4), /zu kurz/);
});
test('variable string register spans participate in batching; strings cannot silently enter numeric IEC conversion', () => {
  const p = {
    id: 'p',
    name: 'Text',
    device: 'd',
    source: 'modbus',
    enabled: true,
    fc: 3,
    address: 0,
    dataType: 'string',
    registerCount: 8,
    order: 'ABCD',
    scale: 1,
    offset: 0,
    mqtt: { enabled: false },
    output: { enabled: false },
  };
  assert.equal(sizeOf(p), 8);
  const plan = buildReadPlan([p, { ...p, id: 'n', address: 8, dataType: 'uint16' }]);
  assert.equal(plan.length, 1);
  assert.equal(plan[0].length, 9);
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
    points: [p],
    brokers: [],
    iec: [],
    profiles: [],
  };
  validate(c);
  p.formula = 'x';
  assert.throws(() => validate(c), /String-Formate/);
  p.formula = '';
  p.registerCount = 126;
  assert.throws(() => validate(c), /Registeranzahl/);
  p.registerCount = 8;
  p.address = 65530;
  assert.throws(() => validate(c), /Registerbereich/);
});

test('real Modbus TCP variable strings and exact 64-bit text reach MQTT and Node-RED unchanged', async (t) => {
  const net = require('node:net'),
    fs = require('node:fs'),
    os = require('node:os'),
    path = require('node:path'),
    Engine = require('../engine');
  const peers = new Set(),
    servers = [],
    messages = [],
    outputs = [];
  async function listen(handler) {
    const s = net.createServer((socket) => {
      peers.add(socket);
      socket.on('error', () => {});
      socket.on('close', () => peers.delete(socket));
      handler(socket);
    });
    servers.push(s);
    await new Promise((r) => s.listen(0, '127.0.0.1', r));
    return s.address().port;
  }
  const words = [0x4142, 0x4300, 0xffff, 0xffff, 0xffff, 0xffff, 0xfe12];
  const mb = await listen((socket) => {
    let b = Buffer.alloc(0);
    socket.on('data', (data) => {
      b = Buffer.concat([b, data]);
      while (b.length >= 12) {
        const n = b.readUInt16BE(4) + 6;
        if (b.length < n) return;
        const req = b.subarray(0, n);
        b = b.subarray(n);
        const start = req.readUInt16BE(8),
          count = req.readUInt16BE(10),
          pdu = Buffer.alloc(2 + count * 2);
        pdu[0] = 3;
        pdu[1] = count * 2;
        for (let i = 0; i < count; i++) pdu.writeUInt16BE(words[start + i], 2 + i * 2);
        const reply = Buffer.concat([req.subarray(0, 7), pdu]);
        reply.writeUInt16BE(pdu.length + 1, 4);
        socket.write(reply);
      }
    });
  });
  const mq = await listen((socket) => {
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
          type = b[0] >> 4;
        b = b.subarray(i + n);
        if (type === 1) socket.write(Buffer.from([0x20, 2, 0, 0]));
        if (type === 12) socket.write(Buffer.from([0xd0, 0]));
        if (type === 3) {
          const len = p.readUInt16BE(0);
          messages.push({
            topic: p.toString('utf8', 2, len + 2),
            value: p.toString('utf8', len + 2),
          });
        }
      }
    });
  });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-text-')),
    e = new Engine(dir);
  t.after(async () => {
    await e.stop();
    for (const p of peers) p.destroy();
    await Promise.all(servers.map((s) => new Promise((r) => s.close(r))));
    fs.rmSync(dir, { recursive: true, force: true });
  });
  e.on('value', (v) => outputs.push(v));
  const point = (id, address, dataType, extra = {}) => ({
    id,
    name: id,
    device: 'd',
    source: 'modbus',
    enabled: true,
    address,
    fc: 3,
    dataType,
    order: 'ABCD',
    scale: 1,
    offset: 0,
    mqtt: { enabled: true, broker: 'b', topic: id, qos: 0, format: 'value' },
    output: { enabled: false },
    ...extra,
  });
  await e.save({
    devices: [
      {
        id: 'd',
        name: 'Text',
        host: '127.0.0.1',
        port: mb,
        unitId: 1,
        interval: 250,
        timeout: 100,
        enabled: true,
      },
    ],
    brokers: [{ id: 'b', name: 'MQTT', url: 'mqtt://127.0.0.1:' + mq, enabled: true }],
    iec: [],
    profiles: [],
    points: [
      point('text', 0, 'string', { registerCount: 2 }),
      point('exact', 2, 'uint64string'),
      point('signed', 6, 'int8', { order: 'BADC' }),
    ],
  });
  for (let i = 0; i < 200 && !messages.some((m) => m.topic === 'exact'); i++)
    await new Promise((r) => setTimeout(r, 25));
  assert(messages.some((m) => m.topic === 'text' && m.value === 'ABC'));
  assert(messages.some((m) => m.topic === 'exact' && m.value === '18446744073709551615'));
  assert(messages.some((m) => m.topic === 'signed' && m.value === '-2'));
  assert(outputs.some((m) => m.topic === 'exact' && m.payload === '18446744073709551615'));
  assert.equal(e.state.points.text.quality, 'good');
});

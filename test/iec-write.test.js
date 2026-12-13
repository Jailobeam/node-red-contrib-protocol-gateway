'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  net = require('node:net'),
  fs = require('node:fs'),
  os = require('node:os'),
  path = require('node:path');
const Engine = require('../engine'),
  { encode } = require('../src/modbus-encode'),
  { decode } = require('../decode');
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
async function until(fn, timeout = 10000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    if (fn()) return;
    await sleep(10);
  }
  throw Error('IEC write timeout');
}
async function listen(server) {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server.address().port;
}
async function client(port) {
  const socket = net.connect(port, '127.0.0.1'),
    frames = [];
  let buffer = Buffer.alloc(0),
    seq = 0,
    ack = 0;
  socket.on('error', () => {});
  socket.on('data', (data) => {
    buffer = Buffer.concat([buffer, data]);
    while (buffer.length >= 2 && buffer.length >= buffer[1] + 2) {
      const length = buffer[1] + 2,
        frame = Buffer.from(buffer.subarray(0, length));
      buffer = buffer.subarray(length);
      frames.push(frame);
      if (!(frame[2] & 1)) {
        ack = (frame.readUInt16LE(2) / 2 + 1) % 32768;
        const s = Buffer.from([0x68, 4, 1, 0, 0, 0]);
        s.writeUInt16LE(ack * 2, 4);
        socket.write(s);
      }
      if (frame[2] === 0x43) socket.write(Buffer.from([0x68, 4, 0x83, 0, 0, 0]));
    }
  });
  await new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('error', reject);
  });
  socket.write(Buffer.from([0x68, 4, 7, 0, 0, 0]));
  await until(() => frames.some((f) => f[2] === 11));
  function send(type, ioa, value, options = {}) {
    const base = type >= 58 ? { 58: 45, 59: 46, 61: 48, 62: 49, 63: 50 }[type] : type;
    const width = [45, 46].includes(base) ? 1 : base === 50 ? 5 : 3;
    const a = Buffer.alloc(9 + width + (type >= 58 ? 7 : 0));
    a[0] = type;
    a[1] = options.elements || 1;
    a[2] = (options.cot || 6) | (options.test ? 128 : 0);
    a[3] = 17;
    a.writeUInt16LE(options.ca || 1, 4);
    a.writeUIntLE(ioa, 6, 3);
    if ([45, 46].includes(base)) a[9] = value | (options.select ? 128 : 0);
    else {
      if (base === 50) a.writeFloatLE(value, 9);
      else a.writeInt16LE(base === 48 ? Math.round(value * 32768) : value, 9);
      a[9 + width - 1] = options.select ? 128 : 0;
    }
    if (type >= 58) {
      const d = new Date(options.timestamp || Date.now()),
        pos = 9 + width;
      a.writeUInt16LE(d.getUTCSeconds() * 1000 + d.getUTCMilliseconds(), pos);
      a[pos + 2] = d.getUTCMinutes();
      a[pos + 3] = d.getUTCHours();
      a[pos + 4] = d.getUTCDate();
      a[pos + 5] = d.getUTCMonth() + 1;
      a[pos + 6] = d.getUTCFullYear() % 100;
    }
    const f = Buffer.alloc(a.length + 6);
    f[0] = 0x68;
    f[1] = f.length - 2;
    f.writeUInt16LE(seq++ * 2, 2);
    f.writeUInt16LE(ack * 2, 4);
    a.copy(f, 6);
    socket.write(f);
  }
  return { socket, frames, send };
}
test('Modbus encoding round-trips signed, floating and wide values with all byte orders; invalid integers are rejected', () => {
  for (const [dataType, value] of [
    ['int16', -123],
    ['uint16', 65535],
    ['int32', -123456],
    ['uint32', 4000000000],
    ['float32', 12.5],
    ['float64', -123.25],
    ['uint64', 123456789012],
    ['int64', -123456789012],
    ['int8extended', -8],
  ])
    for (const order of ['ABCD', 'BADC', 'CDAB', 'DCBA'])
      assert.equal(decode(encode({ dataType, order }, value), dataType, order), value);
  assert.deepEqual(encode({ dataType: 'uint8', order: 'BADC' }, 55, 0x11aa), [0x37aa]);
  assert.throws(() => encode({ dataType: 'int16' }, 1.5), /Ganzzahl/);
  assert.throws(() => encode({ dataType: 'uint16' }, -1));
  assert.throws(() => encode({ dataType: 'float32' }, 1e100), /Float/);
});

test('real IEC commands write Modbus FC5/6/16, apply write formulas, read back and return positive/negative confirmations', async (t) => {
  const sockets = new Set(),
    writes = [],
    registers = new Map([
      [0, 100],
      [23, 0x11aa],
    ]),
    coils = new Map();
  let failure = '',
    mismatch = false;
  const server = net.createServer((socket) => {
    sockets.add(socket);
    socket.on('close', () => sockets.delete(socket));
    socket.on('error', () => {});
    let buffer = Buffer.alloc(0);
    socket.on('data', (data) => {
      buffer = Buffer.concat([buffer, data]);
      while (buffer.length >= 8) {
        const n = buffer.readUInt16BE(4) + 6;
        if (buffer.length < n) return;
        const req = buffer.subarray(0, n);
        buffer = buffer.subarray(n);
        const fc = req[7],
          address = req.readUInt16BE(8),
          count = req.readUInt16BE(10);
        let pdu;
        if ([5, 6, 16].includes(fc)) {
          writes.push({
            fc,
            address,
            values:
              fc === 16
                ? Array.from({ length: count }, (_, i) => req.readUInt16BE(13 + i * 2))
                : [count],
          });
          if (failure === 'timeout') continue;
          if (failure === 'exception') pdu = Buffer.from([fc | 128, 3]);
          else {
            if (fc === 5) coils.set(address, count === 0xff00);
            else if (fc === 6) registers.set(address, count);
            else
              for (let i = 0; i < count; i++)
                registers.set(address + i, req.readUInt16BE(13 + i * 2));
            pdu = req.subarray(7, 12);
          }
        } else if (fc === 3) {
          pdu = Buffer.alloc(2 + count * 2);
          pdu[0] = 3;
          pdu[1] = count * 2;
          for (let i = 0; i < count; i++)
            pdu.writeUInt16BE(
              ((registers.get(address + i) || 0) + (mismatch && address + i === 0 ? 1 : 0)) & 65535,
              2 + i * 2,
            );
        } else if (fc === 1) {
          pdu = Buffer.alloc(2 + Math.ceil(count / 8));
          pdu[0] = 1;
          pdu[1] = pdu.length - 2;
          for (let i = 0; i < count; i++)
            if (coils.get(address + i)) pdu[2 + (i >> 3)] |= 1 << (i % 8);
        } else pdu = Buffer.from([fc | 128, 1]);
        const reply = Buffer.concat([req.subarray(0, 7), pdu]);
        reply.writeUInt16BE(pdu.length + 1, 4);
        socket.write(reply);
      }
    });
  });
  const modbus = await listen(server),
    reserve = net.createServer(),
    iec = await listen(reserve);
  await new Promise((r) => reserve.close(r));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-write-')),
    engine = new Engine(dir);
  const make = (id, address, dataType, type, options = {}) => ({
    id,
    name: id,
    enabled: true,
    source: 'modbus',
    device: 'd',
    address,
    fc: dataType === 'bool' ? 1 : 3,
    dataType,
    order: 'ABCD',
    scale: 1,
    offset: 0,
    mqtt: { enabled: false },
    output: {
      enabled: true,
      connection: 's',
      ca: 1,
      ioa: 100 + address,
      type: dataType === 'bool' ? 'M_SP_NA_1' : 'M_ME_NC_1',
    },
    write: {
      enabled: true,
      connection: 's',
      ca: 1,
      ioa: address + 1,
      type,
      mode: 'direct',
      formula: '',
      fc: dataType === 'bool' ? 5 : ['float32', 'float64'].includes(dataType) ? 16 : 6,
      min: '',
      max: '',
      readbackDelayMs: 0,
      tolerance: 0,
    },
    ...options,
  });
  const points = [
    make('scaled', 0, 'int16', 'C_SE_NC_1', { scale: 0.1 }),
    make('float', 10, 'float32', 'C_SE_NC_1', { order: 'CDAB', scale: 2 }),
    make('coil', 0, 'bool', 'C_SC_NA_1'),
    make('select', 20, 'uint16', 'C_SE_NB_1'),
    make('double', 21, 'bool', 'C_DC_NA_1'),
    make('normalized', 22, 'int16', 'C_SE_NA_1'),
    make('byte', 23, 'uint8', 'C_SE_NC_1', { order: 'BADC' }),
    make('timed', 24, 'int16', 'C_SE_TC_1'),
  ];
  // Coil/register spaces can share a Modbus address; IEC addresses remain distinct.
  points[2].output.ioa = 200;
  points[2].write.ioa = 201;
  Object.assign(points[0].write, { formula: 'round(x * 10)', min: -10, max: 100 });
  points[1].write.formula = 'x / 2';
  points[2].write.formula = '1-x';
  points[3].write.mode = 'select';
  points[5].write.formula = 'round(x * 1000)';
  t.after(async () => {
    await engine.stop();
    sockets.forEach((s) => s.destroy());
    await new Promise((r) => server.close(r));
    engine.journal.flush();
    fs.rmSync(dir, { recursive: true, force: true });
  });
  await engine.save({
    devices: [
      {
        id: 'd',
        name: 'D',
        enabled: true,
        host: '127.0.0.1',
        port: modbus,
        unitId: 1,
        interval: 250,
        timeout: 300,
      },
    ],
    brokers: [],
    iec: [{ id: 's', name: 'S', host: '127.0.0.1', port: iec, enabled: true, role: 'server' }],
    points,
  });
  await until(() => engine.state.iec.s?.status === 'lauscht');
  const c = await client(iec);
  sockets.add(c.socket);
  async function command(type, ioa, value, options = {}, negative = false, select = false) {
    const start = c.frames.length;
    c.send(type, ioa, value, options);
    await until(() =>
      c.frames
        .slice(start)
        .some(
          (f) =>
            f.length > 15 &&
            f[6] === type &&
            f.readUIntLE(12, 3) === ioa &&
            (f[8] & 63) === (select || negative ? 7 : 10),
        ),
    );
    const replies = c.frames
      .slice(start)
      .filter((f) => f.length > 15 && f[6] === type && f.readUIntLE(12, 3) === ioa);
    assert.equal(Boolean(replies.at(-1)[8] & 64), negative);
    assert.equal(replies.at(-1)[9], 17, 'Originator echoed');
    return replies;
  }
  await command(50, 1, 12.5);
  assert.equal(registers.get(0), 125);
  assert.equal(engine.state.points.scaled.value, 12.5);
  assert.equal(engine.state.points.scaled.write.status, 'bestätigt');
  await command(50, 11, 25);
  assert.equal(decode([registers.get(10), registers.get(11)], 'float32', 'CDAB'), 12.5);
  assert(writes.some((w) => w.fc === 16 && w.address === 10));
  await command(45, 201, 1);
  assert.equal(coils.get(0), false);
  await command(46, 22, 2);
  assert.equal(coils.get(21), true);
  await command(48, 23, 0.5);
  assert.equal(registers.get(22), 500);
  await command(50, 24, 55);
  assert.equal(registers.get(23), 0x37aa);
  await command(63, 25, 3);
  assert.equal(registers.get(24), 3);
  let before = writes.length;
  await command(50, 1, 101, {}, true);
  await command(50, 999, 1, {}, true);
  await command(50, 1, 10, { test: true }, true);
  await command(63, 25, 3, { timestamp: Date.now() - 120000 }, true);
  await command(49, 21, 50, {}, true);
  assert.equal(writes.length, before);
  await command(49, 21, 50, { select: true }, false, true);
  assert.equal(writes.length, before);
  await command(49, 21, 50);
  assert.equal(registers.get(20), 50);
  await command(49, 21, 50, {}, true);
  assert.equal(writes.length, before + 1, 'Selection consumed');
  mismatch = true;
  const start = c.frames.length;
  c.send(50, 1, 10);
  await until(() =>
    c.frames.slice(start).some((f) => f.length > 15 && f[6] === 50 && (f[8] & 63) === 10),
  );
  assert(c.frames.slice(start).some((f) => f[6] === 50 && f[8] === 74));
  assert.equal(engine.state.points.scaled.write.status, 'Fehler');
  mismatch = false;
  failure = 'exception';
  const offset = c.frames.length;
  before = writes.length;
  c.send(50, 1, 10);
  await until(() => c.frames.slice(offset).some((f) => f[6] === 50 && f[8] === 74));
  await sleep(100);
  assert.equal(writes.length, before + 1, 'Writes are not retried');
  failure = '';
  failure = 'timeout';
  const timeoutOffset = c.frames.length;
  before = writes.length;
  c.send(50, 1, 10);
  await until(() => c.frames.slice(timeoutOffset).some((f) => f[6] === 50 && f[8] === 74));
  await sleep(400);
  assert.equal(writes.length, before + 1, 'Timed-out writes are not retried');
  failure = '';
  assert(
    engine.journal.entries.some(
      (e) => e.component === 'IEC Schreiben' && e.message.includes('Rücklesen'),
    ),
  );
  const persisted = JSON.parse(fs.readFileSync(engine.file));
  assert.equal(persisted.points[0].write.formula, 'round(x * 10)');
});

test('device queue serializes reads and writes, survives failures and cancels stale configuration jobs', async () => {
  let valid = true;
  const run = require('../src/device-queue')(() => valid),
    order = [];
  const one = run(async () => {
    order.push('read');
    await sleep(20);
    order.push('read done');
  });
  const two = run(async () => {
    order.push('write');
    throw Error('Modbus rejected');
  });
  const rejected = assert.rejects(two, /Modbus rejected/);
  const three = run(async () => {
    order.push('readback');
  });
  await Promise.all([one, rejected, three]);
  assert.deepEqual(order, ['read', 'read done', 'write', 'readback']);
  valid = false;
  await assert.rejects(
    run(() => order.push('stale')),
    /abgebrochen/,
  );
  assert(!order.includes('stale'));
});

test('write configuration rejects read-only inputs, duplicate command destinations, unsupported functions and invalid formulas while legacy input stays unchanged', () => {
  const { validate } = require('../config');
  const p = {
    id: 'p',
    name: 'P',
    device: 'd',
    source: 'modbus',
    enabled: true,
    fc: 3,
    address: 0,
    dataType: 'int16',
    order: 'ABCD',
    scale: 1,
    offset: 0,
    write: {
      enabled: true,
      connection: 's',
      ca: 1,
      ioa: 1,
      type: 'C_SE_NC_1',
      mode: 'direct',
      formula: 'round(x*10)',
      fc: 6,
      readbackDelayMs: 0,
      tolerance: 0,
    },
  };
  const c = {
    devices: [
      {
        id: 'd',
        name: 'D',
        enabled: true,
        host: '127.0.0.1',
        port: 502,
        unitId: 1,
        interval: 1000,
        timeout: 1000,
      },
    ],
    iec: [{ id: 's', name: 'S', host: '127.0.0.1', port: 2404, role: 'server', enabled: true }],
    brokers: [],
    points: [p],
  };
  assert.doesNotThrow(() => validate(structuredClone(c)));
  for (const change of [
    { fc: 4 },
    { source: 'connection' },
    { dataType: 'string' },
    { dataType: 'float32' },
    { write: { ...p.write, formula: 'x /' } },
    { write: { ...p.write, readbackDelayMs: 6000 } },
    { write: { ...p.write, min: 10, max: 0 } },
  ]) {
    const invalid = structuredClone(c);
    Object.assign(invalid.points[0], change);
    assert.throws(() => validate(invalid));
  }
  const duplicate = structuredClone(c);
  duplicate.points.push({ ...structuredClone(p), id: 'copy' });
  assert.throws(() => validate(duplicate), /Befehlsadresse/);
  const legacy = structuredClone(c);
  delete legacy.points[0].write;
  const result = validate(legacy);
  assert.equal(result.points[0].write, undefined);
});

test('command validation and select/execute do not write before authorization; selections expire and belong to one client', async () => {
  const Commands = require('../src/runtime/iec-commands'),
    replies = [],
    writes = [];
  const p = {
    id: 'p',
    device: 'd',
    enabled: true,
    source: 'modbus',
    fc: 3,
    address: 0,
    dataType: 'uint16',
    order: 'ABCD',
    scale: 1,
    offset: 0,
    write: {
      enabled: true,
      connection: 's',
      ca: 1,
      ioa: 1,
      type: 'C_SE_NB_1',
      mode: 'select',
      formula: 'x',
      fc: 6,
      readbackDelayMs: 0,
      tolerance: 0,
      min: 0,
      max: 100,
    },
  };
  const engine = {
    config: { points: [p], devices: [{ id: 'd', enabled: true }] },
    generation: 0,
    state: { points: {} },
    iec: { reply: (_c, _r, result) => replies.push(result) },
    pointContext: () => ({}),
    log: () => {},
    issue: () => {},
    resolved: () => {},
    publish: () => {},
  };
  engine.modbusAccess = new Map([
    [
      'd',
      {
        run: (fn) => Promise.resolve().then(fn),
        device: {},
        client: {
          isOpen: true,
          writeRegister: async (_a, v) => writes.push(v),
          readHoldingRegisters: async () => ({ data: [writes.at(-1)] }),
        },
      },
    ],
  ]);
  const router = new Commands(engine, 0),
    request = (overrides = {}) => ({
      connectionId: 's',
      requestId: 'test',
      command: {
        clientId: 'a',
        originator: 0,
        asduAddress: 1,
        ioa: 1,
        typeId: 49,
        cot: 6,
        elements: 1,
        test: false,
        negative: false,
        ql: 0,
        val: 12,
        ...overrides,
      },
    });
  await router.handle(request());
  assert.equal(writes.length, 0);
  assert.equal(replies.at(-1).negative, true);
  await router.handle(request({ bselCmd: true }));
  assert.equal(writes.length, 0);
  assert.equal(replies.at(-1).negative, false);
  await router.handle(request({ clientId: 'other' }));
  assert.equal(writes.length, 0);
  for (const s of router.selections.values()) s.expires = 0;
  await router.handle(request());
  assert.equal(writes.length, 0);
  await router.handle(request({ bselCmd: true }));
  await router.handle(request());
  assert.deepEqual(writes, [12]);
  assert.deepEqual(replies.at(-1), { cot: 10, negative: false });
  await router.handle(request({ bselCmd: true }));
  router.disconnect('s', 'a');
  await router.handle(request());
  assert.deepEqual(writes, [12]);
  await router.handle(request({ bselCmd: true }));
  await router.handle(request({ cot: 8 }));
  assert.equal(replies.at(-1).cot, 9);
  await router.handle(request());
  assert.deepEqual(writes, [12]);
  for (const override of [
    { test: true },
    { negative: true },
    { cot: 3 },
    { elements: 2 },
    { ql: 1 },
    { val: 101 },
    { typeId: 50 },
  ]) {
    await router.handle(request(override));
    assert.deepEqual(writes, [12]);
    assert(replies.at(-1).negative);
  }
  engine.generation++;
  const count = replies.length;
  await router.handle(request({ bselCmd: true }));
  assert.equal(replies.length, count);
});

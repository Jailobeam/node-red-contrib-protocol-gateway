'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  net = require('node:net');
const IEC = require('../iec'),
  iecValue = require('../iec-value');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function until(fn) {
  const end = Date.now() + 8000;
  while (Date.now() < end) {
    if (fn()) return;
    await sleep(25);
  }
  throw Error('IEC telegram timeout');
}
test('IEC type bounds and explicit Boolean-to-double-point mapping', () => {
  assert.equal(iecValue('M_DP_NA_1', false, 'boolean'), 1);
  assert.equal(iecValue('M_DP_TB_1', true, 'boolean'), 2);
  for (const value of [-1, 4, 1.5, true]) assert.throws(() => iecValue('M_DP_NA_1', value));
  assert.throws(() => iecValue('M_ST_NA_1', 64));
  assert.throws(() => iecValue('M_ST_TB_1', -65));
  assert.throws(() => iecValue('M_ME_NA_1', 1.01));
  assert.throws(() => iecValue('M_ME_TD_1', NaN));
});
test('all 12 selectable monitoring types encode correctly on an IEC104 connection', async (t) => {
  const probe = net.createServer();
  await new Promise((r) => probe.listen(0, '127.0.0.1', r));
  const port = probe.address().port;
  await new Promise((r) => probe.close(r));
  const cases = [
    ['M_SP_NA_1', 1, true, 'single'],
    ['M_DP_NA_1', 3, 2, 'double'],
    ['M_ST_NA_1', 5, -12, 'step'],
    ['M_ME_NA_1', 9, 0.5, 'normalized'],
    ['M_ME_NB_1', 11, -123, 'scaled'],
    ['M_ME_NC_1', 13, 123.5, 'float'],
    ['M_SP_TB_1', 30, true, 'single'],
    ['M_DP_TB_1', 31, 1, 'double'],
    ['M_ST_TB_1', 32, 63, 'step'],
    ['M_ME_TD_1', 34, -0.5, 'normalized'],
    ['M_ME_TE_1', 35, 321, 'scaled'],
    ['M_ME_TF_1', 36, 12.25, 'float'],
  ];
  const points = cases.map(([type], i) => ({
    id: 'p' + i,
    name: type,
    enabled: true,
    output: { enabled: true, connection: 's', ca: 17, ioa: 200 + i, type },
  }));
  const events = [],
    frames = [];
  const stack = new IEC(
    {
      iec: [{ id: 's', name: 'Test', role: 'server', host: '0.0.0.0', port, enabled: true }],
      points,
    },
    (e) => events.push(e),
  );
  let socket;
  t.after(async () => {
    socket?.destroy();
    await stack.stop();
  });
  stack.start();
  await until(() => events.some((e) => e.event === 'ready'));
  socket = net.connect(port, '127.0.0.1');
  socket.on('error', () => {});
  let buffer = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (buffer.length >= 2) {
      const length = buffer[1] + 2;
      if (buffer.length < length) return;
      const f = buffer.subarray(0, length);
      buffer = buffer.subarray(length);
      frames.push(f);
      if ((f[2] & 1) === 0) {
        const ack = Buffer.from([0x68, 4, 1, 0, 0, 0]);
        ack.writeUInt16LE((f.readUInt16LE(2) + 2) & 0xffff, 4);
        socket.write(ack);
      }
    }
  });
  await new Promise((r) => socket.once('connect', r));
  socket.write(Buffer.from([0x68, 4, 7, 0, 0, 0]));
  await until(() => frames.some((f) => f[2] === 0x0b));
  for (let i = 0; i < cases.length; i++) {
    const [type, id, value, kind] = cases[i];
    stack.publish('p' + i, value, 'good');
    await until(() =>
      frames.some((f) => f.length >= 16 && f[6] === id && f.readUIntLE(12, 3) === 200 + i),
    );
    const frame = frames.find(
      (f) => f.length >= 16 && f[6] === id && f.readUIntLE(12, 3) === 200 + i,
    );
    assert.equal(frame.readUInt16LE(10), 17, type + ' common address');
    let decoded;
    if (kind === 'single') decoded = !!(frame[15] & 1);
    if (kind === 'double') decoded = frame[15] & 3;
    if (kind === 'step') {
      decoded = frame[15] & 127;
      if (decoded >= 64) decoded -= 128;
    }
    if (kind === 'normalized') decoded = frame.readInt16LE(15) / 32767;
    if (kind === 'scaled') decoded = frame.readInt16LE(15);
    if (kind === 'float') decoded = frame.readFloatLE(15);
    if (kind === 'normalized') assert(Math.abs(decoded - value) < 0.0001, type);
    else assert.equal(decoded, value, type);
    if (id >= 30) {
      const date = frame.subarray(-7);
      assert((date[2] & 0x3f) <= 59, type + ' CP56 minute');
      assert.equal(date[6] & 0x7f, new Date().getUTCFullYear() - 2000, type + ' CP56 year');
    }
  }
  const before = frames.length;
  stack.publish('p1', 4, 'good');
  await until(() => frames.slice(before).some((f) => f.length >= 16 && f[6] === 3 && f[15] & 128));
  const invalid = frames.slice(before).find((f) => f.length >= 16 && f[6] === 3 && f[15] & 128);
  assert.equal(invalid[15] & 3, 2, 'invalid input preserves previous valid double point');
  assert(events.some((e) => e.event === 'error' && e.message.includes('Doppelmeldung')));
});

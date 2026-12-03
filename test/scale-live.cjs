'use strict';
// Opt-in live test. Only use on an explicitly authorized test instance.
const net = require('node:net'),
  fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict');
const { performance } = require('node:perf_hooks');
const base = process.env.LOAD_GATEWAY_URL || 'http://127.0.0.1:1880/gateway/api/';
const run = process.env.LOAD_RUN_DIR;
if (!run || !process.env.LOAD_USER || !process.env.LOAD_PASSWORD)
  throw Error('LOAD_RUN_DIR, LOAD_USER und LOAD_PASSWORD sind erforderlich');
fs.mkdirSync(run, { recursive: true, mode: 0o700 });
const originalFile =
  process.env.LOAD_CONFIG_FILE || '/var/lib/node-red/protocol-gateway/gateway.json';
const original = fs.readFileSync(originalFile, 'utf8');
fs.writeFileSync(path.join(run, 'original-gateway.json'), original, { mode: 0o600 });
const headers = {
  Authorization:
    'Basic ' +
    Buffer.from(process.env.LOAD_USER + ':' + process.env.LOAD_PASSWORD).toString('base64'),
  'X-Gateway-Request': '1',
  'Content-Type': 'application/json',
};
const interval = Number(process.env.LOAD_INTERVAL_MS || 60000),
  deviceCount = 1000,
  pointCount = 50000;
const servers = [],
  sockets = new Set(),
  reads = new Uint16Array(deviceCount),
  mqtt = new Uint16Array(pointCount),
  iec = new Uint16Array(pointCount),
  pollTimes = Array.from({ length: deviceCount }, () => []),
  samples = [];
let requests = 0,
  mqttMessages = 0,
  iecMessages = 0,
  mqttBytes = 0,
  iecBytes = 0,
  failure = '',
  stopping = false,
  activated = false,
  restored = false,
  firstComplete = null,
  clientTimer,
  client;
const expected = (index) => Number((index / 500).toFixed(2));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const track = (socket) => {
  sockets.add(socket);
  socket.on('error', () => {});
  socket.on('close', () => sockets.delete(socket));
  return socket;
};
const listen = (server) =>
  new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => resolve(server.address().port));
  });
const minimum = (counts) => {
  let min = Infinity;
  for (const value of counts) min = Math.min(min, value);
  return min;
};
async function api(route, options = {}, discard = false) {
  const r = await fetch(base + route, { ...options, headers, signal: AbortSignal.timeout(60000) });
  if (!r.ok) throw Error(route + ': HTTP ' + r.status + ' ' + (await r.text()).slice(0, 200));
  if (discard) {
    await r.arrayBuffer();
    return;
  }
  return r.json();
}
function fail(e) {
  if (!failure) failure = e.message || String(e);
}
process.on('SIGTERM', () => {
  stopping = true;
});
process.on('SIGINT', () => {
  stopping = true;
});
function startIec(port) {
  let receive = 0,
    unacked = 0;
  function ack() {
    if (client && !client.destroyed && unacked) {
      const packet = Buffer.from([0x68, 4, 1, 0, 0, 0]);
      packet.writeUInt16LE(receive * 2, 4);
      client.write(packet);
      unacked = 0;
    }
  }
  const ackTimer = setInterval(ack, 100);
  ackTimer.unref();
  function connect() {
    if (stopping) return;
    client = track(net.connect(port, '127.0.0.1'));
    let pending = Buffer.alloc(0);
    receive = 0;
    unacked = 0;
    client.on('connect', () => client.write(Buffer.from([0x68, 4, 7, 0, 0, 0])));
    client.on('close', () => {
      if (!stopping) clientTimer = setTimeout(connect, 250);
    });
    client.on('data', (data) => {
      iecBytes += data.length;
      pending = Buffer.concat([pending, data]);
      try {
        while (pending.length >= 2) {
          assert.equal(pending[0], 0x68);
          const n = pending[1] + 2;
          if (pending.length < n) return;
          const frame = pending.subarray(0, n);
          pending = pending.subarray(n);
          if (frame[2] & 1) {
            if (frame[2] === 0x43) client.write(Buffer.from([0x68, 4, 0x83, 0, 0, 0]));
            continue;
          }
          const seq = frame.readUInt16LE(2) >> 1;
          assert.equal(seq, receive, 'IEC receive sequence');
          receive = (seq + 1) & 32767;
          unacked++;
          if (unacked >= 8) ack();
          if (frame[6] !== 13) continue;
          assert.equal(frame.readUInt16LE(10), 1);
          const count = frame[7] & 127,
            sequential = !!(frame[7] & 128);
          let offset = 12,
            ioa = 0;
          for (let i = 0; i < count; i++) {
            if (!sequential || i === 0) {
              ioa = frame.readUIntLE(offset, 3);
              offset += 3;
            } else ioa++;
            assert(ioa >= 1 && ioa <= pointCount);
            const value = frame.readFloatLE(offset),
              quality = frame[offset + 4];
            offset += 5;
            assert.equal(quality & 128, 0);
            assert(Math.abs(value - expected(ioa - 1)) < 0.00002, 'IEC value ' + ioa);
            iec[ioa - 1]++;
            iecMessages++;
          }
        }
      } catch (e) {
        fail(e);
      }
    });
  }
  connect();
}
async function main() {
  const config = {
    devices: [],
    points: [],
    brokers: [],
    iec: [],
    profiles: [],
    mqttFormats: [],
    network: { clientAddress: '' },
  };
  const broker = net.createServer((socket) => {
    track(socket);
    let buffer = Buffer.alloc(0);
    socket.on('data', (data) => {
      mqttBytes += data.length;
      buffer = Buffer.concat([buffer, data]);
      try {
        while (buffer.length > 1) {
          let length = 0,
            m = 1,
            i = 1,
            v;
          do {
            if (i >= buffer.length) return;
            v = buffer[i++];
            length += (v & 127) * m;
            m *= 128;
            assert(i < 6);
          } while (v & 128);
          if (buffer.length < i + length) return;
          const type = buffer[0] >> 4,
            packet = buffer.subarray(i, i + length);
          buffer = buffer.subarray(i + length);
          if (type === 1) socket.write(Buffer.from([0x20, 2, 0, 0]));
          if (type === 12) socket.write(Buffer.from([0xd0, 0]));
          if (type === 3) {
            const size = packet.readUInt16BE(0),
              topic = packet.toString('utf8', 2, 2 + size),
              match = /^load\/d(\d+)\/p(\d+)$/.exec(topic);
            assert(match, 'MQTT topic');
            const index = Number(match[1]) * 50 + Number(match[2]);
            assert(index >= 0 && index < pointCount);
            const payload = JSON.parse(packet.toString('utf8', 2 + size));
            assert.equal(payload.type, 'MeasureValue');
            assert.equal(payload.unit, '%');
            assert.equal(payload.value, expected(index), 'MQTT value ' + index);
            mqtt[index]++;
            mqttMessages++;
          }
        }
      } catch (e) {
        fail(e);
      }
    });
  });
  const mqttPort = await listen(broker);
  servers.push(broker);
  config.brokers = [
    {
      id: 'load-mqtt',
      name: 'LOAD Lokaler MQTT-Empfänger',
      enabled: true,
      url: 'mqtt://127.0.0.1:' + mqttPort,
    },
  ];
  const reserve = net.createServer(),
    iecPort = await listen(reserve);
  config.iec = [
    {
      id: 'load-iec',
      name: 'LOAD IEC-104',
      enabled: true,
      role: 'server',
      host: '127.0.0.1',
      port: iecPort,
    },
  ];
  for (let d = 0; d < deviceCount; d++) {
    const server = net.createServer((socket) => {
      track(socket);
      let pending = Buffer.alloc(0);
      socket.on('data', (data) => {
        pending = Buffer.concat([pending, data]);
        try {
          while (pending.length >= 12) {
            const n = pending.readUInt16BE(4) + 6;
            if (pending.length < n) return;
            const req = pending.subarray(0, n);
            pending = pending.subarray(n);
            assert.equal(req[7], 3);
            assert.equal(req.readUInt16BE(8), 0);
            assert.equal(req.readUInt16BE(10), 50);
            reads[d]++;
            requests++;
            pollTimes[d].push(performance.now());
            const pdu = Buffer.alloc(102);
            pdu[0] = 3;
            pdu[1] = 100;
            for (let i = 0; i < 50; i++) pdu.writeUInt16BE(d * 50 + i, 2 + i * 2);
            const reply = Buffer.concat([req.subarray(0, 7), pdu]);
            reply.writeUInt16BE(pdu.length + 1, 4);
            setTimeout(() => {
              if (!socket.destroyed) socket.write(reply);
            }, 20);
          }
        } catch (e) {
          fail(e);
        }
      });
    });
    const port = await listen(server);
    servers.push(server);
    config.devices.push({
      id: 'load-d' + d,
      name: 'LOAD Gerät ' + String(d + 1).padStart(4, '0'),
      host: '127.0.0.1',
      port,
      unitId: 1,
      interval,
      timeout: 3000,
      batchReads: true,
      enabled: true,
      mqttPrefix: 'load/d' + d,
    });
    for (let i = 0; i < 50; i++)
      config.points.push({
        id: 'load-p' + (d * 50 + i),
        name: 'LOAD Wert ' + i,
        source: 'modbus',
        device: 'load-d' + d,
        enabled: true,
        fc: 3,
        address: i,
        dataType: 'uint16',
        order: 'ABCD',
        scale: 1,
        offset: 0,
        formula: 'map(x, 0, 50000, 0, 100)',
        decimals: 2,
        unit: '%',
        mqtt: {
          enabled: true,
          broker: 'load-mqtt',
          topic: 'p' + i,
          format: 'measurevalue',
          qos: 0,
          retain: false,
        },
        output: {
          enabled: true,
          connection: 'load-iec',
          ca: 1,
          ioa: d * 50 + i + 1,
          type: 'M_ME_NC_1',
          doubleMode: 'direct',
        },
      });
  }
  require('../config').validate(config);
  const start = performance.now(),
    serialized = JSON.stringify(config);
  console.log(
    JSON.stringify({
      event: 'start',
      devices: deviceCount,
      points: pointCount,
      intervalMs: interval,
      configBytes: Buffer.byteLength(serialized),
    }),
  );
  await new Promise((r) => reserve.close(r));
  startIec(iecPort);
  activated = true;
  await api('config', { method: 'PUT', body: serialized }, true);
  const activatedAt = performance.now();
  let allCyclesAt = null,
    lastPrint = 0;
  const end = performance.now() + interval * 3 + 35000;
  while (performance.now() < end) {
    if (stopping) throw Error('Test unterbrochen');
    if (failure) throw Error(failure);
    const begin = performance.now();
    const state = await api('state?view=summary');
    const now = performance.now(),
      row = {
        seconds: (now - start) / 1000,
        apiMs: now - begin,
        connected: state.connections.modbus,
        good: state.pointSummary.good,
        invalid: state.pointSummary.invalid,
        reads: requests,
        mqttMessages,
        iecMessages,
        nodeRssMiB: state.system.nodeMemory.rss / 1048576,
        nodeCpuPercent: state.system.nodeCpuPercent,
        availableMiB: state.system.memory.available / 1048576,
      };
    samples.push(row);
    if (row.availableMiB < 180 || row.nodeRssMiB > 1200)
      throw Error('Speicher-Abbruchgrenze erreicht');
    if (firstComplete === null && row.good === pointCount && row.connected === deviceCount)
      firstComplete = (now - start) / 1000;
    if (row.good === pointCount && minimum(reads) >= 3 && minimum(mqtt) >= 2 && minimum(iec) >= 2) {
      if (allCyclesAt === null) allCyclesAt = now;
      if (now - allCyclesAt > 5000) break;
    }
    if (now - lastPrint > 10000) {
      console.log(
        JSON.stringify({
          event: 'progress',
          ...row,
          minReadCycles: minimum(reads),
          minMqttCycles: minimum(mqtt),
          minIecCycles: minimum(iec),
        }),
      );
      lastPrint = now;
    }
    await sleep(2000);
  }
  if (failure) throw Error(failure);
  assert(firstComplete !== null, 'Nicht alle Geräte bereit');
  assert(minimum(reads) >= 3, 'Nicht alle Geräte drei Abfragen');
  assert(minimum(mqtt) >= 2, 'Nicht alle MQTT-Werte zweimal empfangen');
  assert(minimum(iec) >= 2, 'Nicht alle IEC-Werte zweimal empfangen');
  const state = await api('state?view=summary');
  assert.equal(state.pointSummary.good, pointCount);
  assert.equal(state.pointSummary.invalid, 0);
  assert.equal(state.connections.modbus, deviceCount);
  const t = performance.now(),
    detailResponse = await fetch(base + 'state?view=summary&devices=load-d999', { headers });
  const detailText = await detailResponse.text(),
    detail = JSON.parse(detailText);
  assert.equal(Object.keys(detail.points).length, 50);
  assert.equal(detail.points['load-p49999'].value, expected(49999));
  const sorted = samples.map((s) => s.apiMs).sort((a, b) => a - b),
    gaps = [];
  for (const times of pollTimes)
    for (let i = 2; i < times.length; i++) gaps.push(times[i] - times[i - 1]);
  const result = {
    status: 'PASS',
    version: (await api('meta')).version,
    devices: deviceCount,
    points: pointCount,
    intervalMs: interval,
    responseDelayMs: 20,
    adjacentRegisters: true,
    formula: 'map(x, 0, 50000, 0, 100)',
    decimals: 2,
    elapsedSeconds: (performance.now() - start) / 1000,
    activationSeconds: (activatedAt - start) / 1000,
    firstCompleteSeconds: firstComplete,
    minReadCycles: minimum(reads),
    minMqttCycles: minimum(mqtt),
    minIecCycles: minimum(iec),
    modbusRequests: requests,
    mqttMessages,
    iecMessages,
    mqttPayloadBytes: mqttBytes,
    iecBytes,
    nodeRssPeakMiB: Math.max(...samples.map((s) => s.nodeRssMiB)),
    nodeCpuMeanPercent: samples.reduce((n, s) => n + (s.nodeCpuPercent || 0), 0) / samples.length,
    nodeCpuPeakPercent: Math.max(...samples.map((s) => s.nodeCpuPercent || 0)),
    systemAvailableMinMiB: Math.min(...samples.map((s) => s.availableMiB)),
    apiP95Ms: sorted[Math.floor(sorted.length * 0.95)],
    apiMaxMs: Math.max(...sorted),
    deviceDetailMs: performance.now() - t,
    deviceDetailBytes: Buffer.byteLength(detailText),
    regularPollGapMinMs: Math.min(...gaps),
    regularPollGapMaxMs: Math.max(...gaps),
    summaryBytes: Buffer.byteLength(JSON.stringify(state)),
    samples,
  };
  fs.writeFileSync(path.join(run, 'results.json'), JSON.stringify(result, null, 2));
  console.log('LOAD PASS ' + JSON.stringify({ ...result, samples: undefined }));
}
main()
  .catch((e) => {
    fs.writeFileSync(
      path.join(run, 'failure.json'),
      JSON.stringify(
        {
          error: e.message,
          firstCompleteSeconds: firstComplete,
          requests,
          mqttMessages,
          iecMessages,
          minReadCycles: minimum(reads),
          minMqttCycles: minimum(mqtt),
          minIecCycles: minimum(iec),
          samples,
        },
        null,
        2,
      ),
    );
    console.error('LOAD FAIL ' + e.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    stopping = true;
    clearTimeout(clientTimer);
    if (activated)
      try {
        await api('config', { method: 'PUT', body: original }, true);
        restored = true;
        console.log('ORIGINAL CONFIG RESTORED');
      } catch (e) {
        console.error('RESTORE FAILED: ' + e.message);
        process.exitCode = 1;
      }
    for (const socket of sockets) socket.destroy();
    await Promise.all(servers.map((server) => new Promise((r) => server.close(r))));
    fs.writeFileSync(
      path.join(run, 'cleanup.json'),
      JSON.stringify({ restored, finishedAt: new Date().toISOString() }),
    );
  });

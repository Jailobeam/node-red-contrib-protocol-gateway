'use strict';
const assert = require('node:assert/strict'),
  net = require('node:net');
const base = 'http://127.0.0.1:1880';
const authorization =
  'Basic ' +
  Buffer.from(`${process.env.ADMIN_USER}:${process.env.ADMIN_PASSWORD}`).toString('base64');
(async () => {
  for (const route of [
    '/gateway/',
    '/gateway/api/config',
    '/gateway/api/state',
    '/gateway/api/export',
  ]) {
    const r = await fetch(base + route);
    assert.equal(r.status, 401, route + ' must require authentication');
  }
  const configRes = await fetch(base + '/gateway/api/config', { headers: { authorization } });
  assert.equal(configRes.status, 200);
  const config = await configRes.json();
  assert(config.iec.every((c) => c.role === 'server'));
  assert.equal(config.devices.length, 0);
  assert.equal(config.points.length, 0);
  const withoutMarker = await fetch(base + '/gateway/api/config', {
    method: 'PUT',
    headers: { authorization, 'Content-Type': 'application/json' },
    body: JSON.stringify(config),
  });
  assert.equal(withoutMarker.status, 403);
  const invalid = {
    ...config,
    iec: [
      { id: 'invalid', name: 'Forbidden Client', role: 'client', host: '127.0.0.1', port: 2404 },
    ],
  };
  const invalidRes = await fetch(base + '/gateway/api/config', {
    method: 'PUT',
    headers: { authorization, 'Content-Type': 'application/json', 'X-Gateway-Request': '1' },
    body: JSON.stringify(invalid),
  });
  assert.equal(invalidRes.status, 400);
  assert.match((await invalidRes.json()).error, /Nur IEC-104-Server/);
  const stateRes = await fetch(base + '/gateway/api/state', { headers: { authorization } }),
    state = await stateRes.json();
  assert.equal(state.active, true);
  assert.equal(state.iecReady, true);
  assert(Object.values(state.iec).some((i) => i.status === 'lauscht'));
  const tokenRes = await fetch(base + '/red/auth/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: 'node-red-admin',
      grant_type: 'password',
      scope: '*',
      username: process.env.ADMIN_USER,
      password: process.env.ADMIN_PASSWORD,
    }),
  });
  assert.equal(tokenRes.status, 200);
  const token = (await tokenRes.json()).access_token;
  const flowsRes = await fetch(base + '/red/flows', {
    headers: { authorization: 'Bearer ' + token },
  });
  assert.equal(flowsRes.status, 200);
  const flows = await flowsRes.json();
  assert(flows.some((n) => n.type === 'protocol-gateway'));
  assert(flows.find((n) => n.type === 'protocol-gateway').name.includes('Modbus →'));
  await new Promise((resolve, reject) => {
    const socket = net.connect(2404, '127.0.0.1');
    socket.setTimeout(3000);
    socket.on('connect', () => socket.write(Buffer.from([0x68, 4, 7, 0, 0, 0])));
    socket.on('error', reject);
    socket.on('timeout', () => {
      socket.destroy();
      reject(Error('IEC104 handshake timeout'));
    });
    socket.on('data', (data) => {
      try {
        assert.equal(data[0], 0x68);
        assert.equal(data[2], 0x0b);
        socket.destroy();
        resolve();
      } catch (e) {
        reject(e);
      }
    });
  });
  console.log(
    'HTTP authentication, API validation, server-only config, Node-RED flow and live IEC104 STARTDT handshake: PASS',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

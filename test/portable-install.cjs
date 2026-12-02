'use strict';
// Run against a fresh, ordinary Node-RED installation with only the .tgz added.
const assert = require('node:assert/strict'),
  fs = require('node:fs'),
  crypto = require('node:crypto');
const base = 'http://127.0.0.1:1880',
  prefix = process.env.TEST_HTTP_ROOT || '',
  admin = process.env.TEST_ADMIN_ROOT || '';
const file = '/data/portable-test-credentials.json';
const resumed = fs.existsSync(file);
const credentials = resumed
  ? JSON.parse(fs.readFileSync(file))
  : { username: 'gateway-test', password: crypto.randomBytes(16).toString('hex') };
const auth =
  'Basic ' + Buffer.from(credentials.username + ':' + credentials.password).toString('base64');
const headers = {
  authorization: auth,
  'Content-Type': 'application/json',
  'X-Gateway-Request': '1',
};
async function request(path, options = {}) {
  return fetch(base + path, options);
}
async function main() {
  assert(
    !process.env.ADMIN_USER && !process.env.ADMIN_PASSWORD && !process.env.DATA_DIR,
    'Test must run without application-specific environment variables',
  );
  assert(
    !fs.existsSync('/data/node_modules/node-red'),
    'The node package must not install a second Node-RED',
  );
  const pkg = require('/data/node_modules/node-red-contrib-protocol-gateway/package.json');
  assert.equal(pkg.dependencies['node-red'], undefined);
  assert(pkg['node-red'].nodes['protocol-gateway']);
  const info = await request(admin + '/protocol-gateway/info');
  assert.equal(info.status, 200, 'Node package was not loaded by standard Node-RED');
  assert.equal((await info.json()).uiPath, prefix + '/gateway/');
  if (!resumed) {
    assert.equal(
      (await request(prefix + '/gateway/api/config')).status,
      503,
      'No configured node must expose its configuration',
    );
    const flows = [
      { id: 't', type: 'tab', label: 'Portable gateway test' },
      {
        id: 'gateway',
        type: 'protocol-gateway',
        z: 't',
        name: 'Portable gateway',
        credentials,
        wires: [[]],
      },
      {
        id: 'http',
        type: 'http in',
        z: 't',
        url: '/portable-probe',
        method: 'get',
        upload: false,
        wires: [['fn']],
      },
      {
        id: 'fn',
        type: 'function',
        z: 't',
        name: 'Unrelated HTTP flow',
        func: 'msg.payload="unrelated-flow-ok";return msg;',
        outputs: 1,
        wires: [['response']],
      },
      { id: 'response', type: 'http response', z: 't', statusCode: '', headers: {}, wires: [] },
    ];
    const deploy = await request(admin + '/flows', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Node-RED-API-Version': 'v2' },
      body: JSON.stringify({ flows }),
    });
    assert.equal(
      deploy.status,
      200,
      'Standard Node-RED flow import/deployment failed: ' + (await deploy.text()),
    );
    fs.writeFileSync(file, JSON.stringify(credentials), { mode: 0o600 });
  }
  assert.equal(
    (await request(admin + '/')).status,
    200,
    'Existing editor root must remain available',
  );
  const probe = await request(prefix + '/portable-probe');
  assert.equal(probe.status, 200);
  assert.equal(
    await probe.text(),
    'unrelated-flow-ok',
    'Gateway middleware must not affect other HTTP nodes',
  );
  assert.equal(
    (await request(prefix + '/gateway/api/config')).status,
    401,
    'Gateway UI must require its node credentials',
  );
  assert.equal(
    (
      await request(prefix + '/gateway/api/config', {
        headers: { authorization: 'Basic ' + Buffer.from('wrong:wrong').toString('base64') },
      })
    ).status,
    401,
  );
  const metaResponse = await request(prefix + '/gateway/api/meta', { headers });
  assert.equal(metaResponse.status, 200);
  const meta = await metaResponse.json();
  assert.equal(meta.editorPath, (admin || '') + '/');
  assert.equal(meta.uiPath, prefix + '/gateway/');
  const configRes = await request(prefix + '/gateway/api/config', { headers });
  assert.equal(configRes.status, 200);
  const config = await configRes.json();
  if (!resumed) {
    config.devices.push({
      id: 'device',
      name: 'Portable device',
      host: '192.0.2.123',
      port: 502,
      unitId: 1,
      interval: 1000,
      timeout: 1000,
      enabled: false,
    });
    config.points.push({
      id: 'point',
      name: 'Portable point',
      source: 'modbus',
      device: 'device',
      address: 619,
      fc: 3,
      dataType: 'uint16',
      order: 'ABCD',
      scale: 1,
      offset: 0,
      enabled: true,
      unit: 'W',
      mqtt: { enabled: false },
      output: { enabled: false },
    });
    const Profiles = require('/data/node_modules/node-red-contrib-protocol-gateway/public/profiles');
    let n = 0;
    config.profiles = [
      Profiles.fromDevice(
        config,
        'device',
        { name: 'Portable profile', description: 'Roundtrip fixture', stripPrefix: '' },
        () => `profile-${++n}`,
      ),
    ];
    const save = await request(prefix + '/gateway/api/config', {
      method: 'PUT',
      headers,
      body: JSON.stringify(config),
    });
    assert.equal(save.status, 200, 'Configuration import failed: ' + (await save.text()));
  } else {
    assert.equal(config.devices[0].name, 'Portable device');
    assert.equal(config.profiles[0].name, 'Portable profile');
  }
  assert(
    fs.existsSync('/data/protocol-gateway/gateway.json'),
    'Node data must live under the existing userDir',
  );
  const exportRes = await request(prefix + '/gateway/api/export', { headers });
  assert.equal(exportRes.status, 200);
  assert.equal((await exportRes.json()).profiles[0].name, 'Portable profile');
  const flowRes = await request(admin + '/flows', { headers: { 'Node-RED-API-Version': 'v2' } });
  const exported = await flowRes.json();
  assert(
    !JSON.stringify(exported).includes(credentials.password),
    'Flow export must omit UI credentials',
  );
  assert(fs.existsSync('/data/flows_cred.json'), 'Credentials must be persisted by Node-RED');
  assert(
    !fs.readFileSync('/data/flows_cred.json', 'utf8').includes(credentials.password),
    'Credentials file must be encrypted by Node-RED',
  );
  const state = await request(prefix + '/gateway/api/state', { headers });
  assert.equal((await state.json()).active, true);
  console.log(
    'PASS: ordinary Node-RED + local npm package; own credentials; no env/bootstrap; separate HTTP routes; config/profile import/export; encrypted credentials; ' +
      (resumed ? 'restart persistence and prefixed roots' : 'default roots'),
  );
}
main().catch((e) => {
  console.error(e.stack);
  process.exitCode = 1;
});

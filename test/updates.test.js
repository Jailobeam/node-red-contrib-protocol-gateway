'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs/promises'),
  path = require('node:path'),
  os = require('node:os');
const { Updates, inspect, compare } = require('../src/updates');
const NAME = 'node-red-contrib-protocol-gateway';
async function fixture(t, changes = {}) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'gateway-update-test-'));
  t.after(() => fs.rm(dir, { recursive: true, force: true }));
  const moduleDir = path.join(dir, 'node_modules', NAME);
  await fs.mkdir(moduleDir, { recursive: true });
  await fs.writeFile(
    path.join(moduleDir, 'package.json'),
    JSON.stringify({ name: NAME, version: '0.8.1' }),
  );
  await fs.writeFile(path.join(moduleDir, 'old-marker'), 'old code');
  await fs.writeFile(
    path.join(dir, 'package.json'),
    JSON.stringify({ dependencies: { [NAME]: '0.8.1' } }),
  );
  await fs.writeFile(path.join(dir, 'flows_cred.json'), 'dummy-credentials-fixture');
  const events = [];
  const updater = new Updates({
    userDir: dir,
    moduleDir,
    version: '0.8.1',
    arch: process.arch,
    enabled: true,
    stop: async () => events.push('stop'),
    start: async () => events.push('start'),
    execute: async (_command, args) => {
      if (args[0] === 'install')
        await fs.writeFile(
          path.join(moduleDir, 'package.json'),
          JSON.stringify({ name: NAME, version: '0.9.1' }),
        );
      return { stdout: '' };
    },
    ...changes,
  });
  await updater.init();
  const source = path.join(dir, 'source/package');
  const metadata = { name: NAME, version: '0.9.1', cpu: [process.arch], os: ['linux'] };
  async function pack(options = {}) {
    const tar = await import('tar');
    await fs.mkdir(source, { recursive: true });
    await fs.writeFile(
      path.join(source, 'package.json'),
      JSON.stringify({ ...metadata, ...options }),
    );
    for (const file of [
      'nodes/gateway.js',
      'engine.js',
      'public/index.html',
      'vendor/iec60870/builds/linux_' + process.arch + '/addon_iec60870.node',
    ]) {
      await fs.mkdir(path.dirname(path.join(source, file)), { recursive: true });
      await fs.writeFile(path.join(source, file), 'fixture');
    }
    const archive = path.join(dir, 'fixture.tgz');
    await tar.c({ file: archive, cwd: path.dirname(source), gzip: true }, ['package']);
    return fs.readFile(archive);
  }
  return { dir, moduleDir, updater, events, pack, source };
}
test('offline update validates package and architecture without contacting the internet', async (t) => {
  const f = await fixture(t, {
    fetch: () => {
      throw Error('Internet unavailable');
    },
  });
  const bytes = await f.pack();
  assert.equal((await f.updater.prepare(bytes)).phase, 'prepared');
  assert.equal(f.updater.status().candidate.version, '0.9.1');
  await assert.rejects(() => inspect(Buffer.from('not a gzip'), process.arch));
  await assert.rejects(
    () => f.pack({ name: 'unrelated-package' }).then((b) => inspect(b, process.arch)),
    /kein Protokoll/,
  );
  await assert.rejects(
    () =>
      f
        .pack({ cpu: [process.arch === 'arm64' ? 'x64' : 'arm64'] })
        .then((b) => inspect(b, process.arch)),
    /passt nicht/,
  );
  await assert.rejects(() => f.updater.prepare(Buffer.alloc(0)), /TGZ-Datei/);
  await assert.rejects(
    () => f.pack({ version: '0.7.0' }).then((b) => f.updater.prepare(b)),
    /Downgrade/,
  );
  assert.equal(compare('0.10.0', '0.9.9'), 1);
});
test('update refuses symlinks and stale installation confirmations', async (t) => {
  const f = await fixture(t);
  const first = await f.updater.prepare(await f.pack());
  await f.updater.prepare(await f.pack());
  await assert.rejects(() => f.updater.install(first.candidate.token), /erneut/);
  // Build the unsafe archive entry directly; Windows need not grant symlink privileges.
  const { Header } = await import('tar'),
    { gzipSync, gunzipSync } = require('node:zlib');
  const link = new Header({
    path: 'package/link',
    type: 'SymbolicLink',
    linkpath: '../outside',
    size: 0,
    mode: 0o777,
  });
  link.encode();
  const bytes = gzipSync(Buffer.concat([link.block, gunzipSync(await f.pack())]));
  await assert.rejects(() => inspect(bytes, process.arch), /Verknüpfungen/);
});
test('installation backs up old module and credentials and waits for explicit restart', async (t) => {
  const f = await fixture(t);
  const prepared = await f.updater.prepare(await f.pack());
  await f.updater.install(prepared.candidate.token);
  await assert.rejects(() => f.updater.prepare(Buffer.from('another')), /Update läuft/);
  await f.updater.task;
  assert.equal(f.updater.status().phase, 'restart-ready');
  assert.deepEqual(f.events, ['stop']);
  assert.equal(
    await fs.readFile(path.join(f.updater.state.backup, 'previous-module/old-marker'), 'utf8'),
    'old code',
  );
  assert.equal(
    await fs.readFile(path.join(f.dir, 'flows_cred.json'), 'utf8'),
    'dummy-credentials-fixture',
  );
  assert((await fs.stat(path.join(f.updater.state.backup, 'configuration.tgz'))).size > 0);
  await assert.rejects(() => f.updater.restart(), /nicht eingerichtet/);
});
test('failed installation restores original module and npm metadata and resumes polling', async (t) => {
  const f = await fixture(t);
  f.updater.execute = async (_command, args) => {
    if (args[0] !== 'install') return { stdout: '' };
    await fs.writeFile(path.join(f.moduleDir, 'package.json'), '{}');
    await fs.writeFile(path.join(f.dir, 'package.json'), '{}');
    throw Object.assign(Error('simulated installation failure'), { code: 'EFAIL' });
  };
  const prepared = await f.updater.prepare(await f.pack());
  await f.updater.install(prepared.candidate.token);
  await f.updater.task;
  assert.equal(f.updater.state.phase, 'failed');
  assert.match(f.updater.state.message, /wiederhergestellt/);
  assert.equal(
    JSON.parse(await fs.readFile(path.join(f.moduleDir, 'package.json'))).version,
    '0.8.1',
  );
  assert.equal(
    JSON.parse(await fs.readFile(path.join(f.dir, 'package.json'))).dependencies[NAME],
    '0.8.1',
  );
  assert.deepEqual(f.events, ['stop', 'start']);
});
test('online release verification rejects packages outside the fixed GitHub repository', async (t) => {
  const f = await fixture(t, {
    fetch: async () =>
      new Response(
        JSON.stringify({
          tag_name: 'v0.9.1',
          assets: [
            {
              name: NAME + '-0.9.1-linux-' + process.arch + '.tgz',
              digest: 'sha256:' + 'a'.repeat(64),
              browser_download_url: 'https://example.com/untrusted.tgz',
            },
          ],
        }),
      ),
  });
  await assert.rejects(() => f.updater.check(), /Release-Quelle/);
});

'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { plan, prune } = require('../tools/prune-releases.cjs');
const release = (id, tag, extra = {}) => ({
  id,
  tag_name: tag,
  draft: false,
  prerelease: false,
  ...extra,
});

test('release retention keeps current plus two previous versions with numeric version sorting', () => {
  const list = [
    release(1, 'v0.8.0'),
    release(2, 'v0.9.0'),
    release(3, 'v0.10.0'),
    release(4, 'v0.8.1'),
    release(5, 'v0.11.0-beta.1', { prerelease: true }),
    release(6, 'v0.12.0', { draft: true }),
  ];
  assert.deepEqual(
    plan(list, 3).keep.map((r) => r.tag_name),
    ['v0.10.0', 'v0.9.0', 'v0.8.1'],
  );
  assert.deepEqual(
    plan(list, 3).remove.map((r) => r.tag_name),
    ['v0.8.0'],
  );
  assert.equal(plan(list.slice(0, 2), 2).remove.length, 0);
  assert.throws(() => plan(list, 99), /keine Bereinigung/);
});

test('retention defaults to preview and deletes only release endpoints after complete publication', async () => {
  const latest = release(4, 'v0.9.1', {
    assets: [
      'node-red-contrib-protocol-gateway-0.9.1-linux-x64.tgz',
      'node-red-contrib-protocol-gateway-0.9.1-linux-arm64.tgz',
      'Protokoll-Gateway-0.9.1-Linux-x86_64.zip',
      'Protokoll-Gateway-0.9.1-RaspberryPi-ARM64.zip',
    ].map((name) => ({ name, size: 100 })),
  });
  const list = [release(1, 'v0.8.0'), release(2, 'v0.8.1'), release(3, 'v0.9.0'), latest];
  const deleted = [];
  const fetch = async (url, options) => {
    if (options.method === 'DELETE') {
      deleted.push(url);
      return new Response(null, { status: 204 });
    }
    return new Response(JSON.stringify(url.endsWith('/latest') ? latest : list));
  };
  const options = { repo: 'test/repo', token: 'test-token', fetch };
  assert.deepEqual((await prune(options)).wouldRemove, ['v0.8.0']);
  assert.equal(deleted.length, 0);
  assert.deepEqual((await prune({ ...options, apply: true })).removed, ['v0.8.0']);
  assert.deepEqual(deleted, ['https://api.github.com/repos/test/repo/releases/1']);
  latest.assets = [];
  await assert.rejects(() => prune({ ...options, apply: true }), /nicht vollständig/);
  assert.equal(deleted.length, 1);
});

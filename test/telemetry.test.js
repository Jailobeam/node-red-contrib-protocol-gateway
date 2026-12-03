'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const Traffic = require('../src/traffic'),
  SystemMetrics = require('../src/system-metrics');
const { browser, fixture } = require('./helpers/browser-dom.cjs');
test('traffic rates expire in bounded memory and are independent of API polling', () => {
  let now = 0;
  const metrics = new Traffic(() => now);
  for (let i = 0; i < 20; i++) metrics.add('values');
  now = 2000;
  assert.equal(metrics.snapshot().rates.values, 10);
  assert.equal(metrics.snapshot().rates.values, 10);
  now = 11000;
  assert.equal(metrics.snapshot().rates.values, undefined);
  assert.equal(metrics.buckets.length, 10);
});
test('system metrics distinguish container limits, available cache and Node-RED usage', () => {
  let time = 0,
    usage = 0,
    node = 0;
  const files = {
    '/etc/os-release': 'PRETTY_NAME="Debian Test"',
    '/sys/fs/cgroup/cpu.max': '200000 100000',
    '/sys/fs/cgroup/memory.max': '1000',
    '/sys/fs/cgroup/memory.current': '800',
    '/sys/fs/cgroup/memory.stat': 'inactive_file 200',
  };
  const system = {
    hostname: () => '<host>',
    type: () => 'Linux',
    release: () => 'test',
    availableParallelism: () => 8,
    cpus: () => [{ model: 'CPU', times: { idle: time, total: time } }],
    totalmem: () => 10000,
    freemem: () => 100,
    uptime: () => 120,
  };
  const proc = {
    arch: 'arm64',
    version: 'v22',
    cpuUsage: () => ({ user: node, system: 0 }),
    memoryUsage: () => ({ rss: 400, heapUsed: 200, heapTotal: 300 }),
    uptime: () => 60,
  };
  const metrics = new SystemMetrics({
    system,
    proc,
    read: (file) => (file.endsWith('cpu.stat') ? 'usage_usec ' + usage : files[file] || ''),
    now: () => time,
  });
  assert.equal(metrics.sample().cpuPercent, null);
  time = 2000;
  usage = 2000000;
  node = 1000000;
  const sample = metrics.sample();
  assert.equal(sample.cpuPercent, 50);
  assert.equal(sample.nodeCpuPercent, 50);
  assert.equal(sample.memory.total, 1000);
  assert.equal(sample.memory.used, 600);
  assert.equal(sample.memory.scope, 'Container');
  assert.equal(sample.nodeMemory.rss, 400);
  assert.equal(sample.os, 'Debian Test');
  assert.equal(metrics.sample(), sample);
});
test('system metrics fall back to OS resources when Linux files are unavailable', () => {
  const sample = new SystemMetrics({
    read: () => {
      throw Error('unavailable');
    },
  }).sample();
  assert(sample.memory.total > 0);
  assert.equal(sample.memory.scope, 'System');
  assert(sample.cpuCores > 0);
});
test('overview contains operational data only and safely renders unavailable or untrusted system fields', async () => {
  const app = await browser(fixture());
  app.evaluate(
    'state.system={hostname:"<img src=x>",cpuPercent:12,nodeCpuPercent:4,memory:{total:1024,used:512,available:512,scope:"Container"}};state.traffic={rates:{modbusRequests:12.5}};state.connections={modbus:3,mqtt:1,iec:2};render()',
  );
  const text = app.$('#view').textContent;
  for (const label of [
    'Aktueller Durchsatz',
    'Auslastung',
    'System',
    '12,5',
    'Verbindungsaufbauten/s',
  ])
    assert(text.includes(label), label);
  for (const label of ['Ein Messwert.', 'In drei Schritten', 'Ereignisse', 'Changelog'])
    assert(!text.includes(label), label);
  assert.equal(app.$('#view img'), null);
  assert(text.includes('<img src=x>'));
  assert(!text.includes('NaN'));
});

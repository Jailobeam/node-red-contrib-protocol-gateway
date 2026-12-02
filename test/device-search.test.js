'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  Search = require('../public/device-search');
const devices = Array.from({ length: 500 }, (_, i) => ({
  id: 'd' + i,
  name: 'Zaehler ' + i,
  host: '198.18.' + Math.floor(i / 250) + '.' + ((i % 250) + 1),
  mqttPrefix: 'Site/Building' + Math.floor(i / 20) + '/Unit' + i + '/',
}));
const points = new Map(devices.map((d) => [d.id, [{ name: 'L1', mqtt: { topic: 'L1' } }]]));
test('500 devices searchable by MQTT prefix, case-insensitive partial match and multiple terms', () => {
  assert.equal(Search.filter(devices, 'building17', points).length, 20);
  assert.deepEqual(
    Search.filter(devices, 'SITE/BUILDING17/ UNIT347/', points).map((d) => d.id),
    ['d347'],
  );
  assert.deepEqual(
    Search.filter(devices, 'zaehler 347', points).map((d) => d.id),
    ['d347'],
  );
  assert.deepEqual(
    Search.filter(devices, '198.18.1.98', points).map((d) => d.id),
    ['d347'],
  );
  assert.equal(Search.filter(devices, 'nothing-matches', points).length, 0);
  assert.equal(Search.filter(devices, '  ', points).length, 500);
});
test('legacy full topics searchable without a device prefix; filtering preserves configuration', () => {
  const list = [{ id: 'legacy', name: 'Old', host: '192.0.2.1' }],
    index = new Map([['legacy', [{ name: 'L1', mqtt: { topic: 'Test/Legacy/L1' } }]]]),
    before = JSON.stringify(list);
  assert.equal(Search.filter(list, 'test/legacy/', index).length, 1);
  assert.equal(Search.filter(list, 'LEGACY/l1', index).length, 1);
  assert.equal(JSON.stringify(list), before);
});

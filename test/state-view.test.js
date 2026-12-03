'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const view = require('../src/state-view');
test('point copying uses the same 50000-point boundary', () => {
  const Copy = require('../public/point-copy');
  const original = {
    id: 'old',
    name: 'Value',
    device: 'd',
    mqtt: { enabled: false },
    output: { enabled: false },
  };
  const config = { devices: [{ id: 'd' }], points: Array.from({ length: 49999 }, () => original) };
  const copy = Copy.create(config, original, 'd', () => 'new');
  assert.equal(copy.id, 'new');
  config.points.push(copy);
  assert.throws(() => Copy.create(config, original, 'd', () => 'overflow'), /50.000/);
});
test('50k-point state summary transfers only selected devices and preserves legacy full-state API', () => {
  const engine = { config: { points: [] }, state: { points: {}, devices: {}, logs: [] } };
  for (let i = 0; i < 50000; i++) {
    engine.config.points.push({ id: 'p' + i, device: 'd' + Math.floor(i / 50) });
    engine.state.points['p' + i] = { value: i, quality: i === 1 ? 'invalid' : 'good' };
  }
  assert.equal(view(engine), engine.state);
  const summary = view(engine, { view: 'summary' });
  assert.equal(Object.keys(summary.points).length, 0);
  assert.equal(summary.pointSummary.good, 49999);
  assert.equal(summary.pointSummary.invalid, 1);
  const selected = view(engine, { view: 'summary', devices: '["d999"]', points: '["p1"]' });
  assert.equal(Object.keys(selected.points).length, 51);
  assert.equal(selected.points.p49999.value, 49999);
  assert(JSON.stringify(summary).length < 500);
});

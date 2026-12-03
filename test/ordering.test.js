'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { move } = require('../public/ordering');
const { browser, fixture } = require('./helpers/browser-dom.cjs');
function config() {
  const c = fixture();
  c.devices.push(
    { ...c.devices[0], id: 'e', name: 'Zweites Gerät' },
    { ...c.devices[0], id: 'f', name: 'Drittes Gerät' },
  );
  c.points.push(
    { ...structuredClone(c.points[0]), id: 'other', device: 'e' },
    {
      ...structuredClone(c.points[0]),
      id: 'p2',
      name: 'Zweiter Wert',
      output: { ...c.points[0].output, ioa: 66052 },
    },
  );
  return c;
}
test('manual ordering keeps other devices points in place and never changes item settings', () => {
  const c = config(),
    before = JSON.stringify(c);
  const points = move(c.points, 'p2', 1, 'd');
  assert.deepEqual(
    points.map((p) => p.id),
    ['p2', 'other', 'p'],
  );
  assert.equal(points[1], c.points[1]);
  assert.equal(JSON.stringify(c), before);
  assert.deepEqual(
    move(c.devices, 'f', 1).map((d) => d.id),
    ['f', 'd', 'e'],
  );
  assert.equal(move(c.devices, 'd', 1), c.devices);
  for (const n of [0, 4, 1.5, NaN]) assert.throws(() => move(c.devices, 'd', n));
  assert.throws(() => move(c.points, 'other', 1, 'd'));
});

function dragEvent(app, target, type, transfer, y = 12) {
  const event = new app.window.Event(type, { bubbles: true, cancelable: true });
  Object.defineProperties(event, { dataTransfer: { value: transfer }, clientY: { value: y } });
  target.dispatchEvent(event);
  return event;
}
function start(app, id, list = 'devices') {
  const transfer = { setData() {}, effectAllowed: '', dropEffect: '' };
  dragEvent(
    app,
    app.$('.order-handle[data-order-list="' + list + '"][data-order-id="' + id + '"]'),
    'dragstart',
    transfer,
  );
  return transfer;
}
function dropOn(app, id, list, transfer, after = false) {
  const row = app.$('[data-order-' + (list === 'devices' ? 'device' : 'point') + '="' + id + '"]');
  const box = list === 'devices' ? row.querySelector('summary') : row;
  box.getBoundingClientRect = () => ({ top: 10, height: 20 });
  const over = dragEvent(app, row, 'dragover', transfer, after ? 29 : 11);
  dragEvent(app, row, 'drop', transfer, after ? 29 : 11);
  return over;
}
test('drag handles share the add-device toolbar and drop devices before or after a target', async () => {
  const app = await browser(config());
  app.click('[data-nav="devices"]');
  assert.equal(app.$('.order-handle'), null);
  assert.equal(
    app.$('[data-order-toggle]').parentElement,
    app.$('[data-add="devices"]').parentElement,
  );
  assert.equal(app.$('.order-toolbar'), null);
  app.click('[data-order-toggle]');
  assert.equal(app.$('[data-order-step]'), null);
  const transfer = start(app, 'f');
  assert.equal(transfer.effectAllowed, 'move');
  assert.equal(app.evaluate('dirty'), false);
  assert(dropOn(app, 'd', 'devices', transfer).defaultPrevented);
  assert.equal(app.evaluate('config.devices.map(d=>d.id).join(",")'), 'f,d,e');
  dropOn(app, 'e', 'devices', start(app, 'f'), true);
  assert.equal(app.evaluate('config.devices.map(d=>d.id).join(",")'), 'd,e,f');
  assert.equal(app.$('.order-dragging'), null);
  assert(app.evaluate('dirty'));
  app.click('[data-order-toggle]');
  assert.equal(app.$('.order-handle'), null);
});
test('point dragging preserves device assignments, rejects cross-device drops and cancels cleanly', async () => {
  const app = await browser(config());
  app.click('[data-nav="devices"]');
  app.click('[data-order-toggle]');
  for (const id of ['d', 'e']) {
    const el = app.$('[data-device="' + id + '"]');
    el.open = true;
    app.event(el, 'toggle');
  }
  const before = app.evaluate('JSON.stringify(config)');
  const transfer = start(app, 'p2', 'points');
  assert(!dropOn(app, 'other', 'points', transfer).defaultPrevented);
  assert.equal(app.evaluate('JSON.stringify(config)'), before);
  const cancelled = start(app, 'p2', 'points');
  const row = app.$('[data-order-point="p"]');
  row.getBoundingClientRect = () => ({ top: 10, height: 20 });
  dragEvent(app, row, 'dragover', cancelled, 11);
  assert(row.classList.contains('order-drop-before'));
  dragEvent(app, row, 'dragend', cancelled);
  assert(!row.classList.contains('order-drop-before'));
  assert.equal(app.evaluate('dirty'), false);
  dropOn(app, 'p', 'points', start(app, 'p2', 'points'));
  assert.equal(app.evaluate('config.points.map(p=>p.id).join(",")'), 'p2,other,p');
  assert.equal(app.evaluate('config.points.find(p=>p.id==="p2").device'), 'd');
  assert(app.$('[data-device="d"]').open);
  assert.equal(app.$('[data-order-point="p2"]').children.length, 6);
});
test('filtered device dragging retains hidden devices; keyboard sorting works on the same handle', async () => {
  const c = config();
  c.devices[1].name = 'Halle 1';
  c.devices[2].name = 'Halle 2';
  const app = await browser(c);
  app.click('[data-nav="devices"]');
  app.click('[data-order-toggle]');
  app.input('#device-search', 'Halle');
  dropOn(app, 'e', 'devices', start(app, 'f'));
  assert.equal(app.evaluate('config.devices.map(d=>d.id).join(",")'), 'd,f,e');
  assert.equal(app.evaluate('deviceQuery'), 'Halle');
  const handle = app.$('.order-handle[data-order-id="f"]');
  const key = new app.window.Event('keydown', { bubbles: true, cancelable: true });
  Object.defineProperty(key, 'key', { value: 'Home' });
  handle.dispatchEvent(key);
  assert(key.defaultPrevented);
  assert.equal(app.evaluate('config.devices.map(d=>d.id).join(",")'), 'f,d,e');
});

test('manual order survives configuration save and engine reload', async (t) => {
  const fs = require('node:fs'),
    os = require('node:os'),
    path = require('node:path');
  const Engine = require('../engine');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gateway-order-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const c = config();
  c.points.forEach((p) => {
    p.mqtt.enabled = false;
    p.output.enabled = false;
  });
  c.devices = move(c.devices, 'f', 1);
  c.points = move(c.points, 'p2', 1, 'd');
  const engine = new Engine(dir);
  engine.restart = async () => {};
  await engine.save(c);
  const reloaded = new Engine(dir).publicConfig();
  assert.deepEqual(
    reloaded.devices.map((d) => d.id),
    ['f', 'd', 'e'],
  );
  assert.deepEqual(
    reloaded.points.map((p) => p.id),
    ['p2', 'other', 'p'],
  );
});

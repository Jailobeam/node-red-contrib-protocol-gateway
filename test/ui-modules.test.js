'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { browser, fixture } = require('./helpers/browser-dom.cjs');

test('completed update check replaces the initial unchecked status', async () => {
  const app = await browser(fixture());
  app.window.fetch = async (url) => ({
    ok: true,
    json: async () =>
      url === 'api/updates/check'
        ? { version: '0.9.1', available: false }
        : { enabled: true, phase: 'idle', arch: 'x64', message: 'Noch kein Update geprüft.' },
  });
  await app.evaluate('GatewayUpdates.refresh()');
  app.click('[data-nav="settings"]');
  app.click('[data-update-action="check"]');
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert(app.$('.update-card').textContent.includes('Prüfung abgeschlossen.'));
  assert(!app.$('.update-card').textContent.includes('Noch kein Update geprüft.'));
});

test('polling preserves selected text and resumes rendering after deselection', async () => {
  const app = await browser(fixture());
  const view = app.$('#view').firstElementChild;
  let selected = true;
  app.window.getSelection = () => ({
    isCollapsed: !selected,
    toString: () => (selected ? 'Markierter Text' : ''),
  });
  await app.evaluate('refresh()');
  await app.evaluate('refresh()');
  assert.equal(app.$('#view').firstElementChild, view);
  assert(app.$('#connection').textContent.includes('Gateway-Node inaktiv'));
  selected = false;
  await app.evaluate('refresh()');
  assert.notEqual(app.$('#view').firstElementChild, view);
});

test('web updater previews a manual offline upload and requires installation confirmation', async () => {
  const app = await browser(fixture());
  const requests = [];
  const status = {
    installed: '0.9.0',
    enabled: true,
    canRestart: true,
    arch: 'x64',
    phase: 'idle',
  };
  app.window.fetch = async (url, options) => {
    requests.push({ url, options });
    return {
      ok: true,
      json: async () =>
        url === 'api/updates/upload'
          ? {
              ...status,
              phase: 'prepared',
              candidate: {
                version: '0.9.1',
                arch: 'x64',
                source: 'Manueller Upload',
                size: 1024,
                sha256: 'a'.repeat(64),
                token: 'test-token',
              },
            }
          : status,
    };
  };
  await app.evaluate('GatewayUpdates.refresh()');
  app.click('[data-nav="settings"]');
  assert(app.$('.update-card').textContent.includes('ohne Internet'));
  const input = app.$('[data-update-file]');
  assert(!input.disabled);
  Object.defineProperty(input, 'files', {
    value: [{ name: 'gateway.tgz', size: 4, arrayBuffer: async () => new ArrayBuffer(4) }],
  });
  app.event(input, 'click');
  // Polling continues while the native file chooser is open.
  await app.evaluate('refresh()');
  await app.evaluate('refresh()');
  assert.equal(app.$('[data-update-file]'), input);
  assert(input.isConnected);
  app.event(input, 'change');
  await new Promise((resolve) => setTimeout(resolve, 10));
  assert(app.$('.update-card').textContent.includes('0.9.1'));
  assert.equal(
    requests.find((r) => r.url === 'api/updates/upload').options.headers['Content-Type'],
    'application/octet-stream',
  );
  app.window.confirm = () => false;
  app.click('[data-update-action="install"]');
  assert(!requests.some((r) => r.url === 'api/updates/install'));
});

test('cancelling the update file chooser resumes rendering and permits another selection', async () => {
  const app = await browser(fixture());
  app.window.fetch = async () => ({ ok: true, json: async () => ({ enabled: true }) });
  await app.evaluate('GatewayUpdates.refresh()');
  app.click('[data-nav="settings"]');
  const input = app.$('[data-update-file]');
  app.event(input, 'click');
  app.evaluate('render()');
  assert.equal(app.$('[data-update-file]'), input);
  app.event(input, 'cancel');
  assert.equal(app.evaluate('GatewayUpdates.hasFilePicker()'), false);
  assert.notEqual(app.$('[data-update-file]'), input);
  app.event(app.$('[data-update-file]'), 'click');
  assert.equal(app.evaluate('GatewayUpdates.hasFilePicker()'), true);
  app.click('[data-nav="devices"]');
  app.click('[data-nav="settings"]');
  assert.equal(app.evaluate('GatewayUpdates.hasFilePicker()'), false);
});
test('modular browser editor saves nested typed message fields and previews a selected live point', async () => {
  const app = await browser(fixture()),
    { $, click, input } = app;
  click('[data-nav="mqttFormats"]');
  assert.equal($('[data-mf-preset]'), null);
  assert($('[data-mf-restore]'));
  click('[data-mf-copy="default-measurevalue"]');
  assert($('#mqtt-format-dialog').open);
  assert.equal(JSON.parse($('[data-mf-preview]').textContent).type, 'MeasureValue');
  input('[data-mf-row="1"] [data-mf-path]', 'data.value');
  input('[data-mf-row="0"] [data-mf-value]', 'SensorValue');
  const preview = JSON.parse($('[data-mf-preview]').textContent);
  assert.equal(preview.data.value, 21.268);
  assert.equal(preview.type, 'SensorValue');
  input('[data-mf-name]', 'Leitsystem JSON');
  app.event($('#mqtt-format-editor'), 'submit');
  assert(!$('#mqtt-format-dialog').open);
  assert($('#view').textContent.includes('Leitsystem JSON'));
  const formatId = app.evaluate('config.mqttFormats[0].id');
  click('[data-nav="devices"]');
  const details = $('.device-details');
  details.open = true;
  app.event(details, 'toggle');
  click('[data-edit="points"]');
  assert.equal($('[name="mqtt.format"]').value, 'json');
  $('[name="mqtt.format"]').value = 'custom:' + formatId;
  click('[data-message-preview]');
  const message = JSON.parse($('.mf-payload').textContent);
  assert.equal(message.data.value, 21.268);
  assert.equal(message.timestamp, '2026-12-02T12:52:00.618+01:00');
  assert.equal(message.unit, '°C');
});

test('device and server badges distinguish connected, disabled, failed and waiting states', async () => {
  const c = fixture();
  c.devices[0].enabled = true;
  for (const [id, enabled] of [
    ['off', false],
    ['error', true],
    ['waiting', true],
  ])
    c.devices.push({ ...c.devices[0], id, name: id, enabled });
  const app = await browser(c);
  app.evaluate(
    'state.devices={d:{status:"verbunden"},off:{status:"verbunden"},error:{status:"Fehler"},waiting:{status:"warte"}};state.brokers.b={status:"verbunden"};state.iec.s={status:"verbunden"};',
  );
  app.click('[data-nav="devices"]');
  for (const [id, kind] of [
    ['d', 'good'],
    ['off', 'inactive'],
    ['error', 'bad'],
    ['waiting', 'warn'],
  ])
    assert(app.$('[data-device-card="' + id + '"] .pill').classList.contains(kind), id);
  app.click('[data-nav="brokers"]');
  assert(app.$('#view .pill').classList.contains('inactive'));
  app.click('[data-nav="iec"]');
  assert(app.$('#view .pill').classList.contains('inactive'));
});
test('modular point form synchronizes structured IOA and keeps the formula help connected', async () => {
  const app = await browser(fixture()),
    { $, click, input } = app;
  click('[data-nav="devices"]');
  const details = $('.device-details');
  details.open = true;
  app.event(details, 'toggle');
  click('[data-edit="points"]');
  assert.equal($('#ioa-high').value, '1');
  assert.equal($('#ioa-middle').value, '2');
  assert.equal($('#ioa-low').value, '3');
  input('#ioa-high', '2');
  assert.equal($('[name="output.ioa"]').value, '131587');
  click('[data-formula-help]');
  assert($('#formula-help').open);
  click('[data-formula-example="0"]');
  assert.equal($('[name="formula"]').value, '1-x');
  app.event($('#form'), 'submit');
  assert.equal(app.evaluate('config.points[0].output.ioa'), 131587);
  assert.equal(app.evaluate('config.points[0].formula'), '1-x');
});

test('point editor saves independent IEC write route, structured addresses, formula and readback settings', async () => {
  const c = fixture();
  c.points[0].dataType = 'int16';
  c.points[0].fc = 3;
  const app = await browser(c);
  app.click('[data-nav="devices"]');
  const details = app.$('.device-details');
  details.open = true;
  app.event(details, 'toggle');
  app.click('[data-edit="points"]');
  const checkbox = app.$('[name="write.enabled"]');
  checkbox.checked = true;
  app.event(checkbox, 'change');
  assert(!app.$('[name="write.formula"]').disabled);
  app.input('[name="write.formula"]', 'round(x * 10)');
  app.input('[name="write.ioa"]', '66051');
  assert.equal(app.$('#ioa-write-high').value, '1');
  app.input('#ioa-write-high', '4');
  assert.equal(app.$('[name="write.ioa"]').value, '262659');
  app.input('[data-ca-name="write.ca"] [data-ca-part="region"]', '12');
  app.input('[data-ca-name="write.ca"] [data-ca-part="station"]', '34');
  app.input('[name="write.readbackDelayMs"]', '150');
  app.event(app.$('#form'), 'submit');
  assert.equal(app.$('#form-error').textContent, '');
  assert.equal(app.$('#dialog').open, false);
  const point = app.evaluate('config.points[0]');
  assert.equal(point.write.enabled, true);
  assert.equal(point.write.ca, 3106);
  assert.equal(point.write.ioa, 262659);
  assert.equal(point.write.formula, 'round(x * 10)');
  assert.equal(point.write.readbackDelayMs, 150);
  assert.equal(point.write.min, '');
  assert.equal(point.output.ioa, c.points[0].output.ioa);
});
test('device deletion cancellation and cascade remain scoped after action-module extraction', async () => {
  const c = fixture();
  c.devices.push({ ...c.devices[0], id: 'other', name: 'Anderes Gerät' });
  c.points.push({ ...structuredClone(c.points[0]), id: 'other-point', device: 'other' });
  const app = await browser(c);
  app.click('[data-nav="devices"]');
  app.window.confirm = () => false;
  app.click('[data-delete="devices"][data-id="d"]');
  assert.equal(app.evaluate('config.devices.length'), 2);
  assert.equal(app.evaluate('config.points.length'), 2);
  app.window.confirm = () => true;
  app.click('[data-delete="devices"][data-id="d"]');
  assert.equal(app.evaluate('config.devices.length'), 1);
  assert.equal(app.evaluate('config.points.length'), 1);
  assert.equal(app.evaluate('config.points[0].device'), 'other');
});

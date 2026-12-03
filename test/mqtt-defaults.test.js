'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const Formats = require('../public/mqtt-formats'),
  File = require('../public/profile-file'),
  Csv = require('../public/profile-csv');
const { prepare } = require('../src/profile-import'),
  { validate } = require('../config');
const { browser, fixture } = require('./helpers/browser-dom.cjs');
const state = { value: 21.268, quality: 'good', time: '2026-12-03T11:00:00.000Z' };
test('editable defaults preserve all existing payloads and support scalar values', () => {
  const p = fixture().points[0];
  p.decimals = 2;
  for (const def of Formats.defaults())
    for (const quality of ['good', 'invalid']) {
      const s = { ...state, quality };
      const original = Formats.renderer({}, def.defaultKey)(p, s),
        edited = Formats.renderer({ mqttDefaults: { [def.defaultKey]: def } }, def.defaultKey)(
          p,
          s,
        );
      assert.equal(edited, original, def.defaultKey + ' ' + quality);
    }
  const value = Formats.defaults().find((f) => f.defaultKey === 'value');
  value.fields[0] = { path: 'value', source: 'constant', value: 'ON' };
  assert.equal(Formats.renderer({ mqttDefaults: { value } }, 'value')(p, state), 'ON');
  assert.throws(() => Formats.validate({ ...value, fields: [...value.fields, ...value.fields] }));
});
test('overridden defaults survive validation and JSON/CSV profile export without changing destination defaults', () => {
  const config = fixture();
  config.mqttDefaults = { json: Formats.defaults()[0] };
  config.mqttDefaults.json.fields[0] = { path: 'kind', source: 'constant', value: 'Changed' };
  validate(config);
  const profile = require('../public/profiles').fromDevice(
    config,
    'd',
    { name: 'Template' },
    () => 'p',
  );
  for (const input of [
    File.document([profile], [], config.mqttDefaults),
    Csv.stringify([profile], [], config.mqttDefaults),
  ]) {
    const result = prepare(input, typeof input === 'string' ? 'csv' : 'json');
    assert.equal(result.mqttFormats.length, 1);
    const render = Formats.renderer(result, result.profiles[0].points[0].mqtt.format);
    assert.equal(JSON.parse(render(config.points[0], state)).kind, 'Changed');
  }
  assert.throws(() => validate({ ...fixture(), mqttDefaults: { unknown: {} } }));
});
test('default profiles are editable cards and restore resets only defaults after confirmation', async () => {
  const app = await browser(fixture());
  app.click('[data-settings-toggle]');
  app.click('[data-nav="mqttFormats"]');
  assert.equal(app.$('#view').querySelectorAll('.mqtt-format-card').length, 3);
  app.click('[data-mf-edit="default-json"]');
  app.input('[data-mf-name]', 'Geändertes JSON');
  app.input('[data-mf-row="0"] [data-mf-path]', 'kennung');
  app.event(app.$('#mqtt-format-editor'), 'submit');
  assert.equal(app.evaluate('config.mqttDefaults.json.name'), 'Geändertes JSON');
  app.evaluate(
    'config.mqttFormats.push({...GatewayMqttFormats.preset(),id:"own",name:"Eigenes"});window.gatewayRender()',
  );
  app.window.confirm = () => false;
  app.click('[data-mf-restore]');
  assert.equal(app.evaluate('config.mqttDefaults.json.name'), 'Geändertes JSON');
  app.window.confirm = () => true;
  app.click('[data-mf-restore]');
  assert.equal(app.evaluate('Object.keys(config.mqttDefaults).length'), 0);
  assert.equal(app.evaluate('config.mqttFormats[0].id'), 'own');
  assert.equal(app.evaluate('config.points[0].mqtt.format'), 'json');
});
test('profile transfer uses one toolbar button and a format popup per profile', async () => {
  const c = fixture();
  c.profiles = [require('../public/profiles').fromDevice(c, 'd', { name: 'T' }, () => 'template')];
  const app = await browser(c);
  app.click('[data-settings-toggle]');
  app.click('[data-nav="profiles"]');
  assert.equal(app.$('#view [data-profile-import]'), null);
  assert.equal(app.$('#view [data-profile-export-csv]'), null);
  app.click('[data-profile-transfer-menu]');
  assert(app.$('#profile-transfer-dialog').open);
  assert(app.$('[data-profile-import]'));
  assert(app.$('[data-profile-export="all"]'));
  app.click('[data-profile-transfer-close]');
  app.click('[data-profile-export-menu]');
  assert(app.$('[data-profile-export="template"]'));
  assert(app.$('[data-profile-export-csv="template"]'));
  assert.equal(app.$('#profile-transfer-dialog [data-profile-import]'), null);
});

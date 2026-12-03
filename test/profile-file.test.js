'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const Profiles = require('../public/profiles'),
  File = require('../public/profile-file');
const { prepare } = require('../src/profile-import');
const { browser, fixture } = require('./helpers/browser-dom.cjs');
const fs = require('node:fs'),
  path = require('node:path');
function template() {
  const c = fixture();
  let id = 0;
  c.points[0].formula = 'x / 10';
  c.points[0].decimals = 2;
  return Profiles.fromDevice(c, 'd', { name: 'Zähler ÄÖÜ' }, () => 'id-' + ++id);
}
test('downloaded example is a valid editable profile document', () => {
  const result = prepare(
    fs.readFileSync(path.join(__dirname, '../examples/Modbus-Profil.json'), 'utf8'),
  );
  assert.equal(result.profiles[0].points[0].output.ca, 3106);
  assert.equal(result.profiles[0].points[0].mqtt.format, 'measurevalue');
});

test('browser export downloads indented UTF-8 JSON with a descriptive filename', async (t) => {
  const c = fixture();
  c.profiles = [template()];
  const app = await browser(c);
  let blob, filename;
  app.window.Blob = Blob;
  app.window.TextEncoder = TextEncoder;
  const OriginalURL = globalThis.URL;
  const anchor = app.window.HTMLAnchorElement.prototype;
  const originalClick = anchor.click;
  class DownloadURL extends OriginalURL {
    static createObjectURL(value) {
      blob = value;
      return 'blob:profile-test';
    }
    static revokeObjectURL() {}
  }
  app.window.URL = DownloadURL;
  anchor.click = function () {
    filename = this.download;
  };
  t.after(() => {
    app.window.URL = OriginalURL;
    anchor.click = originalClick;
  });
  app.click('[data-nav="profiles"]');
  app.click('[data-profile-export-menu="' + c.profiles[0].id + '"]');
  app.click('[data-profile-export="' + c.profiles[0].id + '"]');
  assert(decodeURIComponent(filename).includes('Zähler ÄÖÜ'), filename);
  const text = await blob.text();
  assert(text.includes('\n  "format":'));
  assert.equal(JSON.parse(text).profiles[0].name, 'Zähler ÄÖÜ');
  assert.equal(JSON.parse(text).profiles[0].id, undefined);
  app.click('[data-profile-export-menu="' + c.profiles[0].id + '"]');
  app.click('[data-profile-export-csv="' + c.profiles[0].id + '"]');
  assert(decodeURIComponent(filename).endsWith('.csv'));
  const csv = await blob.text();
  assert(csv.replace(/^\uFEFF/, '').startsWith('Profil_Nr;'));
  assert.deepEqual([...new Uint8Array(await blob.arrayBuffer()).slice(0, 3)], [239, 187, 191]);
  assert.equal(prepare(csv, 'csv').profiles[0].name, 'Zähler ÄÖÜ');
});
test('editable JSON profile round trip preserves data and strips IDs, host and live connection credentials', () => {
  const p = template();
  p.device.host = 'private-host';
  p.device.password = 'private-password';
  p.points[0].mqtt.broker = 'live-broker';
  p.points[0].mqtt.password = 'secret';
  p.points[0].output.connection = 'live-iec';
  const text = JSON.stringify(File.document([p]), null, 2) + '\n';
  assert(text.includes('\n  "format":'));
  for (const value of [
    'private-host',
    'private-password',
    'live-broker',
    'live-iec',
    'secret',
    '"id":',
  ])
    assert(!text.includes(value));
  const imported = prepare(text),
    next = imported.profiles[0];
  assert.equal(next.name, p.name);
  assert.notEqual(next.id, p.id);
  assert.equal(next.points[0].formula, 'x / 10');
  assert.equal(next.points[0].decimals, 2);
  assert.equal(next.points[0].output.ioa, 66051);
  assert.equal(next.points[0].mqtt.topic, 'L1');
  const edited = JSON.parse(text);
  edited.profiles[0].points[0].address = 120;
  edited.profiles[0].points[0].output.ca = 3106;
  assert.equal(prepare(JSON.stringify(edited)).profiles[0].points[0].address, 120);
  assert.equal(prepare(JSON.stringify(edited)).profiles[0].points[0].output.ca, 3106);
});
test('custom MQTT formats travel with profiles and get new references on every import', () => {
  const p = template();
  p.points[0].mqtt.format = 'custom:old';
  const f = {
    id: 'old',
    name: 'Messwert',
    timezone: 'Europe/Berlin',
    invalid: 'skip',
    fields: [{ path: 'value', source: 'value' }],
  };
  const doc = File.document([p], [f]);
  const a = prepare(doc),
    b = prepare(doc);
  assert.notEqual(a.mqttFormats[0].id, b.mqttFormats[0].id);
  assert.equal(a.profiles[0].points[0].mqtt.format, 'custom:' + a.mqttFormats[0].id);
  assert.throws(() => prepare({ ...doc, mqttFormats: [] }), /Nachrichtenformat fehlt/);
});
test('profile import accepts raw legacy profiles and rejects malformed or invalid hand edits', () => {
  const p = template();
  assert.equal(prepare(p).profiles.length, 1);
  assert.equal(prepare([p]).profiles.length, 1);
  assert.equal(prepare('\uFEFF' + JSON.stringify(File.document([p]))).profiles.length, 1);
  assert.throws(() => prepare('{broken'), /Ungültige JSON/);
  assert.throws(() => prepare({ ...File.document([p]), formatVersion: 99 }), /Dateiversion/);
  p.points[0].address = 65536;
  assert.throws(() => prepare(p), /Registeradresse/);
  p.points[0].address = 0;
  p.points[0].formula = 'unknown(x)';
  assert.throws(() => prepare(p));
  p.points[0].formula = '';
  p.points[0].mqtt.enabled = 'false';
  assert.throws(() => prepare(p), /true oder false/);
});
test('merging imports appends independent templates and keeps devices and existing profiles unchanged', () => {
  const p = template(),
    c = fixture();
  c.profiles = [p];
  const before = JSON.stringify(c);
  const imported = prepare(File.document([p]));
  const merged = File.merge(c, imported);
  assert.equal(JSON.stringify(c), before);
  assert.equal(merged.profiles.length, 2);
  assert.equal(merged.profiles[1].name, p.name + ' (Import 2)');
  assert.notEqual(merged.profiles[1].id, p.id);
});
test('browser import previews profiles, cancels cleanly and appends only after explicit confirmation', async () => {
  const c = fixture();
  c.profiles = [template()];
  const app = await browser(c);
  const original = app.window.fetch;
  app.window.fetch = async (url, options) =>
    url === 'api/profiles/import'
      ? { ok: true, json: async () => prepare(JSON.parse(options.body).document) }
      : original(url, options);
  app.click('[data-nav="profiles"]');
  const input = app.$('#profile-import-file'),
    text = JSON.stringify(File.document(c.profiles));
  Object.defineProperty(input, 'files', {
    value: [{ size: Buffer.byteLength(text), text: async () => text }],
  });
  app.event(input, 'change');
  await new Promise((r) => setTimeout(r, 20));
  assert(app.$('#dialog').open);
  assert(app.$('#fields').textContent.includes('(Import 2)'));
  app.click('#cancel');
  assert.equal(app.evaluate('config.profiles.length'), 1);
  app.event(input, 'change');
  await new Promise((r) => setTimeout(r, 20));
  app.event(app.$('#form'), 'submit');
  assert(!app.$('#dialog').open);
  assert.equal(app.evaluate('config.profiles.length'), 2);
  assert.equal(app.evaluate('config.devices.length'), 1);
  assert.equal(app.evaluate('config.points.length'), 1);
  assert(app.evaluate('dirty'));
});

test('browser CSV import sends the file type and shows the validated mass-edit preview', async () => {
  const c = fixture();
  const app = await browser(c);
  const original = app.window.fetch;
  let received;
  app.window.fetch = async (url, options) => {
    if (url !== 'api/profiles/import') return original(url, options);
    received = JSON.parse(options.body);
    return { ok: true, json: async () => prepare(received.document, received.fileType) };
  };
  app.click('[data-nav="profiles"]');
  const input = app.$('#profile-import-file');
  const text =
    'Profil;Datenpunkt;Registeradresse;ASDU_Region;ASDU_Station\nCSV Zähler;L1;120;12;34';
  Object.defineProperty(input, 'files', {
    value: [{ name: 'massen.csv', size: Buffer.byteLength(text), text: async () => text }],
  });
  app.event(input, 'change');
  await new Promise((r) => setTimeout(r, 20));
  assert.equal(received.fileType, 'csv');
  assert(app.$('#dialog').open);
  assert(app.$('#fields').textContent.includes('CSV Zähler'));
  app.event(app.$('#form'), 'submit');
  assert.equal(app.evaluate('config.profiles.at(-1).points[0].address'), 120);
  assert.equal(app.evaluate('config.profiles.at(-1).points[0].output.ca'), 3106);
  assert.equal(app.evaluate('config.devices.length'), 1);
});

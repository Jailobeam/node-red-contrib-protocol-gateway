'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const Address = require('../public/iec-address');
const Profiles = require('../public/profiles');
const { browser, fixture } = require('./helpers/browser-dom.cjs');

async function loadProfile() {
  const c = fixture();
  c.points[0].output.ca = Address.joinCa(12, 34);
  c.points.push({
    ...structuredClone(c.points[0]),
    id: 'p2',
    mqtt: { ...c.points[0].mqtt, topic: 'L2' },
    output: { ...c.points[0].output, ca: Address.joinCa(13, 35), ioa: 66052 },
  });
  let id = 0;
  c.profiles.push(Profiles.fromDevice(c, 'd', { name: 'Vorlage' }, () => 'profile-' + ++id));
  const app = await browser(c);
  app.click('[data-nav="profiles"]');
  app.click('[data-profile-load]');
  return app;
}

test('combined ASDU/IOA apply accepts ASDU-only partial bytes and preserves each station and IOA', async () => {
  const app = await loadProfile();
  app.input('[data-ca-name="loadCa"] [data-ca-part="region"]', '99');
  assert.equal(app.$('[name="pointCa-0"]').value, '3106');
  app.click('[data-profile-apply-address]');
  assert.equal(app.$('#form-error').textContent, '');
  assert.equal(app.$('[name="pointCa-0"]').value, String(Address.joinCa(99, 34)));
  assert.equal(app.$('[name="pointCa-1"]').value, String(Address.joinCa(99, 35)));
  assert.equal(app.$('[name="pointIoa-0"]').value, '66051');
  assert(app.$('[data-ioa-preview="0"]').textContent.includes('Region/Station 99/34'));
  app.input('[name="loadCa"]', '');
  app.input('[name="bulk-low"]', '9');
  app.click('[data-profile-apply-address]');
  assert.equal(app.$('[name="pointCa-1"]').value, String(Address.joinCa(99, 35)));
  assert.equal(app.$('[name="pointIoa-0"]').value, String(Address.join(1, 2, 9)));
});

test('combined apply transfers full ASDU and IOA together and final load preserves per-point addresses', async () => {
  const app = await loadProfile();
  app.click('[data-profile-apply-address]');
  assert(app.$('#form-error').textContent.includes('Mindestens einen ASDU- oder IOA-Teil'));
  app.input('[name="loadCa"]', '515');
  app.input('[name="bulk-high"]', '4');
  app.click('[data-profile-apply-address]');
  assert.equal(app.$('[name="pointCa-0"]').value, '515');
  assert.equal(app.$('[name="pointCa-1"]').value, '515');
  assert.equal(app.$('[name="pointIoa-0"]').value, String(Address.join(4, 2, 3)));
  assert.equal(app.$('[name="pointIoa-1"]').value, String(Address.join(4, 2, 4)));
  app.input('[name="newHost"]', '127.0.0.2');
  app.event(app.$('#form'), 'submit');
  assert(!app.$('#dialog').open, app.$('#form-error').textContent);
  assert.equal(app.evaluate('config.points[2].output.ca'), 515);
  assert.equal(app.evaluate('config.points[3].output.ca'), 515);
});

test('ASDU Region/Station round trip uses high/low bytes independently from IOA', () => {
  assert.equal(Address.joinCa(12, 34), 3106);
  assert.deepEqual(Address.splitCa(3106), { region: 12, station: 34 });
  for (const ca of [0, 1, 255, 256, 257, 65534, 65535]) {
    const parts = Address.splitCa(ca);
    assert.equal(Address.joinCa(parts.region, parts.station), ca);
  }
  const wire = Buffer.alloc(2);
  wire.writeUInt16LE(Address.joinCa(12, 34));
  assert.deepEqual([...wire], [34, 12]);
  for (const args of [
    [256, 1],
    [1, -1],
    [1.5, 1],
    ['', 1],
  ])
    assert.throws(() => Address.joinCa(...args));
  for (const ca of [-1, 65536, 1.5, '']) assert.throws(() => Address.splitCa(ca));
});

test('point ASDU editor synchronizes in both directions and keeps legacy numeric configuration', async () => {
  const app = await browser(fixture());
  app.click('[data-nav="devices"]');
  const details = app.$('.device-details');
  details.open = true;
  app.event(details, 'toggle');
  app.click('[data-edit="points"]');
  assert.equal(app.$('[data-ca-part="region"]').value, '0');
  assert.equal(app.$('[data-ca-part="station"]').value, '1');
  app.input('[name="output.ca"]', '3106');
  assert.equal(app.$('[data-ca-part="region"]').value, '12');
  assert.equal(app.$('[data-ca-part="station"]').value, '34');
  app.input('[data-ca-part="station"]', '35');
  assert.equal(app.$('[name="output.ca"]').value, '3107');
  assert.equal(app.$('[name="output.ioa"]').value, '66051');
  app.event(app.$('#form'), 'submit');
  assert(!app.$('#dialog').open);
  assert.equal(app.evaluate('config.points[0].output.ca'), 3107);
  assert.equal(app.evaluate('config.points[0].output.region'), undefined);
});

test('invalid ASDU bytes and reserved total addresses cannot be saved', async () => {
  const app = await browser(fixture());
  app.click('[data-nav="devices"]');
  const details = app.$('.device-details');
  details.open = true;
  app.event(details, 'toggle');
  app.click('[data-edit="points"]');
  for (const value of ['256', '-1', '1.5', '']) {
    app.input('[data-ca-part="region"]', value);
    app.event(app.$('#form'), 'submit');
    assert(app.$('#dialog').open);
    assert.equal(app.evaluate('config.points[0].output.ca'), 1);
  }
  for (const value of ['0', '65535']) {
    app.input('[name="output.ca"]', value);
    app.event(app.$('#form'), 'submit');
    assert(app.$('#dialog').open);
  }
  app.input('[name="output.ca"]', '65534');
  assert.equal(app.$('[data-ca-part="region"]').value, '255');
  assert.equal(app.$('[data-ca-part="station"]').value, '254');
  app.event(app.$('#form'), 'submit');
  assert.equal(app.evaluate('config.points[0].output.ca'), 65534);
});

test('profile edit and load synchronize ASDU region and station and persist numeric CA', async () => {
  const c = fixture();
  let id = 0;
  c.profiles.push(Profiles.fromDevice(c, 'd', { name: 'Vorlage' }, () => 'profile-' + ++id));
  const app = await browser(c);
  app.click('[data-nav="profiles"]');
  app.click('[data-profile-edit]');
  app.input('[data-ca-part="region"]', '12');
  app.input('[data-ca-part="station"]', '34');
  assert.equal(app.$('[name="pointCa-0"]').value, '3106');
  assert(app.$('[data-ioa-preview]').textContent.includes('ASDU 3106'));
  app.event(app.$('#form'), 'submit');
  assert.equal(app.evaluate('config.profiles[0].points[0].output.ca'), 3106);
  app.click('[data-profile-load]');
  app.input('[name="newHost"]', '127.0.0.2');
  assert.equal(app.$('[data-ca-name="pointCa-0"] [data-ca-part="region"]').value, '12');
  assert.equal(app.$('[data-ca-name="loadCa"] [data-ca-part="region"]').value, '');
  app.input('[name="loadCa"]', '515');
  assert.equal(app.$('[data-ca-part="region"]').value, '2');
  assert.equal(app.$('[data-ca-part="station"]').value, '3');
  app.input('[data-ca-part="region"]', '4');
  assert.equal(app.$('[name="loadCa"]').value, '1027');
  app.event(app.$('#form'), 'submit');
  assert(!app.$('#dialog').open, app.$('#form-error').textContent);
  assert.equal(app.evaluate('config.points[1].output.ca'), 1027);
});

'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { browser, fixture } = require('./helpers/browser-dom.cjs');
const Profiles = require('../public/profiles');
function mode(app, group, value) {
  const select = group.querySelector('[data-address-mode]');
  select.value = value;
  app.event(select, 'change');
}
const visible = (group) =>
  [...group.querySelectorAll('[data-address-view]')].filter((el) => !el.hidden);
async function pointEditor() {
  const app = await browser(fixture());
  app.click('[data-nav="devices"]');
  const details = app.$('.device-details');
  details.open = true;
  app.event(details, 'toggle');
  app.click('[data-edit="points"]');
  return app;
}
test('ASDU and IOA modes show only their selected representation and preserve independent reading/writing numeric addresses', async () => {
  const app = await pointEditor(),
    ca = app.$('[data-ca-name="output.ca"]'),
    ioa = app.$('[data-ioa-prefix="output"]');
  assert.equal(visible(ca).length, 2);
  assert.equal(visible(ioa).length, 3);
  assert.equal(app.$('[name="output.ca"]').type, 'hidden');
  mode(app, ca, 'number');
  mode(app, ioa, 'number');
  assert.equal(visible(ca).length, 1);
  assert.equal(visible(ioa).length, 1);
  assert.equal(app.$('[name="output.ca"]').type, 'number');
  app.input('[name="output.ca"]', '3106');
  app.input('[name="output.ioa"]', '66051');
  mode(app, ca, 'structured');
  mode(app, ioa, 'structured');
  assert.equal(ca.querySelector('[data-ca-part="region"]').value, '12');
  assert.equal(ca.querySelector('[data-ca-part="station"]').value, '34');
  assert.equal(app.$('#ioa-high').value, '1');
  app.input('#ioa-low', '4');
  assert.equal(app.$('[name="output.ioa"]').value, '66052');
  const on = app.$('[name="write.enabled"]');
  on.checked = true;
  app.event(on, 'change');
  const writeCa = app.$('[data-ca-name="write.ca"]'),
    writeIoa = app.$('[data-ioa-prefix="write"]');
  mode(app, writeCa, 'number');
  mode(app, writeIoa, 'number');
  app.input('[name="write.ca"]', '515');
  app.input('[name="write.ioa"]', '0');
  assert.equal(visible(ca).length, 2);
  assert.equal(visible(ioa).length, 3);
  mode(app, writeCa, 'structured');
  mode(app, writeIoa, 'structured');
  app.event(app.$('#form'), 'submit');
  assert.equal(app.$('#dialog').open, false, app.$('#form-error').textContent);
  const p = app.evaluate('config.points[0]');
  assert.equal(p.output.ca, 3106);
  assert.equal(p.output.ioa, 66052);
  assert.equal(p.write.ca, 515);
  assert.equal(p.write.ioa, 0);
});

test('profile bulk address modes apply full numeric values and preserve partial structured edits without applying hidden fields', async () => {
  const c = fixture();
  let id = 0;
  c.profiles.push(Profiles.fromDevice(c, 'd', { name: 'Profil' }, () => 'p-' + ++id));
  const app = await browser(c);
  app.click('[data-nav="profiles"]');
  app.click('[data-profile-load]');
  app.input('[name="loadIec"]', 's');
  app.event(app.$('[name="loadIec"]'), 'change');
  const ca = app.$('[data-ca-name="loadCa"]'),
    ioa = app.$('[data-bulk-ioa]');
  assert.equal(visible(ca).length, 2);
  assert.equal(visible(ioa).length, 3);
  app.input('[data-ca-name="loadCa"] [data-ca-part="region"]', '99');
  mode(app, ca, 'number');
  app.click('[data-profile-apply-address]');
  assert(app.$('#form-error').textContent.includes('Mindestens'));
  app.input('[name="loadCa"]', '3106');
  mode(app, ioa, 'number');
  app.input('[name="bulk-ioa"]', '66051');
  app.click('[data-profile-apply-address]');
  assert.equal(app.$('[name="pointCa-0"]').value, '3106');
  assert.equal(app.$('[name="pointIoa-0"]').value, '66051');
  app.input('[name="loadCa"]', '');
  mode(app, ioa, 'structured');
  app.input('[name="bulk-high"]', '4');
  app.input('[name="bulk-middle"]', '');
  app.input('[name="bulk-low"]', '');
  app.click('[data-profile-apply-address]');
  assert.equal(app.$('[name="pointIoa-0"]').value, '262659');
  const row = app.$('[name="pointIoa-0"]').closest('[data-address-group]');
  mode(app, row, 'number');
  assert.equal(visible(row).length, 1);
  assert.equal(app.$('[name="pointIoa-0"]').value, '262659');
  app.input('[name="newHost"]', '127.0.0.2');
  app.event(app.$('#form'), 'submit');
  assert.equal(app.$('#dialog').open, false, app.$('#form-error').textContent);
  assert.equal(app.evaluate('config.points[1].output.ioa'), 262659);
});

test('invalid active ASDU representation is rejected and disabled routes have no required hidden address inputs', async () => {
  const app = await pointEditor(),
    group = app.$('[data-ca-name="output.ca"]');
  mode(app, group, 'number');
  app.input('[name="output.ca"]', '0');
  app.event(app.$('#form'), 'submit');
  assert(app.$('#dialog').open);
  assert(app.$('#form-error').textContent.includes('ASDU'));
  app.input('[name="output.ca"]', '1');
  const on = app.$('[name="output.enabled"]');
  on.checked = false;
  app.event(on, 'change');
  assert([...group.querySelectorAll('input')].every((input) => input.disabled && !input.required));
  app.event(app.$('#form'), 'submit');
  assert.equal(app.$('#dialog').open, false, app.$('#form-error').textContent);
});

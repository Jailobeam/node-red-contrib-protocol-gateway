'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs');
const licenses = require('../src/license-files');
const { browser, fixture } = require('./helpers/browser-dom.cjs');
test('license file allowlist resolves bundled legal texts and rejects arbitrary paths', () => {
  for (const name of licenses.names)
    assert(fs.readFileSync(licenses.resolve(name), 'utf8').length > 100, name);
  assert(
    fs.readFileSync(licenses.resolve('lib60870'), 'utf8').includes('GNU GENERAL PUBLIC LICENSE'),
  );
  for (const name of ['../settings.js', '__proto__', 'constructor', '/etc/passwd', 'LICENSE'])
    assert.equal(licenses.resolve(name), null, name);
});
test('license page names upstream authors, provides offline texts and marks wrapper clarification separately', async () => {
  const app = await browser(fixture());
  app.click('.aside-foot [data-nav="licenses"]');
  assert.equal(app.$('#title').textContent, 'Lizenzen');
  const content = app.$('#view').textContent;
  for (const text of [
    'Michael Zillgith',
    'MZ Automation',
    'Amigo909090',
    '1.0.79',
    'Bestätigung durch den Urheber ist offen',
    'node-addon-api',
  ])
    assert(content.includes(text), text);
  for (const link of app.$('#view').querySelectorAll('a[href^="api/licenses/"]'))
    assert(licenses.resolve(link.getAttribute('href').split('/').at(-1)));
  assert(app.$('#view a[href="https://github.com/mz-automation/lib60870"]'));
  assert(app.$('#nav [data-nav="licenses"]'));
  assert(app.$('#view a[href*="/tools/patch-native.cjs"]'));
});

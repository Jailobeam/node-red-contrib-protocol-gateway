'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { parse, releases } = require('../src/changelog');
const { browser, fixture } = require('./helpers/browser-dom.cjs');

test('release history includes installed and earliest documented version', () => {
  assert.equal(releases[0].version, require('../package.json').version);
  assert(releases.some((r) => r.version === '0.2.1'));
  assert(releases.every((r) => r.items.length > 0));
  assert.deepEqual(parse('## 1.2.3 – Beispiel\r\n\r\n- Eine Änderung\r\n  mit Fortsetzung.\r\n'), [
    { version: '1.2.3', title: 'Beispiel', items: ['Eine Änderung mit Fortsetzung.'] },
  ]);
});

test('dedicated changelog page shows every release expanded and escapes content', async () => {
  const app = await browser(fixture());
  assert.equal(app.$('.changelog-history'), null);
  assert(app.$('.aside-foot [data-nav="changelog"]'));
  app.click('.aside-foot [data-nav="changelog"]');
  assert.equal(app.$('#title').textContent, 'Changelog');
  assert.equal(
    app.$('.changelog-history').querySelectorAll('[data-release-version]').length,
    releases.length,
  );
  assert.equal(app.$('.changelog-history').querySelector('details'), null);
  app.evaluate(
    'gatewayMeta.changelog = [{version:"<test>",title:"<img src=x onerror=alert(1)>",items:["<script>bad()</script>"]}]; render()',
  );
  assert.equal(app.$('.changelog-history').querySelector('img,script'), null);
  assert(app.$('.changelog-history').textContent.includes('<script>bad()</script>'));
});

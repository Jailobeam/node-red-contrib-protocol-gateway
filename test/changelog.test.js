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

test('overview shows local history and preserves expanded releases and scroll on refresh', async () => {
  const app = await browser(fixture());
  const current = app.$('[data-release-version="' + require('../package.json').version + '"]');
  assert(current.open);
  const old = app.$('[data-release-version="0.2.1"]');
  old.open = true;
  current.open = false;
  app.$('.changelog-history').scrollTop = 123;
  app.evaluate('render()');
  assert(app.$('[data-release-version="0.2.1"]').open);
  assert(!app.$('[data-release-version="' + require('../package.json').version + '"]').open);
  assert.equal(app.$('.changelog-history').scrollTop, 123);
  app.evaluate(
    'gatewayMeta.changelog = [{version:"<test>",title:"<img src=x onerror=alert(1)>",items:["<script>bad()</script>"]}]; render()',
  );
  assert.equal(app.$('.changelog-history').querySelector('img,script'), null);
  assert(app.$('.changelog-history').textContent.includes('<script>bad()</script>'));
});

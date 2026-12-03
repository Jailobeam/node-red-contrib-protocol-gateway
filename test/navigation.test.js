'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const { browser, fixture } = require('./helpers/browser-dom.cjs');
test('Settings groups the four requested pages and retains its state during refresh', async () => {
  const app = await browser(fixture());
  assert(app.$('#settings-navigation').hidden);
  const expected = ['MQTT-Server', 'IEC-104-Server', 'MQTT-Nachrichtenprofile', 'Geräteprofile'];
  assert.deepEqual(
    [...app.$('#settings-navigation').querySelectorAll('button')].map((b) =>
      b.textContent.replace(/^[◉⇄▦▧]/, ''),
    ),
    expected,
  );
  app.click('[data-settings-toggle]');
  assert(!app.$('#settings-navigation').hidden);
  assert.equal(app.$('[data-settings-toggle]').getAttribute('aria-expanded'), 'true');
  for (const key of ['brokers', 'iec', 'mqttFormats', 'profiles']) {
    app.click('[data-nav="' + key + '"]');
    assert.equal(
      app.$('#title').textContent,
      expected[['brokers', 'iec', 'mqttFormats', 'profiles'].indexOf(key)],
    );
    assert.equal(app.$('[data-nav="' + key + '"]').getAttribute('aria-current'), 'page');
    assert(!app.$('#settings-navigation').hidden);
    app.evaluate('window.gatewayRender()');
    assert(!app.$('#settings-navigation').hidden);
  }
  app.click('[data-settings-toggle]');
  app.evaluate('window.gatewayRender()');
  assert(app.$('#settings-navigation').hidden);
  assert.equal(app.evaluate('page'), 'profiles');
  assert.equal(app.evaluate('dirty'), false);
  // Entering a Settings page through another feature opens its navigation group.
  app.click('[data-nav="devices"]');
  app.evaluate("page='profiles';window.gatewayRender()");
  assert(!app.$('#settings-navigation').hidden);
  assert(app.$('[data-nav="network"]'));
  assert(app.$('[data-nav="settings"]'));
});

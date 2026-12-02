'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict');
const fs = require('node:fs'),
  path = require('node:path');
const { extract } = require('../tools/release-notes.cjs');

test('release notes contain exactly the requested version and preserve German text and Markdown', () => {
  const log =
    '# Changelog\r\n\r\n## 1.2.3 – Neue Oberfläche\r\n\r\n- Prüfung für `x` verbessert.\r\n\r\n## 1.2.2 – Früher\r\n\r\n- Alte Änderung.\r\n';
  assert.equal(
    extract(log, 'v1.2.3'),
    '## 1.2.3 – Neue Oberfläche\n\n- Prüfung für `x` verbessert.\n',
  );
  assert.equal(extract(log, '1.2.2'), '## 1.2.2 – Früher\n\n- Alte Änderung.\n');
  assert.throws(() => extract(log, 'v9.9.9'), /Kein eindeutiger/);
  assert.throws(
    () => extract(log + '\n## 1.2.3 – Doppelt\n\n- Änderung.\n', '1.2.3'),
    /Kein eindeutiger/,
  );
});

test('each retained release has its own complete changelog section', () => {
  const log = fs.readFileSync(path.join(__dirname, '../CHANGELOG.md'), 'utf8');
  for (const version of ['0.9.1', '0.9.0', '0.8.1']) {
    const body = extract(log, version);
    assert(body.startsWith('## ' + version + ' – '));
    assert.equal(body.match(/^## /gm).length, 1);
    assert(!body.includes('Fertige Installationspakete für'));
  }
});

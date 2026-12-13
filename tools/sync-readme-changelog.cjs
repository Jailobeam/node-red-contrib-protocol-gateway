'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const root = path.resolve(__dirname, '..');
const file = path.join(root, 'README.md');
const readme = fs.readFileSync(file, 'utf8');
const log = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const versions = require('../src/changelog').parse(log);
const startMarker = '<!-- CHANGELOG:START -->';
const endMarker = '<!-- CHANGELOG:END -->';
const from = readme.indexOf(startMarker);
const to = readme.indexOf(endMarker);
if (from < 0 || to <= from || !versions.length)
  throw Error('Changelog oder begrenzter Changelog-Abschnitt in README fehlt.');
const escape = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const section = [
  startMarker,
  '',
  '<details>',
  '<summary>Änderungsverlauf aufklappen</summary>',
  '',
  ...versions.flatMap((release) => [
    '<details>',
    `<summary>${escape(release.version + ' – ' + release.title)}</summary>`,
    '',
    ...release.items.map((item) => '- ' + item),
    '',
    '</details>',
    '',
  ]),
  '</details>',
  '',
  endMarker,
].join('\n');
const result = readme.slice(0, from) + section + readme.slice(to + endMarker.length);
if (process.argv.includes('--check')) {
  if (result !== readme) throw Error('README-Changelog ist nicht aktuell. Bitte synchronisieren.');
} else fs.writeFileSync(file, result);

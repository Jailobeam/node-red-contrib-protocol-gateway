'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const root = path.resolve(__dirname, '..');
const file = path.join(root, 'README.md');
const readme = fs.readFileSync(file, 'utf8');
const log = fs.readFileSync(path.join(root, 'CHANGELOG.md'), 'utf8');
const start = log.indexOf('## ');
const intro = log.slice(log.indexOf('\n\n') + 2, start).trim();
const versions = log
  .slice(start)
  .trim()
  .split(/\n(?=## )/);
const current = versions.shift().replace(/^## /gm, '### ');
const older = versions.join('\n').replace(/^## /gm, '### ');
const from = readme.indexOf('## Changelog\n');
const to = readme.indexOf('```mermaid', from);
if (from < 0 || to < 0) throw Error('Changelog-Abschnitt in README fehlt.');
const section =
  '## Changelog\n\n' +
  intro +
  '\n\n' +
  current +
  '\n\n<details>\n<summary>Ältere Versionen anzeigen</summary>\n\n' +
  older +
  '\n\n</details>\n\n';
fs.writeFileSync(file, readme.slice(0, from) + section + readme.slice(to));

'use strict';
const test = require('node:test'),
  assert = require('node:assert/strict'),
  fs = require('node:fs'),
  path = require('node:path');
test('public documentation and examples contain technical descriptions without operator references', () => {
  const root = path.join(__dirname, '..');
  const forbidden = [
    new RegExp(['Projekt', 'inhaber'].join('')),
    new RegExp('freigegebenen (?:laufenden )?(?:Node-RED-)?(?:Test)?[Ii]nstanz'),
    new RegExp('\\b192[.]168[.]\\d+[.]\\d+\\b'),
    new RegExp('[A-Z]:[\\\\/]+Users[\\\\/]', 'i'),
  ];
  function inspect(directory) {
    for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
      if (['.git', 'node_modules', 'vendor', 'release'].includes(entry.name)) continue;
      const file = path.join(directory, entry.name);
      if (entry.isDirectory()) inspect(file);
      else if (/\.(md|html|js|cjs|ya?ml|json)$/.test(entry.name) && file !== __filename) {
        const text = fs.readFileSync(file, 'utf8');
        for (const pattern of forbidden)
          assert(
            !pattern.test(text),
            'Nontechnical or local information: ' + path.relative(root, file),
          );
      }
    }
  }
  inspect(root);
});

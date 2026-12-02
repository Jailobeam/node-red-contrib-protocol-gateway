'use strict';
const fs = require('node:fs'),
  path = require('node:path');

function extract(markdown, tag) {
  const version = String(tag || '').replace(/^v/, '');
  if (!/^\d+\.\d+\.\d+(?:-[\w.-]+)?$/.test(version)) throw Error('Ungültiger Versionstag.');
  const sections = markdown.replace(/\r\n/g, '\n').split(/(?=^## )/m);
  const matches = sections.filter((section) => /^## (\S+) – /m.exec(section)?.[1] === version);
  if (matches.length !== 1 || !/^- /m.test(matches[0]))
    throw Error('Kein eindeutiger Changelog-Eintrag mit Änderungen für Version ' + version + '.');
  return matches[0].trim() + '\n';
}

module.exports = { extract };
if (require.main === module) {
  try {
    process.stdout.write(
      extract(fs.readFileSync(path.join(__dirname, '../CHANGELOG.md'), 'utf8'), process.argv[2]),
    );
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}

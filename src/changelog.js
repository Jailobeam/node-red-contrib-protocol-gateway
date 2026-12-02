'use strict';
const fs = require('node:fs'),
  path = require('node:path');

function parse(markdown) {
  const releases = [];
  let release;
  for (const line of markdown.split(/\r?\n/)) {
    const heading = /^## (\S+) – (.+)$/.exec(line);
    if (heading) {
      release = { version: heading[1], title: heading[2], items: [] };
      releases.push(release);
    } else if (release && line.startsWith('- ')) {
      release.items.push(line.slice(2));
    } else if (release && /^\s+\S/.test(line) && release.items.length) {
      release.items[release.items.length - 1] += ' ' + line.trim();
    }
  }
  return releases;
}

module.exports = {
  parse,
  releases: parse(fs.readFileSync(path.join(__dirname, '../CHANGELOG.md'), 'utf8')),
};

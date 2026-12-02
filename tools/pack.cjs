'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  { spawnSync } = require('node:child_process');
const root = path.resolve(__dirname, '..');
fs.mkdirSync(path.join(root, 'release'), { recursive: true });
const npmCli = process.env.npm_execpath;
if (!npmCli) throw Error('Bitte mit npm run pack aufrufen.');
const result = spawnSync(process.execPath, [npmCli, 'pack', '--pack-destination', 'release'], {
  cwd: root,
  stdio: 'inherit',
});
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;

'use strict';
const path = require('node:path');
const files = Object.freeze({
  project: 'LICENSE',
  lib60870: 'vendor/iec60870/GPL-3.0.txt',
  notices: 'THIRD_PARTY_NOTICES.md',
  'iec-notices': 'vendor/iec60870/NOTICE.md',
  'node-addon-api': 'vendor/iec60870/NODE-ADDON-API-LICENSE.md',
});
function resolve(name) {
  return Object.hasOwn(files, name) ? path.join(__dirname, '..', files[name]) : null;
}
module.exports = { resolve, names: Object.keys(files) };

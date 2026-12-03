'use strict';
const { randomUUID } = require('node:crypto');
const File = require('../public/profile-file');
const { validate, types } = require('../config');
function prepare(input, fileType) {
  if (fileType === 'csv') input = require('../public/profile-csv').parse(input);
  else if (fileType && fileType !== 'json') throw Error('Unbekannter Profildateityp');
  const result = File.parse(input, randomUUID);
  for (const p of result.profiles) {
    if (p.topicMode !== undefined && p.topicMode !== 'device-prefix')
      throw Error('Ungültiger Topic-Modus im Profil');
    for (const point of p.points) {
      for (const value of [
        point.enabled,
        point.mqtt.enabled,
        point.mqtt.retain,
        point.output.enabled,
      ])
        if (typeof value !== 'boolean')
          throw Error(point.name + ': Schalter müssen true oder false sein');
      if (
        !Number.isInteger(point.output.ca) ||
        point.output.ca < 1 ||
        point.output.ca > 65534 ||
        !Number.isInteger(point.output.ioa) ||
        point.output.ioa < 0 ||
        point.output.ioa > 16777215
      )
        throw Error(point.name + ': ungültige ASDU- oder IOA-Adresse');
      if (!types.includes(point.output.type)) throw Error(point.name + ': ungültiger IEC-Meldetyp');
    }
  }
  validate({
    devices: [],
    brokers: [],
    iec: [],
    points: [],
    profiles: result.profiles,
    mqttFormats: result.mqttFormats,
  });
  return result;
}
module.exports = { prepare };

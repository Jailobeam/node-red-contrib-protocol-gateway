'use strict';
const types = require('./public/iec-types');
function iecValue(type, value, doubleMode = 'direct') {
  const info = types[type];
  if (!info) throw Error('Unbekannter IEC-Meldetyp');
  if (info.kind === 'single') return Boolean(value);
  if (info.kind === 'double' && doubleMode === 'boolean') return value ? 2 : 1;
  if (typeof value === 'boolean' && info.kind !== 'double') value = Number(value);
  if (typeof value !== 'number' || !Number.isFinite(value))
    throw Error('IEC-Messwert muss eine endliche Zahl sein');
  const integer = (min, max, label) => {
    if (!Number.isInteger(value) || value < min || value > max)
      throw Error(`${label}: ganzzahliger Wert von ${min} bis ${max} erforderlich`);
    return value;
  };
  if (info.kind === 'double') return integer(0, 3, 'Doppelmeldung');
  if (info.kind === 'step') return integer(-64, 63, 'Stufenstellung');
  if (info.kind === 'normalized') {
    if (value < -1 || value > 1)
      throw Error('Normierter Messwert muss zwischen −1 und +1 liegen; Faktor und Offset prüfen');
    return value;
  }
  if (info.kind === 'scaled') {
    value = Math.trunc(value);
    return integer(-32768, 32767, 'Skalierter Messwert');
  }
  if (!Number.isFinite(Math.fround(value))) throw Error('IEC-Messwert außerhalb Float32');
  return value;
}
module.exports = iecValue;

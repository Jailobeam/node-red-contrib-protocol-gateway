'use strict';
const { sizeOf } = require('../decode');
function encode(point, value, previous = 0) {
  const { dataType: type, order = 'ABCD' } = point;
  if (!Number.isFinite(value)) throw Error('Schreibwert ist keine endliche Zahl.');
  if (type === 'bool') {
    if (![0, 1].includes(value)) throw Error('Bool-Schreibwert muss 0 oder 1 sein.');
    return [value];
  }
  const b = Buffer.alloc(sizeOf(point) * 2);
  if (['uint64', 'int64'].includes(type)) {
    if (!Number.isSafeInteger(value)) throw Error('64-Bit-Schreibwert ist keine sichere Ganzzahl.');
    if (type === 'uint64' && value < 0)
      throw Error('Unsigned-Schreibwert darf nicht negativ sein.');
    b[type === 'uint64' ? 'writeBigUInt64BE' : 'writeBigInt64BE'](BigInt(value));
  } else if (type === 'float32' || type === 'float64') {
    b[type === 'float32' ? 'writeFloatBE' : 'writeDoubleBE'](value);
    if (!Number.isFinite(b[type === 'float32' ? 'readFloatBE' : 'readDoubleBE']()))
      throw Error('Schreibwert überschreitet den Float-Bereich.');
  } else {
    const methods = {
      uint8: 'writeUInt8',
      int8: 'writeInt8',
      int8extended: 'writeInt8',
      uint16: 'writeUInt16BE',
      int16: 'writeInt16BE',
      uint32: 'writeUInt32BE',
      int32: 'writeInt32BE',
    };
    if (!methods[type] || !Number.isSafeInteger(value))
      throw Error(
        'Register benötigt eine Ganzzahl; gegebenenfalls round(x) in der Schreibformel verwenden.',
      );
    if (['uint8', 'int8'].includes(type)) {
      b.writeUInt16BE(previous);
      // Preserve the unrelated byte, including its configured wire order.
      if (['BADC', 'DCBA'].includes(order)) b.swap16();
    }
    b[methods[type]](value, ['uint8', 'int8', 'int8extended'].includes(type) ? 1 : 0);
    if (type === 'int8extended') b[0] = value < 0 ? 255 : 0;
  }
  if (order === 'BADC' || order === 'DCBA') b.swap16();
  if (order === 'CDAB' || order === 'DCBA') {
    const copy = Buffer.from(b);
    for (let i = 0; i < b.length / 2; i++)
      copy.copy(b, i * 2, copy.length - (i + 1) * 2, copy.length - i * 2);
  }
  return Array.from({ length: b.length / 2 }, (_, i) => b.readUInt16BE(i * 2));
}
module.exports = { encode };

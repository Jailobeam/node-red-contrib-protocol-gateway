'use strict';
const widths = {
  bool: 1,
  uint8: 1,
  int8: 1,
  int8extended: 1,
  uint16: 1,
  int16: 1,
  uint32: 2,
  int32: 2,
  float32: 2,
  float64: 4,
  uint64: 4,
  int64: 4,
  uint64string: 4,
  int64string: 4,
  string: 1,
  string16: 1,
  rawhex: 1,
};
const variable = new Set(['string', 'string16', 'rawhex']);
const isText = (type) => variable.has(type) || type === 'uint64string' || type === 'int64string';
const sizeOf = (point) =>
  variable.has(point.dataType) ? (point.registerCount ?? 1) : widths[point.dataType];
function decode(words, type, order = 'ABCD', scale = 1, offset = 0, registerCount) {
  if (!Object.hasOwn(widths, type)) throw Error('Unbekannter Datentyp');
  const count = variable.has(type) ? (registerCount ?? words.length) : widths[type];
  if (!Number.isInteger(count) || count < 1 || count > 125) throw Error('Ungültige Registeranzahl');
  if (words.length < count)
    throw Error(
      'Modbus-Antwort zu kurz: ' + count + ' Register/Bit erwartet, ' + words.length + ' erhalten',
    );
  if (type === 'bool') return Boolean(words[0]);
  const b = Buffer.alloc(count * 2);
  words.slice(0, count).forEach((w, i) => b.writeUInt16BE(w, i * 2));
  if (order === 'BADC' || order === 'DCBA') b.swap16();
  if (order === 'CDAB' || order === 'DCBA') {
    const copy = Buffer.from(b);
    for (let i = 0; i < b.length / 2; i++)
      copy.copy(b, i * 2, copy.length - (i + 1) * 2, copy.length - i * 2);
  }
  if (variable.has(type)) {
    if (scale !== 1 || offset !== 0) throw Error('String-Formate benötigen Faktor 1 und Offset 0');
    if (type === 'rawhex') return b.toString('hex').toUpperCase();
    if (type === 'string') {
      const end = b.indexOf(0);
      return b.subarray(0, end < 0 ? b.length : end).toString('latin1');
    }
    const units = [];
    for (let i = 0; i < b.length; i += 2) {
      const unit = b.readUInt16BE(i);
      if (!unit) break;
      units.push(unit);
    }
    return String.fromCharCode(...units);
  }
  if (['uint64', 'int64', 'uint64string', 'int64string'].includes(type)) {
    const raw = type.startsWith('uint') ? b.readBigUInt64BE(0) : b.readBigInt64BE(0);
    if (type.endsWith('string')) {
      if (scale !== 1 || offset !== 0) throw Error('64-Bit-String benötigt Faktor 1 und Offset 0');
      return raw.toString();
    }
    if (raw > BigInt(Number.MAX_SAFE_INTEGER) || raw < BigInt(Number.MIN_SAFE_INTEGER))
      throw Error('64-Bit-Wert außerhalb des sicheren Zahlenbereichs; String-Variante wählen');
    const value = Number(raw) * scale + offset;
    if (!Number.isFinite(value)) throw Error('Modbus-Wert ist NaN oder unendlich');
    return value;
  }
  if (['uint8', 'int8', 'int8extended'].includes(type)) {
    const raw = type === 'uint8' ? b.readUInt8(1) : b.readInt8(1);
    const value = raw * scale + offset;
    if (!Number.isFinite(value)) throw Error('Modbus-Wert ist NaN oder unendlich');
    return value;
  }
  const methods = {
    uint16: 'readUInt16BE',
    int16: 'readInt16BE',
    uint32: 'readUInt32BE',
    int32: 'readInt32BE',
    float32: 'readFloatBE',
    float64: 'readDoubleBE',
  };
  const value = b[methods[type]](0) * scale + offset;
  if (!Number.isFinite(value)) throw Error('Modbus-Wert ist NaN oder unendlich');
  return value;
}
module.exports = { decode, widths, sizeOf, isText };

(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GatewayModbusFormats = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const options = [['bool:ABCD', 'Bool / Schaltwert (0 oder 1)']];
  for (const [type, label] of [
    ['uint16', 'Unsigned 16 Bit'],
    ['int16', 'Signed 16 Bit'],
    ['uint32', 'Unsigned 32 Bit'],
    ['int32', 'Signed 32 Bit'],
    ['float32', 'Float (32 Bit)'],
    ['float64', 'Double (64 Bit)'],
    ['uint64', 'Unsigned 64 Bit'],
    ['int64', 'Signed 64 Bit'],
    ['uint64string', 'Unsigned 64 Bit, als String'],
    ['int64string', 'Signed 64 Bit, als String'],
  ]) {
    options.push([type + ':ABCD', label + ' (Big Endian)']);
    options.push([
      type + ':' + (type.endsWith('16') ? 'BADC' : 'DCBA'),
      label + ' (Little Endian)',
    ]);
    if (['uint32', 'int32', 'float32', 'float64'].includes(type)) {
      options.push([type + ':CDAB', label + ' (Word Swap · CDAB)']);
      options.push([type + ':BADC', label + ' (Byte Swap · BADC)']);
    }
  }
  for (const [type, label] of [
    ['uint8', 'Unsigned 8 Bit'],
    ['int8', 'Signed 8 Bit'],
    ['int8extended', 'Sign-extended 8 Bit, Int16 read-back'],
  ]) {
    options.push([type + ':ABCD', label + ' (Big Endian)']);
    options.push([type + ':BADC', label + ' (Little Endian)']);
  }
  options.push(
    ['string:ABCD', 'String 8 Bit (Zero-end)'],
    ['string:BADC', 'String 8 Bit (Little Endian, Zero-end)'],
    ['string16:ABCD', 'String 16 Bit (Zero-end)'],
    ['string16:BADC', 'String 16 Bit (Little Endian, Zero-end)'],
    ['rawhex:ABCD', 'String / Hex-Darstellung'],
  );
  const keys = new Set(options.map((o) => o[0]));
  function key(type, order) {
    const exact = type + ':' + order;
    if (keys.has(exact)) return exact;
    if (type === 'bool') return 'bool:ABCD';
    if (type === 'uint16' || type === 'int16')
      return type + ':' + (['BADC', 'DCBA'].includes(order) ? 'BADC' : 'ABCD');
    return type + ':ABCD';
  }
  function parse(value) {
    if (!keys.has(value)) throw Error('Unbekanntes Modbus-Format');
    const [dataType, order] = value.split(':');
    return { dataType, order };
  }
  const isText = (type) =>
    ['uint64string', 'int64string', 'string', 'string16', 'rawhex'].includes(type);
  const needsLength = (type) => ['string', 'string16', 'rawhex'].includes(type);
  return { options, key, parse, isText, needsLength };
});

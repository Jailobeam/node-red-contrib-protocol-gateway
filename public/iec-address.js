(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GatewayIecAddress = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function integer(value, max, label) {
    if (
      value === '' ||
      value === null ||
      value === undefined ||
      !Number.isInteger(Number(value)) ||
      Number(value) < 0 ||
      Number(value) > max
    )
      throw Error(label + ': ganzzahlig von 0 bis ' + max);
    return Number(value);
  }
  function join(high, middle, low) {
    return (
      integer(high, 255, 'High') * 65536 +
      integer(middle, 255, 'Middle') * 256 +
      integer(low, 255, 'Low')
    );
  }
  function split(value) {
    const ioa = integer(value, 16777215, 'IOA');
    return { high: Math.floor(ioa / 65536), middle: Math.floor(ioa / 256) % 256, low: ioa % 256 };
  }
  function joinCa(region, station) {
    return integer(region, 255, 'Region') * 256 + integer(station, 255, 'Station');
  }
  function splitCa(value) {
    const ca = integer(value, 65535, 'ASDU');
    return { region: Math.floor(ca / 256), station: ca % 256 };
  }
  return { join, split, joinCa, splitCa };
});

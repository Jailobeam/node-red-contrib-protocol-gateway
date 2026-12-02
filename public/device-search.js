(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./topics'));
  else root.GatewayDeviceSearch = factory(root.GatewayTopics);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Topics) {
  const normalize = (value) =>
    String(value ?? '')
      .normalize('NFKC')
      .toLocaleLowerCase('de-DE');
  function filter(devices, query, pointsByDevice) {
    const terms = normalize(query)
      .trim()
      .split(/\s+/)
      .map((s) => s.replace(/\/+$/, ''))
      .filter(Boolean);
    if (!terms.length) return devices;
    return devices.filter((d) => {
      let text = normalize([d.name, d.host, d.port, d.unitId, d.mqttPrefix].join(' '));
      if (terms.every((term) => text.includes(term))) return true;
      const points = pointsByDevice?.get(d.id) || [];
      text += ' ' + normalize(points.map((p) => Topics.topic(d, p)).join(' '));
      return terms.every((term) => text.includes(term));
    });
  }
  return { filter };
});

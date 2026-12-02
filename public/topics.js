(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GatewayTopics = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const normalize = (value) =>
    String(value || '')
      .trim()
      .replace(/^\/+|\/+$/g, '');
  function topic(device, point) {
    const prefix = normalize(device?.mqttPrefix),
      suffix = point.mqtt?.topic ? String(point.mqtt.topic) : String(point.name || '').trim();
    return prefix ? prefix + '/' + normalize(suffix) : suffix;
  }
  return { normalize, topic };
});

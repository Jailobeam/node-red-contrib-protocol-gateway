(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./topics'));
  else root.GatewayPointCopy = factory(root.GatewayTopics);
})(typeof globalThis !== 'undefined' ? globalThis : this, function (Topics) {
  function create(config, original, deviceId, newId) {
    if (config.points.length >= 50000) throw Error('Maximal 50.000 Datenpunkte erreicht');
    const device = config.devices.find((d) => d.id === deviceId);
    if (!device) throw Error('Zielgerät fehlt');
    const p = JSON.parse(JSON.stringify(original));
    p.id = newId();
    p.device = deviceId;
    // A copy must not create another active destination for the same command.
    if (p.write) p.write.enabled = false;
    const base = String(original.name || 'Datenpunkt').slice(0, 470),
      names = new Set(config.points.filter((p) => p.device === deviceId).map((p) => p.name));
    let n = 1;
    do {
      p.name = base + ' (Kopie' + (n > 1 ? ' ' + n : '') + ')';
      n++;
    } while (names.has(p.name));
    if (p.output) {
      const used = new Set(
        config.points
          .filter(
            (q) =>
              q.output?.enabled &&
              q.output.connection === p.output.connection &&
              q.output.ca === p.output.ca,
          )
          .map((q) => q.output.ioa),
      );
      let candidate = ((Number(p.output.ioa) || 0) + 1) % 16777216;
      while (used.has(candidate)) candidate = (candidate + 1) % 16777216;
      p.output.ioa = candidate;
    }
    if (p.mqtt?.enabled) {
      const byDevice = new Map(config.devices.map((d) => [d.id, d]));
      const used = new Set(
        config.points
          .filter((q) => q.mqtt?.enabled && q.mqtt.broker === p.mqtt.broker)
          .map((q) => Topics.topic(byDevice.get(q.device), q)),
      );
      const raw = p.mqtt.topic || original.name;
      let i = 1;
      while (used.has(Topics.topic(device, p))) {
        const tag = '-kopie' + (i > 1 ? '-' + i : '');
        const room =
          500 -
          (Topics.normalize(device.mqttPrefix).length
            ? Topics.normalize(device.mqttPrefix).length + 1
            : 0) -
          tag.length;
        if (room < 1) throw Error('MQTT-Präfix ist zu lang für einen freien Kopie-Topic');
        p.mqtt.topic = String(raw).slice(0, room) + tag;
        i++;
      }
    }
    return p;
  }
  return { create };
});

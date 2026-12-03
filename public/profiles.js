(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GatewayProfiles = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const copy = (x) => JSON.parse(JSON.stringify(x));
  const joinTopic = (prefix, topic) =>
    [String(prefix || '').replace(/^\/+|\/+$/g, ''), String(topic || '').replace(/^\/+|\/+$/g, '')]
      .filter(Boolean)
      .join('/');
  function commonPrefix(points) {
    const topics = points
      .filter((p) => p.mqtt?.enabled && p.mqtt.topic)
      .map((p) => p.mqtt.topic.split('/').slice(0, -1));
    if (!topics.length) return '';
    let prefix = topics[0];
    for (const parts of topics.slice(1)) {
      let n = 0;
      while (n < prefix.length && prefix[n] === parts[n]) n++;
      prefix = prefix.slice(0, n);
    }
    return prefix.join('/');
  }
  function fromDevice(config, deviceId, options, newId) {
    const d = config.devices.find((d) => d.id === deviceId);
    if (!d) throw Error('Quellgerät fehlt');
    const devicePrefix = d.mqttPrefix !== undefined,
      prefix = String(
        devicePrefix ? (options.stripPrefix ?? d.mqttPrefix) : options.stripPrefix || '',
      ).replace(/^\/+|\/+$/g, '');
    return {
      id: newId(),
      name: options.name,
      description: options.description || '',
      topicPrefix: prefix,
      ...(devicePrefix ? { topicMode: 'device-prefix' } : {}),
      device: {
        port: d.port,
        unitId: d.unitId,
        interval: d.interval,
        timeout: d.timeout,
        batchReads: d.batchReads !== false,
      },
      points: config.points
        .filter((p) => p.device === d.id)
        .map((p) => {
          const topic = p.mqtt?.topic || p.name;
          const relative =
            !devicePrefix && prefix && topic.startsWith(prefix + '/')
              ? topic.slice(prefix.length + 1)
              : topic;
          return {
            id: newId(),
            name: p.name,
            enabled: !!p.enabled,
            source: p.source || 'modbus',
            address: p.address,
            fc: p.fc,
            dataType: p.dataType,
            order: p.order,
            scale: p.scale,
            offset: p.offset,
            unit: p.unit || '',
            ...(p.registerCount !== undefined ? { registerCount: p.registerCount } : {}),
            ...(p.formula !== undefined ? { formula: p.formula } : {}),
            ...(p.decimals !== undefined ? { decimals: p.decimals } : {}),
            mqtt: {
              enabled: !!p.mqtt?.enabled,
              topic: relative,
              qos: p.mqtt?.qos || 0,
              retain: !!p.mqtt?.retain,
              format: p.mqtt?.format || 'json',
            },
            output: {
              enabled: !!p.output?.enabled,
              ca: p.output?.ca || 1,
              ioa: p.output?.ioa ?? 1,
              type: p.output?.type || 'M_ME_NC_1',
              doubleMode: p.output?.doubleMode || 'direct',
            },
          };
        }),
    };
  }
  function suggestOffset(config, profile, connection, ca) {
    const source = profile.points.filter((p) => p.output?.enabled);
    if (!source.length) return 0;
    const used = config.points
      .filter((p) => p.output?.enabled && p.output.connection === connection && p.output.ca === ca)
      .map((p) => p.output.ioa);
    return Math.max(
      0,
      (used.length ? Math.max(...used) + 1 : 0) - Math.min(...source.map((p) => p.output.ioa)),
    );
  }
  function instantiate(config, profile, options, newId) {
    if (!String(options.name || '').trim() || !String(options.host || '').trim())
      throw Error('Gerätename und IP-Adresse fehlen');
    const device = {
      id: newId(),
      name: options.name.trim(),
      host: options.host.trim(),
      port: options.port,
      unitId: options.unitId,
      interval: options.interval,
      timeout: options.timeout,
      batchReads: profile.device.batchReads !== false,
      enabled: !!options.enabled,
      profileId: profile.id,
    };
    if (profile.topicMode === 'device-prefix')
      device.mqttPrefix = String(options.topicPrefix || '').replace(/^\/+|\/+$/g, '');
    if (!Number.isInteger(options.ioaOffset)) throw Error('IOA-Verschiebung muss ganzzahlig sein');
    if (options.broker && !config.brokers.some((b) => b.id === options.broker))
      throw Error('MQTT-Broker fehlt');
    if (options.connection && !config.iec.some((c) => c.id === options.connection))
      throw Error('IEC-104-Server fehlt');
    const used = new Set(
      config.points
        .filter((p) => p.output?.enabled)
        .map((p) => [p.output.connection, p.output.ca, p.output.ioa].join(':')),
    );
    const points = profile.points.map((template, index) => {
      const p = copy(template);
      p.id = newId();
      p.device = device.id;
      p.mqtt.topic =
        profile.topicMode === 'device-prefix'
          ? (options.topics?.[index] ?? p.mqtt.topic)
          : joinTopic(options.topicPrefix, options.topics?.[index] ?? p.mqtt.topic);
      p.mqtt.broker = options.broker || '';
      p.mqtt.enabled = !!p.mqtt.enabled && !!options.broker;
      p.output.connection = options.connection || '';
      p.output.enabled = !!p.output.enabled && !!options.connection;
      p.output.ca = options.cas?.[index] ?? options.ca ?? p.output.ca;
      p.output.ioa = (options.ioas?.[index] ?? p.output.ioa) + options.ioaOffset;
      if (
        p.mqtt.enabled &&
        (!p.mqtt.topic || /[+#\u0000]/.test(p.mqtt.topic) || p.mqtt.topic.length > 500)
      )
        throw Error(`${p.name}: ungültiges MQTT-Topic`);
      if (p.output.enabled) {
        if (
          !Number.isInteger(p.output.ca) ||
          p.output.ca < 1 ||
          p.output.ca > 65534 ||
          !Number.isInteger(p.output.ioa) ||
          p.output.ioa < 0 ||
          p.output.ioa > 16777215
        )
          throw Error(`${p.name}: ungültige IEC-Adresse`);
        const key = [p.output.connection, p.output.ca, p.output.ioa].join(':');
        if (used.has(key))
          throw Error(
            `${p.name}: CA ${p.output.ca} / IOA ${p.output.ioa} ist bereits belegt. ASDU oder IOA ändern.`,
          );
        used.add(key);
      }
      return p;
    });
    return { device, points };
  }
  return { joinTopic, commonPrefix, fromDevice, suggestOffset, instantiate };
});

'use strict';
const mqtt = require('mqtt'),
  net = require('node:net'),
  tls = require('node:tls');
module.exports = function connectBroker(broker, localAddress) {
  const options = {
    username: broker.username || undefined,
    password: broker.password || undefined,
    clientId: broker.clientId || `gateway-${broker.id}`,
    reconnectPeriod: 5000,
    connectTimeout: 10000,
    queueQoSZero: false,
  };
  if (!localAddress) return mqtt.connect(broker.url, options);
  const url = new URL(broker.url),
    secure = url.protocol === 'mqtts:',
    host = url.hostname.replace(/^\[|\]$/g, ''),
    port = Number(url.port) || (secure ? 8883 : 1883);
  // MQTT.js does not forward localAddress in its built-in TCP builder. Supply
  // the stream explicitly so source-interface selection also survives reconnect.
  return new mqtt.MqttClient(
    () => {
      const socketOptions = { host, port, localAddress };
      if (secure)
        return tls.connect({
          ...socketOptions,
          servername: net.isIP(host) ? undefined : host,
          rejectUnauthorized: true,
        });
      return net.createConnection(socketOptions);
    },
    { ...options, protocol: secure ? 'mqtts' : 'mqtt' },
  );
};

'use strict';
const connectBroker = require('../../mqtt-client');
const Topics = require('../../public/topics');
const MqttFormats = require('../../public/mqtt-formats');
function start(engine) {
  const gen = engine.generation;
  for (const b of engine.config.brokers) {
    engine.state.brokers[b.id] = { status: b.enabled ? 'verbinde' : 'deaktiviert' };
    if (!b.enabled) continue;
    const client = connectBroker(b, engine.config.network?.clientAddress || '');
    engine.clients.set(b.id, client);
    const brokerContext = { brokerId: b.id, broker: b.name, address: b.url };
    client.on('connect', () => {
      if (gen === engine.generation) {
        engine.traffic?.add('connections');
        const wasFault = engine.journal.active.has('broker:' + b.id);
        engine.state.brokers[b.id] = { status: 'verbunden' };
        engine.resolved('broker:' + b.id, 'MQTT-Verbindung wiederhergestellt');
        if (!wasFault) engine.log('MQTT-Broker verbunden', 'info', 'MQTT', brokerContext);
        for (const p of engine.config.points) {
          const s = engine.state.points[p.id];
          if (
            p.enabled &&
            p.source === 'connection' &&
            p.mqtt?.broker === b.id &&
            s?.quality === 'good'
          )
            engine.publishMqtt(p, s);
        }
      }
    });
    client.on('offline', () => {
      if (gen === engine.generation) {
        if (engine.state.brokers[b.id]?.status !== 'Fehler')
          engine.state.brokers[b.id] = { status: 'offline' };
        if (!engine.journal.active.has('broker:' + b.id))
          engine.issue(
            'broker:' + b.id,
            'warn',
            'MQTT',
            'MQTT-Verbindung unterbrochen',
            brokerContext,
          );
      }
    });
    client.on('error', (e) => {
      if (gen === engine.generation) {
        engine.state.brokers[b.id] = { status: 'Fehler', detail: e.message };
        engine.issue('broker:' + b.id, 'error', 'MQTT', e.message, brokerContext);
      }
    });
  }
}
function publish(engine, p, s) {
  if (!p.mqtt?.enabled) return;
  const client = engine.clients.get(p.mqtt.broker);
  s.mqtt = client?.connected ? 'sendet' : 'offline';
  if (!client?.connected) return;
  const topic =
    engine.pointRuntime?.get(p.id)?.topic ||
    Topics.topic(
      engine.config.devices.find((d) => d.id === p.device),
      p,
    );
  let payload;
  try {
    const render =
      engine.pointRuntime?.get(p.id)?.mqttRender ||
      MqttFormats.renderer(engine.config, p.mqtt.format);
    payload = render(p, s, {
      device:
        engine.deviceIndex?.get(p.device) || engine.config.devices.find((d) => d.id === p.device),
      topic,
    });
    engine.resolved('mqtt-format:' + p.id, 'MQTT-Nachrichtenformat wieder gültig');
  } catch (e) {
    s.mqtt = 'Formatfehler';
    engine.issue('mqtt-format:' + p.id, 'error', 'MQTT', e.message, {
      ...engine.pointContext(p),
      topic,
    });
    return;
  }
  const gen = engine.generation;
  if (payload === null) {
    s.mqtt = 'nicht gesendet (Qualität)';
    return;
  }
  if (payload !== null)
    client.publish(topic, payload, { qos: p.mqtt.qos, retain: !!p.mqtt.retain }, (err) => {
      if (gen !== engine.generation) return;
      if (engine.state.points[p.id] === s) s.mqtt = err ? err.message : 'gesendet';
      if (err)
        engine.issue('mqtt-point:' + p.id, 'error', 'MQTT', err.message, {
          ...engine.pointContext(p),
          topic,
        });
      else {
        engine.traffic?.add('mqttMessages');
        engine.resolved('mqtt-point:' + p.id, 'MQTT-Datenpunkt wird wieder gesendet');
      }
    });
}
module.exports = { start, publish };

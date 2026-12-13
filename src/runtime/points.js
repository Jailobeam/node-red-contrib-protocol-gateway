'use strict';
const Formula = require('../../public/formula');
function publishConnection(engine, device, connected, detail = '') {
  for (const p of engine.statusPoints?.get(device.id) || [])
    engine.publish(p, Number(connected) * p.scale + p.offset, 'good', detail);
}
function publish(engine, p, value, quality = 'good', detail = '', options = {}) {
  if (quality === 'good') engine.traffic?.add('values');
  const rawValue = value;
  let conversionError = false;
  if (quality === 'good') {
    try {
      value = (engine.pointRuntime?.get(p.id)?.transform || Formula.transform(p))(value);
    } catch (e) {
      quality = 'invalid';
      value = null;
      detail = e.message;
      conversionError = true;
    }
  }
  if (quality === 'invalid' && !options.suppressLog)
    engine.issue(
      'point:' + p.id,
      'error',
      conversionError ? 'Umrechnung' : 'Modbus',
      detail || 'Ungültiger Datenpunkt',
      engine.pointContext(p),
    );
  else if (quality === 'good')
    engine.resolved('point:' + p.id, 'Datenpunkt liefert wieder gültige Werte');
  const time = new Date().toISOString();
  const prev = engine.state.points[p.id];
  engine.state.points[p.id] = {
    value,
    rawValue,
    quality,
    time,
    detail,
    lastGood: quality === 'good' ? time : prev?.lastGood,
    mqtt: 'aus',
    iec: 'aus',
    write: prev?.write,
  };
  const s = engine.state.points[p.id];
  engine.publishMqtt(p, s);
  if (p.output?.enabled) {
    s.iec = engine.bridgeReady ? 'bereit' : 'Bridge offline';
    // Cache values during listener startup so the first interrogation is current.
    engine.sendIEC({ action: 'value', id: p.id, value, quality });
  }
  engine.emit('value', { topic: p.name, payload: value, gateway: { id: p.id, quality, time } });
}
module.exports = { publishConnection, publish };

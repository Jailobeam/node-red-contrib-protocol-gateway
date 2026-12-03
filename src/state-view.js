'use strict';
module.exports = function stateView(engine, query = {}) {
  if (query.view !== 'summary') return engine.state;
  function selection(value) {
    if (typeof value !== 'string') return new Set();
    if (!value.startsWith('[')) return new Set(value.split(','));
    try {
      const list = JSON.parse(value);
      return new Set(Array.isArray(list) ? list.filter((v) => typeof v === 'string') : []);
    } catch {
      return new Set();
    }
  }
  const devices = selection(query.devices);
  const ids = selection(query.points);
  const points = {},
    pointSummary = { good: 0, invalid: 0, waiting: 0, total: 0 };
  for (const point of engine.config.points) {
    const value = engine.state.points[point.id];
    if (!value) continue;
    pointSummary.total++;
    if (Object.hasOwn(pointSummary, value.quality)) pointSummary[value.quality]++;
    if (devices.has(point.device) || ids.has(point.id)) points[point.id] = value;
  }
  return { ...engine.state, points, pointSummary };
};

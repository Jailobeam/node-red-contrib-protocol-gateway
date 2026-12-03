(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.GatewayOrdering = factory();
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';
  function move(items, id, position, device) {
    const selected = items.filter((item) => device === undefined || item.device === device);
    const from = selected.findIndex((item) => item.id === id);
    if (from < 0 || !Number.isInteger(position) || position < 1 || position > selected.length)
      throw Error('Ungültige Zielposition');
    if (from === position - 1) return items;
    selected.splice(position - 1, 0, selected.splice(from, 1)[0]);
    let index = 0;
    return items.map((item) =>
      device === undefined || item.device === device ? selected[index++] : item,
    );
  }
  return { move };
});

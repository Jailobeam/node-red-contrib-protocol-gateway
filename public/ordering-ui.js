'use strict';
const GatewayOrderingUI = (() => {
  let active = false,
    dragging = null,
    marker = null;
  const enabled = () => active;
  function controls(list, item) {
    if (!active) return '';
    const label = list === 'devices' ? 'Gerät' : 'Datenpunkt';
    return `<button class="order-handle" draggable="true" data-order-list="${list}" data-order-id="${esc(item.id)}" title="${label} ziehen und ablegen · Tastatur: ↑/↓, Pos1/Ende" aria-label="${label} ${esc(item.name)} verschieben: ziehen oder Pfeiltasten verwenden"><span class="order-grip" aria-hidden="true"></span></button>`;
  }
  function scope(list, id) {
    if (!['devices', 'points'].includes(list)) throw Error('Ungültige Liste');
    const item = config[list].find((item) => item.id === id);
    if (!item) throw Error('Eintrag nicht mehr vorhanden');
    const device = list === 'points' ? item.device : undefined;
    const items = config[list].filter((item) => device === undefined || item.device === device);
    return { device, items, index: items.findIndex((item) => item.id === id) };
  }
  function move(list, id, position) {
    const { device } = scope(list, id);
    const next = GatewayOrdering.move(config[list], id, position, device);
    if (next === config[list]) return;
    config[list] = next;
    setDirty();
    window.gatewayRender();
  }
  function clearMarker() {
    marker?.classList.remove('order-drop-before', 'order-drop-after');
    marker = null;
  }
  function cleanup() {
    clearMarker();
    document
      .querySelectorAll('.order-dragging')
      .forEach((el) => el.classList.remove('order-dragging'));
    dragging = null;
  }
  function rowFor(target, list) {
    return target?.closest?.(list === 'devices' ? '[data-order-device]' : '[data-order-point]');
  }
  function targetFor(event) {
    if (!active || !dragging) return null;
    const row = rowFor(event.target, dragging.list);
    const id = row?.getAttribute(
      dragging.list === 'devices' ? 'data-order-device' : 'data-order-point',
    );
    if (!id || id === dragging.id) return null;
    const target = scope(dragging.list, id);
    if (target.device !== dragging.device) return null;
    const box = (
      dragging.list === 'devices' ? row.querySelector('summary') : row
    ).getBoundingClientRect();
    return { row, id, after: event.clientY >= box.top + box.height / 2 };
  }
  document.addEventListener('dragstart', (event) => {
    const handle = event.target.closest?.('.order-handle');
    if (!active || !handle) return;
    cleanup();
    try {
      const { orderList: list, orderId: id } = handle.dataset;
      const { device } = scope(list, id);
      if (!event.dataTransfer) return;
      event.dataTransfer.effectAllowed = 'move';
      event.dataTransfer.setData('text/plain', id);
      dragging = { list, id, device };
      rowFor(handle, list)?.classList.add('order-dragging');
    } catch (e) {
      event.preventDefault();
      cleanup();
      message(e.message, true);
    }
  });
  document.addEventListener('dragover', (event) => {
    clearMarker();
    try {
      const target = targetFor(event);
      if (!target) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'move';
      marker = target.row;
      marker.classList.add(target.after ? 'order-drop-after' : 'order-drop-before');
    } catch {
      cleanup();
    }
  });
  document.addEventListener('dragleave', (event) => {
    if (marker && !marker.contains(event.relatedTarget)) clearMarker();
  });
  document.addEventListener('drop', (event) => {
    try {
      const target = targetFor(event);
      if (!target) return;
      event.preventDefault();
      const { list, id } = dragging;
      const from = scope(list, id),
        to = scope(list, target.id);
      let insertion = to.index + (target.after ? 1 : 0);
      if (from.index < insertion) insertion--;
      cleanup();
      move(list, id, insertion + 1);
    } catch (e) {
      message(e.message, true);
    } finally {
      cleanup();
    }
  });
  document.addEventListener('dragend', cleanup);
  document.addEventListener('keydown', (event) => {
    const handle = event.target.closest?.('.order-handle');
    if (!active || !handle || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    try {
      const { orderList: list, orderId: id } = handle.dataset;
      const { items, index } = scope(list, id);
      const position =
        event.key === 'Home'
          ? 1
          : event.key === 'End'
            ? items.length
            : index + 1 + (event.key === 'ArrowUp' ? -1 : 1);
      if (position < 1 || position > items.length) return;
      move(list, id, position);
      [...document.querySelectorAll('.order-handle')]
        .find((el) => el.dataset.orderList === list && el.dataset.orderId === id)
        ?.focus();
    } catch (e) {
      message(e.message, true);
    }
  });
  function click(button) {
    if (button.hasAttribute('data-order-toggle')) {
      cleanup();
      active = !active;
      window.gatewayRender();
      return true;
    }
    return button.classList.contains('order-handle');
  }
  return { enabled, controls, click };
})();

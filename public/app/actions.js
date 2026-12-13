document.addEventListener('click', (event) => {
  const b = event.target.closest('button');
  if (!b) return;
  if (GatewayNavigation.click(b)) return;
  if (b.dataset.copyPoint) {
    const p = config.points.find((p) => p.id === b.dataset.copyPoint);
    if (p) {
      pointClipboard = structuredClone(p);
      document
        .querySelectorAll('[data-paste-point]')
        .forEach((button) => (button.disabled = false));
      message('„' + p.name + '“ kopiert. Am Zielgerät „Einfügen“ wählen.');
    }
    return;
  }
  if (b.dataset.pastePoint) {
    pastePoint(b.dataset.pastePoint);
    return;
  }
  if (b.hasAttribute('data-clear-device-search')) {
    deviceQuery = '';
    render();
    $('#device-search')?.focus();
    return;
  }
  if (b.closest('.device-details>summary,.profile-details>summary')) event.preventDefault();
  if (GatewayOrderingUI.click(b)) return;
  if (b.dataset.status) {
    const p = config.points.find((p) => p.device === b.dataset.status && p.source === 'connection');
    openForm('points', p?.id, b.dataset.status, 'connection');
    return;
  }
  if (b.hasAttribute('data-network-edit')) {
    openNetworkForm();
    return;
  }
  if (ProfileUI.click(b)) return;
  if (b.dataset.nav) {
    page = b.dataset.nav === 'points' ? 'devices' : b.dataset.nav;
    render();
    if (page === 'logs') GatewayLogUI.refresh();
  }
  if (b.dataset.add) openForm(b.dataset.add, undefined, b.dataset.device);
  if (b.dataset.edit) openForm(b.dataset.edit, b.dataset.id);
  if (b.dataset.delete) {
    const list = b.dataset.delete,
      id = b.dataset.id;
    const used = config.points.some(
      (p) =>
        (list === 'brokers' && p.mqtt?.enabled && p.mqtt.broker === id) ||
        (list === 'iec' &&
          ((p.output?.enabled && p.output.connection === id) ||
            (p.write?.enabled && p.write.connection === id))),
    );
    if (used) {
      message(
        'Diese Verbindung wird noch von Datenpunkten verwendet. Zuerst die Zuordnungen entfernen.',
        true,
      );
      return;
    }
    if (list === 'points' || list === 'devices') {
      const item = config[list].find((x) => x.id === id);
      if (!item) return;
      const count = list === 'devices' ? config.points.filter((p) => p.device === id).length : 0;
      const question =
        list === 'devices'
          ? 'Gerät „' +
            item.name +
            '“' +
            (count ? ' einschließlich ' + count + ' zugehöriger Datenpunkte' : '') +
            ' wirklich entfernen?'
          : 'Datenpunkt „' + item.name + '“ wirklich entfernen?';
      if (
        !confirm(question + '\nDie Entfernung wird erst mit „Änderungen aktivieren“ gespeichert.')
      )
        return;
      if (list === 'devices') {
        config.points = config.points.filter((p) => p.device !== id);
        expandedDevices.delete(id);
        if (pointClipboard?.device === id) pointClipboard = null;
      }
    }
    config[list] = config[list].filter((x) => x.id !== id);
    setDirty();
    render();
  }
  if (b.id === 'import') $('#import-file').click();
});
document.addEventListener(
  'toggle',
  (event) => {
    const el = event.target;
    if (!el.matches?.('.device-details')) return;
    if (el.open) {
      const alreadyExpanded = expandedDevices.has(el.dataset.device);
      expandedDevices.add(el.dataset.device);
      const d = config.devices.find((d) => d.id === el.dataset.device);
      if (d) el.querySelector('.device-points').innerHTML = devicePoints(d);
      if (!alreadyExpanded) refresh();
    } else {
      expandedDevices.delete(el.dataset.device);
      el.querySelector('.device-points').innerHTML = '';
    }
  },
  true,
);
$('#apply').onclick = async () => {
  const b = $('#apply');
  b.disabled = true;
  try {
    config = await api('config', { method: 'PUT', body: JSON.stringify(config) });
    dirty = false;
    $('#dirty').textContent = 'Alle Änderungen aktiviert';
    $('#dirty').className = '';
    message('Konfiguration gespeichert und in Node-RED aktiviert.');
    await refresh();
    render();
  } catch (e) {
    message(e.message, true);
    b.disabled = false;
  }
};
$('#import-file').onchange = async (event) => {
  const file = event.target.files[0];
  if (!file) return;
  try {
    const incoming = JSON.parse(await file.text());
    if (!['devices', 'brokers', 'iec', 'points'].every((k) => Array.isArray(incoming[k])))
      throw Error('Keine gültige Gateway-Konfiguration');
    config = incoming;
    setDirty();
    render();
    message(
      'Konfiguration importiert. Vor dem Aktivieren prüfen und MQTT-Passwörter bei Bedarf ergänzen.',
    );
  } catch (e) {
    message(e.message, true);
  }
  event.target.value = '';
};
window.addEventListener('beforeunload', (e) => {
  if (dirty) {
    e.preventDefault();
    e.returnValue = '';
  }
});
async function refresh() {
  try {
    const query = new URLSearchParams({ view: 'summary' });
    if (page === 'devices' && expandedDevices.size)
      query.set('devices', JSON.stringify([...expandedDevices]));
    if ($('#dialog').open && editing?.obj?.id)
      query.set('points', JSON.stringify([editing.obj.id]));
    const next = await api('state?' + query);
    state = { ...next, points: { ...state.points, ...next.points } };
    const ids = new Set(config.points.map((p) => p.id));
    for (const id of Object.keys(state.points)) if (!ids.has(id)) delete state.points[id];
    if (page === 'logs') await GatewayLogUI.refresh(false);
    if (page === 'settings') await GatewayUpdates.refresh();
    $('#connection').textContent =
      (state.active ? '● Node-RED aktiv' : '○ Gateway-Node inaktiv') +
      ' · ' +
      new Date().toLocaleTimeString('de-DE');
    if (!$('#dialog').open && !(page === 'devices' && GatewayOrderingUI.enabled()))
      render({ preserveSelection: true });
  } catch (e) {
    $('#connection').textContent = 'Verbindung unterbrochen · ' + e.message;
  }
}
window.gatewayRender = render;
document.addEventListener('input', (event) => {
  if (event.target.id === 'device-search') {
    deviceQuery = event.target.value;
    updateDeviceSearch();
  }
});

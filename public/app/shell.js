'use strict';
function openForm(...args) {
  return GatewayForms.open(...args);
}
function pastePoint(...args) {
  return GatewayForms.pastePoint(...args);
}
function openNetworkForm() {
  return GatewayForms.openNetwork();
}
function devicePoints(...args) {
  return GatewayDevices.points(...args);
}
function updateDeviceSearch() {
  return GatewayDevices.updateSearch();
}
function render({ preserveSelection = false } = {}) {
  const selection = window.getSelection?.();
  // Poll runtime state without replacing text that is being selected or copied.
  if (preserveSelection && selection && !selection.isCollapsed && selection.toString()) return;
  // Keep the file input attached until the native file chooser has finished.
  if (page === 'settings' && GatewayUpdates.hasFilePicker()) return;
  pointsByDevice = new Map();
  for (const p of config.points) {
    if (!pointsByDevice.has(p.device)) pointsByDevice.set(p.device, []);
    pointsByDevice.get(p.device).push(p);
  }
  if (page === 'devices' && $('#device-search') && document.activeElement?.id === 'device-search') {
    updateDeviceSearch();
    return;
  }
  if (page === 'logs' && GatewayLogUI.hasFocus()) {
    GatewayLogUI.renderRows();
    return;
  }
  $('#title').textContent = titles[page];
  $('#nav').innerHTML = GatewayNavigation.render();
  $('#view').innerHTML = {
    overview: GatewayOverview.render,
    changelog: GatewayChangelog.render,
    licenses: GatewayLicenses.render,
    devices: GatewayDevices.render,
    profiles: ProfileUI.render,
    brokers: GatewayConnections.brokers,
    iec: GatewayConnections.iec,
    mqttFormats: MqttFormatUI.render,
    logs: GatewayLogUI.render,
    network: GatewaySettings.network,
    settings: GatewaySettings.render,
  }[page]();
  document.querySelectorAll('[data-editor-link]').forEach((a) => {
    a.hidden = !gatewayMeta.editorPath;
    if (gatewayMeta.editorPath) a.href = gatewayMeta.editorPath;
  });
  document
    .querySelectorAll('[data-gateway-version]')
    .forEach(
      (el) =>
        (el.textContent =
          'VERSION ' +
          gatewayMeta.version +
          (gatewayMeta.unreleased ? ' · UNVERÖFFENTLICHT' : ' · NODE-RED')),
    );
}

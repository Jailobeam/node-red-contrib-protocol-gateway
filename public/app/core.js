'use strict';
let config = { devices: [], brokers: [], iec: [], points: [], profiles: [] },
  state = { points: {}, devices: {}, brokers: {}, iec: {}, logs: [] },
  page = 'overview',
  dirty = false,
  editing = null;
const expandedDevices = new Set();
let pointsByDevice = new Map(),
  deviceQuery = '',
  pointClipboard = null;
const pointsForDevice = (id) => pointsByDevice.get(id) || [];
let gatewayMeta = { version: 'unbekannt', editorPath: null };
const uid = () =>
  crypto.randomUUID
    ? crypto.randomUUID()
    : 'id-' + Date.now() + '-' + Math.random().toString(16).slice(2);
const $ = (s) => document.querySelector(s),
  esc = (v) =>
    String(v ?? '').replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    );
const titles = {
  overview: 'Übersicht',
  changelog: 'Changelog',
  licenses: 'Lizenzen',
  devices: 'Modbus-Geräte',
  profiles: 'Geräteprofile',
  brokers: 'MQTT-Server',
  mqttFormats: 'MQTT-Nachrichtenprofile',
  iec: 'IEC-104-Server',
  logs: 'Fehler & Ereignisse',
  network: 'Netzwerk',
  settings: 'Sicherung & Hilfe',
};
const symbols = {
  overview: '◫',
  changelog: '≡',
  licenses: '§',
  devices: '▤',
  profiles: '▧',
  points: '⌘',
  brokers: '◉',
  mqttFormats: '▦',
  iec: '⇄',
  logs: '≡',
  network: '⇆',
  settings: '⚙',
};
const typeInfo = GatewayIecTypes;
const typeLabel = (type) => (typeInfo[type] ? `${typeInfo[type].id} – ${type}` : type);
const types = Object.keys(typeInfo).map((type) => [
  type,
  `${typeLabel(type)} · ${typeInfo[type].label}`,
]);
function message(text, error = false) {
  $('#notice').hidden = false;
  $('#notice').className = error ? 'error' : '';
  $('#notice').textContent = text;
}
async function api(url, options = {}) {
  const res = await fetch('api/' + url, {
    ...options,
    headers: { 'Content-Type': 'application/json', 'X-Gateway-Request': '1', ...options.headers },
  });
  if (!res.ok) {
    let text;
    try {
      text = (await res.json()).error;
    } catch {
      text = `HTTP ${res.status}`;
    }
    throw Error(text);
  }
  return res.json();
}
function setDirty() {
  dirty = true;
  $('#dirty').textContent = 'Nicht aktivierte Änderungen';
  $('#dirty').className = 'changed';
  $('#apply').disabled = false;
}
function badge(s) {
  const status = String(s || '')
    .trim()
    .toLowerCase();
  const good = ['verbunden', 'lauscht', 'good', 'gesendet', 'bereit'].includes(status),
    bad = ['fehler', 'invalid', 'registerfehler', 'offline', 'error'].includes(status),
    inactive = ['deaktiviert', 'disabled'].includes(status);
  return `<span class="pill ${inactive ? 'inactive' : good ? 'good' : bad ? 'bad' : 'warn'}">${esc({ good: 'Gültig', invalid: 'Ungültig', waiting: 'Wartet', warte: 'Wartet', disabled: 'Deaktiviert' }[status] || s || 'Wartet')}</span>`;
}
const name = (list, id) => config[list].find((x) => x.id === id)?.name || '—';
const time = (t) => (t ? new Date(t).toLocaleTimeString('de-DE') : '—');
function actions(list, id) {
  return `<div class="actions"><button data-edit="${list}" data-id="${esc(id)}">Bearbeiten</button><button class="danger" data-delete="${list}" data-id="${esc(id)}">Entfernen</button></div>`;
}
function empty(list, title, text) {
  return `<div class="empty"><div class="empty-mark">${symbols[list] || '⌘'}</div><h3>${title}</h3><p>${text}</p>${list ? `<button class="primary" data-add="${list}">+ ${list === 'devices' ? 'Gerät' : list === 'points' ? 'Datenpunkt' : list === 'brokers' ? 'Broker' : 'Verbindung'} anlegen</button>` : ''}</div>`;
}
function table(headers, rows) {
  return `<div class="table-wrap"><table><thead><tr>${headers.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
}
function toolbar(list, desc, extra = '') {
  return `<div class="toolbar"><div><h2>${titles[list]}</h2><p>${desc}</p></div><div class="toolbar-actions">${extra}<button class="primary" data-add="${list}">+ ${list === 'devices' ? 'Gerät' : list === 'points' ? 'Datenpunkt' : list === 'brokers' ? 'Broker' : 'Verbindung'} anlegen</button></div></div>`;
}

const field = (key, label, value = '', type = 'text', hint = '') =>
  `<label class="field">${label}<input name="${key}" type="${type}" value="${esc(value)}" ${type === 'number' ? 'step="any"' : ''}>${hint ? `<small>${hint}</small>` : ''}</label>`;
const select = (key, label, value, options) =>
  `<label class="field">${label}<select name="${key}">${options
    .map((o) => {
      const [v, l] = Array.isArray(o) ? o : [o, o];
      return `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(l)}</option>`;
    })
    .join('')}</select></label>`;
const check = (key, label, value) =>
  `<label class="check"><input name="${key}" type="checkbox" ${value ? 'checked' : ''}>${label}</label>`;
const choices = (list) => [['', 'Bitte auswählen'], ...list.map((x) => [x.id, x.name])];

function formatValue(v, p) {
  return v === null || v === undefined
    ? '—'
    : typeof v === 'number'
      ? esc(Number.isInteger(p?.decimals) ? v.toFixed(p.decimals) : Number(v.toPrecision(9)))
      : esc(String(v));
}

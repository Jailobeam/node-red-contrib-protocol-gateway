'use strict';
const fs = require('node:fs'),
  path = require('node:path'),
  vm = require('node:vm');
const { parseHTML } = require('linkedom');
async function browser(config) {
  const base = path.resolve(__dirname, '../../public');
  const { window } = parseHTML(fs.readFileSync(path.join(base, 'index.html'), 'utf8'));
  const fixture = structuredClone(config);
  const runtime = {
    devices: {},
    brokers: {},
    iec: {},
    logs: [],
    points: {
      p: { value: 21.268, rawValue: 21268, quality: 'good', time: '2026-12-02T11:52:00.618Z' },
    },
  };
  window.structuredClone = structuredClone;
  window.Intl = Intl;
  window.URLSearchParams = URLSearchParams;
  window.setInterval = () => 0;
  window.clearInterval = () => {};
  window.confirm = () => true;
  window.fetch = async (url) => ({
    ok: true,
    json: async () =>
      structuredClone(
        String(url).startsWith('api/config')
          ? fixture
          : url === 'api/meta'
            ? {
                version: require('../../package.json').version,
                editorPath: '/red/',
                changelog: require('../../src/changelog').releases,
              }
            : runtime,
      ),
  });
  window.HTMLElement.prototype.showModal = function () {
    this.open = true;
  };
  window.HTMLElement.prototype.close = function () {
    this.open = false;
  };
  window.HTMLElement.prototype.setCustomValidity = function (message) {
    this.validationMessage = message;
  };
  Object.defineProperty(window.HTMLElement.prototype, 'open', {
    get() {
      return this.hasAttribute('open');
    },
    set(value) {
      if (value) this.setAttribute('open', '');
      else this.removeAttribute('open');
    },
    configurable: true,
  });
  Object.defineProperty(window.HTMLInputElement.prototype, 'checked', {
    get() {
      return this.hasAttribute('checked');
    },
    set(value) {
      if (value) this.setAttribute('checked', '');
      else this.removeAttribute('checked');
    },
    configurable: true,
  });
  Object.defineProperty(window.HTMLSelectElement.prototype, 'value', {
    get() {
      return (
        Array.from(this.options).find((o) => o.hasAttribute('selected'))?.value ||
        this.options[0]?.value ||
        ''
      );
    },
    set(v) {
      for (const o of this.options) {
        if (o.value === v) o.setAttribute('selected', '');
        else o.removeAttribute('selected');
      }
    },
    configurable: true,
  });
  Object.defineProperty(window.HTMLElement.prototype, 'elements', {
    get() {
      if (this.tagName !== 'FORM') return undefined;
      const elements = { namedItem: (n) => this.querySelector('[name="' + n + '"]') };
      for (const e of this.querySelectorAll('[name]')) elements[e.name] = e;
      return elements;
    },
    configurable: true,
  });
  const context = vm.createContext(window);
  for (const name of Array.from(window.document.querySelectorAll('script[src]')).map((e) =>
    e.getAttribute('src'),
  ))
    vm.runInContext(fs.readFileSync(path.join(base, name), 'utf8'), context, { filename: name });
  await new Promise((resolve) => setTimeout(resolve, 10));
  const $ = (selector) => window.document.querySelector(selector);
  const event = (el, type) =>
    el.dispatchEvent(new window.Event(type, { bubbles: true, cancelable: true }));
  return {
    window,
    $,
    event,
    click: (selector) => event($(selector), 'click'),
    input: (selector, value) => {
      const el = $(selector);
      el.value = value;
      event(el, 'input');
    },
    evaluate: (source) => vm.runInContext(source, context),
  };
}
function fixture() {
  return {
    devices: [
      {
        id: 'd',
        name: 'Testgerät',
        host: '127.0.0.1',
        port: 502,
        unitId: 1,
        interval: 1000,
        timeout: 1000,
        mqttPrefix: 'Test/test/',
        enabled: false,
      },
    ],
    brokers: [{ id: 'b', name: 'Broker', enabled: false, url: 'mqtt://127.0.0.1' }],
    iec: [
      { id: 's', name: 'Server', host: '127.0.0.1', port: 2404, role: 'server', enabled: false },
    ],
    profiles: [],
    network: { clientAddress: '' },
    mqttFormats: [],
    points: [
      {
        id: 'p',
        name: 'Temperatur 1 Intern',
        device: 'd',
        enabled: true,
        source: 'modbus',
        address: 0,
        fc: 3,
        dataType: 'uint16',
        order: 'ABCD',
        scale: 1,
        offset: 0,
        unit: '°C',
        mqtt: { enabled: true, broker: 'b', topic: 'L1', format: 'json', qos: 0 },
        output: { enabled: true, connection: 's', ca: 1, ioa: 66051, type: 'M_ME_NC_1' },
      },
    ],
  };
}
module.exports = { browser, fixture };

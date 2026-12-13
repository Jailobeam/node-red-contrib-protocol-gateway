'use strict';
const GatewayCaFields = (() => {
  function render(name, value, hint = '', options = {}) {
    const partial = !!options.partial;
    let parts = { region: '', station: '' };
    try {
      parts = GatewayIecAddress.splitCa(value);
    } catch {}
    return `<div class="ca-fields span2" data-ca-group data-address-group data-address-kind="ca" ${partial ? 'data-ca-optional' : ''} data-ca-name="${esc(name)}">${GatewayAddressMode.choice('ca')}<label class="field" data-address-view="number">ASDU (1–65534)<input name="${esc(name)}" data-ca-value type="number" min="1" max="65534" step="1" ${partial ? 'placeholder="unverändert"' : 'required'} value="${esc(value)}"></label>${[
      ['region', 'Region (High-Byte)'],
      ['station', 'Station (Low-Byte)'],
    ]
      .map(
        ([key, label]) =>
          `<label class="field" data-address-view="structured">${label} · 0–255<input data-ca-part="${key}" type="number" min="0" max="255" step="1" ${partial ? 'placeholder="unverändert"' : 'required'} value="${parts[key]}"></label>`,
      )
      .join(
        '',
      )}<small class="ca-hint">Die Adresse bleibt beim Umschalten erhalten. ${esc(hint)}</small></div>`;
  }
  function valid(value) {
    GatewayIecAddress.splitCa(value);
    if (Number(value) < 1 || Number(value) > 65534)
      throw Error('ASDU: ganze Zahl von 1 bis 65534. Region und Station jeweils 0 bis 255.');
  }
  function sync(target) {
    const group = target?.closest?.('[data-ca-group]');
    if (!group) return;
    if (!target.matches?.('[data-ca-value], [data-ca-part]')) return;
    const numeric = group.querySelector('[data-ca-value]');
    const partial = group.hasAttribute('data-ca-optional');
    const inputs = ['region', 'station'].map((k) =>
      group.querySelector('[data-ca-part="' + k + '"]'),
    );
    try {
      if (partial && target === numeric && numeric.value === '') {
        inputs.forEach((input) => {
          input.value = '';
        });
        numeric.setCustomValidity('');
        return;
      }
      if (partial && target !== numeric && inputs.some((input) => input.value === '')) {
        numeric.value = '';
        GatewayIecAddress.joinCa(...inputs.map((input) => (input.value === '' ? 0 : input.value)));
        numeric.setCustomValidity('');
        return;
      }
      if (target === numeric) {
        const parts = GatewayIecAddress.splitCa(numeric.value);
        inputs.forEach((input, i) => {
          input.value = Object.values(parts)[i];
        });
      } else {
        numeric.value = GatewayIecAddress.joinCa(...inputs.map((input) => input.value));
      }
      valid(numeric.value);
      numeric.setCustomValidity('');
    } catch (e) {
      if (target === numeric && numeric.value === '')
        inputs.forEach((input) => {
          input.value = '';
        });
      numeric.setCustomValidity(e.message);
    }
  }
  function enabled(name, on) {
    document.querySelectorAll('[data-ca-group]').forEach((group) => {
      if (group.dataset.caName !== name) return;
      group.querySelectorAll('input').forEach((input) => {
        input.disabled = !on;
        input.required = !!on && !group.hasAttribute('data-ca-optional');
      });
    });
  }
  function validate(scope = $('#form')) {
    scope.querySelectorAll('[data-ca-group]').forEach((group) => {
      if (group.hasAttribute('data-ca-optional')) return;
      const numeric = group.querySelector('[data-ca-value]');
      if (numeric.disabled) return;
      valid(numeric.value);
      const joined = GatewayIecAddress.joinCa(
        ...['region', 'station'].map(
          (k) => group.querySelector('[data-ca-part="' + k + '"]').value,
        ),
      );
      if (joined !== Number(numeric.value))
        throw Error('ASDU und Region/Station passen nicht zusammen.');
    });
  }
  return { render, sync, enabled, validate };
})();

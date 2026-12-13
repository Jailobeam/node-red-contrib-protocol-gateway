'use strict';
const GatewayAddressMode = (() => {
  function choice(kind) {
    return `<label class="field address-mode-choice">${kind === 'ca' ? 'ASDU' : 'IOA'}-Eingabe<select data-address-mode aria-label="${kind === 'ca' ? 'ASDU' : 'IOA'}-Darstellung"><option value="structured">Strukturiert</option><option value="number">Unstrukturiert</option></select></label>`;
  }
  function refresh(scope = document) {
    scope.querySelectorAll('[data-address-group]').forEach((group) => {
      const mode = group.querySelector('[data-address-mode]')?.value || 'structured';
      const optional =
        group.hasAttribute('data-address-optional') || group.hasAttribute('data-ca-optional');
      group.querySelectorAll('[data-address-view]').forEach((view) => {
        if (view.closest('[data-address-group]') !== group) return;
        const visible = view.dataset.addressView === mode;
        view.hidden = !visible;
        view.querySelectorAll('input').forEach((input) => {
          if (view.dataset.addressView === 'number') input.type = visible ? 'number' : 'hidden';
          input.required = visible && !optional && !input.disabled;
          if (!visible) input.setCustomValidity('');
        });
      });
    });
  }
  function structured(group) {
    return group?.querySelector('[data-address-mode]')?.value !== 'number';
  }
  document.addEventListener('change', (event) => {
    if (event.target.matches?.('[data-address-mode]')) refresh();
  });
  return { choice, refresh, structured };
})();

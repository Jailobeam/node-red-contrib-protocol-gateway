'use strict';
const GatewayNavigation = (() => {
  const children = ['brokers', 'iec', 'mqttFormats', 'profiles'];
  let expanded = false,
    previousPage = null;
  function button(key) {
    return `<button class="${page === key ? 'active' : ''}" data-nav="${key}" ${page === key ? 'aria-current="page"' : ''}><span class="symbol" aria-hidden="true">${symbols[key]}</span>${titles[key]}</button>`;
  }
  function render() {
    if (page !== previousPage && children.includes(page)) expanded = true;
    previousPage = page;
    return (
      ['overview', 'devices', 'logs'].map(button).join('') +
      `<button class="nav-settings-toggle ${children.includes(page) ? 'active' : ''}" data-settings-toggle aria-expanded="${expanded}" aria-controls="settings-navigation"><span class="symbol" aria-hidden="true">⚙</span>Settings<span class="nav-chevron" aria-hidden="true">${expanded ? '▾' : '▸'}</span></button><div class="nav-submenu" id="settings-navigation" role="group" aria-label="Settings" ${expanded ? '' : 'hidden'}>${children.map(button).join('')}</div>` +
      ['network', 'settings'].map(button).join('') +
      '<button class="nav-mobile-changelog" data-nav="changelog">Changelog</button><button class="nav-mobile-changelog" data-nav="licenses">Lizenzen</button>'
    );
  }
  function click(target) {
    if (!target.hasAttribute('data-settings-toggle')) return false;
    expanded = !expanded;
    $('#nav').innerHTML = render();
    $('[data-settings-toggle]')?.focus();
    return true;
  }
  return { render, click };
})();

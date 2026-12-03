'use strict';
const GatewayChangelog = (() => {
  function render() {
    const inline = (text) => esc(text).replace(/`([^`]+)`/g, '<code>$1</code>');
    return `<section class="card changelog-card"><h2>Changelog</h2><p class="sub">Installierte Version: <strong>${esc(gatewayMeta.version)}</strong> · Alle Versionen vollständig aufgeklappt.</p><div class="changelog-history">${(gatewayMeta.changelog || []).map((release) => `<section class="changelog-release" data-release-version="${esc(release.version)}"><h3>${esc(release.version)} · ${esc(release.title)}${release.version === gatewayMeta.version ? ' <small>Installiert</small>' : ''}</h3><ul>${release.items.map((item) => `<li>${inline(item)}</li>`).join('')}</ul></section>`).join('') || '<p>Für diese Version liegt kein Änderungsverlauf vor.</p>'}</div><p class="sub">Ältere Einträge wurden aus erhaltenen Paketen rekonstruiert.</p></section>`;
  }
  return { render };
})();

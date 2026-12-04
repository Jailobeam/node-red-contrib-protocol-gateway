'use strict';
const GatewayUpdates = (() => {
  let status = null,
    latest = null,
    working = false,
    note = '',
    failed = false,
    waitingRestart = false,
    filePicker = null;
  function hasFilePicker() {
    return !!filePicker?.isConnected;
  }
  function render() {
    const locked = working || ['installing', 'restart-ready', 'restarting'].includes(status?.phase);
    const candidate = status?.candidate;
    const enabled = status?.enabled;
    return `<section class="card update-card"><h2>Gateway aktualisieren</h2><p>Installiert: <strong>${esc(gatewayMeta.version)}</strong> · System: Linux ${esc(status?.arch || '')}</p><p class="sub">Online aus GitHub Releases oder ohne Internet per TGZ-Datei aus der entpackten Release-ZIP.</p>${status && !enabled ? `<div class="hint">${esc(status.reason)}</div>` : ''}<div class="toolbar-actions"><button data-update-action="check" ${locked ? 'disabled' : ''}>Auf Updates prüfen</button>${latest?.available ? `<button data-update-action="online" ${!enabled || locked ? 'disabled' : ''}>Version ${esc(latest.version)} herunterladen</button>` : ''}<label class="field">Manuelles Update (.tgz)<input data-update-file type="file" accept=".tgz,application/gzip" ${!enabled || locked ? 'disabled' : ''}></label></div>${latest ? `<p>${latest.available ? 'Verfügbar: Version ' + esc(latest.version) : 'Die installierte Version ist aktuell.'}</p>` : ''}<p role="status" class="${failed || status?.phase === 'failed' ? 'error' : 'sub'}">${esc(note || status?.message || 'Update-Status wird geladen …')}</p>${candidate && status?.phase === 'prepared' ? `<dl><dt>Version / Plattform</dt><dd>${esc(candidate.version)} / Linux ${esc(candidate.arch)}</dd><dt>Quelle / Größe</dt><dd>${esc(candidate.source)} / ${(candidate.size / 1024 / 1024).toFixed(1)} MiB</dd><dt>SHA-256</dt><dd class="update-hash"><code>${esc(candidate.sha256)}</code></dd></dl><p>Nur Pakete aus einer vertrauenswürdigen Quelle installieren. Beim manuellen Upload die Prüfsumme mit der Release-Prüfsumme vergleichen.</p><button class="primary" data-update-action="install" ${working || dirty ? 'disabled' : ''}>Sichern und installieren</button>${dirty ? '<p>Bitte zuerst die geänderten Einstellungen aktivieren.</p>' : ''}` : ''}${status?.phase === 'restart-ready' ? `<button class="primary" data-update-action="restart" ${!status.canRestart || working ? 'disabled' : ''}>Node-RED jetzt neu starten</button>${!status.canRestart ? '<p>Den bestehenden Node-RED-Dienst auf dem Host neu starten.</p>' : ''}` : ''}${status?.backup ? `<p class="sub">Sicherung auf dem Host: <code>${esc(status.backup)}</code></p>` : ''}<p class="sub">Das Gateway sichert Konfiguration und bisherigen Modulstand. Während der Installation und des Neustarts wird die Geräteabfrage kurz unterbrochen.</p></section>`;
  }
  async function refresh() {
    try {
      status = await api('updates');
      if (waitingRestart && status.phase === 'complete') window.location.reload();
    } catch (e) {
      if (!waitingRestart) throw e;
    }
  }
  async function act(action, file) {
    if (working) return;
    if (
      action === 'install' &&
      (dirty ||
        !confirm(
          'Version ' +
            status.candidate.version +
            ' installieren? Der bisherige Modulstand und die Konfiguration werden gesichert. Die Geräteabfrage wird bis zum Neustart angehalten.',
        ))
    )
      return;
    if (
      action === 'restart' &&
      !confirm('Node-RED jetzt neu starten? Dabei werden alle Flows kurz unterbrochen.')
    )
      return;
    working = true;
    failed = false;
    note =
      action === 'upload'
        ? 'Datei wird übertragen und geprüft …'
        : action === 'online'
          ? 'Release wird geladen und geprüft …'
          : 'Bitte warten …';
    window.gatewayRender?.();
    try {
      if (action === 'check') {
        latest = await api('updates/check', { method: 'POST' });
        note = 'Prüfung abgeschlossen.';
      } else if (action === 'upload') {
        if (!file || file.size > 32 * 1024 * 1024 || !/\.tgz$/i.test(file.name))
          throw Error('Bitte eine TGZ-Datei bis 32 MiB auswählen.');
        status = await api('updates/upload', {
          method: 'PUT',
          headers: { 'Content-Type': 'application/octet-stream' },
          body: await file.arrayBuffer(),
        });
        note = '';
      } else {
        const token = status?.candidate?.token;
        status = await api('updates/' + action, {
          method: 'POST',
          ...(action === 'install' ? { body: JSON.stringify({ token }) } : {}),
        });
        note = '';
        if (action === 'restart') waitingRestart = true;
      }
    } catch (e) {
      failed = true;
      note = e.message;
    } finally {
      working = false;
      window.gatewayRender?.();
    }
  }
  document.addEventListener('click', (e) => {
    if (e.target.matches?.('[data-update-file]') && !e.target.disabled) filePicker = e.target;
    const button = e.target.closest?.('[data-update-action]');
    if (button && !button.disabled) act(button.dataset.updateAction);
  });
  document.addEventListener('change', (e) => {
    if (!e.target.matches?.('[data-update-file]')) return;
    const file = e.target.files?.[0];
    filePicker = null;
    e.target.value = '';
    if (file) act('upload', file);
  });
  document.addEventListener(
    'cancel',
    (e) => {
      if (!e.target.matches?.('[data-update-file]')) return;
      filePicker = null;
      window.gatewayRender?.();
    },
    true,
  );
  return { render, refresh, hasFilePicker };
})();

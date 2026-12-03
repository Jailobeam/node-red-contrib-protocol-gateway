'use strict';
const ProfileTransferUI = (() => {
  function download(profiles, filename, csv) {
    const data = GatewayProfileFile.document(
      profiles,
      config.mqttFormats || [],
      config.mqttDefaults || {},
    );
    const text = csv
      ? GatewayProfileCsv.stringify(profiles, config.mqttFormats || [], config.mqttDefaults || {})
      : JSON.stringify(data, null, 2) + '\n';
    if (new TextEncoder().encode(text).length > GatewayProfileFile.MAX_BYTES)
      throw Error('Export ist größer als 64 MiB. Bitte die Profile einzeln exportieren.');
    const url = URL.createObjectURL(
      new Blob([text], { type: csv ? 'text/csv;charset=utf-8' : 'application/json;charset=utf-8' }),
    );
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function importFile(file) {
    try {
      if (file.size > GatewayProfileFile.MAX_BYTES)
        throw Error('Profildatei ist größer als 64 MiB');
      const prepared = await api('profiles/import', {
        method: 'POST',
        body: JSON.stringify({
          document: await file.text(),
          fileType: /\.csv$/i.test(file.name) ? 'csv' : 'json',
        }),
      });
      const merged = GatewayProfileFile.merge(config, prepared);
      const added = merged.profiles.slice(config.profiles?.length || 0);
      editing = { profileAction: 'import', profileTransfer: prepared };
      $('#dialog-title').textContent = 'Modbus-Profile importieren';
      $('#form button[type="submit"]').textContent = 'Profile hinzufügen';
      $('#form-error').textContent = '';
      $('#fields').innerHTML =
        `<p>${added.length} Profil(e) mit ${added.reduce((n, p) => n + p.points.length, 0)} Datenpunkten geprüft.</p>${table(
          ['Neuer Profilname', 'Datenpunkte', 'MQTT-Präfix'],
          added.map(
            (p) =>
              `<tr><td>${esc(p.name)}</td><td>${p.points.length}</td><td>${esc(p.topicPrefix)}</td></tr>`,
          ),
        )}<p>${prepared.mqttFormats.length} eigene MQTT-Nachrichtenformate werden mit übernommen.</p><div class="hint">Bestehende Profile werden beibehalten. Gleiche Namen erhalten einen Zusatz. Es werden keine Geräte angelegt und keine laufenden Abfragen verändert. Erst „Änderungen aktivieren“ speichert die neuen Vorlagen dauerhaft.</div>`;
      $('#dialog').showModal();
    } catch (e) {
      message('Profilimport: ' + e.message, true);
    }
  }
  $('#profile-import-file').addEventListener('change', async (event) => {
    const input = event.target;
    const file = input.files?.[0];
    if (file) await importFile(file);
    input.value = '';
  });
  function submit() {
    try {
      const merged = GatewayProfileFile.merge(config, editing.profileTransfer);
      config.profiles = merged.profiles;
      config.mqttFormats = merged.mqttFormats;
      setDirty();
      $('#dialog').close();
      page = 'profiles';
      window.gatewayRender();
      message(
        'Profile zum Entwurf hinzugefügt. Zum dauerhaften Speichern „Änderungen aktivieren“ wählen.',
      );
    } catch (e) {
      $('#form-error').textContent = e.message;
    }
  }
  function click(button) {
    if (button.hasAttribute('data-profile-transfer-close')) {
      $('#profile-transfer-dialog')?.close();
      return true;
    }
    if (
      button.hasAttribute('data-profile-transfer-menu') ||
      button.hasAttribute('data-profile-export-menu')
    ) {
      let dialog = $('#profile-transfer-dialog');
      if (!dialog) {
        dialog = document.createElement('dialog');
        dialog.id = 'profile-transfer-dialog';
        document.body.append(dialog);
      }
      const key = button.dataset.profileExportMenu || 'all';
      const importing = button.hasAttribute('data-profile-transfer-menu');
      const disabled = !(config.profiles || []).length ? 'disabled' : '';
      dialog.innerHTML = `<div class="dialog-head"><h2>${importing ? 'Profile importieren oder exportieren' : 'Exportformat wählen'}</h2><button type="button" data-profile-transfer-close aria-label="Schließen">×</button></div><div class="profile-transfer-options">${importing ? '<button data-profile-import>Profile importieren (JSON / CSV)</button>' : ''}<button data-profile-export="${esc(key)}" ${disabled}>${importing ? 'Alle Profile als JSON' : 'JSON-Datei'}<small>Im Texteditor bearbeiten</small></button><button data-profile-export-csv="${esc(key)}" ${disabled}>${importing ? 'Alle Profile als CSV' : 'CSV-Datei'}<small>In Excel / LibreOffice bearbeiten</small></button></div>`;
      dialog.showModal();
      return true;
    }
    if (button.hasAttribute('data-profile-import')) {
      $('#profile-transfer-dialog')?.close();
      $('#profile-import-file').click();
      return true;
    }
    const csv = button.hasAttribute('data-profile-export-csv');
    if (!csv && !button.hasAttribute('data-profile-export')) return false;
    try {
      const key = csv ? button.dataset.profileExportCsv : button.dataset.profileExport;
      const list =
        key === 'all' ? config.profiles || [] : (config.profiles || []).filter((p) => p.id === key);
      if (!list.length) throw Error('Kein Profil zum Exportieren vorhanden');
      const name =
        key === 'all'
          ? 'Modbus-Profile'
          : 'Modbus-Profil-' +
            list[0].name.replace(/[<>:"/\\|?*\u0000-\u001f]/g, '-').slice(0, 100);
      download(list, name + (csv ? '.csv' : '.json'), csv);
      $('#profile-transfer-dialog')?.close();
    } catch (e) {
      message('Profilexport: ' + e.message, true);
    }
    return true;
  }
  return { click, submit };
})();

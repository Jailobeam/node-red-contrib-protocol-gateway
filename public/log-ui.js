'use strict';
const GatewayLogUI = (() => {
  let search = '',
    level = 'all',
    active = false,
    page = 0,
    data = { entries: [], total: 0, activeCount: 0 },
    error = '',
    loading = false,
    sequence = 0,
    timer;
  const pageSize = 100;
  const label = { error: 'Fehler', warn: 'Warnung', info: 'Info' };
  function rows() {
    if (error) return '<div class="device-search-empty">' + esc(error) + '</div>';
    if (!data.entries.length)
      return (
        '<div class="device-search-empty">' +
        (loading
          ? 'Protokoll wird geladen …'
          : active
            ? 'Keine aktiven Störungen passend zur Suche.'
            : 'Keine Ereignisse passend zur Suche.') +
        '</div>'
      );
    return table(
      ['Zuletzt', 'Stufe', 'Bereich', 'Gerät / Datenpunkt', 'Meldung', 'Anzahl'],
      data.entries.map((e) => {
        const c = e.context || {},
          names = [c.device, c.point, c.broker, c.connection].filter(Boolean).join(' / '),
          detail = Object.entries(c)
            .map(([k, v]) => k + ': ' + v)
            .join(' · ');
        return (
          '<tr class="event-row ' +
          (e.active ? 'event-active' : '') +
          '"><td class="event-time" title="Erstmals: ' +
          esc(e.time) +
          '">' +
          esc(new Date(e.lastTime || e.time).toLocaleString('de-DE')) +
          '</td><td><span class="pill ' +
          (e.level === 'error' ? 'bad' : e.level === 'warn' ? 'warn' : 'good') +
          '">' +
          esc(label[e.level] || e.level) +
          '</span>' +
          (e.active ? '<span class="event-current">aktiv</span>' : '') +
          '</td><td>' +
          esc(e.component) +
          '</td><td class="event-source" title="' +
          esc(detail) +
          '">' +
          esc(names || '—') +
          (c.host ? '<small>' + esc(c.host) + '</small>' : '') +
          '</td><td class="event-message">' +
          esc(e.message) +
          '</td><td>' +
          e.count +
          '</td></tr>'
        );
      }),
    );
  }
  function renderRows() {
    const target = $('#log-results');
    if (!target) return;
    target.innerHTML = rows();
    const count = $('#log-count');
    if (count)
      count.textContent = data.total + ' Treffer · ' + data.activeCount + ' aktive Störungen';
    const prev = $('[data-log-page="-1"]'),
      next = $('[data-log-page="1"]');
    if (prev) prev.disabled = page === 0;
    if (next) next.disabled = (page + 1) * pageSize >= data.total;
  }
  function render() {
    return (
      '<div class="toolbar"><div><h2>Fehler- und Ereignisprotokoll</h2><p>Modbus, Umrechnung, MQTT und IEC 104. Gleiche Störungen werden zusammengefasst; Wiederherstellungen sind als Info sichtbar.</p></div></div><div class="log-controls" id="log-controls"><input type="search" id="log-search" aria-label="Protokoll durchsuchen" placeholder="Gerät, Datenpunkt, Präfix oder Fehlermeldung suchen …" value="' +
      esc(search) +
      '"><select id="log-level" aria-label="Protokollstufe">' +
      [
        ['all', 'Alle Stufen'],
        ['error', 'Fehler'],
        ['warn', 'Warnungen'],
        ['info', 'Info'],
      ]
        .map(
          ([v, n]) =>
            '<option value="' + v + '" ' + (level === v ? 'selected' : '') + '>' + n + '</option>',
        )
        .join('') +
      '</select><label class="check"><input type="checkbox" id="log-active" ' +
      (active ? 'checked' : '') +
      '>Nur aktive Störungen</label><span id="log-count">' +
      data.total +
      ' Treffer · ' +
      data.activeCount +
      ' aktive Störungen</span></div><div id="log-results">' +
      rows() +
      '</div><div class="log-pager"><button data-log-page="-1" ' +
      (!page ? 'disabled' : '') +
      '>← Zurück</button><button data-log-page="1" ' +
      ((page + 1) * pageSize >= data.total ? 'disabled' : '') +
      '>Weiter →</button><small>Bis zu 100 Einträge pro Seite · letzter Verlauf wird über Neustarts gespeichert</small></div>'
    );
  }
  async function refresh(update = true) {
    const id = ++sequence;
    loading = true;
    try {
      const result = await api(
        'logs?' +
          new URLSearchParams({
            search,
            level,
            active: active ? '1' : '0',
            offset: String(page * pageSize),
            limit: String(pageSize),
          }),
      );
      if (id !== sequence) return;
      data = result;
      error = '';
    } catch (e) {
      if (id !== sequence) return;
      error = 'Protokoll nicht verfügbar: ' + e.message;
    } finally {
      if (id === sequence) {
        loading = false;
        if (update) renderRows();
      }
    }
  }
  function hasFocus() {
    return !!$('#log-controls')?.contains(document.activeElement);
  }
  document.addEventListener('input', (event) => {
    if (event.target.id === 'log-search') {
      search = event.target.value;
      page = 0;
      clearTimeout(timer);
      timer = setTimeout(() => refresh(), 180);
    }
  });
  document.addEventListener('change', (event) => {
    if (event.target.id === 'log-level') {
      level = event.target.value;
      page = 0;
      refresh();
    }
    if (event.target.id === 'log-active') {
      active = event.target.checked;
      page = 0;
      refresh();
    }
  });
  document.addEventListener('click', (event) => {
    const b = event.target.closest('[data-log-page]');
    if (!b) return;
    page = Math.max(0, page + Number(b.dataset.logPage));
    refresh();
  });
  return { render, renderRows, refresh, hasFocus };
})();

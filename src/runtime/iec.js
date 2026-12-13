'use strict';
const IEC = require('../../iec');
function start(engine, gen = engine.generation) {
  const commands = new (require('./iec-commands'))(engine, gen);
  engine.iec = new IEC(engine.config, (e) => {
    if (gen !== engine.generation) return;
    if (e.event === 'command') {
      void commands.handle(e);
      return;
    }
    if (e.event === 'client-disconnected') {
      commands.disconnect(e.connectionId, e.clientId);
      return;
    }
    if (e.event === 'ready') {
      engine.bridgeReady = true;
      engine.resolved('iec-process', 'IEC-104-Protokoll wieder bereit');
      engine.log('IEC-104-Protokoll bereit', 'info', 'IEC 104');
      for (const p of engine.config.points) {
        const s = engine.state.points[p.id];
        if (p.enabled && p.output?.enabled && s && s.quality !== 'waiting')
          engine.sendIEC({ action: 'value', id: p.id, value: s.value, quality: s.quality });
      }
    }
    if (e.event === 'offline') {
      engine.bridgeReady = false;
      engine.state.iec = {};
      engine.issue(
        'iec-process',
        'error',
        'IEC 104',
        'IEC-104-Protokollprozess unterbrochen; Neustart folgt',
      );
    }
    if (e.event === 'status') {
      for (const [id, s] of Object.entries(e.connections)) {
        const previous = engine.state.iec[id],
          connection = engine.config.iec.find((c) => c.id === id),
          context = { connectionId: id, connection: connection?.name };
        if (s.status === 'Fehler')
          engine.issue(
            'iec-server:' + id,
            'error',
            'IEC 104',
            s.detail || 'IEC-104-Serverfehler',
            context,
          );
        else if (s.status === 'lauscht' || s.status === 'verbunden') {
          engine.resolved('iec-server:' + id, 'IEC-104-Server wieder bereit');
          if (s.status === 'verbunden') {
            if (engine.journal.active.has('iec-client:' + id))
              engine.resolved('iec-client:' + id, 'Leitsystem wieder verbunden');
            else if (previous?.status !== 'verbunden')
              engine.log('Leitsystem verbunden', 'info', 'IEC 104', context);
          } else if (previous?.status === 'verbunden')
            engine.issue(
              'iec-client:' + id,
              'warn',
              'IEC 104',
              'Leitsystemverbindung unterbrochen; Server lauscht weiter',
              context,
            );
          else if (!previous || previous.status === 'warte')
            engine.log('IEC-104-Server lauscht auf Verbindungen', 'info', 'IEC 104', context);
        }
      }
      engine.state.iec = e.connections;
    }
    if (e.event === 'sent' && engine.state.points[e.id]) {
      engine.state.points[e.id].iec = e.ok ? 'gesendet' : 'kein aktiver Client';
      if (e.ok && e.valid !== false)
        engine.resolved('iec-point:' + e.id, 'IEC-104-Datenpunkt wird wieder gesendet');
    }
    if (e.event === 'error') {
      const p = e.id ? engine.config.points.find((p) => p.id === e.id) : null;
      engine.issue(
        p ? 'iec-point:' + p.id : e.connectionId ? 'iec-server:' + e.connectionId : 'iec-global',
        'error',
        'IEC 104',
        e.message,
        p ? engine.pointContext(p) : { connectionId: e.connectionId },
      );
    }
  });
  engine.iec.start();
}
module.exports = { start };

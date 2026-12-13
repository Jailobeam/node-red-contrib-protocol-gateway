'use strict';
// Native protocol implementation, owned by the Node-RED gateway node.
const native = require('./vendor/iec60870');
const { IEC104Server } = native;
const typeInfo = require('./public/iec-types'),
  iecValue = require('./iec-value');
class IEC {
  constructor(config, emit) {
    this.config = config;
    this.emit = emit;
    this.connections = new Map();
    this.values = new Map();
    this.points = new Map(config.points.map((p) => [p.id, p]));
    this.stopped = false;
    this.pendingCommands = new Map();
  }
  start() {
    for (const c of this.config.iec.filter((c) => c.enabled)) {
      try {
        const server = new IEC104Server((event, data) => {
          if (this.stopped) return;
          if (event === 'data' && !Array.isArray(data) && data?.event === 'disconnected')
            this.emit({
              event: 'client-disconnected',
              connectionId: c.id,
              clientId: data.clientId,
            });
          if (event === 'data' && Array.isArray(data))
            for (const cmd of data) {
              if (cmd.typeId >= 45 && cmd.typeId <= 64) {
                if (!native.gatewayCommandSupport) {
                  this.emit({
                    event: 'error',
                    connectionId: c.id,
                    message:
                      'Native IEC-Bibliothek ohne Schreibbefehls-Unterstützung; lokale Bibliothek neu bauen.',
                  });
                  continue;
                }
                const requestId = require('node:crypto').randomUUID();
                if (this.pendingCommands.size >= 128) {
                  this.sendReply(server, cmd, { cot: 7, negative: true });
                  continue;
                }
                const timer = setTimeout(
                  () => this.reply(requestId, { cot: 10, negative: true }),
                  180000,
                );
                timer.unref();
                this.pendingCommands.set(requestId, { server, cmd, timer });
                this.emit({ event: 'command', connectionId: c.id, requestId, command: cmd });
                continue;
              }
              if (cmd.typeId === 100) {
                const ack = { typeId: 100, ioa: 0, value: cmd.val, asduAddress: cmd.asduAddress };
                try {
                  server.sendCommands(cmd.clientId, [{ ...ack, cot: 7 }]);
                  for (const p of this.config.points.filter(
                    (p) =>
                      p.enabled &&
                      p.output?.enabled &&
                      p.output.connection === c.id &&
                      (p.output.ca === cmd.asduAddress || cmd.asduAddress === 65535),
                  )) {
                    const v = this.values.get(p.id) || { value: 0, quality: 'invalid' };
                    server.sendCommands(cmd.clientId, [this.encode(p, v.value, v.quality, 20)]);
                  }
                  server.sendCommands(cmd.clientId, [{ ...ack, cot: 10 }]);
                } catch (e) {
                  this.emit({ event: 'error', message: e.message });
                }
              }
              if (cmd.typeId === 102) {
                for (const p of this.config.points.filter(
                  (p) =>
                    p.enabled &&
                    p.output?.enabled &&
                    p.output.connection === c.id &&
                    p.output.ca === cmd.asduAddress &&
                    p.output.ioa === cmd.ioa,
                )) {
                  const v = this.values.get(p.id) || { value: 0, quality: 'invalid' };
                  try {
                    server.sendCommands(cmd.clientId, [this.encode(p, v.value, v.quality, 5)]);
                  } catch (e) {
                    this.emit({ event: 'error', message: e.message });
                  }
                }
              }
            }
        });
        if (
          this.config.points.some((p) => p.write?.enabled && p.write.connection === c.id) &&
          !native.gatewayCommandSupport
        )
          throw Error('IEC-Schreiben benötigt die aktualisierte native Bibliothek.');
        if (c.host !== '0.0.0.0' && !native.gatewayLocalAddressSupport)
          throw Error('Diese native Bibliothek unterstützt keine Bind-IP auf dieser Plattform');
        server.start({
          ip: c.host,
          port: c.port,
          serverID: c.id,
          mode: 'multi',
          params: { k: 12, w: 8, t0: 30, t1: 15, t2: 10, t3: 20, maxClients: 10 },
        });
        this.connections.set(c.id, { c, obj: server });
      } catch (e) {
        this.emit({ event: 'error', connectionId: c.id, message: `${c.name}: ${e.message}` });
      }
    }
    this.emit({ event: 'ready' });
    this.timer = setInterval(() => this.status(), 2000);
    this.status();
  }
  status() {
    const connections = {};
    for (const [id, { obj }] of this.connections) {
      try {
        const s = obj.getStatus();
        connections[id] = {
          status: s.started ? (s.connectedClients.length ? 'verbunden' : 'lauscht') : 'Fehler',
          clients: s.connectedClients?.length,
        };
      } catch (e) {
        connections[id] = { status: 'Fehler', detail: e.message };
      }
    }
    this.emit({ event: 'status', connections });
  }
  encode(p, value, quality, cot = 3) {
    const r = p.output,
      typeId = typeInfo[r.type].id;
    const raw = value ?? this.values.get(p.id)?.value ?? 0;
    const v = iecValue(r.type, raw, r.doubleMode);
    return {
      typeId,
      ioa: r.ioa,
      value: v,
      asduAddress: r.ca,
      quality: quality === 'good' ? 0 : 128,
      cot,
      timestamp: Date.now(),
    };
  }
  sendReply(server, cmd, result) {
    const kind = Object.values(require('./public/iec-write').types).find(
      (type) => type.id === cmd.typeId,
    )?.kind;
    const value =
      kind === 'single'
        ? Boolean(cmd.val)
        : ['float', 'normalized'].includes(kind)
          ? String(cmd.val)
          : cmd.val;
    return server.sendCommands(cmd.clientId, [{ ...cmd, value, ...result }]);
  }
  reply(requestId, result) {
    const pending = this.pendingCommands.get(requestId);
    if (!pending) return;
    const { server, cmd, timer } = pending;
    try {
      this.sendReply(server, cmd, result);
    } catch (e) {
      this.emit({ event: 'error', message: e.message });
    }
    if (result.negative || result.cot !== 7 || cmd.bselCmd) {
      clearTimeout(timer);
      this.pendingCommands.delete(requestId);
    }
  }
  publish(id, value, quality) {
    const p = this.points.get(id);
    if (!p?.output?.enabled) return;
    const prev = this.values.get(id);
    let cmd,
      encodeValid = true;
    try {
      cmd = this.encode(p, value, quality);
    } catch (e) {
      this.emit({ event: 'error', id: p.id, message: `${p.name}: ${e.message}` });
      encodeValid = false;
      quality = 'invalid';
      value = prev?.value ?? 0;
      cmd = this.encode(p, value, quality);
    }
    this.values.set(id, { value: quality === 'good' ? value : (prev?.value ?? 0), quality });
    const conn = this.connections.get(p.output.connection);
    if (!conn) return;
    try {
      const clients = conn.obj.getStatus().connectedClients || [];
      for (const client of clients) conn.obj.sendCommands(client, [cmd]);
      this.emit({ event: 'sent', id, ok: clients.length > 0, valid: encodeValid });
    } catch (e) {
      this.emit({ event: 'error', id: p.id, message: e.message });
      this.emit({ event: 'sent', id, ok: false });
    }
  }
  stop() {
    this.stopped = true;
    for (const pending of this.pendingCommands.values()) clearTimeout(pending.timer);
    this.pendingCommands.clear();
    clearInterval(this.timer);
    for (const { obj } of this.connections.values())
      try {
        obj.stop();
      } catch {}
    this.connections.clear();
  }
}
module.exports = IEC;

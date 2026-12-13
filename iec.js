'use strict';
const { fork } = require('node:child_process'),
  path = require('node:path'),
  net = require('node:net');
const retryMs = 5000;
// Separate workers keep retries and native shutdown away from healthy listeners.
class IEC {
  constructor(config, emit) {
    this.config = config;
    this.emit = emit;
    this.stopped = false;
    this.servers = new Map();
    this.values = new Map();
    this.pointConnections = new Map(config.points.map((p) => [p.id, p.output?.connection]));
  }
  start() {
    if (this.stopped || this.servers.size) return;
    for (const c of this.config.iec.filter((c) => c.enabled)) {
      const entry = {
        c,
        config: {
          ...this.config,
          iec: [c],
          points: this.config.points.filter(
            (p) => p.output?.connection === c.id || p.write?.connection === c.id,
          ),
        },
        state: { status: 'warte', clients: 0, detail: 'IEC-104-Server wird gestartet …' },
      };
      this.servers.set(c.id, entry);
      this.launch(entry);
    }
    this.status();
    if (!this.servers.size) this.emit({ event: 'ready' });
  }
  status() {
    if (!this.stopped)
      this.emit({
        event: 'status',
        connections: Object.fromEntries([...this.servers].map(([id, entry]) => [id, entry.state])),
      });
  }
  failure(entry, message) {
    if (this.stopped || entry.retry) return;
    entry.workerReady = false;
    clearTimeout(entry.watchdog);
    entry.state = {
      status: 'Fehler',
      clients: 0,
      detail: `${entry.c.host}:${entry.c.port}: ${message}. Neuer Startversuch in 5 s.`,
    };
    this.status();
    // Wait for worker exit before opening the same port again.
    if (entry.child) entry.child.kill('SIGKILL');
    else this.retry(entry);
  }
  retry(entry) {
    if (this.stopped || entry.retry) return;
    entry.retry = setTimeout(() => {
      entry.retry = null;
      this.launch(entry);
    }, retryMs);
  }
  async launch(entry) {
    if (this.stopped) return;
    entry.running = false;
    entry.workerReady = false;
    // Preserve a real fault until recovery instead of clearing it at every retry.
    if (entry.state.status !== 'Fehler') {
      entry.state = { status: 'warte', clients: 0, detail: 'IEC-104-Server wird gestartet …' };
      this.status();
    }
    // A bind probe provides the OS error missing from the native start result.
    const probe = net.createServer();
    entry.probe = probe;
    try {
      await new Promise((resolve, reject) => {
        probe.once('error', reject);
        probe.listen({ host: entry.c.host, port: entry.c.port, exclusive: true }, () =>
          probe.close(resolve),
        );
      });
    } catch (e) {
      entry.probe = null;
      const reason =
        {
          EADDRNOTAVAIL: 'Bind-IP ist noch nicht auf diesem System verfügbar',
          EADDRINUSE: 'TCP-Port ist bereits belegt',
          EACCES: 'Keine Berechtigung zum Öffnen des TCP-Ports',
        }[e.code] || e.message;
      this.failure(entry, `${reason}${e.code ? ' (' + e.code + ')' : ''}`);
      return;
    }
    entry.probe = null;
    if (this.stopped) return;
    let child;
    try {
      child = fork(path.join(__dirname, 'iec-worker.js'), [], {
        stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
      });
    } catch (e) {
      this.failure(entry, e.message);
      return;
    }
    entry.child = child;
    entry.watchdog = setTimeout(
      () => this.failure(entry, 'Listener wurde nicht betriebsbereit'),
      retryMs,
    );
    child.on('message', (msg) => {
      if (this.stopped || entry.child !== child || child.killed) return;
      if (msg.event === 'ready') {
        // The worker can cache values before its asynchronous listener is ready.
        entry.workerReady = true;
        const cached = [...this.values];
        for (const [id, value] of cached)
          if (this.pointConnections.get(id) === entry.c.id)
            this.send(entry, { action: 'value', id, ...value });
        return;
      }
      if (msg.event === 'status') {
        const state = msg.connections[entry.c.id];
        if (!state || !['lauscht', 'verbunden'].includes(state.status)) {
          if (entry.running)
            this.failure(entry, state?.detail || 'Listener ist nicht mehr betriebsbereit');
          return;
        }
        clearTimeout(entry.watchdog);
        entry.running = true;
        entry.state = state;
        this.status();
        if (!this.ready) {
          this.ready = true;
          this.emit({ event: 'ready' });
        }
      } else if (msg.event === 'error' && !msg.id) {
        if (!entry.running) this.failure(entry, msg.message);
        else this.emit({ ...msg, connectionId: entry.c.id });
      } else this.emit(msg);
    });
    child.stdout.on('data', () => {});
    child.stderr.on('data', (data) => {
      if (!this.stopped && !child.killed) this.failure(entry, String(data).slice(0, 500));
    });
    child.on('error', (e) => {
      if (entry.child === child) this.failure(entry, e.message);
    });
    child.on('close', (code, signal) => {
      if (entry.child !== child) return;
      clearTimeout(entry.watchdog);
      entry.child = null;
      if (this.stopped) return;
      if (entry.state.status !== 'Fehler')
        this.failure(entry, `Protokollprozess beendet (${signal || code})`);
      this.retry(entry);
    });
    this.send(entry, { action: 'config', config: entry.config });
  }
  send(entry, message) {
    if (!this.stopped && entry.child?.connected && !entry.child.killed)
      entry.child.send(message, () => {});
  }
  publish(id, value, quality) {
    if (this.stopped) return;
    this.values.set(id, { value, quality });
    const entry = this.servers.get(this.pointConnections.get(id));
    if (entry?.workerReady) this.send(entry, { action: 'value', id, value, quality });
  }
  reply(connectionId, requestId, result) {
    const entry = this.servers.get(connectionId);
    if (entry?.workerReady) this.send(entry, { action: 'commandReply', requestId, result });
  }
  async stop() {
    this.stopped = true;
    await Promise.all(
      [...this.servers.values()].map(async (entry) => {
        clearTimeout(entry.retry);
        clearTimeout(entry.watchdog);
        entry.probe?.close();
        const child = entry.child;
        if (!child || child.exitCode !== null || child.signalCode) return;
        await new Promise((resolve) => {
          child.once('close', resolve);
          child.kill('SIGKILL');
        });
      }),
    );
    this.values.clear();
  }
}
module.exports = IEC;

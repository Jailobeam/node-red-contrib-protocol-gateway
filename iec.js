'use strict';
const { fork } = require('child_process'),
  path = require('path');
// Isolate native shutdown so a Node-RED deployment remains responsive.
class IEC {
  constructor(config, emit) {
    this.config = config;
    this.emit = emit;
    this.stopped = false;
  }
  start() {
    if (this.stopped) return;
    const child = fork(path.join(__dirname, 'iec-worker.js'), [], {
      stdio: ['ignore', 'pipe', 'pipe', 'ipc'],
    });
    this.child = child;
    child.on('message', (msg) => {
      if (!this.stopped) this.emit(msg);
    });
    child.stdout.on('data', () => {});
    child.stderr.on('data', (d) => {
      if (!this.stopped) this.emit({ event: 'error', message: String(d).slice(0, 1000) });
    });
    child.on('error', (e) => {
      if (!this.stopped) this.emit({ event: 'error', message: e.message });
    });
    child.on('exit', (code) => {
      if (this.stopped) return;
      this.emit({ event: 'offline' });
      this.emit({
        event: 'error',
        message: `IEC-Protokollprozess beendet (${code}); Neustart in 5 s`,
      });
      this.timer = setTimeout(() => this.start(), 5000);
    });
    child.send({ action: 'config', config: this.config });
  }
  publish(id, value, quality) {
    if (this.child?.connected) this.child.send({ action: 'value', id, value, quality }, () => {});
  }
  async stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    if (!this.child || this.child.exitCode !== null || this.child.signalCode) return;
    const child = this.child;
    await new Promise((resolve) => {
      child.once('exit', resolve);
      child.kill('SIGKILL');
    });
  }
}
module.exports = IEC;

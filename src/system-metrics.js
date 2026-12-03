'use strict';
const os = require('node:os'),
  fs = require('node:fs');
const { performance } = require('node:perf_hooks');
class SystemMetrics {
  constructor({
    system = os,
    proc = process,
    read = (file) => fs.readFileSync(file, 'utf8'),
    now = () => performance.now(),
  } = {}) {
    this.os = system;
    this.proc = proc;
    this.read = read;
    this.now = now;
    this.safe = (file) => {
      try {
        return read(file).trim();
      } catch {
        return '';
      }
    };
    this.info = {
      hostname: system.hostname(),
      os: this.safe('/etc/os-release').match(/^PRETTY_NAME="?([^"\n]+)"?$/m)?.[1] || system.type(),
      kernel: system.release(),
      architecture: proc.arch,
      node: proc.version,
      cpuModel: system.cpus()[0]?.model || 'Unbekannt',
    };
    this.sample();
  }
  sample() {
    const now = this.now();
    if (this.previous && now - this.previous.time < 1000) return this.cached;
    const cpus = this.os.cpus(),
      cores = this.os.availableParallelism?.() || cpus.length || 1;
    const [quota, period] = this.safe('/sys/fs/cgroup/cpu.max').split(/\s+/).map(Number);
    const cpuLimit =
      Number.isFinite(quota) && quota > 0 && period > 0 ? Math.min(cores, quota / period) : cores;
    const usage = Number(this.safe('/sys/fs/cgroup/cpu.stat').match(/^usage_usec (\d+)/m)?.[1]);
    const times = cpus.reduce(
      (a, c) => {
        a.idle += c.times.idle;
        a.total += Object.values(c.times).reduce((s, n) => s + n, 0);
        return a;
      },
      { idle: 0, total: 0 },
    );
    const processCpu = this.proc.cpuUsage();
    let cpu = null,
      nodeCpu = null;
    if (this.previous) {
      const prev = this.previous,
        elapsed = (now - prev.time) * 1000;
      if (Number.isFinite(usage) && Number.isFinite(prev.usage))
        cpu = ((usage - prev.usage) / elapsed / cpuLimit) * 100;
      else if (times.total > prev.times.total)
        cpu = (1 - (times.idle - prev.times.idle) / (times.total - prev.times.total)) * 100;
      nodeCpu =
        ((processCpu.user + processCpu.system - prev.processCpu.user - prev.processCpu.system) /
          elapsed) *
        100;
    }
    let total = this.os.totalmem(),
      available = this.os.freemem(),
      memoryScope = 'System';
    const availableKb = this.safe('/proc/meminfo').match(/^MemAvailable:\s+(\d+) kB/m)?.[1];
    if (availableKb) available = Number(availableKb) * 1024;
    const limit = Number(this.safe('/sys/fs/cgroup/memory.max')),
      current = Number(this.safe('/sys/fs/cgroup/memory.current') || NaN);
    if (limit > 0 && Number.isFinite(limit) && limit <= total && current >= 0) {
      total = limit;
      const inactive = Number(
        this.safe('/sys/fs/cgroup/memory.stat').match(/^inactive_file (\d+)/m)?.[1] || 0,
      );
      available = total - Math.max(0, current - inactive);
      memoryScope = 'Container';
    }
    available = Math.max(0, Math.min(total, available));
    const memory = this.proc.memoryUsage();
    this.previous = { time: now, times, usage, processCpu };
    this.cached = {
      ...this.info,
      cpuCores: cpuLimit,
      cpuPercent: cpu === null ? null : Math.max(0, Math.min(100, cpu)),
      nodeCpuPercent: nodeCpu === null ? null : Math.max(0, nodeCpu),
      memory: { total, available, used: total - available, scope: memoryScope },
      nodeMemory: { rss: memory.rss, heapUsed: memory.heapUsed, heapTotal: memory.heapTotal },
      systemUptime: this.os.uptime(),
      nodeUptime: this.proc.uptime(),
    };
    return this.cached;
  }
}
module.exports = SystemMetrics;

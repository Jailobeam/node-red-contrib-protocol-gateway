'use strict';
const fs = require('node:fs'),
  path = require('node:path');
const clean = (value) =>
  String(value ?? '')
    .replace(/([a-z]+:\/\/)[^\s/@]+:[^\s/@]+@/gi, '$1[Zugangsdaten]@')
    .replace(
      /((?:password|passwort|token|secret|authorization)\s*[:=]\s*)(?:"[^"]*"|[^\s,;]+)/gi,
      '$1[verborgen]',
    )
    .slice(0, 700);
class EventLog {
  constructor(file, limit = 2000) {
    this.file = file;
    this.limit = limit;
    this.entries = [];
    this.active = new Map();
    this.sequence = 0;
    try {
      if (file && fs.statSync(file).size < 10 * 1024 * 1024) {
        const saved = JSON.parse(fs.readFileSync(file, 'utf8'));
        this.entries = saved.entries.slice(0, limit).map((e) => ({ ...e, active: false }));
        this.sequence = saved.sequence || 0;
      }
    } catch {}
  }
  context(context) {
    const out = {};
    for (const [k, v] of Object.entries(context || {}))
      if (v !== undefined && v !== null)
        out[k] = /password|passwort|token|secret|authorization/i.test(k)
          ? '[verborgen]'
          : clean(v).slice(0, k.endsWith('Id') ? 500 : 250);
    return out;
  }
  note(level, component, message, context = {}, extra = {}) {
    const now = new Date().toISOString(),
      entry = {
        id: ++this.sequence,
        time: now,
        lastTime: now,
        level,
        component,
        message: clean(message),
        context: this.context(context),
        count: 1,
        active: false,
        ...extra,
      };
    this.entries.unshift(entry);
    this.entries.length = Math.min(this.entries.length, this.limit);
    this.schedule();
    return entry;
  }
  issue(key, level, component, message, context = {}) {
    const previous = this.active.get(key),
      text = clean(message);
    if (previous && previous.message === text && previous.level === level) {
      previous.count++;
      previous.lastTime = new Date().toISOString();
      previous.context = this.context(context);
      this.schedule();
      return previous;
    }
    if (previous) previous.active = false;
    const entry = this.note(level, component, text, context, { active: true, key });
    this.active.set(key, entry);
    if (this.active.size > 24000) {
      const first = this.active.keys().next().value;
      this.active.get(first).active = false;
      this.active.delete(first);
    }
    return entry;
  }
  resolve(key, message = 'Störung behoben') {
    const previous = this.active.get(key);
    if (!previous) return;
    previous.active = false;
    previous.resolvedAt = new Date().toISOString();
    this.active.delete(key);
    this.note('info', previous.component, message, previous.context, { recovery: true });
  }
  prune(valid) {
    for (const [key, e] of this.active)
      if (!valid(e.context, e)) this.resolve(key, 'Überwachung für diese Zuordnung beendet');
  }
  query({ search = '', level = 'all', active = false, offset = 0, limit = 100 } = {}) {
    const terms = String(search)
      .slice(0, 200)
      .toLocaleLowerCase('de-DE')
      .trim()
      .split(/\s+/)
      .filter(Boolean);
    let list = active ? [...this.active.values()] : this.entries;
    list = list
      .filter(
        (e) =>
          (level === 'all' || e.level === level) &&
          terms.every((t) =>
            [e.message, e.component, ...Object.values(e.context)]
              .join(' ')
              .toLocaleLowerCase('de-DE')
              .includes(t),
          ),
      )
      .sort((a, b) => b.lastTime.localeCompare(a.lastTime) || b.id - a.id);
    offset = Math.max(0, Math.floor(Number(offset) || 0));
    limit = Math.min(500, Math.max(1, Math.floor(Number(limit) || 100)));
    return {
      entries: list.slice(offset, offset + limit),
      total: list.length,
      activeCount: this.active.size,
      errorCount: [...this.active.values()].filter((e) => e.level === 'error').length,
      warnCount: [...this.active.values()].filter((e) => e.level === 'warn').length,
    };
  }
  schedule() {
    if (!this.file || this.timer) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      this.flush();
    }, 1500);
    this.timer.unref();
  }
  flush() {
    clearTimeout(this.timer);
    this.timer = null;
    if (!this.file || !fs.existsSync(path.dirname(this.file))) return;
    try {
      fs.writeFileSync(
        this.file + '.tmp',
        JSON.stringify({ sequence: this.sequence, entries: this.entries }),
        { mode: 0o600 },
      );
      fs.renameSync(this.file + '.tmp', this.file);
    } catch {}
  }
}
module.exports = EventLog;

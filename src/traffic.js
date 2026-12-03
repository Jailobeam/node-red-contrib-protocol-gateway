'use strict';
const { performance } = require('node:perf_hooks');
class Traffic {
  constructor(now = () => performance.now()) {
    this.now = now;
    this.started = now();
    this.buckets = Array.from({ length: 10 }, () => ({ second: -1, values: {} }));
  }
  add(key) {
    const second = Math.floor(this.now() / 1000),
      bucket = this.buckets[second % 10];
    if (bucket.second !== second) {
      bucket.second = second;
      bucket.values = {};
    }
    bucket.values[key] = (bucket.values[key] || 0) + 1;
  }
  snapshot() {
    const now = this.now(),
      second = Math.floor(now / 1000),
      totals = {};
    for (const b of this.buckets)
      if (b.second > second - 10 && b.second <= second)
        for (const [k, v] of Object.entries(b.values)) totals[k] = (totals[k] || 0) + v;
    const seconds = Math.max(1, Math.min(10, (now - this.started) / 1000));
    return {
      windowSeconds: seconds,
      rates: Object.fromEntries(Object.entries(totals).map(([k, v]) => [k, v / seconds])),
    };
  }
}
module.exports = Traffic;

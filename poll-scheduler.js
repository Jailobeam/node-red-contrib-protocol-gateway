'use strict';
class PollScheduler {
  constructor(limit = 32, onError = () => {}) {
    this.limit = limit;
    this.onError = onError;
    this.active = 0;
    this.queue = [];
    this.timers = new Set();
    this.stopped = false;
  }
  schedule(task, delay) {
    if (this.stopped) return;
    const timer = setTimeout(
      () => {
        this.timers.delete(timer);
        if (this.stopped) return;
        this.queue.push(task);
        this.drain();
      },
      Math.max(0, delay),
    );
    this.timers.add(timer);
  }
  drain() {
    while (!this.stopped && this.active < this.limit && this.queue.length) {
      const task = this.queue.shift();
      this.active++;
      Promise.resolve()
        .then(task)
        .catch(this.onError)
        .finally(() => {
          this.active--;
          this.drain();
        });
    }
  }
  snapshot() {
    return {
      active: this.active,
      queued: this.queue.length,
      scheduled: this.timers.size,
      limit: this.limit,
    };
  }
  stop() {
    this.stopped = true;
    for (const timer of this.timers) clearTimeout(timer);
    this.timers.clear();
    this.queue = [];
  }
}
module.exports = PollScheduler;

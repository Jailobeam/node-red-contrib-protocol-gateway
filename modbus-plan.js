'use strict';
const { sizeOf } = require('./decode');

// Merge only overlapping or adjacent configured addresses: never read gaps.
function buildReadPlan(points, batch = true) {
  const sorted = [...points].sort((a, b) => a.fc - b.fc || a.address - b.address);
  const blocks = [];
  for (const p of sorted) {
    const end = p.address + sizeOf(p),
      last = blocks.at(-1),
      limit = p.fc <= 2 ? 2000 : 125;
    if (
      batch &&
      last &&
      last.fc === p.fc &&
      p.address <= last.address + last.length &&
      Math.max(end, last.address + last.length) - last.address <= limit
    ) {
      last.length = Math.max(end, last.address + last.length) - last.address;
      last.points.push(p);
    } else blocks.push({ fc: p.fc, address: p.address, length: sizeOf(p), points: [p] });
  }
  return blocks;
}

// Keep the original phase. Skip missed slots instead of creating retry bursts.
function nextDue(due, interval, now) {
  const next = due + interval;
  return next > now ? next : next + (Math.floor((now - next) / interval) + 1) * interval;
}
module.exports = { buildReadPlan, nextDue };

import { EventEmitter } from 'node:events';

/** Ring buffer sederhana (menyimpan N item terakhir). */
export function createRing(max) {
  const items = [];
  return {
    push(item) { items.push(item); if (items.length > max) items.shift(); return item; },
    toArray: () => items.slice(),
    last: (n) => items.slice(-n),
    clear: () => { items.length = 0; },
    get size() { return items.length; },
  };
}

/** Bus peristiwa realtime (log, message, command, call, status, ...) yang dikonsumsi dashboard via SSE. */
export function createBus() {
  const bus = new EventEmitter();
  bus.setMaxListeners(50);
  return bus;
}

/** Penghitung per menit (60 menit terakhir) untuk grafik dashboard. */
export function createMetrics(now = Date.now) {
  const series = new Map(); // name -> Map(minuteIndex -> count)
  const minute = () => Math.floor(now() / 60_000);
  return {
    inc(name, n = 1) {
      const m = minute();
      const s = series.get(name) ?? series.set(name, new Map()).get(name);
      s.set(m, (s.get(m) ?? 0) + n);
      for (const k of s.keys()) if (k < m - 61) s.delete(k);
    },
    /** 60 nilai (menit lama -> baru). */
    series(name, minutes = 60) {
      const s = series.get(name) ?? new Map();
      const m = minute();
      return Array.from({ length: minutes }, (_, i) => s.get(m - (minutes - 1 - i)) ?? 0);
    },
    total: (name) => [...(series.get(name)?.values() ?? [])].reduce((a, b) => a + b, 0),
  };
}

/** Antrean per-chat: pesan satu chat berurutan, antar chat paralel (dibatasi maxConcurrent). */
export function createChatQueue({ maxConcurrent = 10 } = {}) {
  const tails = new Map();
  const waiters = [];
  let active = 0;
  const acquire = async () => {
    if (active < maxConcurrent) { active++; return; }
    await new Promise((resolve) => waiters.push(resolve)); // slot diserahkan oleh release()
  };
  const release = () => {
    const next = waiters.shift();
    if (next) next(); else active--;
  };
  return {
    run(key, fn) {
      const prev = tails.get(key) ?? Promise.resolve();
      const task = prev.catch(() => {}).then(async () => {
        await acquire();
        try { return await fn(); } finally { release(); }
      });
      tails.set(key, task);
      task.finally(() => { if (tails.get(key) === task) tails.delete(key); }).catch(() => {});
      return task;
    },
    get pendingChats() { return tails.size; },
    get active() { return active; },
  };
}

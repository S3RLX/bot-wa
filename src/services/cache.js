const likeEscape = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

/**
 * Cache TTL + LRU di memori, opsional persisten ke SQLite.
 * - wrap(): de-duplikasi permintaan yang sedang berjalan (anti thundering herd)
 * - stale-if-error: bila sumber gagal, data kedaluwarsa (dalam masa `staleSec`) tetap dipakai
 * Nilai harus JSON-serializable. Konfigurasi dibaca realtime lewat getConfig().
 */
export function createCache({ db = null, getConfig = () => ({}), now = Date.now } = {}) {
  const cfg = () => ({ enabled: true, persist: false, maxEntries: 500, staleSec: 600, ...getConfig() });
  const mem = new Map(); // key -> { value, exp, staleExp }
  const inflight = new Map();
  const stat = { hits: 0, misses: 0, stale: 0, sets: 0, evictions: 0, coalesced: 0 };

  const q = db && {
    get: db.prepare('SELECT value, expires_at, stale_until FROM cache WHERE key = ?'),
    set: db.prepare(`INSERT INTO cache (key, value, expires_at, stale_until) VALUES (?, ?, ?, ?)
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at, stale_until = excluded.stale_until`),
    del: db.prepare('DELETE FROM cache WHERE key = ?'),
    delPrefix: db.prepare("DELETE FROM cache WHERE key LIKE ? ESCAPE '\\'"),
    purge: db.prepare('DELETE FROM cache WHERE stale_until < ?'),
    count: db.prepare('SELECT COUNT(*) AS n FROM cache'),
    trim: db.prepare('DELETE FROM cache WHERE key IN (SELECT key FROM cache ORDER BY stale_until ASC LIMIT ?)'),
  };

  function touch(key, entry) {
    mem.delete(key);
    mem.set(key, entry);
    while (mem.size > Math.max(1, cfg().maxEntries)) {
      mem.delete(mem.keys().next().value);
      stat.evictions++;
    }
  }

  /** Ambil entri (memori dulu, lalu SQLite). */
  function lookup(key) {
    let e = mem.get(key);
    if (!e && q && cfg().persist) {
      const row = q.get.get(key);
      if (row) {
        e = { value: JSON.parse(row.value), exp: row.expires_at, staleExp: row.stale_until };
        touch(key, e);
      }
    }
    if (!e) return undefined;
    const t = now();
    if (e.staleExp <= t) { mem.delete(key); return undefined; }
    mem.delete(key); mem.set(key, e); // refresh posisi LRU
    return { value: e.value, fresh: e.exp > t };
  }

  const cache = {
    get(key) {
      if (!cfg().enabled) return undefined;
      const hit = lookup(key);
      if (hit?.fresh) { stat.hits++; return hit.value; }
      stat.misses++;
      return undefined;
    },
    set(key, value, ttlMs, { persist } = {}) {
      if (!cfg().enabled || value === undefined) return;
      const c = cfg();
      const exp = now() + ttlMs;
      const staleExp = exp + c.staleSec * 1000;
      touch(key, { value, exp, staleExp });
      stat.sets++;
      if (q && (persist ?? c.persist)) q.set.run(key, JSON.stringify(value), exp, staleExp);
    },
    delete(key) {
      mem.delete(key);
      q?.del.run(key);
    },
    clear(prefix = '') {
      let n = 0;
      for (const k of [...mem.keys()]) if (k.startsWith(prefix)) { mem.delete(k); n++; }
      if (q) {
        const r = q.delPrefix.run(`${likeEscape(prefix)}%`);
        n = Math.max(n, Number(r.changes));
      }
      return n;
    },
    /** Ambil dari cache, atau jalankan fn() lalu simpan. */
    async wrap(key, ttlMs, fn, opts) {
      if (!cfg().enabled) return fn();
      const hit = lookup(key);
      if (hit?.fresh) { stat.hits++; return hit.value; }
      if (inflight.has(key)) { stat.coalesced++; return inflight.get(key); }
      stat.misses++;
      const p = (async () => {
        try {
          const value = await fn();
          cache.set(key, value, ttlMs, opts);
          return value;
        } catch (err) {
          const old = lookup(key);
          if (old) { stat.stale++; return old.value; } // stale-if-error
          throw err;
        } finally {
          inflight.delete(key);
        }
      })();
      inflight.set(key, p);
      return p;
    },
    purgeExpired() {
      let n = 0;
      const t = now();
      for (const [k, e] of mem) if (e.staleExp <= t) { mem.delete(k); n++; }
      if (q) n = Math.max(n, Number(q.purge.run(t).changes));
      return n;
    },
    /** Batasi jumlah baris di SQLite (hapus yang paling lama kedaluwarsa). */
    trimPersisted(maxRows) {
      if (!q) return 0;
      const over = q.count.get().n - maxRows;
      return over > 0 ? Number(q.trim.run(over).changes) : 0;
    },
    stats() {
      const total = stat.hits + stat.misses;
      return { ...stat, size: mem.size, persisted: q ? q.count.get().n : 0, hitRate: total ? stat.hits / total : 0 };
    },
  };
  return cache;
}

import './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createCache } from '../src/services/cache.js';
import { openDatabase } from '../src/database/index.js';

const clock = () => { const c = { t: 1_000_000, now: () => c.t, adv: (ms) => { c.t += ms; } }; return c; };

test('TTL, stale grace, dan LRU eviction', () => {
  const c = clock();
  const cache = createCache({ now: c.now, getConfig: () => ({ maxEntries: 2, staleSec: 10 }) });
  cache.set('a', 1, 1000);
  assert.equal(cache.get('a'), 1);
  c.adv(1500);
  assert.equal(cache.get('a'), undefined);           // kedaluwarsa (stale tapi tidak "fresh")
  cache.set('a', 1, 1000); cache.set('b', 2, 1000);
  cache.get('a');                                    // a jadi paling baru
  cache.set('c', 3, 1000);                           // b terbuang
  assert.equal(cache.get('b'), undefined);
  assert.equal(cache.get('a'), 1);
  assert.equal(cache.stats().evictions, 1);
});

test('wrap: de-duplikasi paralel, hit, stale-if-error', async () => {
  const c = clock();
  const cache = createCache({ now: c.now, getConfig: () => ({ staleSec: 60 }) });
  let calls = 0;
  const fn = async () => { calls++; await new Promise((r) => setTimeout(r, 20)); return { n: calls }; };
  const [x, y, z] = await Promise.all([cache.wrap('k', 1000, fn), cache.wrap('k', 1000, fn), cache.wrap('k', 1000, fn)]);
  assert.equal(calls, 1);
  assert.deepEqual([x.n, y.n, z.n], [1, 1, 1]);
  assert.equal(cache.stats().coalesced, 2);
  await cache.wrap('k', 1000, fn);
  assert.equal(calls, 1);                            // hit

  c.adv(2000);                                       // kedaluwarsa, masih dalam masa stale
  const v = await cache.wrap('k', 1000, async () => { throw new Error('API down'); });
  assert.equal(v.n, 1);                              // pakai data lama
  assert.equal(cache.stats().stale, 1);
  c.adv(120_000);                                    // lewat masa stale
  await assert.rejects(cache.wrap('k', 1000, async () => { throw new Error('API down'); }), /API down/);
});

test('enabled=false melewati cache; undefined tidak disimpan', async () => {
  const cache = createCache({ getConfig: () => ({ enabled: false }) });
  let n = 0;
  await cache.wrap('k', 1000, async () => ++n);
  await cache.wrap('k', 1000, async () => ++n);
  assert.equal(n, 2);
  const c2 = createCache({});
  await c2.wrap('u', 1000, async () => undefined);
  assert.equal(c2.stats().size, 0);
});

test('persisten SQLite: bertahan setelah "restart", clear prefix & purge', async () => {
  const db = openDatabase(':memory:');
  const c = clock();
  const cfg = () => ({ persist: true, staleSec: 5 });
  const a = createCache({ db, now: c.now, getConfig: cfg });
  a.set('gh:user:x', { n: 1 }, 1000);
  a.set('rbx:y', [1, 2], 1000);
  a.set('50%_odd', 'ok', 1000);
  const b = createCache({ db, now: c.now, getConfig: cfg });   // instance baru, memori kosong
  assert.deepEqual(b.get('gh:user:x'), { n: 1 });
  assert.equal(b.stats().persisted, 3);
  assert.equal(b.clear('gh:'), 1);
  assert.equal(createCache({ db, now: c.now, getConfig: cfg }).get('gh:user:x'), undefined);
  assert.equal(b.clear('50%'), 1);                              // LIKE di-escape: % tidak jadi wildcard
  assert.equal(createCache({ db, now: c.now, getConfig: cfg }).get('rbx:y').length, 2);
  c.adv(10_000);
  assert.ok(b.purgeExpired() >= 1);
  assert.equal(b.stats().persisted, 0);
});

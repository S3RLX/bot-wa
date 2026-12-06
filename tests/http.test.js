import './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createHttp, HttpError } from '../src/services/http.js';

const res = (body, status = 200, headers = {}) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status, headers });
const mk = (impl, cfg = { timeoutMs: 100, retries: 2 }) => {
  const waits = [];
  return { waits, http: createHttp({ fetchImpl: impl, getConfig: () => cfg, sleepFn: async (ms) => waits.push(ms) }) };
};

test('sukses & header', async () => {
  let seen;
  const { http } = mk(async (url, init) => { seen = init; return res({ ok: 1 }); });
  assert.deepEqual(await http.post('https://x/y', { a: 1 }), { ok: 1 });
  assert.equal(seen.method, 'POST');
  assert.equal(seen.headers['Content-Type'], 'application/json');
  assert.ok(seen.headers['User-Agent']);
});

test('retry 5xx lalu sukses; 404 tidak di-retry', async () => {
  let n = 0;
  const { http, waits } = mk(async () => (++n < 3 ? res('x', 503) : res({ ok: true })));
  assert.deepEqual(await http.get('https://x'), { ok: true });
  assert.equal(n, 3);
  assert.equal(waits.length, 2);

  let m = 0;
  const b = mk(async () => { m++; return res({ message: 'nf' }, 404); });
  await assert.rejects(b.http.get('https://x'), (e) => e instanceof HttpError && e.status === 404 && e.body.message === 'nf');
  assert.equal(m, 1);
});

test('429 dengan Retry-After kecil di-retry, besar langsung gagal', async () => {
  let n = 0;
  const a = mk(async () => (++n < 2 ? res('', 429, { 'retry-after': '2' }) : res({ ok: 1 })));
  assert.deepEqual(await a.http.get('https://x'), { ok: 1 });
  assert.deepEqual(a.waits, [2000]);
  const b = mk(async () => res('', 429, { 'retry-after': '120' }));
  await assert.rejects(b.http.get('https://x'), (e) => e.status === 429);
});

test('timeout, error jaringan, dan respons bukan JSON', async () => {
  const slow = mk((url, { signal }) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(Object.assign(new Error('abort'), { name: 'AbortError' })))), { timeoutMs: 20, retries: 1 });
  await assert.rejects(slow.http.get('https://x'), (e) => /timeout/i.test(e.userMessage));
  const net = mk(async () => { throw new TypeError('fetch failed'); }, { timeoutMs: 50, retries: 1 });
  await assert.rejects(net.http.get('https://x'), (e) => /terhubung/.test(e.userMessage));
  const bad = mk(async () => res('<html>'));
  await assert.rejects(bad.http.get('https://x'), (e) => /tidak valid/.test(e.userMessage));
});

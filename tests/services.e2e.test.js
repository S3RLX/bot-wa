import { fakeMsg } from './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { compose } from '../src/core/pipeline.js';
import { buildContext } from '../src/core/context.js';
import { middlewares } from '../src/middlewares/index.js';
import { makeApp } from './appFactory.js';
import { fakeFetch } from './fakeApi.js';
import { computeStats } from '../src/services/github.js';

const run = compose(middlewares);
const OWN = { userId: 'o@s.whatsapp.net', senderJids: ['6289999@s.whatsapp.net'] };
let seq = 0;
const send = (app, text, over = {}) => run(buildContext(app, fakeMsg({ text, userId: `u${seq}@s.whatsapp.net`, sender: `u${seq++}@s.whatsapp.net`, ...over })));
const last = (app) => app.sock.sent.filter((s) => !s.content.react).at(-1);
const textOf = (m) => m.content.text ?? m.content.caption;

async function appWith(extra, overrides = {}) {
  const api = fakeFetch(extra);
  const app = await makeApp({ reactOnCommand: 'off', 'antiSpam.enabled': 'off', ...overrides }, api.fetch);
  return { app, api };
}

test('roblox: profil lengkap dikirim sebagai gambar + caption, lalu dilayani dari cache', async () => {
  const { app, api } = await appWith();
  await send(app, '!roblox Builderman');
  const m = last(app);
  assert.equal(m.content.image.url, 'https://tr.rbxcdn.com/head.png');
  const cap = m.content.caption;
  for (const part of ['Builderman', '@builderman', '156', '5.6M', '1.2K', '✔️', 'roblox.com/users/156', '╭──']) assert.ok(cap.includes(part), part);
  const n = api.calls.length;
  await send(app, '!roblox builderman');                       // beda kapitalisasi => cache hit
  assert.equal(api.calls.length, n);
  assert.ok(app.cache.stats().hits >= 2);
});

test('roblox: tidak ketemu, username salah, pencarian, id', async () => {
  const { app } = await appWith();
  await send(app, '!roblox ghost_user_xyz');
  assert.match(textOf(last(app)), /⚠️.*tidak ditemukan/);
  await send(app, '!roblox a!');
  assert.match(textOf(last(app)), /3–20 karakter/);
  await send(app, '!roblox search roblox');
  assert.match(textOf(last(app)), /Fan.*@robloxfan/s);
  await send(app, '!roblox search ab');
  assert.match(textOf(last(app)), /3–50/);
  await send(app, '!roblox id 156');
  assert.ok(last(app).content.caption.includes('Builderman'));
  await send(app, '!roblox id 999999');
  assert.match(textOf(last(app)), /tidak ditemukan/);
});

test('roblox: gambar gagal dikirim => fallback teks', async () => {
  const { app } = await appWith();
  const orig = app.sock.sendMessage;
  app.sock.sendMessage = async (jid, content, opts) => { if (content.image) throw new Error('boom'); return orig(jid, content, opts); };
  await send(app, '!rbx builderman');
  assert.match(textOf(last(app)), /Profil Roblox/);
});

test('github: profil, repos, stats, repo (dengan blok kode), search, find', async () => {
  const { app } = await appWith();
  await send(app, '!gh octocat');
  assert.equal(last(app).content.image.url, 'https://avatars.githubusercontent.com/u/583231');
  for (const p of ['The Octocat', '20K', 'GitHub mascot', 'github.com/octocat']) assert.ok(last(app).content.caption.includes(p), p);

  await send(app, '!gh repos octocat');
  const repos = textOf(last(app));
  assert.ok(repos.includes('Hello-World') && !repos.includes('forked'));        // fork disembunyikan

  await send(app, '!gh stats octocat');
  const st = textOf(last(app));
  assert.ok(st.includes('```') && st.includes('JavaScript') && st.includes('67%'), st);

  await send(app, '!gh repo octocat/Hello-World');
  const repo = textOf(last(app));
  assert.ok(repo.includes('MIT') && repo.includes('demo, hello') && repo.includes('```\ngit clone https://github.com/octocat/Hello-World.git\n```'));

  await send(app, '!gh search octo');
  assert.match(textOf(last(app)), /torvalds/);
  await send(app, '!gh find tool');
  assert.match(textOf(last(app)), /a\/b/);
});

test('github: 404, rate limit, input tidak valid, stale-if-error', async () => {
  const { app } = await appWith();
  await send(app, '!gh nobody-here');
  assert.match(textOf(last(app)), /Tidak ditemukan di GitHub/);
  await send(app, '!gh bad_name!');
  assert.match(textOf(last(app)), /tidak valid/);
  await send(app, '!gh repo salahformat');
  assert.match(textOf(last(app)), /pemilik\/nama/);

  const reset = Math.floor(Date.now() / 1000) + 600;
  const { app: limited } = await appWith((u) => u.includes('/users/') ? new Response('{}', { status: 403, headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': String(reset) } }) : null);
  await send(limited, '!gh someone');
  assert.match(textOf(last(limited)), /Rate limit GitHub habis.*10 menit.*GITHUB_TOKEN/);

  // API down tetapi data lama masih ada di cache => tetap terjawab
  let down = false;
  const { app: flaky } = await appWith((u) => (down && u.includes('/users/octocat') ? new Response('', { status: 503 }) : null), { 'api.retries': '0', 'cache.staleSec': '3600' });
  await send(flaky, '!gh octocat');
  flaky.cache.clear('lb:');
  down = true;
  // paksa kedaluwarsa tanpa menunggu: set ulang dengan TTL negatif lewat entri yang sama
  const entry = flaky.cache.get('gh:user:octocat');
  flaky.cache.set('gh:user:octocat', entry, -1);
  await send(flaky, '!gh octocat');
  assert.match(textOf(last(flaky)), /The Octocat/);
  assert.equal(flaky.cache.stats().stale, 1);
});

test('computeStats mengabaikan fork', () => {
  const s = computeStats([
    { stars: 10, forks: 1, language: 'JS', fork: false, fullName: 'a/1' },
    { stars: 99, forks: 9, language: 'Go', fork: true, fullName: 'a/2' },
    { stars: 5, forks: 0, language: 'JS', fork: false, fullName: 'a/3' },
  ]);
  assert.deepEqual([s.repoCount, s.stars, s.forks], [2, 15, 1]);
  assert.deepEqual(s.languages, [{ label: 'JS', value: 2 }]);
  assert.equal(s.top[0].fullName, 'a/1');
});

test('tools: json, hash, base64, time; tema UI & footer realtime; cache owner', async () => {
  const { app } = await appWith();
  await send(app, '!json {"a":[1,2],"b":{"c":true}}');
  assert.match(textOf(last(app)), /^```\n\{\n  "a": \[/);
  await send(app, '!json {rusak');
  assert.match(textOf(last(app)), /JSON tidak valid/);
  await send(app, '!hash sha256 abc');
  assert.ok(textOf(last(app)).includes('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad'));
  await send(app, '!base64 enc halo dunia');
  assert.ok(textOf(last(app)).includes('aGFsbyBkdW5pYQ=='));
  await send(app, '!base64 dec aGFsbyBkdW5pYQ==');
  assert.ok(textOf(last(app)).includes('halo dunia'));
  await send(app, '!time');
  assert.ok(textOf(last(app)).includes('Asia/Tokyo'));
  await send(app, '!time Mars/Olympus');
  assert.match(textOf(last(app)), /tidak dikenal/);

  await send(app, '!ping');
  assert.ok(textOf(last(app)).startsWith('╭'));
  app.settings.set('ui.theme', 'minimal');
  app.settings.set('ui.footer', 'Dibuat dengan ❤️');
  await send(app, '!ping');
  assert.ok(textOf(last(app)).startsWith('*🏓 Pong!*') && textOf(last(app)).endsWith('_Dibuat dengan ❤️_'));

  await send(app, '!cache', OWN);
  assert.match(textOf(last(app)), /Hit rate/);
  await send(app, '!cache clear gh:', OWN);
  assert.match(textOf(last(app)), /entri dihapus/);
  await send(app, '!help');
  const help = textOf(last(app));
  assert.ok(help.includes('ROBLOX'.toLowerCase()) || help.includes('!roblox'));
  assert.ok(!help.includes('!cache'));                           // owner command disembunyikan
});

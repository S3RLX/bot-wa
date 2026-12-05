import { fakeSock, fakeMsg } from './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Settings } from '../src/config/settings.js';
import { openDatabase } from '../src/database/index.js';
import { createRepositories } from '../src/database/repositories/index.js';
import { loadCommands } from '../src/core/commandLoader.js';
import { createGroupCache } from '../src/services/groupCache.js';
import { createPresence } from '../src/services/presence.js';
import { compose } from '../src/core/pipeline.js';
import { buildContext } from '../src/core/context.js';
import { middlewares } from '../src/middlewares/index.js';

async function makeApp(overrides = {}) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wa-')), 's.json');
  const settings = new Settings(file);
  settings.load();
  settings.set('typing.minMs', '0');
  settings.set('typing.msPerChar', '0');
  settings.set('ownerNumbers', '6289999');
  for (const [k, v] of Object.entries(overrides)) settings.set(k, v);
  const db = openDatabase(':memory:');
  const app = { sock: fakeSock(), connected: true, settings, db, repos: createRepositories(db), groupCache: createGroupCache() };
  app.presence = createPresence(app);
  app.commands = await loadCommands();
  return app;
}
const run = compose(middlewares);
const send = (app, text, over = {}) => run(buildContext(app, fakeMsg({ text, ...over })));
const texts = (app) => app.sock.sent.map((s) => s.content.text).filter(Boolean);

test('semua command ter-load dengan format valid', async () => {
  const app = await makeApp();
  const names = new Set([...app.commands.values()].map((c) => c.name));
  for (const n of ['ping', 'help', 'daily', 'slot', 'remind', 'set', 'logs', 'antilink', 'unban']) assert.ok(names.has(n), n);
  assert.ok(names.size >= 28);
});

test('command berjalan: typing animation, reaksi, auto-read, log DB, statistik', async () => {
  const app = await makeApp({ autoRead: 'commands' });
  await send(app, '!daily');
  assert.match(texts(app).at(-1), /500/);
  assert.deepEqual(app.sock.calls.presence.map((p) => p[0]), ['composing', 'paused']);
  assert.equal(app.sock.calls.subscribe.length, 1);
  assert.equal(app.sock.calls.read.length, 1);                     // centang biru
  assert.deepEqual(app.sock.sent.filter((s) => s.content.react).map((s) => s.content.react.text), ['⏳', '✅']);
  assert.equal(app.repos.messages.count(), 1);
  assert.equal(app.repos.stats.top(1)[0].command, 'daily');
  await send(app, '!daily', { id: 'x' });
});

test('auto-read mengikuti settings secara realtime', async () => {
  const app = await makeApp({ autoRead: 'off' });
  await send(app, '!ping');
  assert.equal(app.sock.calls.read.length, 0);
  app.settings.set('autoRead', 'commands');
  await send(app, 'chat biasa');
  assert.equal(app.sock.calls.read.length, 0);
  await send(app, '!ping', { userId: 'owner@x', senderJids: ['6289999@s.whatsapp.net'] });
  assert.equal(app.sock.calls.read.length, 1);
  app.settings.set('autoRead', 'all');
  await send(app, 'chat biasa');
  assert.equal(app.sock.calls.read.length, 2);
  app.settings.set('typing.enabled', 'off');
  const before = app.sock.calls.presence.length;
  await send(app, '!help', { userId: 'owner@x', senderJids: ['6289999@s.whatsapp.net'] });
  assert.equal(app.sock.calls.presence.length, before); // typing dimatikan realtime
});

test('izin: ownerOnly, mode self, banned, prefix realtime', async () => {
  const app = await makeApp();
  await send(app, '!set typing.enabled off');
  assert.match(texts(app).at(-1), /khusus owner/);
  const owner = { userId: 'o@s.whatsapp.net', senderJids: ['6289999@s.whatsapp.net'] };
  await send(app, '!set typing.enabled off', owner);
  assert.match(texts(app).at(-1), /Berlaku langsung/);
  assert.equal(app.settings.get().typing.enabled, false);

  app.settings.set('mode', 'self');
  const n = app.sock.sent.length;
  await send(app, '!ping');
  assert.equal(app.sock.sent.length, n, 'mode self: non-owner diabaikan');
  app.settings.set('mode', 'public');

  app.settings.set('prefixes', '#');
  await send(app, '!ping', { userId: 'z@s.whatsapp.net', sender: 'z@s.whatsapp.net', from: 'z@s.whatsapp.net' });
  assert.ok(!texts(app).at(-1).includes('Pong'));
  await send(app, '#ping', { userId: 'z@s.whatsapp.net', sender: 'z@s.whatsapp.net', from: 'z@s.whatsapp.net' });
  assert.match(texts(app).at(-1), /Pong/);

  await send(app, '#ban 6281', owner).catch(() => {});
  app.repos.users.touch('bad@s.whatsapp.net', 'Bad', 0);
  app.repos.users.setBanned('bad@s.whatsapp.net', true);
  const m = app.sock.sent.length;
  await send(app, '#ping', { userId: 'bad@s.whatsapp.net', sender: 'bad@s.whatsapp.net', from: 'bad@s.whatsapp.net' });
  assert.equal(app.sock.sent.length, m, 'user banned diabaikan');
});

test('anti-spam, cooldown, leveling, slot, transfer', async () => {
  const app = await makeApp({ 'reactOnCommand': 'off' });
  app.settings.set('antiSpam.maxCommands', '3');
  const u = { userId: 'u@s.whatsapp.net', sender: 'u@s.whatsapp.net', from: 'u@s.whatsapp.net' };
  for (let i = 0; i < 5; i++) await send(app, '!ping', u);
  assert.ok(texts(app).some((t) => /dimute/.test(t)));
  assert.equal(app.repos.users.get('u@s.whatsapp.net').xp > 0, true); // leveling jalan

  const v = { userId: 'v@s.whatsapp.net', sender: 'v@s.whatsapp.net', from: 'v@s.whatsapp.net' };
  await send(app, '!slot 100', v);
  assert.match(texts(app).at(-1), /🎰/);
  const coins = app.repos.users.get('v@s.whatsapp.net').coins;
  assert.ok([0, 150, 500].includes(coins), `saldo tak wajar: ${coins}`); // 100 awal - 100 taruhan + payout
  const w = { userId: 'w@s.whatsapp.net', sender: 'w@s.whatsapp.net', from: 'w@s.whatsapp.net' };
  await send(app, '!slot 999999', w);
  assert.match(texts(app).at(-1), /Taruhan/);
});

test('grup: anti-link menghapus pesan & warn; adminOnly; afk', async () => {
  const app = await makeApp({ 'reactOnCommand': 'off' });
  const G = '120@g.us';
  const member = { from: G, sender: '6282@s.whatsapp.net', userId: '6282@s.whatsapp.net', senderJids: ['6282@s.whatsapp.net'] };
  const admin = { from: G, sender: '6281@s.whatsapp.net', userId: '6281@s.whatsapp.net', senderJids: ['6281@s.whatsapp.net'] };

  await send(app, '!antilink on', member);
  assert.match(texts(app).at(-1), /khusus admin/);
  await send(app, '!antilink on', admin);
  assert.equal(app.repos.groups.get(G).antilink, 1);

  await send(app, 'join https://chat.whatsapp.com/abc', member);
  assert.ok(app.sock.sent.some((s) => s.content.delete), 'pesan dihapus');
  assert.match(texts(app).at(-1), /Peringatan 1\/3/);
  await send(app, 'https://x.com', admin);                       // admin dikecualikan
  assert.equal(app.sock.sent.filter((s) => s.content.delete).length, 1);

  await send(app, '!afk tidur', admin);
  assert.equal(app.repos.users.get('6281@s.whatsapp.net').afk_reason, 'tidur');
  await send(app, 'halo @6281', { ...member, mentions: ['6281@s.whatsapp.net'] });
  assert.match(texts(app).at(-1), /sedang AFK/);
  await send(app, 'aku balik', admin);
  assert.match(texts(app).at(-1), /Selamat datang kembali/);
  assert.equal(app.repos.users.get('6281@s.whatsapp.net').afk_since, null);
});

test('remind menyimpan ke DB dan scheduler mengirim', async () => {
  const { createScheduler } = await import('../src/core/scheduler.js');
  const app = await makeApp({ 'reactOnCommand': 'off' });
  await send(app, '!remind 10m minum obat');
  assert.match(texts(app).at(-1), /Diingatkan/);
  assert.equal(app.repos.reminders.list('6282@s.whatsapp.net').length, 1);
  app.repos.reminders.add('c@s.whatsapp.net', 'u@s.whatsapp.net', 'sekarang!', Date.now() - 1);
  await createScheduler(app).tickReminders();
  assert.ok(texts(app).at(-1).includes('sekarang!'));
  assert.equal(app.repos.reminders.due().length, 0);
});

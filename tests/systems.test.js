import { fakeMsg } from './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Settings } from '../src/config/settings.js';
import { createHealth } from '../src/services/health.js';
import { createMaintenance } from '../src/services/maintenance.js';
import { onCalls } from '../src/events/call.js';
import { makeApp } from './appFactory.js';
import { openDatabase, migrate } from '../src/database/index.js';

test('settings: file rusak dipulihkan dari backup valid terakhir', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wa-')), 's.json');
  const a = new Settings(file); a.load(); a.set('botName', 'BotAman');
  assert.ok(fs.existsSync(`${file}.bak`));
  fs.writeFileSync(file, '{ rusak total');
  const b = new Settings(file); b.load();
  assert.equal(b.get().botName, 'BotAman');
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).botName, 'BotAman');   // file diperbaiki di disk
  fs.rmSync(file);
  const c = new Settings(file); c.load();
  assert.equal(c.get().botName, 'BotAman');                                      // file hilang → dipulihkan
  // key baru otomatis terisi untuk file lama (kompatibilitas)
  fs.writeFileSync(file, JSON.stringify({ botName: 'Lama' }));
  const d = new Settings(file); d.load();
  assert.equal(d.get().call.reject, true);
  assert.equal(d.get().ui.theme, 'fancy');
});

test('migrasi: versi 3 dan data lama tetap utuh', () => {
  const db = openDatabase(':memory:');
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 3);
  for (const t of ['calls', 'workflows', 'cache', 'users']) assert.ok(db.prepare("SELECT name FROM sqlite_master WHERE name = ?").get(t), t);
  migrate(db);                                                                    // idempoten
  assert.equal(db.prepare('PRAGMA user_version').get().user_version, 3);
});

test('health: circuit breaker terbuka, half-open, pulih', async () => {
  const app = await makeApp();
  let t = 1_000_000;
  const hl = createHealth(app, { now: () => t });
  const events = []; app.bus.on('health', (e) => events.push(e.type));
  for (let i = 0; i < 4; i++) hl.failure('slot', new Error('x'));
  assert.equal(hl.isOpen('slot').open, false);
  hl.failure('slot', new Error('terakhir'));
  assert.deepEqual([hl.isOpen('slot').open, hl.isOpen('slot').retryIn], [true, 120]);
  assert.ok(events.includes('breaker-open'));
  t += 121_000;
  assert.deepEqual([hl.isOpen('slot').open, hl.isOpen('slot').halfOpen], [false, true]);
  hl.failure('slot', new Error('masih gagal'));                                   // half-open gagal → langsung terbuka lagi
  assert.equal(hl.isOpen('slot').open, true);
  t += 121_000;
  hl.success('slot');
  assert.equal(hl.isOpen('slot').open, false);
  assert.ok(events.includes('breaker-closed'));
  assert.ok(hl.summary().errorCount >= 6);
});

test('health.heal: laporan lengkap & watchdog', async () => {
  const app = await makeApp();
  let reconnects = 0;
  app.reconnect = async () => { reconnects++; };
  app.health.failure('x', new Error('a'));
  const report = await app.health.heal();
  assert.deepEqual(report.map((r) => r.step), ['Reset circuit breaker', 'Bersihkan cache', 'Muat ulang command', 'Cek database']);
  assert.ok(report.every((r) => r.ok), JSON.stringify(report));
  assert.equal(app.health.summary().lastHeal.ok, true);
  assert.ok(app.commands.size > 30);                                              // command ter-load ulang
  // watchdog: terputus melebihi batas → heal otomatis + reconnect
  let t = 0;
  const hl = createHealth(app, { now: () => t });
  app.connected = false; app.settings.set('health.watchdogMin', '1');
  hl.tick(); t += 30_000; hl.tick();
  assert.equal(reconnects, 0);
  t += 40_000; hl.tick();
  await new Promise((r) => setTimeout(r, 300));
  assert.equal(reconnects, 1);
  app.connected = true;
});

test('maintenance: file sementara lama dihapus, rotasi & tekanan memori', async () => {
  const app = await makeApp();
  fs.writeFileSync(path.join(app.tmpDir, 'baru.bin'), 'x');
  const old = path.join(app.tmpDir, 'lama.bin'); fs.writeFileSync(old, 'x');
  const past = new Date(Date.now() - 3 * 3600_000); fs.utimesSync(old, past, past);
  app.cache.set('k', 1, 60_000);
  app.settings.set('maintenance.maxRssMb', '1');                                  // paksa "tekanan memori"
  const r = await createMaintenance(app).run();
  assert.ok(r.ok, JSON.stringify(r.report));
  assert.ok(fs.existsSync(path.join(app.tmpDir, 'baru.bin')) && !fs.existsSync(old));
  assert.match(r.report.find((x) => x.step === 'Tekanan memori').detail, /⚠️/);
  assert.equal(app.cache.get('k'), undefined);                                    // cache dibuang saat tekanan memori
  assert.equal(app.cache.trimPersisted(0) >= 0, true);
});

const call = (over = {}) => ({ id: 'CALL1', from: '6285@s.whatsapp.net', chatId: '6285@s.whatsapp.net', status: 'offer', isVideo: false, ...over });

test('panggilan: ditolak, diberi pesan, dicatat, owner dikecualikan, blokir berulang', async () => {
  const app = await makeApp();
  const emitted = []; app.bus.on('call', (e) => emitted.push(e));
  await onCalls(app, [call()]);
  assert.deepEqual(app.sock.calls.reject, [['CALL1', '6285@s.whatsapp.net']]);
  assert.match(app.sock.sent.at(-1).content.text, /tidak menerima panggilan/);
  assert.equal(app.repos.calls.total(), 1);
  assert.equal(emitted.length, 1);

  await onCalls(app, [call({ id: 'C2' })]);                                        // panggilan beruntun: ditolak, tapi pesan tidak diulang
  assert.equal(app.sock.calls.reject.length, 2);
  assert.equal(app.sock.sent.length, 1);

  await onCalls(app, [call({ id: 'C3', status: 'ringing' }), call({ id: 'C4', status: 'timeout' })]);
  assert.equal(app.sock.calls.reject.length, 2);                                   // hanya status "offer"

  await onCalls(app, [call({ id: 'O1', from: '6289999@s.whatsapp.net' })]);       // owner
  assert.equal(app.sock.calls.reject.length, 2);
  assert.equal(app.repos.calls.recent(1)[0].action, 'allowed');

  app.settings.set('call.block', 'on'); app.settings.set('call.blockAfter', '3');
  await onCalls(app, [call({ id: 'C5' })]);
  assert.deepEqual(app.sock.calls.block, [['6285@s.whatsapp.net', 'block']]);

  app.settings.set('call.reject', 'off');
  await onCalls(app, [call({ id: 'C6', from: '6286@s.whatsapp.net' })]);
  assert.equal(app.sock.calls.reject.length, 3);                                   // tidak bertambah saat dimatikan realtime
});

test('panggilan: kegagalan rejectCall tercatat tanpa crash', async () => {
  const app = await makeApp();
  app.sock.rejectCall = async () => { throw new Error('socket closed'); };
  await onCalls(app, [call({ from: '6287@s.whatsapp.net', chatId: undefined })]);
  assert.equal(app.repos.calls.recent(1)[0].action, 'failed');
  assert.ok(app.health.summary().errors.some((e) => e.source === 'call'));
});

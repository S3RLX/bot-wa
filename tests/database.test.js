import './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { openDatabase } from '../src/database/index.js';
import { createRepositories } from '../src/database/repositories/index.js';

const setup = () => createRepositories(openDatabase(':memory:'));

test('users: touch, xp, ranking, top', () => {
  const r = setup();
  const u = r.users.touch('a@s.whatsapp.net', 'Andi', 100);
  assert.equal(u.coins, 100);
  assert.equal(r.users.touch('a@s.whatsapp.net', '', 100).messages, 2);
  assert.equal(r.users.get('a@s.whatsapp.net').name, 'Andi'); // nama kosong tidak menimpa
  r.users.touch('b@s.whatsapp.net', 'Budi', 100);
  r.users.addXp('b@s.whatsapp.net', 50);
  assert.equal(r.users.rank('a@s.whatsapp.net'), 2);
  assert.equal(r.users.top('xp', 5)[0].name, 'Budi');
  assert.throws(() => r.users.top('name; DROP TABLE users', 5));
});

test('economy: daily atomik, spend, transfer', () => {
  const r = setup();
  r.users.touch('a', 'A', 100); r.users.touch('b', 'B', 0);
  const day = 86_400_000, now = Date.now();
  const c1 = r.users.claimDaily('a', 500, day, now);
  assert.deepEqual([c1.ok, c1.reward, c1.streak], [true, 500, 1]);
  assert.equal(r.users.claimDaily('a', 500, day, now + 1000).ok, false);
  const c2 = r.users.claimDaily('a', 500, day, now + day + 1);   // berturut-turut => streak 2, bonus +50
  assert.deepEqual([c2.ok, c2.reward, c2.streak], [true, 550, 2]);
  const c3 = r.users.claimDaily('a', 500, day, now + day * 5);   // terlambat => streak reset
  assert.deepEqual([c3.reward, c3.streak], [500, 1]);
  assert.equal(r.users.claimDaily('tidakada', 500, day, now).ok, false);
  assert.equal(r.users.get('a').coins, 100 + 500 + 550 + 500);
  assert.equal(r.users.spend('b', 1), false);
  assert.equal(r.users.transfer('a', 'b', 300), 'ok');
  assert.equal(r.users.get('b').coins, 300);
  assert.equal(r.users.transfer('a', 'b', 99999), 'insufficient');
  assert.throws(() => r.users.transfer('a', 'tidakada', 10));
  assert.equal(r.users.get('a').coins, 1350); // rollback saat penerima tidak ada
});

test('afk, ban, groups, warnings', () => {
  const r = setup();
  r.users.touch('a', 'A', 0);
  r.users.setAfk('a', 'makan');
  assert.equal(r.users.findAfk(['a', 'x'])[0].afk_reason, 'makan');
  r.users.setAfk('a', null);
  assert.equal(r.users.findAfk(['a']).length, 0);
  assert.equal(r.users.setBanned('a', true), true);
  assert.equal(r.users.get('a').banned, 1);

  assert.equal(r.groups.ensure('g@g.us').antilink, 0);
  r.groups.setFlag('g@g.us', 'antilink', true);
  assert.equal(r.groups.get('g@g.us').antilink, 1);
  assert.throws(() => r.groups.setFlag('g@g.us', 'x; --', true));
  assert.equal(r.groups.warn('g@g.us', 'a'), 1);
  assert.equal(r.groups.warn('g@g.us', 'a'), 2);
  r.groups.resetWarn('g@g.us', 'a');
  assert.equal(r.groups.warn('g@g.us', 'a'), 1);
});

test('messages log + purge, stats, reminders', () => {
  const r = setup();
  r.messages.log({ chat: 'c', sender: 's', text: 'lama', ts: 1000 });
  r.messages.log({ chat: 'c', sender: 's', text: 'baru', ts: Date.now() });
  assert.equal(r.messages.count(), 2);
  assert.equal(r.messages.recent(1)[0].text, 'baru');
  assert.equal(r.messages.purgeOlderThan(5000), 1);
  r.stats.record('ping'); r.stats.record('ping'); r.stats.record('ping', false);
  assert.deepEqual({ ...r.stats.top(1)[0] }, { command: 'ping', uses: 3, errors: 1 });

  const id = r.reminders.add('c', 'u', 'minum', 1000, 0);
  assert.equal(r.reminders.due(500).length, 0);
  assert.equal(r.reminders.due(2000).length, 1);
  for (let i = 0; i < 5; i++) r.reminders.markFailed(id);
  assert.equal(r.reminders.due(2000).length, 0); // menyerah setelah 5 percobaan
  const id2 = r.reminders.add('c', 'u', 'x', 1, 0);
  assert.equal(r.reminders.remove(id2, 'orang-lain'), false);
  assert.equal(r.reminders.remove(id2, 'u'), true);
});

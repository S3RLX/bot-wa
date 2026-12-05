import './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/lib/calc.js';
import { parseDuration, formatDuration, sameUser, parseToggle } from '../src/lib/utils.js';
import { levelFromXp, xpForLevel } from '../src/lib/leveling.js';
import { SpamGuard, Cooldowns } from '../src/lib/rateLimiter.js';
import { compose } from '../src/core/pipeline.js';
import { parseCommand } from '../src/core/context.js';

test('calc', () => {
  assert.equal(calculate('2+3*4'), 14);
  assert.equal(calculate('(2+3)*4'), 20);
  assert.equal(calculate('-2^2'), -4);
  assert.equal(calculate('2^3^2'), 512);
  assert.equal(calculate('10/4'), 2.5);
  assert.throws(() => calculate('1/0'), /nol/);
  assert.throws(() => calculate('process.exit()'), /tidak valid/);
  assert.throws(() => calculate('(1+2'), /Kurung/);
  assert.throws(() => calculate('9^9^9^9'), /terhingga/);
});

test('durasi, toggle, jid', () => {
  assert.equal(parseDuration('1h30m'), 5_400_000);
  assert.equal(parseDuration('abc'), null);
  assert.equal(parseDuration('0m'), null);
  assert.equal(formatDuration(3725), '1j 2m 5d');
  assert.equal(parseToggle('ON'), true);
  assert.equal(parseToggle('x'), null);
  assert.ok(sameUser(['628:5@s.whatsapp.net'], ['628@s.whatsapp.net']));
  assert.ok(!sameUser(['1@lid'], ['2@lid']));
});

test('leveling konsisten', () => {
  for (let l = 1; l < 30; l++) assert.equal(levelFromXp(xpForLevel(l)), l);
  assert.equal(levelFromXp(xpForLevel(5) - 1), 4);
});

test('SpamGuard & Cooldowns', () => {
  const g = new SpamGuard();
  const cfg = { maxCommands: 3, windowSec: 10, muteSec: 60 };
  const t = 1_000_000;
  for (let i = 0; i < 3; i++) assert.equal(g.check('u', cfg, t + i).blocked, false);
  const r = g.check('u', cfg, t + 4);
  assert.deepEqual([r.blocked, r.justMuted], [true, true]);
  assert.equal(g.check('u', cfg, t + 5000).justMuted, false);
  assert.equal(g.check('u', cfg, t + 61_000).blocked, false);
  const c = new Cooldowns();
  assert.equal(c.use('k', 3000, 0), 0);
  assert.equal(c.use('k', 3000, 1000), 2);
  assert.equal(c.use('k', 3000, 3001), 0);
});

test('pipeline compose & parseCommand', async () => {
  const order = [];
  await compose([
    async (c, n) => { order.push(1); await n(); order.push(4); },
    async (c, n) => { order.push(2); await n(); },
    async () => { order.push(3); },
  ])({});
  assert.deepEqual(order, [1, 2, 3, 4]);
  await assert.rejects(compose([async (c, n) => { await n(); await n(); }])({}), /lebih dari sekali/);
  const p = parseCommand('!!remind 10m  minum\nobat', ['!', '!!']);
  assert.equal(p.prefix, '!!');
  assert.equal(p.name, 'remind');
  assert.deepEqual(p.args, ['10m', 'minum', 'obat']);
  assert.equal(parseCommand('halo', ['!']), null);
  assert.equal(parseCommand('!', ['!']), null);
});

import './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Settings, normalize, DEFAULTS } from '../src/config/settings.js';

const tmp = () => path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wa-')), 'settings.json');

test('normalize: default valid & deteksi tipe salah', () => {
  assert.deepEqual(normalize({}).errors, []);
  const r = normalize({ mode: 'aneh', typing: { enabled: 'ya' }, defaultCooldown: -1 });
  assert.equal(r.errors.length, 3);
  assert.equal(r.value.mode, DEFAULTS.mode);
});

test('load membuat file default & set() menulis + emit change', () => {
  const file = tmp();
  const s = new Settings(file);
  s.load();
  assert.ok(fs.existsSync(file));
  let changed;
  s.on('change', (_n, _p, keys) => (changed = keys));
  s.set('typing.enabled', 'off');
  assert.equal(s.get().typing.enabled, false);
  assert.deepEqual(changed, ['typing.enabled']);
  s.set('prefixes', '#,$');
  assert.deepEqual(s.get().prefixes, ['#', '$']);
  assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).typing.enabled, false);
  assert.throws(() => s.set('tidakada', '1'), /tidak dikenal/);
  assert.throws(() => s.set('mode', 'xxx'), /salah satu/);
  assert.throws(() => s.set('autoRead', 'xxx'));
  assert.equal(s.get().autoRead, 'commands');
});

test('hot reload: edit file langsung berlaku tanpa restart', async () => {
  const file = tmp();
  const s = new Settings(file);
  s.load();
  s.watch();
  const changed = new Promise((res) => s.on('change', (n) => res(n)));
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  raw.autoRead = 'all';
  raw.botName = 'BotBaru';
  fs.writeFileSync(file, JSON.stringify(raw));
  const next = await Promise.race([changed, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000))]);
  assert.equal(next.autoRead, 'all');
  assert.equal(s.get().botName, 'BotBaru');

  // JSON rusak tidak merusak config yang berjalan
  fs.writeFileSync(file, '{ rusak');
  await new Promise((r) => setTimeout(r, 500));
  assert.equal(s.get().botName, 'BotBaru');
  s.close();
});

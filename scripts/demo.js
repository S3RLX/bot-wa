// Demo dashboard dengan data contoh (tanpa WhatsApp): npm run demo
import './../src/lib/checkNode.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Settings } from '../src/config/settings.js';
import { openDatabase } from '../src/database/index.js';
import { loadCommands } from '../src/core/commandLoader.js';
import { createApp } from '../src/core/createApp.js';
import { createDashboard } from '../src/dashboard/server.js';
import { setLogSink } from '../src/lib/logger.js';
import { fakeSock } from '../tests/helpers.js';

const port = Number(process.env.DEMO_PORT || 3111);
const token = process.env.DEMO_TOKEN || 'demo-token-123456789';
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-demo-'));
const settings = new Settings(path.join(tmp, 'settings.json'));
settings.load();
settings.set('botName', 'DemoBot');
const app = createApp({ settings, db: openDatabase(':memory:') });
app.sock = fakeSock();
app.connected = true;
app.commands = await loadCommands();
setLogSink((e) => app.bus.emit('log', e));

const names = ['Andi', 'Budi', 'Citra', 'Dewi', 'Eko', 'Fajar', 'Gita', 'Hana', 'Indra', 'Joko'];
names.forEach((n, i) => {
  const jid = `62812000000${i}@s.whatsapp.net`;
  app.repos.users.touch(jid, n, 100);
  app.repos.users.addXp(jid, 40 + i * 230);
  app.repos.users.addCoins(jid, i * 310);
  for (let k = 0; k < i * 3; k++) app.repos.users.incCommands(jid);
});
app.repos.users.setBanned('628120000009@s.whatsapp.net', true);
app.repos.users.setAfk('628120000003@s.whatsapp.net', 'makan siang');
['1203630000001', '1203630000002', '1203630000003'].forEach((g, i) => { const j = `${g}@g.us`; app.repos.groups.ensure(j); app.repos.groups.setFlag(j, 'antilink', i !== 1); app.repos.groups.setFlag(j, 'welcome', i === 0); });
const texts = ['halo bot', '!help', 'siapa yang online?', '!daily', 'mantap 🔥', '!sticker', '!gh octocat', 'makasih ya', '!slot 100', 'rapat jam 8'];
for (let i = 0; i < 40; i++) app.repos.messages.log({ chat: i % 3 ? '1203630000001@g.us' : '628120000001@s.whatsapp.net', sender: `62812000000${i % 10}@s.whatsapp.net`, pushName: names[i % 10], type: 'conversation', text: texts[i % texts.length], isGroup: i % 3 !== 0, isCommand: texts[i % texts.length].startsWith('!'), ts: Date.now() - i * 90_000 });
['!help', '!daily', '!sticker', '!gh', '!slot', '!roblox', '!ping'].forEach((c, i) => { for (let k = 0; k < 40 - i * 5; k++) app.repos.stats.record(c.slice(1), k % 17 !== 0); });
for (let i = 0; i < 6; i++) app.repos.calls.add({ callId: `c${i}`, jid: `62813000000${i % 3}@s.whatsapp.net`, isVideo: i % 4 === 0, action: i === 5 ? 'blocked' : 'rejected', ts: Date.now() - i * 3_600_000 * 2 });
for (let i = 0; i < 6; i++) app.health.failure('sticker', new Error('ffmpeg gagal: contoh error demo'));
app.health.record('demo', new Error('Contoh error untuk tampilan dashboard'));
app.cache.set('gh:user:octocat', { a: 1 }, 60_000);
app.cache.get('gh:user:octocat'); app.cache.get('nope');

const wave = (base, amp, phase) => Array.from({ length: 60 }, (_, i) => Math.max(0, Math.round(base + amp * Math.sin(i / 5 + phase) + Math.random() * amp * 0.6)));
app.metrics.series = (name) => ({ messages: wave(14, 10, 0), commands: wave(5, 4, 1), errors: wave(0.6, 1, 2).map((v) => (v > 1 ? 1 : 0)), calls: wave(0.4, 1, 3).map((v) => (v > 1 ? 1 : 0)), workflows: wave(1, 1, 4) }[name] ?? []);

const graphs = [
  ['Auto-reply sapaan', { nodes: [
    { id: 'a1', type: 'trigger.message', x: 40, y: 60, data: { mode: 'contains', pattern: 'halo', scope: 'any', cooldownSec: 10 } },
    { id: 'a2', type: 'cond.time', x: 330, y: 60, data: { from: 5, to: 12 } },
    { id: 'a3', type: 'act.reply', x: 640, y: 20, data: { text: 'Selamat pagi {{msg.pushName}}! ☀️', quote: true } },
    { id: 'a4', type: 'act.reply', x: 640, y: 190, data: { text: 'Halo {{msg.pushName}}! 👋', quote: true } },
  ], edges: [{ id: 'e1', from: 'a1', fromPort: 'out', to: 'a2' }, { id: 'e2', from: 'a2', fromPort: 'true', to: 'a3' }, { id: 'e3', from: 'a2', fromPort: 'false', to: 'a4' }] }, true],
  ['Sambut anggota baru', { nodes: [{ id: 'b1', type: 'trigger.groupJoin', x: 40, y: 60, data: { action: 'add' } }, { id: 'b2', type: 'act.sendTo', x: 340, y: 60, data: { jid: '', text: 'Selamat datang! 🎉' } }], edges: [{ id: 'e1', from: 'b1', fromPort: 'out', to: 'b2' }] }, true],
];
for (const [name, g, on] of graphs) { const id = app.repos.workflows.create(name, g); app.repos.workflows.update(id, { enabled: on }); }
app.workflows.invalidate();

const dash = createDashboard(app, { host: '127.0.0.1', port, token, dataDir: tmp });
await dash.start();
const kinds = [() => app.bus.emit('message', { chat: 'x', name: names[Math.floor(Math.random() * 10)], text: texts[Math.floor(Math.random() * texts.length)], isGroup: Math.random() > 0.4, isCommand: false, ts: Date.now() }), () => app.bus.emit('command', { name: 'help', ok: true, ms: 12 + Math.floor(Math.random() * 40), user: 'Andi' })];
setInterval(() => kinds[Math.floor(Math.random() * 2)](), 2500);
setInterval(() => app.bus.emit('log', { level: ['info', 'info', 'warn'][Math.floor(Math.random() * 3)], time: Date.now(), msg: 'Aktivitas demo: pesan diproses' }), 3000);
for (const l of ['Terhubung sebagai 628123456789:1@s.whatsapp.net', '38 command dimuat', 'Dashboard demo siap']) app.bus.emit('log', { level: 'info', time: Date.now(), msg: l });
console.log(`Demo dashboard: ${dash.url}  (token: ${token})`);

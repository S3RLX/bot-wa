import './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeApp } from './appFactory.js';
import { createWorkflowEngine, validateGraph } from '../src/services/workflow/engine.js';
import { NODE_TYPES, nodeCatalog } from '../src/services/workflow/nodes.js';

const N = (id, type, data = {}, x = 0, y = 0) => ({ id, type, x, y, data });
const E = (from, to, fromPort = 'out') => ({ id: `${from}-${to}-${fromPort}`, from, to, fromPort });
const sent = (app) => app.sock.sent.map((s) => s.content.text).filter(Boolean);
const msgEv = (over = {}) => ({ type: 'message', text: 'halo bot', pushName: 'Budi', chat: 'c@s.whatsapp.net', isGroup: false, isOwner: false, userId: 'u@s.whatsapp.net', ...over });

async function withWf(graph, { enabled = true, overrides } = {}) {
  const app = await makeApp(overrides);
  app.repos.users.touch('u@s.whatsapp.net', 'Budi', 100);
  const id = app.repos.workflows.create('uji', graph);
  app.repos.workflows.update(id, { enabled });
  app.workflows.invalidate();
  return { app, id };
}

test('katalog node & validateGraph', () => {
  const cat = nodeCatalog();
  assert.ok(cat.length >= 18 && cat.every((n) => n.title && n.fields && !('run' in n) && !('match' in n)));
  assert.deepEqual(validateGraph({ nodes: [], edges: [] }), []);
  const bad = validateGraph({ nodes: [N('a', 'trigger.message'), N('a', 'xx.yy'), { id: 'b c', type: 'act.reply', x: 1, y: 1 }, N('d', 'act.reply', 'bukan object')], edges: [{ id: 'e', from: 'a', to: 'zzz' }] });
  assert.ok(bad.some((e) => /ganda/.test(e)) && bad.some((e) => /tidak dikenal/.test(e)) && bad.some((e) => /ID node tidak valid/.test(e)) && bad.some((e) => /tidak ada/.test(e)), bad.join('|'));
  const g = { nodes: [N('t', 'trigger.message'), N('r', 'act.reply')], edges: [E('r', 't'), E('t', 'r', 'true'), E('t', 't')] };
  const errs = validateGraph(g);
  assert.ok(errs.some((e) => /tidak punya input/.test(e)) && errs.some((e) => /keluaran "true"/.test(e)) && errs.some((e) => /dirinya sendiri/.test(e)), errs.join('|'));
  assert.ok(validateGraph({ nodes: Array.from({ length: 101 }, (_, i) => N(`n${i}`, 'act.stop')), edges: [] })[0].includes('100'));
  assert.ok(validateGraph({ nodes: [N('a', 'act.log', { text: 'x'.repeat(11_000) })], edges: [] }).some((e) => /terlalu besar/.test(e)));
});

test('dispatch: trigger cocok → kondisi bercabang → balasan bertemplate', async () => {
  const { app } = await withWf({
    nodes: [N('t', 'trigger.message', { mode: 'contains', pattern: 'HALO', cooldownSec: 0 }), N('c', 'cond.is', { check: 'group' }), N('g', 'act.reply', { text: 'Grup {{msg.pushName}}' }), N('p', 'act.reply', { text: 'Pribadi {{msg.pushName}} koin={{user.coins}}' })],
    edges: [E('t', 'c'), E('c', 'g', 'true'), E('c', 'p', 'false')],
  });
  await app.workflows.dispatch(msgEv());
  assert.deepEqual(sent(app), ['Pribadi Budi koin=100']);
  await app.workflows.dispatch(msgEv({ isGroup: true, chat: 'g@g.us' }));
  assert.equal(sent(app).at(-1), 'Grup Budi');
  await app.workflows.dispatch(msgEv({ text: 'selamat pagi' }));                  // tidak cocok
  assert.equal(sent(app).length, 2);
  assert.equal(app.repos.workflows.get(1).runs, 2);
  assert.equal(app.workflows.history()[0].ok, true);
});

test('trigger: command kustom, groupJoin, scope, regex aman, workflow nonaktif', async () => {
  const { app } = await withWf({
    nodes: [N('a', 'trigger.command', { name: '!Promo', cooldownSec: 0 }), N('ra', 'act.reply', { text: 'promo {{event.args}}' }),
      N('b', 'trigger.groupJoin', { action: 'add' }), N('rb', 'act.sendTo', { jid: '', text: 'welcome' }),
      N('c', 'trigger.message', { mode: 'regex', pattern: '^(a+)+$', scope: 'group', cooldownSec: 0 }), N('rc', 'act.reply', { text: 'regex' }),
      N('d', 'trigger.message', { mode: 'regex', pattern: '(', cooldownSec: 0 }), N('rd', 'act.reply', { text: 'rusak' })],
    edges: [E('a', 'ra'), E('b', 'rb'), E('c', 'rc'), E('d', 'rd')],
  });
  await app.workflows.dispatch({ ...msgEv(), type: 'command', command: 'promo', args: 'diskon 50%', text: '!promo diskon 50%' });
  assert.equal(sent(app).at(-1), 'promo diskon 50%');
  await app.workflows.dispatch({ type: 'groupJoin', action: 'add', chat: 'g@g.us', userId: 'x@s.whatsapp.net' });
  assert.deepEqual([app.sock.sent.at(-1).jid, app.sock.sent.at(-1).content.text], ['g@g.us', 'welcome']);
  await app.workflows.dispatch({ type: 'groupJoin', action: 'remove', chat: 'g@g.us' });
  const n = app.sock.sent.length;
  await app.workflows.dispatch(msgEv({ text: 'aaaa', isGroup: false }));         // scope=group, pesan pribadi → tidak jalan
  await app.workflows.dispatch(msgEv({ text: 'aaaa', isGroup: true }));
  assert.equal(app.sock.sent.length, n + 1);
  assert.equal(app.sock.sent.at(-1).content.text, 'regex');
  assert.ok(!sent(app).includes('rusak'));                                         // regex tidak valid tidak pernah cocok

  const off = await withWf({ nodes: [N('t', 'trigger.message', { mode: 'any' }), N('r', 'act.reply', { text: 'x' })], edges: [E('t', 'r')] }, { enabled: false });
  await off.app.workflows.dispatch(msgEv());
  assert.equal(sent(off.app).length, 0);
});

test('cooldown per chat & pengaturan workflows.enabled realtime', async () => {
  const { app } = await withWf({ nodes: [N('t', 'trigger.message', { mode: 'any', cooldownSec: 60 }), N('r', 'act.reply', { text: 'ok' })], edges: [E('t', 'r')] });
  await app.workflows.dispatch(msgEv()); await app.workflows.dispatch(msgEv());
  assert.equal(sent(app).length, 1);
  await app.workflows.dispatch(msgEv({ chat: 'lain@s.whatsapp.net' }));          // chat lain punya cooldown sendiri
  assert.equal(sent(app).length, 2);
  app.settings.set('workflows.enabled', 'off');
  await app.workflows.dispatch(msgEv({ chat: 'baru@s.whatsapp.net' }));
  assert.equal(sent(app).length, 2);
});

test('aksi: variabel, bandingkan, coins, delay dibatasi, http (disuntik), log', async () => {
  const slept = [];
  const { app } = await withWf({ nodes: [], edges: [] });
  const eng = createWorkflowEngine({ app, sleepFn: async (ms) => slept.push(ms), fetchJson: async (url) => ({ text: `data dari ${url}`, n: 7 }) });
  app.repos.workflows.create('x', {
    nodes: [N('t', 'trigger.message', { mode: 'any', cooldownSec: 0 }), N('v', 'act.setVar', { name: 'sapa', value: 'Hai {{msg.pushName}}' }), N('h', 'act.http', { url: 'https://api.test/q?x={{msg.text|upper}}', saveAs: 'api' }),
      N('d', 'act.delay', { ms: 999_999 }), N('k', 'cond.var', { left: '{{api.n}}', op: 'gt', right: '5' }), N('c', 'act.coins', { amount: 25 }), N('r', 'act.reply', { text: '{{sapa}} | {{api.text}}' }), N('no', 'act.reply', { text: 'tidak' })],
    edges: [E('t', 'v'), E('v', 'h'), E('h', 'd'), E('d', 'k'), E('k', 'c', 'true'), E('k', 'no', 'false'), E('c', 'r')],
  });
  app.repos.workflows.update(2, { enabled: true });
  app.workflows.invalidate();
  const eng2 = createWorkflowEngine({ app, sleepFn: async (ms) => slept.push(ms), fetchJson: async (url) => ({ text: `data dari ${url}`, n: 7 }) });
  const [run] = await eng2.dispatch(msgEv());
  assert.ok(run.ok, run.error);
  assert.equal(sent(app).at(-1), 'Hai Budi | data dari https://api.test/q?x=HALO BOT');
  assert.deepEqual(slept, [10_000]);                                               // delay dibatasi 10 dtk
  assert.equal(app.repos.users.get('u@s.whatsapp.net').coins, 125);
  assert.ok(!sent(app).includes('tidak'));
});

test('proteksi: loop dihentikan, node error dilaporkan, coins ekstrem ditolak', async () => {
  const loop = { nodes: [N('t', 'trigger.message', { mode: 'any', cooldownSec: 0 }), N('s', 'act.setVar', { name: 'a', value: '1' }), N('k', 'cond.var', { left: '1', op: 'equals', right: '1' })], edges: [E('t', 's'), E('s', 'k'), E('k', 's', 'true')] };
  const { app } = await withWf(loop);
  const [r] = await app.workflows.dispatch(msgEv());
  assert.equal(r.ok, false);
  assert.match(r.error, /terlalu sering|Batas/);
  assert.ok(r.steps <= 41);

  const bad = await withWf({ nodes: [N('t', 'trigger.message', { mode: 'any', cooldownSec: 0 }), N('c', 'act.coins', { amount: 999_999 }), N('r', 'act.reply', { text: 'tak sampai' })], edges: [E('t', 'c'), E('c', 'r')] });
  const [r2] = await bad.app.workflows.dispatch(msgEv());
  assert.equal(r2.ok, false);
  assert.match(r2.error, /Jumlah coins/);
  assert.equal(r2.trace.at(-1).ok, false);
  assert.equal(sent(bad.app).length, 0);
  assert.equal(bad.app.repos.users.get('u@s.whatsapp.net').coins, 100);

  const img = await withWf({ nodes: [N('t', 'trigger.message', { mode: 'any', cooldownSec: 0 }), N('i', 'act.image', { url: 'http://tidak-aman.test/x.png' })], edges: [E('t', 'i')] });
  const [r3] = await img.app.workflows.dispatch(msgEv());
  assert.match(r3.error, /https/);
  const jid = await withWf({ nodes: [N('t', 'trigger.message', { mode: 'any', cooldownSec: 0 }), N('s', 'act.sendTo', { jid: 'x; DROP', text: 'a' })], edges: [E('t', 's')] });
  assert.match((await jid.app.workflows.dispatch(msgEv()))[0].error, /JID/);
});

test('test() dry-run: efek disimulasikan, tidak terkirim; jadwal & event lain', async () => {
  const app = await makeApp({ 'workflows.allowHttp': 'off' });
  const graph = { nodes: [N('t', 'trigger.message', { mode: 'contains', pattern: 'halo' }), N('r', 'act.reply', { text: 'Hai {{msg.pushName}} ({{user.coins}})' }), N('x', 'act.react', { emoji: '🔥' }), N('s', 'trigger.schedule', { everyMin: 5, chat: 'g@g.us' }), N('m', 'act.sendTo', { jid: '{{event.type}} x@g.us', text: 'tik' })], edges: [E('t', 'r'), E('r', 'x'), E('s', 'm')] };
  const res = await app.workflows.test(graph, { text: 'halo', pushName: 'Ani' });
  assert.equal(res.matched, 1);
  assert.deepEqual(res.runs[0].effects.map((e) => e.kind), ['reply', 'react']);
  assert.equal(res.runs[0].effects[0].args[0], 'Hai Ani (100)');
  assert.equal(app.sock.sent.length, 0);                                           // tidak ada pesan nyata
  assert.equal((await app.workflows.test(graph, { text: 'selamat siang' })).matched, 0);
  const sch = await app.workflows.test(graph, { type: 'schedule' });
  assert.equal(sch.matched, 1);
  assert.equal(sch.runs[0].ok, false);                                             // jid template tidak valid → dilaporkan
  await assert.rejects(app.workflows.test({ nodes: [N('a', 'bukan.tipe')], edges: [] }), /tidak valid/);
});

test('schedule: tickSchedules menjalankan trigger setelah interval', async () => {
  const { app } = await withWf({ nodes: [N('s', 'trigger.schedule', { everyMin: 1, chat: 'g@g.us' }), N('m', 'act.sendTo', { jid: '', text: 'pengumuman' })], edges: [E('s', 'm')] });
  let t = 1_000_000;
  const eng = createWorkflowEngine({ app, now: () => t });
  await eng.tickSchedules();                                                       // tick pertama hanya menandai waktu
  assert.equal(sent(app).length, 0);
  t += 61_000;
  await eng.tickSchedules(); await eng.idle();
  assert.deepEqual([app.sock.sent.at(-1).jid, app.sock.sent.at(-1).content.text], ['g@g.us', 'pengumuman']);
  t += 10_000; await eng.tickSchedules();
  assert.equal(sent(app).length, 1);                                               // belum jatuh tempo lagi
  assert.ok(Object.keys(NODE_TYPES).length >= 18);
});

test('middleware: pesan nyata di pipeline memicu workflow (non-blocking) & ctx.reply', async () => {
  const { buildContext } = await import('../src/core/context.js');
  const { compose } = await import('../src/core/pipeline.js');
  const { middlewares } = await import('../src/middlewares/index.js');
  const { fakeMsg } = await import('./helpers.js');
  const { app } = await withWf({ nodes: [N('t', 'trigger.message', { mode: 'contains', pattern: 'promo', cooldownSec: 0 }), N('r', 'act.reply', { text: 'Ada promo, {{msg.pushName}}!' })], edges: [E('t', 'r')] }, { overrides: { 'antiSpam.enabled': 'off' } });
  await compose(middlewares)(buildContext(app, fakeMsg({ text: 'ada promo?', from: 'u@s.whatsapp.net', userId: 'u@s.whatsapp.net', sender: 'u@s.whatsapp.net' })));
  await app.workflows.idle();
  assert.equal(sent(app).at(-1), 'Ada promo, Tester!');
  assert.ok(app.sock.sent.at(-1).opts?.quoted);                                    // dibalas lewat ctx.reply (mengutip pesan)
});

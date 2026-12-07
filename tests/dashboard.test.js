import './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { makeApp } from './appFactory.js';
import { createDashboard, resolveToken } from '../src/dashboard/server.js';
import { matchRoute, createApi } from '../src/dashboard/api.js';

const TOKEN = 'token-uji-1234567890abcdef';

async function boot(overrides) {
  const app = await makeApp(overrides);
  const dash = createDashboard(app, { host: '127.0.0.1', port: 0, token: TOKEN, dataDir: fs.mkdtempSync(path.join(os.tmpdir(), 'wa-d-')), quiet: true });
  await dash.start();
  const call = async (method, p, { body, cookie, headers = {} } = {}) => {
    const res = await fetch(dash.url + p, { method, headers: { ...(body ? { 'Content-Type': 'application/json' } : {}), ...(method !== 'GET' ? { 'X-Requested-With': 'dashboard' } : {}), ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    let json; try { json = JSON.parse(text); } catch { json = null; }
    return { status: res.status, json, text, headers: res.headers };
  };
  const login = async () => (await call('POST', '/api/login', { body: { token: TOKEN } })).headers.get('set-cookie').split(';')[0];
  return { app, dash, call, login };
}

test('token: dibuat sekali, disimpan 0600, env menang', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'wa-t-'));
  const t1 = resolveToken({ dataDir: dir });
  assert.ok(t1.length >= 24);
  assert.equal(resolveToken({ dataDir: dir }), t1);
  assert.equal(fs.statSync(path.join(dir, 'dashboard.token')).mode & 0o777, 0o600);
  assert.equal(resolveToken({ token: 'dari-env', dataDir: dir }), 'dari-env');
});

test('matchRoute: parameter & urutan rute spesifik', () => {
  const routes = [{ method: 'GET', pattern: '/a/meta' }, { method: 'GET', pattern: '/a/:id' }, { method: 'PUT', pattern: '/a/:id' }];
  assert.equal(matchRoute(routes, 'GET', '/a/meta').route.pattern, '/a/meta');
  assert.deepEqual(matchRoute(routes, 'GET', '/a/12%20x').params, { id: '12 x' });
  assert.equal(matchRoute(routes, 'DELETE', '/a/1'), null);
  assert.equal(matchRoute(routes, 'GET', '/a/1/2'), null);
});

test('auth & keamanan: 401, token salah, cookie HttpOnly/Strict, CSRF, origin, header keamanan', async () => {
  const { dash, call } = await boot();
  try {
    assert.equal((await call('GET', '/api/overview')).status, 401);
    assert.equal((await call('POST', '/api/login', { body: { token: 'salah' } })).status, 401);
    const ok = await call('POST', '/api/login', { body: { token: TOKEN } });
    const cookie = ok.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly/); assert.match(cookie, /SameSite=Strict/);
    const sid = cookie.split(';')[0];
    assert.equal((await call('GET', '/api/overview', { cookie: sid })).status, 200);
    assert.equal((await call('GET', '/api/overview', { cookie: 'wb_sid=palsu' })).status, 401);

    const noHeader = await fetch(`${dash.url}/api/cache/clear`, { method: 'POST', headers: { Cookie: sid, 'Content-Type': 'application/json' }, body: '{}' });
    assert.equal(noHeader.status, 403);                                             // tanpa X-Requested-With
    assert.equal((await call('POST', '/api/cache/clear', { cookie: sid, body: {}, headers: { Origin: 'http://evil.example' } })).status, 403);
    assert.equal((await call('POST', '/api/cache/clear', { cookie: sid, body: {} })).status, 200);

    const page = await call('GET', '/');
    assert.match(page.headers.get('content-security-policy'), /default-src 'self'/);
    assert.equal(page.headers.get('x-frame-options'), 'DENY');
    assert.equal(page.headers.get('x-content-type-options'), 'nosniff');
    assert.doesNotMatch(page.headers.get('content-security-policy'), /unsafe-inline|unsafe-eval/);

    await call('POST', '/api/logout', { cookie: sid, body: {} });
    assert.equal((await call('GET', '/api/overview', { cookie: sid })).status, 401);

    for (let i = 0; i < 5; i++) assert.equal((await call('POST', '/api/login', { body: { token: 'x' } })).status, 401);
    assert.equal((await call('POST', '/api/login', { body: { token: TOKEN } })).status, 429);  // rate-limit setelah 5 kegagalan
  } finally { await dash.stop(); }
});

test('static: file frontend ada, path traversal & tipe tak dikenal ditolak', async () => {
  const { dash, call } = await boot();
  try {
    for (const f of ['/', '/app.js', '/lib.js', '/workflow.js', '/app.css']) { const r = await call('GET', f); assert.equal(r.status, 200, f); }
    assert.match((await call('GET', '/app.js')).headers.get('content-type'), /javascript/);
    for (const bad of ['/../package.json', '/%2e%2e/package.json', '/..%2f..%2fsrc/index.js', '/app.js/../../../etc/passwd', '/.env', '/nope.js']) assert.equal((await call('GET', bad)).status, 404, bad);
    assert.equal((await call('GET', '/api/tidak-ada', { cookie: 'wb_sid=x' })).status, 401);
    assert.equal((await call('POST', '/index.html', { body: {} })).status, 405);
  } finally { await dash.stop(); }
});

test('API: overview, settings (validasi + realtime), commands toggle, users, calls, health', async () => {
  const { app, dash, call, login } = await boot();
  try {
    const cookie = await login();
    app.repos.users.touch('628111@s.whatsapp.net', 'Dina', 100);
    app.repos.calls.add({ jid: '628222@s.whatsapp.net', action: 'rejected' });
    const ov = (await call('GET', '/api/overview', { cookie })).json;
    assert.equal(ov.bot.connected, true);
    assert.equal(ov.series.messages.length, 60);
    assert.ok(ov.counts.commands > 35 && ov.counts.users === 1 && ov.counts.calls === 1);

    const st = (await call('GET', '/api/settings', { cookie })).json;
    assert.equal(st.values.call.reject, true);
    assert.deepEqual(st.enums['ui.theme'], ['fancy', 'classic', 'minimal']);
    assert.equal((await call('PUT', '/api/settings', { cookie, body: { path: 'ui.theme', value: 'classic' } })).status, 200);
    assert.equal(app.settings.get().ui.theme, 'classic');                           // berlaku langsung di bot
    assert.equal((await call('PUT', '/api/settings', { cookie, body: { path: 'ui.theme', value: 'neon' } })).status, 400);
    assert.equal((await call('PUT', '/api/settings', { cookie, body: { path: 'prefixes', value: ['#', '$'] } })).status, 200);
    assert.deepEqual(app.settings.get().prefixes, ['#', '$']);
    assert.equal((await call('PUT', '/api/settings', { cookie, body: { path: 'call.reject', value: false } })).status, 200);
    assert.equal(app.settings.get().call.reject, false);
    assert.equal((await call('PUT', '/api/settings', { cookie, body: { path: 'tidak.ada', value: 1 } })).status, 400);

    const cmds = (await call('GET', '/api/commands', { cookie })).json.commands;
    assert.ok(cmds.find((c) => c.name === 'sticker') && cmds.every((c) => 'breaker' in c));
    assert.equal((await call('POST', '/api/commands/toggle', { cookie, body: { name: 'slot', disabled: true } })).status, 200);
    assert.deepEqual(app.settings.get().disabledCommands, ['slot']);
    assert.equal((await call('POST', '/api/commands/toggle', { cookie, body: { name: 'set', disabled: true } })).status, 400);   // dilindungi
    assert.equal((await call('POST', '/api/commands/toggle', { cookie, body: { name: 'xx', disabled: true } })).status, 404);

    assert.equal((await call('GET', '/api/users?sort=coins&q=dina', { cookie })).json.users.length, 1);
    assert.equal((await call('GET', '/api/users?sort=DROP', { cookie })).json.users.length, 1);                // sort tak valid → default aman
    assert.equal((await call('POST', '/api/users/ban', { cookie, body: { jid: '628111@s.whatsapp.net', banned: true } })).status, 200);
    assert.equal(app.repos.users.get('628111@s.whatsapp.net').banned, 1);
    assert.equal((await call('GET', '/api/calls', { cookie })).json.total, 1);
    assert.equal((await call('GET', '/api/health', { cookie })).json.connected, true);
    assert.equal((await call('POST', '/api/heal', { cookie, body: {} })).json.report.length >= 4, true);
    assert.equal((await call('POST', '/api/maintenance/run', { cookie, body: {} })).json.ok, true);

    assert.equal((await call('POST', '/api/send', { cookie, body: { jid: 'bukan jid', text: 'x' } })).status, 400);
    assert.equal((await call('POST', '/api/send', { cookie, body: { jid: '628@s.whatsapp.net', text: 'dari dashboard' } })).status, 200);
    assert.equal(app.sock.sent.at(-1).content.text, 'dari dashboard');
    app.connected = false;
    assert.equal((await call('POST', '/api/send', { cookie, body: { jid: '628@s.whatsapp.net', text: 'x' } })).status, 409);

    app.connected = true;
    // body > 512 KB: server memutus koneksi (413) sehingga fetch gagal atau mendapat 413
    const big = await call('POST', '/api/send', { cookie, body: { jid: '628@s.whatsapp.net', text: 'x'.repeat(600_000) } }).catch(() => ({ status: 'putus' }));
    assert.ok([413, 'putus'].includes(big.status), String(big.status));
  } finally { await dash.stop(); }
});

test('API workflow: meta, CRUD, validasi, uji', async () => {
  const { app, dash, call, login } = await boot();
  try {
    const cookie = await login();
    const meta = (await call('GET', '/api/workflows/meta', { cookie })).json;
    assert.ok(meta.nodes.length >= 18 && meta.nodes.find((n) => n.type === 'cond.time').outputs.join() === 'true,false');
    const graph = { nodes: [{ id: 't', type: 'trigger.message', x: 0, y: 0, data: { mode: 'contains', pattern: 'tes', cooldownSec: 0 } }, { id: 'r', type: 'act.reply', x: 300, y: 0, data: { text: 'ok {{msg.text}}' } }], edges: [{ id: 'e', from: 't', fromPort: 'out', to: 'r' }] };
    const { id } = (await call('POST', '/api/workflows', { cookie, body: { name: 'Uji', graph } })).json;
    assert.equal((await call('POST', '/api/workflows', { cookie, body: { name: 'x', graph: { nodes: [{ id: 'a', type: 'zzz', x: 0, y: 0 }], edges: [] } } })).status, 400);
    assert.equal((await call('PUT', `/api/workflows/${id}`, { cookie, body: { enabled: true } })).json.workflow.enabled, true);
    assert.equal(app.workflows.history().length, 0);
    await app.workflows.dispatch({ type: 'message', text: 'ini tes', chat: 'c@s.whatsapp.net', userId: null });
    assert.equal(app.sock.sent.at(-1).content.text, 'ok ini tes');                  // perubahan dashboard langsung aktif di mesin
    assert.equal((await call('PUT', `/api/workflows/${id}`, { cookie, body: { graph: { nodes: [], edges: [] } } })).status, 400); // aktif tanpa pemicu ditolak
    const t = (await call('POST', '/api/workflows/test', { cookie, body: { graph, sample: { text: 'tes lagi' } } })).json;
    assert.equal(t.matched, 1); assert.equal(t.runs[0].effects[0].args[0], 'ok tes lagi');
    assert.equal((await call('POST', '/api/workflows/test', { cookie, body: { graph: { nodes: 'x' }, sample: {} } })).status, 400);
    assert.equal((await call('GET', '/api/workflows', { cookie })).json.workflows[0].triggers, 1);
    assert.equal((await call('GET', '/api/workflows/9999', { cookie })).status, 404);
    assert.equal((await call('DELETE', `/api/workflows/${id}`, { cookie })).status, 200);
    assert.equal((await call('GET', `/api/workflows/${id}`, { cookie })).status, 404);
  } finally { await dash.stop(); }
});

test('SSE: event realtime (log, message, command) sampai ke klien', async () => {
  const { app, dash, login } = await boot();
  const cookie = await login();
  try {
    const events = [];
    await new Promise((resolve, reject) => {
      const req = http.get(`${dash.url}/api/stream`, { headers: { Cookie: cookie } }, (res) => {
        assert.match(res.headers['content-type'], /text\/event-stream/);
        let buf = '';
        res.on('data', (c) => {
          buf += c;
          for (const block of buf.split('\n\n').slice(0, -1)) { const m = block.match(/event: (\w+)\ndata: (.*)/); if (m) events.push([m[1], JSON.parse(m[2])]); }
          buf = buf.slice(buf.lastIndexOf('\n\n') + 2);
          if (events.some((e) => e[0] === 'hello') && !events.some((e) => e[0] === 'log')) { app.bus.emit('log', { level: 'info', time: 1, msg: 'halo realtime' }); app.bus.emit('command', { name: 'ping', ok: true, ms: 3 }); }
          if (events.some((e) => e[0] === 'command')) { req.destroy(); resolve(); }
        });
      });
      req.on('error', (e) => (e.code === 'ECONNRESET' ? resolve() : reject(e)));
      setTimeout(() => reject(new Error('timeout SSE')), 3000);
    });
    assert.deepEqual(events.map((e) => e[0]).slice(0, 3), ['hello', 'log', 'command']);
    assert.equal(events[1][1].msg, 'halo realtime');
    await new Promise((r) => setTimeout(r, 50));
    assert.equal(app.bus.listenerCount('log') <= 1, true);                          // listener dibersihkan saat klien putus
    const noAuth = await fetch(`${dash.url}/api/stream`);
    assert.equal(noAuth.status, 401);
  } finally { await dash.stop(); }
});

test('createApi: rute terdaftar lengkap', async () => {
  const app = await makeApp();
  const routes = createApi(app).map((r) => `${r.method} ${r.pattern}`);
  for (const r of ['GET /api/overview', 'PUT /api/settings', 'POST /api/heal', 'GET /api/workflows/meta', 'POST /api/workflows/test', 'DELETE /api/workflows/:id']) assert.ok(routes.includes(r), r);
});

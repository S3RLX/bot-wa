import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { logger } from '../lib/logger.js';
import { ApiError, createApi, matchRoute } from './api.js';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const TYPES = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon' };
const STREAM_EVENTS = ['log', 'message', 'command', 'status', 'call', 'health', 'settings', 'workflow', 'maintenance'];
const SESSION_MS = 12 * 3600_000;
const MAX_BODY = 512 * 1024;
const MAX_STREAMS = 10;

const sha = (s) => createHash('sha256').update(String(s)).digest();
const safeEqual = (a, b) => timingSafeEqual(sha(a), sha(b));

/** Token stabil: env → file data/dashboard.token (mode 0600) → dibuat baru. */
export function resolveToken({ token, dataDir }) {
  if (token) return token;
  const file = path.join(dataDir, 'dashboard.token');
  try { const t = fs.readFileSync(file, 'utf8').trim(); if (t.length >= 16) return t; } catch { /* belum ada */ }
  const fresh = randomBytes(24).toString('base64url');
  fs.mkdirSync(dataDir, { recursive: true });
  fs.writeFileSync(file, `${fresh}\n`, { mode: 0o600 });
  return fresh;
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) { reject(new ApiError(413, 'Body terlalu besar')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); } catch { reject(new ApiError(400, 'JSON tidak valid')); }
    });
    req.on('error', reject);
  });
}

const parseCookies = (header = '') => Object.fromEntries(header.split(';').map((p) => p.trim().split('=')).filter((p) => p[0]).map(([k, ...v]) => [k, v.join('=')]));

/**
 * Dashboard web: server HTTP tanpa dependensi.
 * Keamanan: token login → cookie sesi HttpOnly+SameSite=Strict, cek Origin & header X-Requested-With untuk
 * perubahan, rate-limit login, CSP ketat, bind 127.0.0.1 secara default.
 */
export function createDashboard(app, { host = '127.0.0.1', port = 3000, token, dataDir = 'data', publicDir = PUBLIC, quiet = false } = {}) {
  const secret = resolveToken({ token, dataDir });
  const routes = createApi(app);
  const sessions = new Map();
  const attempts = new Map();
  const streams = new Set();
  let server;

  const baseHeaders = {
    'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'X-Frame-Options': 'DENY',
    'Cross-Origin-Resource-Policy': 'same-origin',
  };

  const send = (res, status, data, extra = {}) => {
    const body = JSON.stringify(data);
    res.writeHead(status, { ...baseHeaders, 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...extra });
    res.end(body);
  };

  const authed = (req) => {
    const sid = parseCookies(req.headers.cookie).wb_sid;
    const exp = sid && sessions.get(sid);
    if (!exp) return false;
    if (exp < Date.now()) { sessions.delete(sid); return false; }
    return true;
  };

  function originOk(req) {
    const origin = req.headers.origin;
    if (!origin) return true;
    try { return new URL(origin).host === req.headers.host; } catch { return false; }
  }

  function login(req, res, body) {
    const ip = req.socket.remoteAddress ?? '?';
    const a = attempts.get(ip) ?? { n: 0, reset: Date.now() + 60_000 };
    if (a.reset < Date.now()) { a.n = 0; a.reset = Date.now() + 60_000; }
    if (a.n >= 5) return send(res, 429, { error: 'Terlalu banyak percobaan. Tunggu semenit.' });
    a.n += 1;
    attempts.set(ip, a);
    if (typeof body?.token !== 'string' || !safeEqual(body.token, secret)) return send(res, 401, { error: 'Token salah' });
    attempts.delete(ip);
    const sid = randomBytes(32).toString('hex');
    sessions.set(sid, Date.now() + SESSION_MS);
    const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
    return send(res, 200, { ok: true }, { 'Set-Cookie': `wb_sid=${sid}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${SESSION_MS / 1000}${secure}` });
  }

  function openStream(req, res) {
    if (streams.size >= MAX_STREAMS) return send(res, 503, { error: 'Terlalu banyak koneksi realtime' });
    res.writeHead(200, { ...baseHeaders, 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
    const write = (event, data) => res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    write('hello', { connected: app.connected, ts: Date.now() });
    const handlers = STREAM_EVENTS.map((ev) => [ev, (data) => write(ev, data)]);
    handlers.forEach(([ev, fn]) => app.bus.on(ev, fn));
    const ping = setInterval(() => res.write(': ping\n\n'), 20_000);
    const client = { res };
    streams.add(client);
    req.on('close', () => { clearInterval(ping); handlers.forEach(([ev, fn]) => app.bus.off(ev, fn)); streams.delete(client); });
  }

  async function handleApi(req, res, url) {
    if (req.method === 'POST' && url.pathname === '/api/login') {
      if (!originOk(req)) return send(res, 403, { error: 'Origin tidak diizinkan' });
      return login(req, res, await readBody(req));
    }
    if (!authed(req)) return send(res, 401, { error: 'Belum login' });
    if (req.method === 'POST' && url.pathname === '/api/logout') {
      sessions.delete(parseCookies(req.headers.cookie).wb_sid);
      return send(res, 200, { ok: true }, { 'Set-Cookie': 'wb_sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
    }
    if (req.method === 'GET' && url.pathname === '/api/stream') return openStream(req, res);
    if (req.method !== 'GET' && (!originOk(req) || req.headers['x-requested-with'] !== 'dashboard')) return send(res, 403, { error: 'Permintaan ditolak (CSRF)' });
    const hit = matchRoute(routes, req.method, url.pathname);
    if (!hit) return send(res, 404, { error: 'Endpoint tidak ada' });
    const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : {};
    const data = await hit.route.handler({ params: hit.params, query: Object.fromEntries(url.searchParams), body, req });
    return send(res, 200, data);
  }

  function serveStatic(req, res, url) {
    if (!['GET', 'HEAD'].includes(req.method)) return send(res, 405, { error: 'Method tidak diizinkan' });
    const rel = url.pathname === '/' ? 'index.html' : decodeURIComponent(url.pathname).replace(/^\/+/, '');
    const file = path.resolve(publicDir, rel);
    if (!file.startsWith(publicDir + path.sep) || !TYPES[path.extname(file)]) return send(res, 404, { error: 'Tidak ditemukan' });
    fs.readFile(file, (err, buf) => {
      if (err) return send(res, 404, { error: 'Tidak ditemukan' });
      res.writeHead(200, { ...baseHeaders, 'Content-Type': TYPES[path.extname(file)], 'Cache-Control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : buf);
    });
  }

  const listener = async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/')) await handleApi(req, res, url);
      else serveStatic(req, res, url);
    } catch (err) {
      if (err instanceof ApiError) return send(res, err.status, { error: err.message });
      logger.error({ err }, 'Dashboard error');
      app.health?.record('dashboard', err);
      if (!res.headersSent) send(res, 500, { error: 'Terjadi kesalahan di server' });
    }
  };

  return {
    token: secret,
    get port() { return server?.address()?.port ?? port; },
    get url() { return `http://${host}:${this.port}`; },
    async start() {
      server = http.createServer(listener);
      return new Promise((resolve) => {
        server.once('error', (err) => {
          logger.warn(`Dashboard tidak dapat dijalankan di ${host}:${port} (${err.code ?? err.message}). Bot tetap berjalan tanpa dashboard.`);
          server = null;
          resolve(null);
        });
        server.listen(port, host, () => {
          logger.info(`🖥️ Dashboard: ${this.url}`);
          if (!quiet) console.log(`\n  ┌─ Dashboard ─────────────────────────────\n  │ URL   : ${this.url}\n  │ Token : ${secret}\n  └──────────────────────────────────────────\n`);
          if (!['127.0.0.1', 'localhost', '::1'].includes(host)) logger.warn('⚠️ Dashboard terbuka di jaringan. Pasang HTTPS (reverse proxy) dan batasi akses.');
          resolve(this.url);
        });
      });
    },
    async stop() {
      for (const c of streams) c.res.end();
      streams.clear();
      server?.closeAllConnections?.();
      await new Promise((r) => (server ? server.close(() => r()) : r()));
    },
  };
}

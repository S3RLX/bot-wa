import dns from 'node:dns/promises';
import net from 'node:net';
import { UserError } from '../../lib/errors.js';

/** True bila IP bukan alamat publik (loopback, privat, link-local, CGNAT, multicast, metadata cloud, dll). */
export function isPrivateIp(ip) {
  const v = net.isIP(ip);
  if (v === 4) {
    const [a, b, c] = ip.split('.').map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224
      || (a === 100 && b >= 64 && b <= 127)
      || (a === 169 && b === 254)
      || (a === 172 && b >= 16 && b <= 31)
      || (a === 192 && b === 168)
      || (a === 192 && b === 0 && c === 0)
      || (a === 198 && (b === 18 || b === 19));
  }
  if (v === 6) {
    const l = ip.toLowerCase();
    if (l === '::' || l === '::1') return true;
    if (/^f[cd]/.test(l) || /^fe[89ab]/.test(l) || l.startsWith('ff')) return true;
    const mapped = l.match(/^::ffff:(.+)$/);
    if (mapped) {
      const tail = mapped[1];
      if (tail.includes('.')) return isPrivateIp(tail);
      const [hi, lo] = tail.split(':').map((h) => parseInt(h, 16));
      return isPrivateIp(`${hi >> 8}.${hi & 255}.${lo >> 8}.${lo & 255}`);
    }
    return false;
  }
  return true; // bukan IP valid => anggap tidak aman
}

export async function assertPublicUrl(input, { lookup = (h) => dns.lookup(h, { all: true }) } = {}) {
  let u;
  try { u = new URL(input); } catch { throw new UserError('URL tidak valid.'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new UserError('Hanya URL http/https yang diizinkan.');
  if (u.username || u.password) throw new UserError('URL tidak boleh memuat kredensial.');
  const host = u.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (host === 'localhost' || /\.(localhost|local|internal|lan|home)$/.test(host)) throw new UserError('Host lokal tidak diizinkan.');
  const addrs = net.isIP(host) ? [{ address: host }] : await lookup(host);
  if (!addrs.length || addrs.some((a) => isPrivateIp(a.address))) throw new UserError('Alamat tujuan tidak diizinkan (jaringan privat).');
  return u;
}

/** GET JSON dengan perlindungan SSRF: tanpa redirect, batas ukuran, timeout. */
export async function safeFetchJson(url, { timeoutMs = 5000, maxBytes = 200_000, fetchImpl = globalThis.fetch, lookup } = {}) {
  const u = await assertPublicUrl(url, { lookup });
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetchImpl(u, { redirect: 'manual', signal: ctrl.signal, headers: { Accept: 'application/json', 'User-Agent': 'wa-bot-workflow/1' } });
    if (res.status >= 300 && res.status < 400) throw new UserError('Redirect tidak diizinkan pada node HTTP.');
    if (!res.ok) throw new UserError(`HTTP ${res.status} dari server tujuan.`);
    const reader = res.body.getReader();
    const chunks = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.length;
      if (total > maxBytes) { await reader.cancel(); throw new UserError('Respons terlalu besar.'); }
      chunks.push(value);
    }
    const text = Buffer.concat(chunks).toString('utf8');
    try { return JSON.parse(text); } catch { return { text: text.slice(0, 1000) }; }
  } catch (err) {
    if (err.name === 'AbortError') throw new UserError('Server tujuan tidak merespons (timeout).');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

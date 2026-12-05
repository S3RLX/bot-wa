export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
export const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
export const randInt = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

/** Hilangkan device suffix: 628xxx:12@s.whatsapp.net -> 628xxx@s.whatsapp.net */
export const normalizeJid = (jid = '') => jid.replace(/:\d+(?=@)/, '');
export const jidNumber = (jid = '') => jid.split('@')[0].split(':')[0];
export const isGroupJid = (jid = '') => jid.endsWith('@g.us');

/** Apakah dua daftar JID memuat user yang sama. */
export function sameUser(a = [], b = []) {
  const set = new Set(a.filter(Boolean).map(normalizeJid));
  return b.filter(Boolean).some((j) => set.has(normalizeJid(j)));
}

/** Konversi aman untuk angka/Long (protobuf) ke number. */
export const toNumber = (v) => (v && typeof v === 'object' ? (v.toNumber?.() ?? Number(v)) : Number(v));

export function formatDuration(totalSeconds) {
  const s0 = Math.max(0, Math.floor(totalSeconds));
  const d = Math.floor(s0 / 86400);
  const h = Math.floor((s0 % 86400) / 3600);
  const m = Math.floor((s0 % 3600) / 60);
  const s = s0 % 60;
  return [d && `${d}h`, h && `${h}j`, m && `${m}m`, (s || !(d || h || m)) && `${s}d`]
    .filter(Boolean)
    .join(' ');
}

/** "1h30m", "10m", "2d" -> milidetik. null jika format salah. */
export function parseDuration(input) {
  const str = String(input).toLowerCase();
  if (!/^(?:\d+[dhms])+$/.test(str)) return null;
  const unit = { d: 864e5, h: 36e5, m: 6e4, s: 1e3 };
  let ms = 0;
  for (const [, n, u] of str.matchAll(/(\d+)([dhms])/g)) ms += Number(n) * unit[u];
  return ms > 0 ? ms : null;
}

export function parseToggle(value) {
  const v = String(value ?? '').toLowerCase();
  if (['on', 'true', '1', 'aktif', 'ya'].includes(v)) return true;
  if (['off', 'false', '0', 'mati', 'tidak'].includes(v)) return false;
  return null;
}

export function formatDate(ts, timeZone = 'Asia/Jakarta') {
  return new Date(ts).toLocaleString('id-ID', { timeZone, dateStyle: 'medium', timeStyle: 'short' });
}

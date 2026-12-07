// Helper UI tanpa framework & tanpa innerHTML (aman XSS, kompatibel CSP ketat).
const SVG_NS = 'http://www.w3.org/2000/svg';

function apply(el, attrs) {
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') el.setAttribute('class', v);
    else if (k === 'style' && typeof v === 'object') Object.assign(el.style, v);
    else if (k === 'dataset') Object.assign(el.dataset, v);
    else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'value' || k === 'checked' || k === 'disabled' || k === 'selected') el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
}
function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k === null || k === undefined || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
  return el;
}
export const h = (tag, attrs, ...kids) => { const el = document.createElement(tag); apply(el, attrs); return append(el, kids); };
export const s = (tag, attrs, ...kids) => { const el = document.createElementNS(SVG_NS, tag); apply(el, attrs); return append(el, kids); };
export const clear = (el) => { while (el.firstChild) el.removeChild(el.firstChild); return el; };

const ICONS = {
  home: 'M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z',
  terminal: 'M4 17l6-6-6-6M12 19h8',
  workflow: 'M5 3h5v5H5zM14 16h5v5h-5zM7.5 8v3a2 2 0 0 0 2 2h5a2 2 0 0 1 2 2v1',
  grid: 'M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z',
  users: 'M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8',
  message: 'M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z',
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1 1 .4 1.9.7 2.8a2 2 0 0 1-.5 2.1L8 9.9a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.8.7a2 2 0 0 1 1.7 2zM2 2l20 20',
  activity: 'M22 12h-4l-3 9L9 3l-3 9H2',
  sliders: 'M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6',
  moon: 'M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z',
  sun: 'M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3',
  play: 'M6 4l14 8-14 8z',
  save: 'M5 3h11l3 3v15H5zM8 3v6h8M8 21v-7h8v7',
  trash: 'M3 6h18M8 6V4h8v2M6 6l1 15h10l1-15',
  plus: 'M12 5v14M5 12h14',
  refresh: 'M21 12a9 9 0 1 1-3-6.7M21 4v5h-5',
  zap: 'M13 2 3 14h8l-1 8 10-12h-8z',
  logout: 'M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9',
  layout: 'M3 3h18v18H3zM3 9h18M9 21V9',
  heart: 'M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1.1L12 21l7.8-7.5 1-1.1a5.5 5.5 0 0 0 0-7.8z',
  send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
  chevron: 'M9 6l6 6-6 6',
};
export function icon(name, size = 18) {
  const svg = s('svg', { viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': 1.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'aria-hidden': 'true' });
  svg.append(s('path', { d: ICONS[name] ?? ICONS.grid }));
  return svg;
}

// ───────── API & realtime
let onUnauth = () => {};
export const setUnauthHandler = (fn) => { onUnauth = fn; };
export async function api(path, { method = 'GET', body } = {}) {
  const res = await fetch(path, { method, credentials: 'same-origin', headers: { 'X-Requested-With': 'dashboard', ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  if (res.status === 401 && path !== '/api/login') { onUnauth(); throw new Error('Belum login'); }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  return data;
}

const listeners = new Map();
export const on = (event, fn) => { (listeners.get(event) ?? listeners.set(event, new Set()).get(event)).add(fn); return () => listeners.get(event)?.delete(fn); };
let source;
export const live = { connected: false };
export function startStream() {
  source?.close();
  source = new EventSource('/api/stream');
  const emit = (ev, data) => listeners.get(ev)?.forEach((fn) => fn(data));
  source.addEventListener('hello', () => { live.connected = true; emit('stream', true); });
  for (const ev of ['log', 'message', 'command', 'status', 'call', 'health', 'settings', 'workflow', 'maintenance']) {
    source.addEventListener(ev, (e) => { try { emit(ev, JSON.parse(e.data)); } catch { /* abaikan */ } });
  }
  source.onerror = () => { live.connected = false; emit('stream', false); };
}
export const stopStream = () => { source?.close(); source = null; };

// ───────── Toast
export function toast(message, kind = 'info') {
  let box = document.querySelector('.toasts');
  if (!box) { box = h('div', { class: 'toasts', role: 'status', 'aria-live': 'polite' }); document.body.append(box); }
  const t = h('div', { class: `toast ${kind}` }, message);
  box.append(t);
  setTimeout(() => t.remove(), kind === 'err' ? 6000 : 3000);
}

// ───────── Format
const compactFmt = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
export const fmtNum = (n) => compactFmt.format(Number(n) || 0);
export const pad2 = (n) => String(n).padStart(2, '0');
export const fmtTime = (ts) => { const d = new Date(ts); return `${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`; };
export function ago(ts) {
  const sec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (sec < 60) return 'baru saja';
  if (sec < 3600) return `${Math.floor(sec / 60)} mnt lalu`;
  if (sec < 86400) return `${Math.floor(sec / 3600)} jam lalu`;
  return `${Math.floor(sec / 86400)} hari lalu`;
}
export function fmtDur(sec) {
  const d = Math.floor(sec / 86400); const hr = Math.floor((sec % 86400) / 3600); const m = Math.floor((sec % 3600) / 60);
  return d ? `${d} hari ${hr} jam` : hr ? `${hr} jam ${m} mnt` : `${m} mnt ${Math.floor(sec % 60)} dtk`;
}
export const shortJid = (jid = '') => jid.split('@')[0];

// ───────── Charts (SVG)
export function sparkline(values, color = 'var(--accent)') {
  const w = 120; const hgt = 40; const max = Math.max(...values, 1);
  const pts = values.map((v, i) => [(i / (values.length - 1 || 1)) * w, hgt - 4 - (v / max) * (hgt - 8)]);
  const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join('');
  return s('svg', { class: 'spark', viewBox: `0 0 ${w} ${hgt}`, preserveAspectRatio: 'none' },
    s('path', { d: `${line}L${w} ${hgt}L0 ${hgt}Z`, fill: color, opacity: 0.14 }),
    s('path', { d: line, fill: 'none', stroke: color, 'stroke-width': 1.8, 'vector-effect': 'non-scaling-stroke', 'stroke-linejoin': 'round' }));
}

export function lineChart(series, { labels = [] } = {}) {
  const W = 600; const H = 200; const padT = 10; const padB = 6;
  const max = Math.max(...series.flatMap((x) => x.values), 4);
  const n = series[0]?.values.length ?? 1;
  const X = (i) => (i / (n - 1 || 1)) * W;
  const Y = (v) => H - padB - (v / max) * (H - padT - padB);
  const svg = s('svg', { class: 'chart', viewBox: `0 0 ${W} ${H}`, preserveAspectRatio: 'none', role: 'img', 'aria-label': 'Grafik aktivitas' });
  const defs = s('defs');
  series.forEach((x, i) => defs.append(s('linearGradient', { id: `g${i}`, x1: 0, y1: 0, x2: 0, y2: 1 }, s('stop', { offset: '0%', 'stop-color': x.color, 'stop-opacity': 0.28 }), s('stop', { offset: '100%', 'stop-color': x.color, 'stop-opacity': 0 }))));
  svg.append(defs);
  for (let g = 0; g <= 4; g++) svg.append(s('line', { class: 'grid-line', x1: 0, x2: W, y1: padT + ((H - padT - padB) * g) / 4, y2: padT + ((H - padT - padB) * g) / 4 }));
  series.forEach((x, i) => {
    const line = x.values.map((v, j) => `${j ? 'L' : 'M'}${X(j).toFixed(1)} ${Y(v).toFixed(1)}`).join('');
    svg.append(s('path', { d: `${line}L${W} ${H}L0 ${H}Z`, fill: `url(#g${i})` }), s('path', { class: 'ln', d: line, stroke: x.color }));
  });
  const wrap = h('div', null, svg, h('div', { class: 'row muted', style: { justifyContent: 'space-between', fontSize: '11.5px', marginTop: '4px' } }, h('span', null, labels[0] ?? ''), h('span', null, `maks ${max}`), h('span', null, labels[1] ?? '')));
  return wrap;
}

export function switchEl(checked, onChange, label) {
  const input = h('input', { type: 'checkbox', checked: Boolean(checked), 'aria-label': label ?? 'toggle', onchange: (e) => onChange(e.target.checked, e.target) });
  return h('label', { class: 'switch' }, input, h('i'));
}
export const pill = (text, kind = '') => h('span', { class: `pill ${kind}` }, text);
export const card = (title, body, { right, cls = '' } = {}) => h('section', { class: `card ${cls}` }, title ? h('div', { class: 'card-h' }, title, right ? h('span', { class: 'muted' }, right) : null) : null, h('div', { class: 'card-b' }, body));
export const empty = (text) => h('div', { class: 'empty' }, text);
export const debounce = (fn, ms = 400) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };

import { bar } from './leveling.js';

export { bar };

const THEMES = {
  fancy: { top: (t) => `╭──「 ${t} 」`, line: (s) => `│ ${s}`, bottom: '╰──────────────', bullet: '◦' },
  classic: { top: (t) => `┏━━ ${t} ━━`, line: (s) => `┃ ${s}`, bottom: '┗━━━━━━━━━━━━', bullet: '•' },
  minimal: { top: (t) => t, line: (s) => s, bottom: '', bullet: '•' },
};
export const THEME_NAMES = Object.keys(THEMES);

const compactFmt = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
/** 1234 -> 1.2K, 3_400_000 -> 3.4M */
export const compact = (n) => compactFmt.format(Number(n) || 0);

export function ago(ts, now = Date.now()) {
  const s = Math.max(0, Math.floor((now - ts) / 1000));
  if (s < 60) return 'baru saja';
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} menit lalu`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h} jam lalu`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d} hari lalu`;
  if (d < 365) return `${Math.floor(d / 30)} bulan lalu`;
  return `${Math.floor(d / 365)} tahun lalu`;
}

export const truncate = (s, max) => {
  const t = String(s ?? '').replace(/\s+/g, ' ').trim();
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
};

/** Blok kode WhatsApp (monospace). ``` di dalam teks dinetralkan agar blok tidak pecah. */
export const code = (text) => `\`\`\`\n${String(text).replaceAll('```', '´´´')}\n\`\`\``;

/** Tabel monospace rata kiri di dalam blok kode. */
export function table(headers, rows) {
  const all = [headers, ...rows].map((r) => r.map(String));
  const width = headers.map((_, i) => Math.max(...all.map((r) => [...r[i]].length)));
  const fmt = (r) => r.map((c, i) => c + ' '.repeat(width[i] - [...c].length)).join('  ').trimEnd();
  const sep = width.map((n) => '─'.repeat(n)).join('  ');
  return code([fmt(all[0]), sep, ...all.slice(1).map(fmt)].join('\n'));
}

/** Grafik batang horizontal: [{label, value}] -> baris teks (untuk blok kode). */
export function chart(items, { width = 10 } = {}) {
  const total = items.reduce((a, b) => a + b.value, 0) || 1;
  const pad = Math.max(...items.map((i) => [...i.label].length));
  return items
    .map((i) => `${i.label}${' '.repeat(pad - [...i.label].length)} ${bar(i.value / total, width)} ${Math.round((i.value / total) * 100)}%`)
    .join('\n');
}

/** Sparkline unicode: [1,3,2] -> ▁█▅ */
export function spark(values) {
  const bars = '▁▂▃▄▅▆▇█';
  const max = Math.max(...values, 1);
  return values.map((v) => bars[Math.min(7, Math.round((v / max) * 7))]).join('');
}

/** Pembuat komponen UI bertema. Tema & footer dibaca realtime dari settings (ui.theme, ui.footer). */
export function createUi(theme = 'fancy', footer = '') {
  const t = THEMES[theme] ?? THEMES.fancy;
  const lines = (s) => String(s).split('\n').map(t.line);

  /** rows: [label, value] | 'teks bebas'. Baris dengan value kosong dilewati. */
  function card(title, rows = [], opts = {}) {
    const body = rows.flatMap((r) => {
      if (r === null || r === undefined || r === false) return [];
      if (Array.isArray(r)) return r[1] === undefined || r[1] === null || r[1] === '' ? [] : lines(`${t.bullet} *${r[0]}:* ${r[1]}`);
      return lines(r);
    });
    const out = [t.top(`*${title}*`), ...body];
    if (t.bottom) out.push(t.bottom);
    const f = opts.footer ?? footer;
    if (f) out.push('', `_${f}_`);
    return out.join('\n');
  }

  const list = (title, items, opts) => card(title, items.map((it, i) => `${i + 1}. ${it}`), opts);

  return { card, list, code, table, chart, spark, compact, ago, truncate, bar };
}

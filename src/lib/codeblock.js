/**
 * Engine blok kode untuk WhatsApp (monospace ```).
 * Fitur: normalisasi (fence/tab/indent), deteksi bahasa, nomor baris, wrap, pemecahan otomatis
 * untuk pesan panjang, diff baris (LCS), dan tree.
 */
export const MAX_CHARS = 3500;

/** Ambil kode dari input yang mungkin dibungkus ```lang ... ``` */
export function stripFence(input) {
  const m = String(input).trim().match(/^```([\w+#.-]*)\n?([\s\S]*?)\n?```$/);
  return m ? { code: m[2], lang: m[1].toLowerCase() } : { code: String(input), lang: '' };
}

export function normalize(code, { tabSize = 2 } = {}) {
  const lines = String(code).replace(/\r\n?/g, '\n').replace(/\t/g, ' '.repeat(tabSize)).split('\n').map((l) => l.replace(/\s+$/, ''));
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines.at(-1).trim()) lines.pop();
  const indents = lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length);
  const cut = indents.length ? Math.min(...indents) : 0;
  return lines.map((l) => l.slice(cut)).join('\n');
}

const RULES = [
  ['json', (c) => /^[\s]*[[{]/.test(c) && (() => { try { JSON.parse(c); return true; } catch { return false; } })()],
  ['html', (c) => /<\/?(html|div|span|body|head|script|p|a|ul|li)\b/i.test(c)],
  ['php', (c) => /<\?php/.test(c)],
  ['bash', (c) => /^#!.*\b(ba)?sh\b/.test(c) || /^\s*(sudo |apt |npm |git |cd |ls |echo |curl |chmod )/m.test(c)],
  ['sql', (c) => /\b(select\b[\s\S]+\bfrom|insert into|create table|update\b[\s\S]+\bset)\b/i.test(c)],
  ['cpp', (c) => /#include\s*[<"]/.test(c) || /\bstd::/.test(c)],
  ['rust', (c) => /\bfn\s+\w+\s*\(.*\)\s*(->|\{)/.test(c) || /\blet\s+mut\b/.test(c)],
  ['go', (c) => /^package\s+\w+/m.test(c) || /\bfunc\s+\w+\(/.test(c) && /:=/.test(c)],
  ['java', (c) => /\bpublic\s+(static\s+)?(class|void)\b/.test(c) || /System\.out\.print/.test(c)],
  ['python', (c) => /^\s*(def|class)\s+\w+.*:\s*$/m.test(c) || /^\s*(import \w+|from \w+ import)/m.test(c) || /\bprint\(/.test(c) && !/;\s*$/m.test(c)],
  ['javascript', (c) => /\b(const|let|var)\s+\w+\s*=|=>|\bfunction\b|console\.log|require\(|import .* from/.test(c)],
  ['css', (c) => /[.#]?[\w-]+\s*\{[^}]*:[^}]*;?\s*\}/.test(c)],
  ['yaml', (c) => /^[\w-]+:\s*(\S.*)?$/m.test(c) && !/[{};]/.test(c)],
];

export function detectLanguage(code) {
  const c = String(code);
  for (const [lang, test] of RULES) if (test(c)) return lang;
  return 'text';
}

/** Potong baris panjang menjadi beberapa baris (↪ sebagai penanda lanjutan). */
export function wrapLines(code, width) {
  if (!width || width < 10) return code;
  return code.split('\n').flatMap((line) => {
    if ([...line].length <= width) return [line];
    const chars = [...line];
    const out = [];
    let pos = 0;
    while (pos < chars.length) {
      const w = pos === 0 ? width : width - 2;
      out.push((pos === 0 ? '' : '↪ ') + chars.slice(pos, pos + w).join(''));
      pos += w;
    }
    return out;
  }).join('\n');
}

export function numberLines(code, start = 1) {
  const lines = code.split('\n');
  const w = String(start + lines.length - 1).length;
  return lines.map((l, i) => `${String(start + i).padStart(w)} │ ${l}`).join('\n');
}

const fence = (body) => `\`\`\`\n${body.replaceAll('```', '´´´')}\n\`\`\``;

/** Pecah teks per baris agar tiap bagian <= max karakter. */
export function chunkLines(text, max = MAX_CHARS) {
  const parts = [];
  let cur = [];
  let len = 0;
  for (let line of text.split('\n')) {
    while (line.length > max) { // baris tunggal terlalu panjang
      if (cur.length) { parts.push(cur.join('\n')); cur = []; len = 0; }
      parts.push(line.slice(0, max));
      line = line.slice(max);
    }
    if (len + line.length + 1 > max && cur.length) { parts.push(cur.join('\n')); cur = []; len = 0; }
    cur.push(line);
    len += line.length + 1;
  }
  if (cur.length) parts.push(cur.join('\n'));
  return parts;
}

export function stats(code) {
  return { lines: code ? code.split('\n').length : 0, chars: [...code].length, bytes: Buffer.byteLength(code) };
}

/**
 * Render kode menjadi satu atau lebih pesan.
 * opts: { lang, lineNumbers, wrap, title, maxLines, max }
 */
export function renderCode(input, opts = {}) {
  const fenced = stripFence(input);
  let code = normalize(fenced.code);
  const lang = opts.lang || fenced.lang || detectLanguage(code);
  const info = stats(code);
  let truncated = 0;
  if (opts.maxLines && info.lines > opts.maxLines) {
    truncated = info.lines - opts.maxLines;
    code = code.split('\n').slice(0, opts.maxLines).join('\n');
  }
  code = wrapLines(code, opts.wrap);
  if (opts.lineNumbers) code = numberLines(code);
  const parts = chunkLines(code, opts.max ?? MAX_CHARS);
  const head = `${opts.title ? `*${opts.title}* • ` : ''}\`${lang}\` • ${info.lines} baris • ${info.chars} karakter`;
  return {
    lang,
    stats: info,
    truncated,
    messages: parts.map((p, i) => `${i === 0 ? `${head}\n` : `_lanjutan ${i + 1}/${parts.length}_\n`}${fence(p)}${truncated && i === parts.length - 1 ? `\n_… ${truncated} baris lagi dipotong_` : ''}`),
  };
}

/** Diff baris berbasis LCS. Mengembalikan operasi [{t:' '|'+'|'-', line}] */
export function diffLines(a, b) {
  const A = a.split('\n');
  const B = b.split('\n');
  if (A.length * B.length > 250_000) throw new RangeError('Input terlalu besar untuk diff');
  const dp = Array.from({ length: A.length + 1 }, () => new Uint32Array(B.length + 1));
  for (let i = A.length - 1; i >= 0; i--) for (let j = B.length - 1; j >= 0; j--) {
    dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  }
  const ops = [];
  let i = 0;
  let j = 0;
  while (i < A.length && j < B.length) {
    if (A[i] === B[j]) { ops.push({ t: ' ', line: A[i] }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) ops.push({ t: '-', line: A[i++] });
    else ops.push({ t: '+', line: B[j++] });
  }
  while (i < A.length) ops.push({ t: '-', line: A[i++] });
  while (j < B.length) ops.push({ t: '+', line: B[j++] });
  return ops;
}

/** Tampilkan diff dengan konteks `context` baris di sekitar perubahan. */
export function renderDiff(a, b, { context = 2 } = {}) {
  const ops = diffLines(normalize(a), normalize(b));
  const added = ops.filter((o) => o.t === '+').length;
  const removed = ops.filter((o) => o.t === '-').length;
  const keep = new Set();
  ops.forEach((o, i) => { if (o.t !== ' ') for (let k = Math.max(0, i - context); k <= Math.min(ops.length - 1, i + context); k++) keep.add(k); });
  const out = [];
  let skipped = false;
  ops.forEach((o, i) => {
    if (!keep.has(i)) { if (!skipped) out.push('  ⋯'); skipped = true; return; }
    skipped = false;
    out.push(`${o.t} ${o.line}`);
  });
  return { added, removed, identical: added + removed === 0, text: out.join('\n') };
}

/** Pohon dari object bersarang → string dengan ├── └── │ */
export function tree(obj, { maxDepth = 6 } = {}) {
  const lines = [];
  const walk = (node, prefix, depth) => {
    const entries = Array.isArray(node) ? node.map((v, i) => [`[${i}]`, v]) : Object.entries(node);
    entries.forEach(([k, v], idx) => {
      const last = idx === entries.length - 1;
      const branch = last ? '└── ' : '├── ';
      const isObj = v !== null && typeof v === 'object';
      lines.push(`${prefix}${branch}${k}${isObj ? '' : `: ${JSON.stringify(v)}`}`);
      if (isObj && depth < maxDepth) walk(v, prefix + (last ? '    ' : '│   '), depth + 1);
      else if (isObj) lines.push(`${prefix}${last ? '    ' : '│   '}└── …`);
    });
  };
  walk(obj, '', 1);
  return lines.join('\n');
}

/** Ambil nilai dengan path .a.b[0].c (tanpa eval). */
export function getPath(obj, path) {
  const tokens = String(path).replace(/^\$/, '').match(/[^.[\]]+/g) ?? [];
  let cur = obj;
  for (const t of tokens) {
    if (t === '__proto__' || t === 'constructor' || t === 'prototype') throw new Error('Path tidak diizinkan');
    if (cur === null || typeof cur !== 'object' || !Object.hasOwn(cur, t)) throw new Error(`Path "${t}" tidak ditemukan`);
    cur = cur[t];
  }
  return cur;
}

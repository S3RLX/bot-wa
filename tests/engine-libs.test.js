import './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { calculate } from '../src/lib/calc.js';
import { parseFlags } from '../src/lib/flags.js';
import { render, getByPath } from '../src/lib/template.js';
import * as cb from '../src/lib/codeblock.js';
import { addExif, buildStickerExif, readStickerExif } from '../src/lib/webpExif.js';
import { createChatQueue, createMetrics, createRing } from '../src/core/bus.js';
import { isPrivateIp, assertPublicUrl, safeFetchJson } from '../src/services/workflow/net.js';
import { wrapText, textSvg } from '../src/services/sticker.js';

test('calc ilmiah: fungsi, konstanta, error', () => {
  assert.equal(calculate('sqrt(144)'), 12);
  assert.equal(Math.round(calculate('2*pi') * 1000), 6283);
  assert.equal(calculate('ROUND(2.6)+abs(-3)'), 6);
  assert.equal(calculate('2^3^2'), 512);
  assert.throws(() => calculate('hack(1)'), /Fungsi tidak dikenal/);
  assert.throws(() => calculate('sqrt 4'), /Gunakan sqrt/);
  assert.throws(() => calculate('constructor'), /Fungsi tidak dikenal|tidak valid/);
  assert.throws(() => calculate('2+'), /tidak valid/);
});

test('parseFlags menjaga newline dan menolak flag tak dikenal', () => {
  const r = parseFlags('-n -w 40 -l js const a = 1;\nconst b = 2;', { n: 'bool', w: 'num', l: 'str' });
  assert.deepEqual(r.flags, { n: true, w: 40, l: 'js' });
  assert.equal(r.rest, 'const a = 1;\nconst b = 2;');
  assert.deepEqual(parseFlags('-x halo', { n: 'bool' }), { flags: {}, rest: '-x halo' });
  assert.deepEqual(parseFlags('-5 + 3', { n: 'bool' }).flags, {});
});

test('template: aman dari prototype pollution, filter, nilai hilang', () => {
  const scope = { msg: { text: 'Halo', n: 5 }, list: ['a', 'b'], o: { x: { y: 1 } } };
  assert.equal(render('{{msg.text}} {{msg.n}}', scope), 'Halo 5');
  assert.equal(render('{{msg.text|upper}}|{{hilang}}|{{o.x}}', scope), 'HALO||{"y":1}');
  assert.equal(render('{{list.1}}', scope), 'b');
  assert.equal(render('{{__proto__}}{{constructor}}{{msg.constructor}}{{msg.__proto__.x}}', scope), '');
  assert.equal(getByPath({}, 'toString'), undefined);
  assert.equal(render('x'.repeat(5000), {}).length, 2000);
});

test('codeblock: fence, normalisasi, deteksi bahasa, nomor baris, wrap, chunk', () => {
  assert.deepEqual(cb.stripFence('```py\nprint(1)\n```'), { code: 'print(1)', lang: 'py' });
  assert.equal(cb.normalize('\n\n    a\n      b\t\n    c   \n\n'), 'a\n  b\nc');
  const langs = { json: '{"a":1}', python: 'def f(x):\n    return x', javascript: 'const a = () => 1;', sql: 'SELECT * FROM t', bash: 'sudo apt install x', html: '<div>hi</div>', cpp: '#include <x>', go: 'package main', text: 'sekedar teks' };
  for (const [l, code] of Object.entries(langs)) assert.equal(cb.detectLanguage(code), l, l);
  assert.equal(cb.numberLines('a\nb', 9), ' 9 │ a\n10 │ b');
  assert.equal(cb.wrapLines('abcdefghijklmnopqrstuvwxyz', 10), 'abcdefghij\n↪ klmnopqr\n↪ stuvwxyz');
  const long = Array.from({ length: 400 }, (_, i) => `baris ke-${i}`).join('\n');
  const parts = cb.chunkLines(long, 500);
  assert.ok(parts.length > 4 && parts.every((p) => p.length <= 500));
  assert.equal(parts.join('\n'), long);
  assert.equal(cb.chunkLines('x'.repeat(1200), 500).length, 3);
});

test('codeblock: renderCode, diff, tree, getPath', () => {
  const r = cb.renderCode('```js\nconst a = 1;\n```', { lineNumbers: true });
  assert.equal(r.lang, 'js');
  assert.match(r.messages[0], /`js` • 1 baris/);
  assert.ok(r.messages[0].includes('```\n1 │ const a = 1;\n```'));
  assert.equal(cb.renderCode('a```b').messages[0].includes('a´´´b'), true);
  const big = cb.renderCode(Array.from({ length: 50 }, (_, i) => `l${i}`).join('\n'), { maxLines: 10 });
  assert.equal(big.truncated, 40);

  const d = cb.renderDiff('a\nb\nc\nd\ne\nf\ng', 'a\nb\nX\nd\ne\nf\ng', { context: 1 });
  assert.deepEqual([d.added, d.removed, d.identical], [1, 1, false]);
  assert.ok(d.text.includes('- c') && d.text.includes('+ X') && d.text.includes('⋯'));
  assert.equal(cb.renderDiff('x', 'x').identical, true);
  assert.throws(() => cb.diffLines('a\n'.repeat(600), 'b\n'.repeat(600)), RangeError);

  assert.equal(cb.tree({ a: { b: 1 }, c: [true] }), '├── a\n│   └── b: 1\n└── c\n    └── [0]: true');
  const o = { a: [{ b: 'x' }] };
  assert.equal(cb.getPath(o, '.a[0].b'), 'x');
  assert.equal(cb.getPath(o, '$.a.0.b'), 'x');
  assert.throws(() => cb.getPath(o, '.a.zzz'), /tidak ditemukan/);
  assert.throws(() => cb.getPath(o, '.__proto__'), /tidak diizinkan/);
});

// ───────── WebP EXIF: bangun WebP sintetis untuk tiga layout
const chunk = (id, data) => { const h = Buffer.alloc(8); h.write(id, 0, 'ascii'); h.writeUInt32LE(data.length, 4); return Buffer.concat([h, data, data.length & 1 ? Buffer.alloc(1) : Buffer.alloc(0)]); };
const riff = (...chunks) => { const body = Buffer.concat(chunks); const h = Buffer.alloc(12); h.write('RIFF', 0, 'ascii'); h.writeUInt32LE(4 + body.length, 4); h.write('WEBP', 8, 'ascii'); return Buffer.concat([h, body]); };
const vp8 = (w, hgt) => { const d = Buffer.alloc(10); d[3] = 0x9d; d[4] = 0x01; d[5] = 0x2a; d.writeUInt16LE(w, 6); d.writeUInt16LE(hgt, 8); return chunk('VP8 ', d); };
const vp8l = (w, hgt, alpha) => { const d = Buffer.alloc(5); d[0] = 0x2f; d.writeUInt32LE((w - 1) | ((hgt - 1) << 14) | ((alpha ? 1 : 0) << 28), 1); return chunk('VP8L', d); };

test('webpExif: VP8, VP8L+alpha, VP8X; ukuran RIFF benar; EXIF lama diganti', () => {
  const meta = buildStickerExif({ pack: 'Pak ✨', author: 'Budi', emojis: ['😀'] });
  for (const [name, src] of [['VP8', riff(vp8(200, 100))], ['VP8L', riff(vp8l(120, 160, true))]]) {
    const out = addExif(src, meta);
    assert.equal(out.readUInt32LE(4), out.length - 8, `${name}: ukuran RIFF`);
    assert.equal(out.toString('ascii', 12, 16), 'VP8X');
    assert.ok(out[20] & 0x08, `${name}: flag EXIF`);
    assert.equal(readStickerExif(out)['sticker-pack-name'], 'Pak ✨');
  }
  const vp8x = Buffer.concat([Buffer.from([0x10, 0, 0, 0]), Buffer.from([99, 0, 0, 49, 0, 0])]);
  const out = addExif(riff(chunk('VP8X', vp8x), vp8(100, 50)), meta);
  assert.equal(out[20] & 0x18, 0x18);                              // alpha tetap + EXIF
  const again = addExif(out, buildStickerExif({ pack: 'Baru', author: 'X' }));
  assert.equal(readStickerExif(again)['sticker-pack-name'], 'Baru');
  assert.equal(again.toString('latin1').split('EXIF').length - 1, 1); // hanya satu chunk EXIF
  assert.throws(() => addExif(Buffer.from('bukan webp, cuma teks panjang saja!'), meta), /WebP/);
  assert.throws(() => addExif(src_truncated(), meta), /terpotong/);
});
const src_truncated = () => { const b = riff(vp8(10, 10)); return b.subarray(0, b.length - 4); };

test('sticker helper: wrapText & svg aman dari injeksi', () => {
  assert.deepEqual(wrapText('halo dunia yang indah sekali', 10, 3), ['halo dunia', 'yang indah', 'sekali']);
  assert.equal(wrapText('a b c d e f g h', 3, 2).length, 2);
  const svg = textSvg(['<script>alert(1)</script>']);
  assert.ok(!svg.includes('<script>') && svg.includes('&lt;script&gt;'));
});

test('ChatQueue: berurutan per chat, paralel antar chat, dibatasi', async () => {
  const q = createChatQueue({ maxConcurrent: 2 });
  const log = [];
  const job = (name, ms) => async () => { log.push(`${name}+`); await new Promise((r) => setTimeout(r, ms)); log.push(`${name}-`); };
  await Promise.all([q.run('A', job('a1', 30)), q.run('A', job('a2', 5)), q.run('B', job('b1', 5)), q.run('C', job('c1', 5))]);
  assert.ok(log.indexOf('a1-') < log.indexOf('a2+'), 'chat sama berurutan');
  assert.ok(log.indexOf('b1+') < log.indexOf('a1-'), 'chat berbeda paralel');
  let active = 0; let peak = 0;
  const q2 = createChatQueue({ maxConcurrent: 3 });
  await Promise.all(Array.from({ length: 10 }, (_, i) => q2.run(`k${i}`, async () => { peak = Math.max(peak, ++active); await new Promise((r) => setTimeout(r, 5)); active--; })));
  assert.equal(peak, 3);
  await assert.rejects(q.run('E', async () => { throw new Error('x'); }), /x/);
  assert.equal(await q.run('E', async () => 'lanjut'), 'lanjut');     // error tidak memblokir antrean
  assert.equal(q.pendingChats, 0);
});

test('metrics & ring', () => {
  let t = 60_000 * 100;
  const m = createMetrics(() => t);
  m.inc('x'); m.inc('x', 2); t += 60_000; m.inc('x');
  const s = m.series('x', 3);
  assert.deepEqual(s, [0, 3, 1]);
  t += 60_000 * 70; m.inc('x');
  assert.equal(m.total('x'), 1);                                      // data lama dibuang
  const r = createRing(3); [1, 2, 3, 4].forEach((i) => r.push(i));
  assert.deepEqual(r.toArray(), [2, 3, 4]);
});

test('SSRF: isPrivateIp, assertPublicUrl, safeFetchJson', async () => {
  for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '100.64.0.1', '0.0.0.0', '::1', 'fe80::1', 'fd00::1', '::ffff:127.0.0.1', '::ffff:7f00:1', '::ffff:a00:1', 'bukan-ip']) assert.equal(isPrivateIp(ip), true, ip);
  for (const ip of ['8.8.8.8', '1.1.1.1', '93.184.216.34', '2001:4860:4860::8888', '172.32.0.1']) assert.equal(isPrivateIp(ip), false, ip);
  const pub = async () => [{ address: '93.184.216.34' }];
  const priv = async () => [{ address: '10.0.0.5' }];
  assert.equal((await assertPublicUrl('https://example.com/x', { lookup: pub })).hostname, 'example.com');
  for (const bad of ['http://localhost/x', 'http://svc.internal/', 'http://127.0.0.1/', 'http://[::1]/', 'ftp://example.com', 'file:///etc/passwd', 'http://u:p@example.com/', 'bukan url']) await assert.rejects(assertPublicUrl(bad, { lookup: pub }), undefined, bad);
  await assert.rejects(assertPublicUrl('https://rebind.example.com', { lookup: priv }), /jaringan privat/);

  const mk = (body, init) => async () => new Response(body, init);
  assert.deepEqual(await safeFetchJson('https://example.com', { lookup: pub, fetchImpl: mk('{"a":1}') }), { a: 1 });
  assert.deepEqual(await safeFetchJson('https://example.com', { lookup: pub, fetchImpl: mk('bukan json') }), { text: 'bukan json' });
  await assert.rejects(safeFetchJson('https://example.com', { lookup: pub, fetchImpl: mk('', { status: 302, headers: { location: 'http://127.0.0.1' } }) }), /Redirect/);
  await assert.rejects(safeFetchJson('https://example.com', { lookup: pub, fetchImpl: mk('x'.repeat(5000)), maxBytes: 1000 }), /terlalu besar/);
  await assert.rejects(safeFetchJson('https://example.com', { lookup: pub, fetchImpl: mk('', { status: 500 }) }), /HTTP 500/);
  await assert.rejects(safeFetchJson('https://example.com', { lookup: pub, timeoutMs: 20, fetchImpl: (u, { signal }) => new Promise((_, rej) => signal.addEventListener('abort', () => rej(Object.assign(new Error('a'), { name: 'AbortError' })))) }), /timeout/);
});

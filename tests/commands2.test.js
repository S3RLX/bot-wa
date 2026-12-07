import { fakeMsg } from './helpers.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { compose } from '../src/core/pipeline.js';
import { buildContext } from '../src/core/context.js';
import { middlewares } from '../src/middlewares/index.js';
import { makeApp } from './appFactory.js';
import { readStickerExif } from '../src/lib/webpExif.js';
import { HttpError } from '../src/services/http.js';
import { UserError } from '../src/lib/errors.js';

const run = compose(middlewares);
const OWNER = { userId: 'o@s.whatsapp.net', sender: 'o@s.whatsapp.net', from: 'o@s.whatsapp.net', senderJids: ['6289999@s.whatsapp.net'] };
let seq = 0;
const user = () => { const j = `p${++seq}@s.whatsapp.net`; return { userId: j, sender: j, from: j, senderJids: [j] }; };
const send = (app, text, over = {}) => run(buildContext(app, fakeMsg({ text, ...user(), ...over })));
const textOf = (m) => m?.content.text ?? m?.content.caption;
const lastText = (app) => textOf(app.sock.sent.filter((s) => !s.content.react).at(-1));
const app0 = (o = {}) => makeApp({ reactOnCommand: 'off', 'antiSpam.enabled': 'off', ...o });

const GROUP = '120@g.us';
const admin = { from: GROUP, sender: '6281@s.whatsapp.net', userId: '6281@s.whatsapp.net', senderJids: ['6281@s.whatsapp.net'] };
const member = { from: GROUP, sender: '6282@s.whatsapp.net', userId: '6282@s.whatsapp.net', senderJids: ['6282@s.whatsapp.net'] };

test('UsageError → kartu "Cara pakai" dengan format & contoh', async () => {
  const app = await app0();
  await send(app, '!dice abc');
  const t = lastText(app);
  assert.ok(t.includes('Cara pakai') && t.includes('Notasi dadu tidak valid') && t.includes('!dice [jumlah sisi | NdM+K]') && t.includes('!dice 3d6+2'), t);
  await send(app, '!slot');
  assert.match(lastText(app), /Taruhan harus 10/);
  await send(app, '!choose satu');
  assert.match(lastText(app), /minimal 2 opsi/);
});

test('command dinonaktifkan, breaker, timeout, HttpError, UserError', async () => {
  const app = await app0();
  await send(app, '!cmd off slot', OWNER);
  assert.match(lastText(app), /dinonaktifkan/);
  await send(app, '!slot 100');
  assert.match(lastText(app), /dinonaktifkan oleh owner/);
  await send(app, '!slot 100', OWNER); assert.match(lastText(app), /🎰/);       // owner tetap bisa
  await send(app, '!cmd off cmd', OWNER); assert.match(lastText(app), /dilindungi/);
  await send(app, '!cmd on slot', OWNER); await send(app, '!slot 100');
  assert.match(lastText(app), /🎰/);

  let n = 0;
  app.commands.set('boom', { name: 'boom', category: 'x', description: 'x', async execute() { n++; throw new Error('meledak'); } });
  app.commands.set('slow', { name: 'slow', category: 'x', timeout: 0.05, async execute() { await new Promise((r) => setTimeout(r, 400)); } });
  app.commands.set('api', { name: 'api', category: 'x', async execute() { throw new HttpError('x', { status: 503, userMessage: 'Server sedang bermasalah (HTTP 503).' }); } });
  app.commands.set('soft', { name: 'soft', category: 'x', async execute() { throw new UserError('salah input'); } });
  await send(app, '!soft'); assert.equal(lastText(app), '⚠️ salah input');
  await send(app, '!api'); assert.equal(lastText(app), '⚠️ Server sedang bermasalah (HTTP 503).');
  await send(app, '!slow'); assert.match(lastText(app), /timeout/i);
  for (let i = 0; i < 5; i++) await send(app, '!boom');
  assert.equal(n, 5);
  assert.match(lastText(app), /Terjadi kesalahan/);
  await send(app, '!boom');                                                       // breaker terbuka: tidak dieksekusi lagi
  assert.equal(n, 5);
  assert.match(lastText(app), /dipulihkan otomatis/);
  const pg = (await import('../src/core/context.js'));
  assert.ok(pg);
  await send(app, '!heal', OWNER);                                                // heal mereset breaker (dan memuat ulang command)
  assert.match(lastText(app), /Hasil Heal/);
  assert.equal(app.health.isOpen('boom').open, false);
});

test('help: indeks, kategori, detail, pencarian, owner tersembunyi', async () => {
  const app = await app0();
  await send(app, '!help');
  const idx = lastText(app);
  assert.ok(idx.includes('📚 Kategori') && idx.includes('economy') && idx.includes('sticker') && idx.includes('roblox'), idx);
  assert.ok(!idx.includes('heal'));                                               // perintah owner disembunyikan
  await send(app, '!help economy'); assert.ok(lastText(app).includes('!daily') && lastText(app).includes('!slot'));
  await send(app, '!help sticker');
  assert.ok(['Format', 'Contoh', 'Alias', 'Cooldown'].every((k) => lastText(app).includes(k)), lastText(app));
  await send(app, '!help search stiker'); assert.match(lastText(app), /sticker/);
  await send(app, '!help heal'); assert.match(lastText(app), /tidak ditemukan/);
  await send(app, '!help heal', OWNER); assert.match(lastText(app), /Pemulihan otomatis|heal/);
  await send(app, '!help zzz'); assert.match(lastText(app), /tidak ditemukan/);
});

test('ekonomi & fun: daily streak, slot beranimasi (edit), dice, calc', async () => {
  const app = await app0({ defaultCooldown: '0' });
  const u = user();
  await send(app, '!daily', u);
  assert.ok(lastText(app).includes('+500 coins') && lastText(app).includes('Streak'));
  await send(app, '!daily', u); assert.match(lastText(app), /Belum bisa klaim/);

  app.settings.set('ui.animations', 'on');
  const s = user(); app.repos.users.touch(s.userId, 'S', 1000);
  const before = app.sock.sent.length;
  await send(app, '!slot 100', s);
  const msgs = app.sock.sent.slice(before).filter((m) => !m.content.react);
  assert.equal(msgs.length, 4);                                                    // 1 pesan + 3 edit
  assert.ok(msgs.slice(1).every((m) => m.content.edit?.id === 'S' + (parseInt(msgs[0].content.edit?.id?.slice(1) ?? 0, 10) || msgs[1].content.edit.id.slice(1))));
  assert.match(textOf(msgs[0]), /🔄/);
  assert.match(textOf(msgs[3]), /Saldo/);
  app.settings.set('ui.animations', 'off');

  await send(app, '!dice 3d6+2'); assert.match(lastText(app), /Total:\* \*\d+\*/);
  await send(app, '!dice 99d6'); assert.match(lastText(app), /1–20/);
  await send(app, '!calc sqrt(144)+2^3'); assert.ok(lastText(app).includes('= 20'));
  await send(app, '!calc 1/0'); assert.match(lastText(app), /Pembagian dengan nol/);
});

test('tools kode: code, diff, json (path, tree, minify)', async () => {
  const app = await app0();
  await send(app, '!code -n -l python def f(x):\n    return x');
  assert.ok(lastText(app).includes('`python`') && lastText(app).includes('1 │ def f(x):') && lastText(app).includes('2 │     return x'), lastText(app));
  await send(app, '!code', { quotedText: 'const a = 1;' });
  assert.ok(lastText(app).includes('`javascript`'));
  await send(app, '!code'); assert.match(lastText(app), /Cara pakai/);
  const many = Array.from({ length: 300 }, (_, i) => `linee_${i}_${'x'.repeat(30)}`).join('\n');
  const before = app.sock.sent.length;
  await send(app, `!code ${many}`);
  assert.ok(app.sock.sent.length - before >= 3 && app.sock.sent.length - before <= 6);    // dipecah otomatis, maks 4 + catatan

  await send(app, '!diff a\nb\nc\n---\na\nX\nc');
  assert.ok(lastText(app).includes('- b') && lastText(app).includes('+ X') && lastText(app).includes('+1 −1'), lastText(app));
  await send(app, '!diff sama\n---\nsama'); assert.match(lastText(app), /identik/);
  await send(app, '!diff hanya satu'); assert.match(lastText(app), /Cara pakai/);

  await send(app, '!json {"a":{"b":[1,2]}}'); assert.ok(lastText(app).includes('"b": ['));
  await send(app, '!json -m {"a": 1, "b": 2}'); assert.ok(lastText(app).includes('{"a":1,"b":2}'));
  await send(app, '!json .a.b[1] {"a":{"b":[10,20]}}'); assert.ok(lastText(app).includes('20'));
  await send(app, '!json .a', { quotedText: '{"a":{"z":true}}' }); assert.ok(lastText(app).includes('"z": true'));
  await send(app, '!json -k {"a":{"b":1}}'); assert.ok(lastText(app).includes('└── b: 1'));
  await send(app, '!json {rusak'); assert.match(lastText(app), /JSON tidak valid/);
  await send(app, '!json .zz {"a":1}'); assert.match(lastText(app), /tidak ditemukan/);
  await send(app, '!hash all abc'); assert.ok(lastText(app).includes('ba7816bf8f01cfea') && lastText(app).includes('900150983cd24fb0'));
});

test('grup: promote/demote/warn (kick otomatis)/warns/link/groupinfo', async () => {
  const app = await app0({ defaultCooldown: '0' });
  const tag = { mentions: ['6282@s.whatsapp.net'] };
  await send(app, '!promote @x', { ...member, ...tag }); assert.match(lastText(app), /khusus admin/);
  await send(app, '!promote @x', { ...admin, ...tag });
  assert.deepEqual(app.sock.calls.groupUpdates.at(-1), [GROUP, ['6282@s.whatsapp.net'], 'promote']);
  await send(app, '!demote', admin); assert.match(lastText(app), /Cara pakai/);
  await send(app, '!demote @x', { ...admin, ...tag });
  assert.equal(app.sock.calls.groupUpdates.at(-1)[2], 'demote');

  for (let i = 1; i <= 2; i++) { await send(app, '!warn @x spam', { ...admin, ...tag }); assert.ok(lastText(app).includes(`${i}/3`)); }
  await send(app, '!warns', { ...member });
  assert.ok(lastText(app).includes('2/3'));
  await send(app, '!warn @x spam', { ...admin, ...tag });
  assert.ok(lastText(app).includes('dikeluarkan'));
  assert.deepEqual(app.sock.calls.groupUpdates.at(-1), [GROUP, ['6282@s.whatsapp.net'], 'remove']);
  assert.equal(app.repos.groups.warnCount(GROUP, '6282@s.whatsapp.net'), 0);
  await send(app, '!warn @a', { ...admin, mentions: ['6281@s.whatsapp.net'] }); assert.match(lastText(app), /admin/);

  await send(app, '!link', admin); assert.ok(lastText(app).includes('https://chat.whatsapp.com/INVITECODE'));
  await send(app, '!groupinfo', member);
  assert.ok(lastText(app).includes('Grup Tes') && lastText(app).includes('Anggota:* 3'), lastText(app));
  await send(app, '!link', { ...member }); assert.match(lastText(app), /khusus admin/);
});

test('owner: health, maintenance, workflow, calls, dashboard, cmd list', async () => {
  const app = await app0();
  await send(app, '!health', OWNER); assert.ok(lastText(app).includes('Kesehatan Bot') && lastText(app).includes('🟢 OK'));
  app.health.failure('x', new Error('uji')); await send(app, '!health', OWNER); assert.match(lastText(app), /uji/);
  await send(app, '!health reset x', OWNER); assert.match(lastText(app), /direset/);
  await send(app, '!maintenance', OWNER); assert.match(lastText(app), /Maintenance/);
  const id = app.repos.workflows.create('Sapaan', { nodes: [{ id: 't', type: 'trigger.message', x: 0, y: 0, data: {} }], edges: [] });
  await send(app, '!wf', OWNER); assert.ok(lastText(app).includes('Sapaan') && lastText(app).includes('⚪'));
  await send(app, `!wf on ${id}`, OWNER); assert.match(lastText(app), /diaktifkan/);
  assert.equal(app.repos.workflows.get(id).enabled, true);
  await send(app, '!wf on 999', OWNER); assert.match(lastText(app), /tidak ditemukan/);
  app.repos.calls.add({ jid: '6285@s.whatsapp.net', action: 'rejected' });
  await send(app, '!calls', OWNER); assert.ok(lastText(app).includes('6285') && lastText(app).includes('Total'));
  await send(app, '!dashboard', OWNER); assert.ok(lastText(app).includes('127.0.0.1'));
  await send(app, '!cmd list', OWNER); assert.match(lastText(app), /Semua perintah aktif/);
  await send(app, '!health', user()); assert.match(lastText(app), /khusus owner/);
});

test('/stats memuat grafik & kesehatan; profile menampilkan streak/AFK', async () => {
  const app = await app0();
  await send(app, '!stats'); const t = lastText(app);
  assert.ok(t.includes('Statistik Bot') && t.includes('pesan') && /[▁-█]{60}/.test(t));
  const u = user(); await send(app, '!daily', u); app.repos.users.setAfk(u.userId, 'rapat');
  await send(app, '!profile @u', { ...user(), mentions: [u.userId] });
  assert.ok(lastText(app).includes('AFK: rapat') && lastText(app).includes('Streak daily') === false);
  await send(app, 'aku kembali', u);
  assert.match(lastText(app), /Selamat datang kembali/);   // AFK dihapus otomatis saat pemilik mengirim pesan
  assert.equal(app.repos.users.get(u.userId).afk_since, null);
});

// ───────── Stiker (sharp & ffmpeg sungguhan bila tersedia)
const sharp = await import('sharp').then((m) => m.default).catch(() => null);
const hasFfmpeg = await new Promise((r) => import('node:child_process').then((cp) => cp.spawn('ffmpeg', ['-version']).on('error', () => r(false)).on('close', (c) => r(c === 0))));

async function stickerApp(extra = {}) {
  const app = await app0();
  const photo = await sharp({ create: { width: 640, height: 400, channels: 3, background: { r: 20, g: 110, b: 200 } } }).jpeg().toBuffer();
  app.downloadMedia = async (raw) => { app.lastDownload = raw; return photo; };
  return { app, photo, ...extra };
}
const imgMsg = { media: { kind: 'image', mimetype: 'image/jpeg', size: 20_000 } };

test('stiker: gambar → WebP 512x512 + metadata paket; mode & pack kustom', { skip: !sharp }, async () => {
  const { app } = await stickerApp();
  await send(app, '!s', imgMsg);
  const st = app.sock.sent.at(-1);
  assert.ok(Buffer.isBuffer(st.content.sticker));
  const meta = await sharp(st.content.sticker).metadata();
  assert.deepEqual([meta.format, meta.width, meta.height], ['webp', 512, 512]);
  assert.ok(st.content.sticker.length < 100 * 1024);
  assert.equal(readStickerExif(st.content.sticker)['sticker-pack-name'], 'MyWABot');

  await send(app, '!sticker circle Paket Lucu | Budi', imgMsg);
  const ex = readStickerExif(app.sock.sent.at(-1).content.sticker);
  assert.deepEqual([ex['sticker-pack-name'], ex['sticker-pack-publisher']], ['Paket Lucu', 'Budi']);
  const circle = await sharp(app.sock.sent.at(-1).content.sticker).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  assert.equal(circle.data[3], 0);                                                  // sudut kiri-atas transparan (lingkaran)
  await send(app, '!s full', imgMsg);
  assert.ok(Buffer.isBuffer(app.sock.sent.at(-1).content.sticker));
  assert.equal(app.repos.stats.top(20).find((x) => x.command === 'sticker').errors, 0);
});

test('stiker: reply media, repack (take), toimg, stext, smeme, galat', { skip: !sharp }, async () => {
  const { app } = await stickerApp();
  await send(app, '!s', { quotedMedia: imgMsg.media, quotedId: 'QID', quoted: { imageMessage: {} }, quotedParticipant: 'x@s.whatsapp.net' });
  assert.equal(app.lastDownload.key.id, 'QID');                                     // mengunduh pesan yang di-reply
  const sticker = app.sock.sent.at(-1).content.sticker;
  app.downloadMedia = async () => sticker;

  await send(app, '!take Koleksi | Aku', { media: { kind: 'sticker', animated: false, size: 5000 } });
  assert.equal(readStickerExif(app.sock.sent.at(-1).content.sticker)['sticker-pack-name'], 'Koleksi');
  await send(app, '!toimg', { media: { kind: 'sticker', animated: false, size: 5000 } });
  assert.equal((await sharp(app.sock.sent.at(-1).content.image).metadata()).format, 'png');
  await send(app, '!stext halo dunia semua');
  assert.equal(readStickerExif(app.sock.sent.at(-1).content.sticker)['sticker-pack-publisher'], 'Sticker Bot');
  app.downloadMedia = async () => sharp({ create: { width: 300, height: 300, channels: 3, background: '#fff' } }).jpeg().toBuffer();
  await send(app, '!smeme atas | bawah', imgMsg);
  assert.ok(Buffer.isBuffer(app.sock.sent.at(-1).content.sticker));

  await send(app, '!s'); assert.match(lastText(app), /Kirim atau reply gambar/);
  await send(app, '!toimg', imgMsg); assert.match(lastText(app), /stiker/);        // tipe media salah
  await send(app, '!s', { media: { kind: 'image', size: 50 * 1048576 } }); assert.match(lastText(app), /terlalu besar/);
  await send(app, '!stext ' + 'x'.repeat(100)); assert.match(lastText(app), /Maksimal 80/);
  await send(app, '!smeme', imgMsg); assert.match(lastText(app), /Cara pakai|Tulis teks/);
});

test('stiker: video lewat ffmpeg (disuntik) & pesan bila sharp/ffmpeg tak ada', { skip: !sharp }, async () => {
  const calls = [];
  const app = await makeApp({ reactOnCommand: 'off', 'antiSpam.enabled': 'off' }, undefined, {
    ffmpeg: async (args) => { calls.push(args); const webp = await sharp({ create: { width: 64, height: 64, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } } }).webp().toBuffer(); fs.writeFileSync(args.at(-1), webp); },
  });
  app.downloadMedia = async () => Buffer.from('video');
  await send(app, '!s', { media: { kind: 'video', seconds: 20, size: 100_000 } });
  assert.match(textOf(app.sock.sent.find((m) => m.content.text?.includes('dipotong'))), /8 detik/);
  assert.ok(Buffer.isBuffer(app.sock.sent.at(-1).content.sticker));
  assert.equal(calls[0][calls[0].indexOf('-t') + 1], '8');                           // durasi dibatasi
  assert.deepEqual(fs.readdirSync(app.tmpDir), []);                                   // file sementara dibersihkan

  const noSharp = await makeApp({ reactOnCommand: 'off', 'antiSpam.enabled': 'off' }, undefined, { loadSharp: async () => { throw new Error('tidak ada'); } });
  noSharp.downloadMedia = async () => Buffer.from('x');
  await send(noSharp, '!s', imgMsg); assert.match(lastText(noSharp), /npm install/);
  const noFfmpeg = await makeApp({ reactOnCommand: 'off', 'antiSpam.enabled': 'off' }, undefined, { ffmpeg: async () => { throw new UserError('ffmpeg belum terpasang di server, stiker video/GIF tidak tersedia.'); } });
  noFfmpeg.downloadMedia = async () => Buffer.from('x');
  await send(noFfmpeg, '!s', { media: { kind: 'video', seconds: 3, size: 10 } }); assert.match(lastText(noFfmpeg), /ffmpeg belum terpasang/);
  assert.deepEqual(fs.readdirSync(noFfmpeg.tmpDir), []);
});

test('stiker video nyata dengan ffmpeg', { skip: !sharp || !hasFfmpeg }, async () => {
  const app = await app0();
  const { spawnSync } = await import('node:child_process');
  const f = path.join(app.tmpDir, 'src.mp4');
  spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=duration=2:size=320x240:rate=15', f]);
  const buf = fs.readFileSync(f); fs.rmSync(f);
  app.downloadMedia = async () => buf;
  await send(app, '!s full', { media: { kind: 'video', seconds: 2, size: buf.length } });
  const out = app.sock.sent.at(-1).content.sticker;
  const m = await sharp(out, { animated: true }).metadata();
  assert.ok(m.pages > 10 && m.width === 512 && out.length < 500 * 1024);
  assert.equal(readStickerExif(out)['sticker-pack-name'], 'MyWABot');
});

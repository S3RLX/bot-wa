import { spawn } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { UserError } from '../lib/errors.js';
import { addExif, buildStickerExif } from '../lib/webpExif.js';

const SIZE = 512;
const MAX_STATIC = 100 * 1024;
const MAX_ANIMATED = 500 * 1024;

const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]);

/** Bungkus teks per baris (maks `width` karakter per baris, maks `maxLines`). */
export function wrapText(text, width, maxLines) {
  const words = String(text).replace(/\s+/g, ' ').trim().split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ([...(cur ? `${cur} ${w}` : w)].length <= width) cur = cur ? `${cur} ${w}` : w;
    else { if (cur) lines.push(cur); cur = [...w].length > width ? [...w].slice(0, width).join('') : w; }
  }
  if (cur) lines.push(cur);
  return lines.slice(0, maxLines);
}

export function textSvg(lines, { size = SIZE, color = '#ffffff', stroke = '#000000', valign = 'middle' } = {}) {
  const longest = Math.max(...lines.map((l) => [...l].length), 1);
  const fontSize = Math.max(28, Math.min(120, Math.floor((size * 0.9) / (longest * 0.74)), Math.floor((size * 0.9) / (lines.length * 1.15))));
  const lineH = fontSize * 1.15;
  const total = lineH * lines.length;
  const startY = valign === 'top' ? fontSize + 12 : valign === 'bottom' ? size - total - 12 + fontSize : (size - total) / 2 + fontSize * 0.85;
  const tspans = lines.map((l, i) => `<tspan x="${size / 2}" y="${(startY + i * lineH).toFixed(1)}">${esc(l)}</tspan>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><text text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif" font-weight="bold" font-size="${fontSize}" fill="${color}" stroke="${stroke}" stroke-width="${Math.max(2, fontSize / 12)}" paint-order="stroke" stroke-linejoin="round">${tspans}</text></svg>`;
}

/** Jalankan ffmpeg dengan batas waktu; mengembalikan stderr bila gagal. */
export function runFfmpeg(args, { timeoutMs = 45_000 } = {}) {
  return new Promise((resolve, reject) => {
    const p = spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', ...args], { stdio: ['ignore', 'ignore', 'pipe'] });
    let err = '';
    const timer = setTimeout(() => { p.kill('SIGKILL'); reject(new UserError('Konversi video terlalu lama (timeout).')); }, timeoutMs);
    p.stderr.on('data', (d) => { err += d; });
    p.on('error', (e) => { clearTimeout(timer); reject(e.code === 'ENOENT' ? new UserError('ffmpeg belum terpasang di server, stiker video/GIF tidak tersedia.') : e); });
    p.on('close', (code) => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error(`ffmpeg gagal: ${err.slice(0, 200)}`)); });
  });
}

/**
 * Pembuat stiker WhatsApp (WebP 512x512 + metadata paket).
 * Gambar → sharp. Video/GIF → ffmpeg. `loadSharp` & `ffmpeg` bisa disuntik untuk pengujian.
 */
export function createStickerService({ app, loadSharp, ffmpeg = runFfmpeg }) {
  let sharpPromise;
  const sharp = () => (sharpPromise ??= (loadSharp ?? (() => import('sharp').then((m) => m.default)))().catch(() => {
    sharpPromise = undefined;
    throw new UserError('Modul gambar (sharp) belum terpasang. Jalankan: npm install');
  }));
  const cfg = () => app.settings.get().sticker;
  const finish = (webp, { pack, author, emojis } = {}) =>
    addExif(webp, buildStickerExif({ pack: pack ?? cfg().pack, author: author ?? cfg().author, emojis: emojis ?? ['🤖'] }));

  /** Turunkan kualitas sampai ukuran memenuhi batas WhatsApp. */
  async function fit(make, limit, start) {
    let q = start;
    for (;;) {
      const out = await make(q);
      if (out.length <= limit || q <= 20) return out;
      q -= 15;
    }
  }

  const resizeOpts = (mode) =>
    mode === 'full' ? { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } } : { fit: 'cover', position: 'attention' };

  return {
    async image(buffer, { mode = 'crop', ...meta } = {}) {
      const S = await sharp();
      const make = async (q) => {
        let img = S(buffer, { animated: false, failOn: 'none' }).rotate().resize(SIZE, SIZE, resizeOpts(mode)).ensureAlpha();
        if (mode === 'circle') {
          img = S(await img.png().toBuffer()).composite([{ input: Buffer.from(`<svg width="${SIZE}" height="${SIZE}"><circle cx="${SIZE / 2}" cy="${SIZE / 2}" r="${SIZE / 2}"/></svg>`), blend: 'dest-in' }]);
        }
        return img.webp({ quality: q, effort: 4 }).toBuffer();
      };
      return finish(await fit(make, MAX_STATIC, cfg().quality), meta);
    },

    /** Gambar animasi (GIF/WebP animasi) lewat sharp. */
    async animatedImage(buffer, { mode = 'crop', ...meta } = {}) {
      const S = await sharp();
      const make = (q) => S(buffer, { animated: true, failOn: 'none' }).resize(SIZE, SIZE, resizeOpts(mode)).webp({ quality: q, effort: 3, loop: 0 }).toBuffer();
      return finish(await fit(make, MAX_ANIMATED, Math.min(cfg().quality, 60)), meta);
    },

    async video(buffer, { mode = 'crop', seconds, ...meta } = {}) {
      const dir = app.tmpDir;
      await fs.mkdir(dir, { recursive: true });
      const id = randomUUID();
      const inFile = path.join(dir, `${id}.in`);
      const outFile = path.join(dir, `${id}.webp`);
      const maxSec = Math.min(cfg().maxVideoSec, seconds || cfg().maxVideoSec);
      const scale = mode === 'full'
        ? `scale=${SIZE}:${SIZE}:force_original_aspect_ratio=decrease,format=rgba,pad=${SIZE}:${SIZE}:(ow-iw)/2:(oh-ih)/2:color=0x00000000`
        : `scale=${SIZE}:${SIZE}:force_original_aspect_ratio=increase,crop=${SIZE}:${SIZE}`;
      try {
        await fs.writeFile(inFile, buffer);
        const make = async (q, fps) => {
          await ffmpeg(['-i', inFile, '-t', String(maxSec), '-vf', `fps=${fps},${scale}`, '-an', '-c:v', 'libwebp', '-loop', '0', '-preset', 'default', '-q:v', String(q), '-compression_level', '4', outFile]);
          return fs.readFile(outFile);
        };
        let out;
        for (const [q, fps] of [[50, 15], [35, 12], [25, 10], [15, 8]]) {
          out = await make(q, fps);
          if (out.length <= MAX_ANIMATED) break;
        }
        if (out.length > MAX_ANIMATED) throw new UserError('Video terlalu kompleks untuk dijadikan stiker (>500 KB). Coba yang lebih pendek.');
        return finish(out, meta);
      } finally {
        await Promise.allSettled([fs.rm(inFile, { force: true }), fs.rm(outFile, { force: true })]);
      }
    },

    async text(text, { color = '#ffffff', ...meta } = {}) {
      const S = await sharp();
      const lines = wrapText(text, 14, 6);
      if (!lines.length) throw new UserError('Teks kosong.');
      const webp = await S(Buffer.from(textSvg(lines, { color }))).webp({ quality: 90 }).toBuffer();
      return finish(webp, meta);
    },

    /** Stiker meme: teks atas/bawah di atas gambar. */
    async meme(buffer, { top = '', bottom = '', ...meta } = {}) {
      const S = await sharp();
      const layers = [];
      if (top) layers.push({ input: Buffer.from(textSvg(wrapText(top.toUpperCase(), 16, 3), { valign: 'top' })) });
      if (bottom) layers.push({ input: Buffer.from(textSvg(wrapText(bottom.toUpperCase(), 16, 3), { valign: 'bottom' })) });
      if (!layers.length) throw new UserError('Beri teks atas dan/atau bawah.');
      const make = async (q) => S(await S(buffer, { failOn: 'none' }).rotate().resize(SIZE, SIZE, { fit: 'cover' }).png().toBuffer()).composite(layers).webp({ quality: q }).toBuffer();
      return finish(await fit(make, MAX_STATIC, cfg().quality), meta);
    },

    /** Ganti nama paket/author stiker yang sudah ada (EXIF lama diganti). */
    repack: (webp, meta = {}) => finish(webp, meta),

    /** Stiker → PNG (frame pertama bila animasi). */
    async toImage(buffer) {
      const S = await sharp();
      return S(buffer, { animated: false, failOn: 'none' }).png().toBuffer();
    },
  };
}

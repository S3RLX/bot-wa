import { randomBytes } from 'node:crypto';

/** Bangun blok EXIF khusus WhatsApp berisi metadata paket stiker. */
export function buildStickerExif({ pack = '', author = '', emojis = [] } = {}) {
  const json = Buffer.from(JSON.stringify({
    'sticker-pack-id': randomBytes(16).toString('hex'),
    'sticker-pack-name': pack,
    'sticker-pack-publisher': author,
    emojis,
  }), 'utf8');
  const header = Buffer.from([0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00, 0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00, 0x00, 0x00, 0x16, 0x00, 0x00, 0x00]);
  header.writeUInt32LE(json.length, 14);
  return Buffer.concat([header, json]);
}

function readChunks(buf) {
  if (buf.length < 20 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') throw new Error('Bukan file WebP yang valid');
  const chunks = [];
  let off = 12;
  while (off + 8 <= buf.length) {
    const id = buf.toString('ascii', off, off + 4);
    const size = buf.readUInt32LE(off + 4);
    if (off + 8 + size > buf.length) throw new Error('WebP terpotong');
    chunks.push({ id, data: buf.subarray(off + 8, off + 8 + size) });
    off += 8 + size + (size & 1);
  }
  return chunks;
}

/** Dimensi dari chunk bitstream VP8 / VP8L (untuk membangun VP8X bila belum ada). */
function dimensions(chunk) {
  const d = chunk.data;
  if (chunk.id === 'VP8 ') {
    if (d[3] !== 0x9d || d[4] !== 0x01 || d[5] !== 0x2a) throw new Error('Header VP8 tidak valid');
    return { width: d.readUInt16LE(6) & 0x3fff, height: d.readUInt16LE(8) & 0x3fff, alpha: false };
  }
  if (chunk.id === 'VP8L') {
    if (d[0] !== 0x2f) throw new Error('Header VP8L tidak valid');
    const bits = d.readUInt32LE(1);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1, alpha: ((bits >>> 28) & 1) === 1 };
  }
  throw new Error(`Chunk gambar tidak dikenal: ${chunk.id}`);
}

const u24 = (n) => Buffer.from([n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff]);

/** Sisipkan/ganti chunk EXIF pada WebP (statis maupun animasi), memperbaiki VP8X & ukuran RIFF. */
export function addExif(webp, exif) {
  const chunks = readChunks(webp).filter((c) => c.id !== 'EXIF');
  if (chunks[0]?.id === 'VP8X') {
    chunks[0] = { id: 'VP8X', data: Buffer.from(chunks[0].data) };
    chunks[0].data[0] |= 0x08;
  } else {
    const img = chunks.find((c) => c.id === 'VP8 ' || c.id === 'VP8L');
    if (!img) throw new Error('Tidak ada data gambar di WebP');
    const { width, height, alpha } = dimensions(img);
    const flags = 0x08 | (alpha || chunks.some((c) => c.id === 'ALPH') ? 0x10 : 0);
    chunks.unshift({ id: 'VP8X', data: Buffer.concat([Buffer.from([flags, 0, 0, 0]), u24(width - 1), u24(height - 1)]) });
  }
  chunks.push({ id: 'EXIF', data: exif });

  const body = Buffer.concat(chunks.map((c) => {
    const head = Buffer.alloc(8);
    head.write(c.id, 0, 'ascii');
    head.writeUInt32LE(c.data.length, 4);
    return Buffer.concat([head, c.data, c.data.length & 1 ? Buffer.from([0]) : Buffer.alloc(0)]);
  }));
  const riff = Buffer.alloc(12);
  riff.write('RIFF', 0, 'ascii');
  riff.writeUInt32LE(4 + body.length, 4);
  riff.write('WEBP', 8, 'ascii');
  return Buffer.concat([riff, body]);
}

/** Baca kembali JSON metadata stiker (untuk verifikasi/tes). */
export function readStickerExif(webp) {
  const c = readChunks(webp).find((x) => x.id === 'EXIF');
  if (!c) return null;
  const len = c.data.readUInt32LE(14);
  return JSON.parse(c.data.subarray(22, 22 + len).toString('utf8'));
}

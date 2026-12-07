import { UserError } from '../../lib/errors.js';

const MODES = ['crop', 'full', 'circle'];

export default {
  name: 'sticker',
  aliases: ['s', 'stiker', 'sgif'],
  description: 'Buat stiker dari gambar / video / GIF',
  usage: 'sticker [crop|full|circle] [paket | author]   (kirim atau reply media)',
  examples: ['sticker', 'sticker full', 'sticker circle Paket Lucu | Budi'],
  timeout: 60,
  cooldown: 8,
  async execute({ app, args, text, ui, getMedia, sendSticker, reply }) {
    const media = await getMedia({ allow: ['image', 'video', 'sticker'] });
    const mode = MODES.includes(args[0]?.toLowerCase()) ? args[0].toLowerCase() : 'crop';
    const rest = (MODES.includes(args[0]?.toLowerCase()) ? text.slice(args[0].length) : text).trim();
    const [pack, author] = rest ? rest.split('|').map((s) => s.trim().slice(0, 40)) : [];
    const meta = { ...(pack ? { pack } : {}), ...(author ? { author } : {}) };

    let webp;
    if (media.kind === 'sticker') webp = await app.sticker.repack(media.buffer, meta);
    else if (media.kind === 'video') {
      if (media.seconds > app.settings.get().sticker.maxVideoSec) await reply(ui.card('✂️ Video dipotong', [`Hanya ${app.settings.get().sticker.maxVideoSec} detik pertama yang dipakai.`]), { typing: false });
      webp = await app.sticker.video(media.buffer, { mode, seconds: media.seconds, ...meta });
    } else if (media.mimetype === 'image/gif' || media.mimetype === 'image/webp') webp = await app.sticker.animatedImage(media.buffer, { mode, ...meta }).catch(() => app.sticker.image(media.buffer, { mode, ...meta }));
    else webp = await app.sticker.image(media.buffer, { mode, ...meta });
    await sendSticker(webp);
  },
};

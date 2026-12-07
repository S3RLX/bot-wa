import { UserError } from '../../lib/errors.js';

export default {
  name: 'smeme',
  aliases: ['stikermeme'],
  description: 'Stiker meme dengan teks atas & bawah',
  usage: 'smeme <teks atas> | <teks bawah>   (kirim/reply gambar)',
  examples: ['smeme ketika tes lolos | semua hijau'],
  timeout: 30,
  cooldown: 6,
  async execute({ app, text, getMedia, sendSticker }) {
    if (!text) throw new UserError('Tulis teks. Contoh: smeme atas | bawah');
    const media = await getMedia({ allow: ['image'] });
    const [top = '', bottom = ''] = text.split('|').map((s) => s.trim().slice(0, 60));
    await sendSticker(await app.sticker.meme(media.buffer, { top, bottom }));
  },
};

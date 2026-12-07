import { UserError } from '../../lib/errors.js';

export default {
  name: 'stext',
  aliases: ['ttp', 'textsticker'],
  description: 'Ubah teks menjadi stiker',
  usage: 'stext <teks>',
  examples: ['stext halo semuanya'],
  timeout: 30,
  cooldown: 5,
  async execute({ app, text, msg, sendSticker }) {
    const input = text || msg.quotedText;
    if (!input) throw new UserError('Tulis teksnya. Contoh: stext halo semuanya');
    if (input.length > 80) throw new UserError('Maksimal 80 karakter.');
    await sendSticker(await app.sticker.text(input));
  },
};

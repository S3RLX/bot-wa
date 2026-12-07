export default {
  name: 'take',
  aliases: ['wm', 'colong'],
  description: 'Ganti nama paket & author stiker (reply stiker)',
  usage: 'take <paket> | <author>',
  examples: ['take Koleksiku | Aku'],
  timeout: 30,
  cooldown: 5,
  async execute({ app, text, msg, cfg, getMedia, sendSticker }) {
    const media = await getMedia({ allow: ['sticker'] });
    const [pack, author] = text ? text.split('|').map((s) => s.trim().slice(0, 40)) : [];
    await sendSticker(await app.sticker.repack(media.buffer, { pack: pack || cfg.sticker.pack, author: author ?? (msg.pushName || cfg.sticker.author) }));
  },
};

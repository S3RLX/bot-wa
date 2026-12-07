export default {
  name: 'toimg',
  aliases: ['toimage', 'stiker2gambar'],
  description: 'Ubah stiker menjadi gambar PNG',
  usage: 'toimg   (reply stiker)',
  timeout: 30,
  cooldown: 5,
  async execute({ app, getMedia, sendBuffer, reply }) {
    const media = await getMedia({ allow: ['sticker'] });
    await sendBuffer('image', await app.sticker.toImage(media.buffer), media.animated ? '🖼️ Stiker animasi: hanya frame pertama.' : '');
  },
};

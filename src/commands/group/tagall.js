import { jidNumber } from '../../lib/utils.js';

export default {
  name: 'tagall',
  aliases: ['everyone'],
  description: 'Mention semua anggota',
  usage: 'tagall [pesan]',
  adminOnly: true,
  cooldown: 60,
  async execute({ meta, text, reply }) {
    const ids = meta.participants.map((p) => p.id);
    await reply(`📢 ${text || 'Perhatian semua!'}\n\n${ids.map((j) => `@${jidNumber(j)}`).join(' ')}`, { mentions: ids });
  },
};

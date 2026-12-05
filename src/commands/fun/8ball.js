import { pick } from '../../lib/utils.js';

const ANSWERS = ['Pasti iya ✅', 'Sepertinya iya 👍', 'Mungkin saja 🤔', 'Belum jelas, tanya lagi 🔮', 'Kurang yakin 😕', 'Jangan berharap banyak 👎', 'Tidak 🚫'];

export default {
  name: '8ball',
  aliases: ['tanya'],
  description: 'Tanya bola ajaib',
  usage: '8ball <pertanyaan>',
  async execute({ text, reply }) {
    if (!text) return reply('Tanyakan sesuatu. Contoh: 8ball apakah hari ini hujan?');
    await reply(`🎱 ${pick(ANSWERS)}`);
  },
};

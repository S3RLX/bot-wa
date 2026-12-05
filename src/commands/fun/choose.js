import { pick } from '../../lib/utils.js';

export default {
  name: 'choose',
  aliases: ['pilih'],
  description: 'Pilihkan salah satu opsi',
  usage: 'choose opsi1 | opsi2 | opsi3',
  async execute({ text, reply }) {
    const options = text.split('|').map((s) => s.trim()).filter(Boolean);
    if (options.length < 2) return reply('Berikan minimal 2 opsi dipisah tanda |');
    await reply(`🤔 Aku pilih: *${pick(options)}*`);
  },
};

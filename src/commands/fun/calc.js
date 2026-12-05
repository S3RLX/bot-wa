import { calculate } from '../../lib/calc.js';

export default {
  name: 'calc',
  aliases: ['hitung'],
  description: 'Kalkulator aman (+ - * / % ^ dan kurung)',
  usage: 'calc <ekspresi>',
  async execute({ text, reply }) {
    if (!text) return reply('Contoh: calc (12+8)*3^2');
    try {
      await reply(`🧮 ${text} = *${Number(calculate(text).toPrecision(12))}*`);
    } catch (err) {
      await reply(`⚠️ ${err.message}`);
    }
  },
};

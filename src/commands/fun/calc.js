import { calculate } from '../../lib/calc.js';
import { UsageError } from '../../lib/errors.js';

export default {
  name: 'calc',
  aliases: ['hitung'],
  description: 'Kalkulator ilmiah aman (sqrt, sin, log, pi, ...)',
  usage: 'calc <ekspresi>',
  examples: ['calc (12+8)*3^2', 'calc sqrt(144)+pi', 'calc 2^10'],
  async execute({ text, msg, ui, reply }) {
    const input = text || msg.quotedText;
    if (!input) throw new UsageError('Tulis ekspresi matematika.');
    let result;
    try { result = calculate(input); } catch (err) { throw new UsageError(err.message); }
    await reply(ui.card('🧮 Kalkulator', [ui.code(`${input.trim()}\n= ${Number(result.toPrecision(12))}`)]));
  },
};

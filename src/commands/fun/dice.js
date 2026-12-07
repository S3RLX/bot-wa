import { randInt } from '../../lib/utils.js';
import { UsageError } from '../../lib/errors.js';

export default {
  name: 'dice',
  aliases: ['roll', 'dadu'],
  description: 'Lempar dadu, mendukung notasi 2d6+3',
  usage: 'dice [jumlah sisi | NdM+K]',
  examples: ['dice', 'dice 20', 'dice 3d6+2'],
  async execute({ args, ui, reply }) {
    const raw = (args[0] ?? '6').toLowerCase();
    const m = raw.match(/^(\d{1,2})?d(\d{1,4})([+-]\d{1,4})?$/) ?? (/^\d{1,4}$/.test(raw) ? [null, '1', raw, ''] : null);
    if (!m) throw new UsageError('Notasi dadu tidak valid.');
    const n = Number(m[1] ?? 1);
    const sides = Math.max(2, Number(m[2]));
    const mod = Number(m[3] ?? 0);
    if (n < 1 || n > 20) throw new UsageError('Jumlah dadu 1–20.');
    const rolls = Array.from({ length: n }, () => randInt(1, sides));
    const total = rolls.reduce((a, b) => a + b, 0) + mod;
    await reply(ui.card(`🎲 ${n}d${sides}${mod ? (mod > 0 ? `+${mod}` : mod) : ''}`, [['Lemparan', rolls.join(' + ')], mod ? ['Modifier', mod] : null, ['Total', `*${total}*`]]));
  },
};

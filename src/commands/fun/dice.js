import { randInt } from '../../lib/utils.js';

export default {
  name: 'dice',
  aliases: ['roll', 'dadu'],
  description: 'Lempar dadu',
  usage: 'dice [jumlah sisi]',
  async execute({ args, reply }) {
    const sides = Math.min(1000, Math.max(2, Math.floor(Number(args[0])) || 6));
    await reply(`🎲 d${sides}: *${randInt(1, sides)}*`);
  },
};

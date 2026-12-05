import { pick } from '../../lib/utils.js';

const SYMBOLS = ['🍒', '🍋', '🍇', '🔔', '⭐', '💎'];

export default {
  name: 'slot',
  description: 'Main slot (taruhan coins)',
  usage: 'slot <taruhan>',
  cooldown: 5,
  async execute({ args, repos, userId, reply }) {
    const bet = Math.floor(Number(args[0]));
    if (!Number.isFinite(bet) || bet < 10 || bet > 10_000) return reply('🎰 Taruhan 10 – 10.000 coins. Contoh: slot 100');
    if (!repos.users.spend(userId, bet)) return reply('💸 Saldo tidak cukup.');

    const r = [pick(SYMBOLS), pick(SYMBOLS), pick(SYMBOLS)];
    const same = new Set(r).size;
    const payout = same === 1 ? bet * 5 : same === 2 ? Math.floor(bet * 1.5) : 0;
    if (payout) repos.users.addCoins(userId, payout);

    const result = same === 1 ? `🎉 JACKPOT! +${payout - bet}` : same === 2 ? `😮 Lumayan! +${payout - bet}` : `😢 Kalah -${bet}`;
    await reply(`🎰 | ${r.join(' | ')} |\n${result}\n💰 Saldo: ${repos.users.get(userId).coins}`);
  },
};

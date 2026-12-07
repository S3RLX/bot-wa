import { pick, sleep } from '../../lib/utils.js';
import { UsageError, UserError } from '../../lib/errors.js';

const SYMBOLS = ['🍒', '🍋', '🍇', '🔔', '⭐', '💎'];
const frame = (cells) => `🎰 ┃ ${cells.join(' ┃ ')} ┃`;

export default {
  name: 'slot',
  aliases: ['judi'],
  description: 'Main slot beranimasi (taruhan coins)',
  usage: 'slot <taruhan 10–10.000>',
  examples: ['slot 100'],
  cooldown: 6,
  async execute({ args, repos, userId, ui, reply, edit, animate }) {
    const bet = Math.floor(Number(args[0]));
    if (!Number.isFinite(bet) || bet < 10 || bet > 10_000) throw new UsageError('Taruhan harus 10 – 10.000 coins.');
    if (!repos.users.spend(userId, bet)) throw new UserError('Saldo tidak cukup.');

    const r = [pick(SYMBOLS), pick(SYMBOLS), pick(SYMBOLS)];
    const same = new Set(r).size;
    const payout = same === 1 ? bet * 5 : same === 2 ? Math.floor(bet * 1.5) : 0;
    if (payout) repos.users.addCoins(userId, payout);

    const final = ui.card('🎰 Slot', [
      frame(r),
      same === 1 ? `🎉 *JACKPOT!* +${payout - bet}` : same === 2 ? `😮 Lumayan! +${payout - bet}` : `😢 Kalah -${bet}`,
      ['Saldo', `💰 ${repos.users.get(userId).coins}`],
    ]);
    if (!animate) return reply(final);
    const sent = await reply(ui.card('🎰 Slot', [frame(['🔄', '🔄', '🔄'])]), { typing: false });
    await sleep(500);
    await edit(sent, ui.card('🎰 Slot', [frame([r[0], '🔄', '🔄'])]));
    await sleep(500);
    await edit(sent, ui.card('🎰 Slot', [frame([r[0], r[1], '🔄'])]));
    await sleep(500);
    await edit(sent, final);
  },
};

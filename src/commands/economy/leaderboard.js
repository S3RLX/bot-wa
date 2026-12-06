import { jidNumber } from '../../lib/utils.js';

const MEDALS = ['🥇', '🥈', '🥉'];

export default {
  name: 'leaderboard',
  aliases: ['top', 'lb'],
  description: 'Peringkat teratas',
  usage: 'leaderboard [xp|coins|messages]',
  cooldown: 10,
  async execute({ app, repos, args, ui, reply }) {
    const by = ['xp', 'coins', 'messages'].includes(args[0]) ? args[0] : 'xp';
    const rows = await app.cache.wrap(`lb:${by}`, 30_000, async () => repos.users.top(by, 10));
    const lines = rows.map((u, i) => `${MEDALS[i] ?? `${i + 1}.`} ${u.name || jidNumber(u.jid)} — ${u[by]}${by === 'xp' ? ` (Lv ${u.level})` : ''}`);
    await reply(lines.length ? ui.list(`🏆 Top 10 (${by})`, lines.map((l) => l.replace(/^\S+ /, ''))) : 'Belum ada data.');
  },
};

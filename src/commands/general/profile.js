import { bar, progress } from '../../lib/leveling.js';
import { jidNumber } from '../../lib/utils.js';
import { resolveUserId } from '../../services/identity.js';

export default {
  name: 'profile',
  aliases: ['me', 'profil'],
  description: 'Lihat profil, level, dan saldo',
  usage: 'profile [@user]',
  async execute({ app, repos, target, userId, meta, ui, reply }) {
    const id = target ? await resolveUserId(app, target, meta) : userId;
    const u = repos.users.get(id);
    if (!u) return reply('👤 User belum terdaftar di database.');
    const p = progress(u.xp);
    await reply(ui.card(`👤 ${u.name || jidNumber(u.jid)}`, [
      ['Level', `${p.level}  ${bar(p.current / p.needed)}  ${p.current}/${p.needed} XP`],
      ['Peringkat', `#${repos.users.rank(id)}`],
      ['Coins', `💰 ${u.coins}`],
      u.streak > 1 ? ['Streak daily', `🔥 ${u.streak} hari`] : null,
      u.afk_since ? ['Status', `💤 AFK: ${u.afk_reason}`] : null,
      u.banned ? ['Status', '🔨 diblokir'] : null,
      ['Pesan', u.messages],
      ['Command', u.commands],
    ]));
  },
};

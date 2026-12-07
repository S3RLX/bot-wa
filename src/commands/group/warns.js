import { jidNumber } from '../../lib/utils.js';

export default {
  name: 'warns',
  description: 'Lihat / reset jumlah peringatan',
  usage: 'warns [@user] | warns reset @user (admin)',
  groupOnly: true,
  async execute({ args, msg, target, isAdmin, isOwner, cfg, repos, ui, reply }) {
    const who = target ?? msg.sender;
    if (args[0] === 'reset') {
      if (!isAdmin && !isOwner) return reply('⛔ Hanya admin yang bisa mereset.');
      repos.groups.resetWarn(msg.from, who);
      return reply(`✅ Peringatan @${jidNumber(who)} direset.`, { mentions: [who] });
    }
    await reply(ui.card('📋 Peringatan', [['Anggota', `@${jidNumber(who)}`], ['Jumlah', `${repos.groups.warnCount(msg.from, who)}/${cfg.groups.antiLinkMaxWarn}`]]), { mentions: [who] });
  },
};

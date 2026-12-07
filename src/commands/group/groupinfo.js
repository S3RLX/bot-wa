import { formatDate, jidNumber } from '../../lib/utils.js';

export default {
  name: 'groupinfo',
  aliases: ['gi', 'infogrup'],
  description: 'Info lengkap grup & status fitur',
  groupOnly: true,
  cooldown: 10,
  async execute({ meta, groupRow, cfg, ui, reply, repos, msg }) {
    const admins = meta.participants.filter((p) => p.admin);
    const on = (v) => (v ? '🟢 ON' : '⚪ OFF');
    await reply(ui.card(`👥 ${meta.subject}`, [
      meta.desc ? ui.truncate(meta.desc, 160) : null,
      ['Anggota', `${meta.participants.length} (admin: ${admins.length})`],
      meta.owner ? ['Pembuat', `@${jidNumber(meta.owner)}`] : null,
      meta.creation ? ['Dibuat', formatDate(meta.creation * 1000, cfg.timezone)] : null,
      ['Anti-link', on(groupRow.antilink)],
      ['Welcome', on(groupRow.welcome)],
      ['Mute', on(groupRow.muted)],
    ]), { mentions: meta.owner ? [meta.owner] : [] });
  },
};

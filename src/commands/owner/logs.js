import { jidNumber } from '../../lib/utils.js';

export default {
  name: 'logs',
  aliases: ['log'],
  description: 'Lihat log pesan terakhir dari database',
  usage: 'logs [jumlah] [here]  (here = hanya chat ini)',
  ownerOnly: true,
  async execute({ args, repos, msg, cfg, reply }) {
    const limit = Math.min(30, Math.max(1, Number(args.find((a) => /^\d+$/.test(a))) || 10));
    const rows = repos.messages.recent(limit, args.includes('here') ? msg.from : null).reverse();
    if (!rows.length) return reply('📭 Belum ada log.');
    const lines = rows.map((r) => {
      const t = new Date(r.ts).toLocaleTimeString('id-ID', { timeZone: cfg.timezone, hour: '2-digit', minute: '2-digit' });
      const who = r.push_name || jidNumber(r.sender);
      return `${t} ${r.is_group ? '👥' : '👤'}${r.is_command ? '⚡' : ''} ${who}: ${(r.text ?? `[${r.type}]`).slice(0, 80)}`;
    });
    await reply(`🧾 *Log ${rows.length} pesan terakhir*\n${lines.join('\n')}`);
  },
};

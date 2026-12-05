import { parseToggle } from '../../lib/utils.js';

export default {
  name: 'antilink',
  description: 'Aktif/nonaktifkan anti-link (bot harus admin)',
  usage: 'antilink on|off',
  adminOnly: true,
  async execute({ args, msg, groupRow, repos, reply }) {
    const v = parseToggle(args[0]);
    if (v === null) return reply(`Anti-link saat ini: *${groupRow.antilink ? 'ON' : 'OFF'}*\nGunakan: antilink on|off`);
    repos.groups.setFlag(msg.from, 'antilink', v);
    await reply(`🔗 Anti-link ${v ? 'diaktifkan' : 'dimatikan'}.`);
  },
};

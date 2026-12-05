import { parseToggle } from '../../lib/utils.js';

export default {
  name: 'mute',
  description: 'Bot hanya merespons admin di grup ini',
  usage: 'mute on|off',
  adminOnly: true,
  async execute({ args, msg, groupRow, repos, reply }) {
    const v = parseToggle(args[0]);
    if (v === null) return reply(`Mute saat ini: *${groupRow.muted ? 'ON' : 'OFF'}*\nGunakan: mute on|off`);
    repos.groups.setFlag(msg.from, 'muted', v);
    await reply(`🔇 Mode mute ${v ? 'aktif' : 'nonaktif'}.`);
  },
};

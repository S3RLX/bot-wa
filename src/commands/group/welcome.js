import { parseToggle } from '../../lib/utils.js';

export default {
  name: 'welcome',
  description: 'Atur sambutan anggota baru',
  usage: 'welcome on|off | welcome set <teks> | welcome bye <teks>  (@user, @group)',
  adminOnly: true,
  async execute({ args, text, msg, groupRow, repos, reply }) {
    const sub = args[0]?.toLowerCase();
    if (sub === 'set' || sub === 'bye') {
      const body = text.slice(sub.length).trim();
      if (!body) return reply('Teks tidak boleh kosong. Gunakan @user dan @group sebagai placeholder.');
      repos.groups.setText(msg.from, sub === 'set' ? 'welcome_text' : 'goodbye_text', body.slice(0, 500));
      return reply(`✅ Pesan ${sub === 'set' ? 'sambutan' : 'perpisahan'} diperbarui.`);
    }
    const v = parseToggle(sub);
    if (v === null) return reply(`Welcome saat ini: *${groupRow.welcome ? 'ON' : 'OFF'}*\nGunakan: welcome on|off`);
    repos.groups.setFlag(msg.from, 'welcome', v);
    await reply(`👋 Welcome ${v ? 'diaktifkan' : 'dimatikan'}.`);
  },
};

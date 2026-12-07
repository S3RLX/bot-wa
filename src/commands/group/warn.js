import { UsageError } from '../../lib/errors.js';
import { isAdmin } from '../../services/groupCache.js';
import { jidNumber } from '../../lib/utils.js';

export default {
  name: 'warn',
  description: 'Beri peringatan ke anggota (kick otomatis di batas)',
  usage: 'warn @user [alasan]',
  examples: ['warn @budi spam'],
  adminOnly: true,
  async execute({ sock, msg, target, text, meta, cfg, repos, isBotAdmin, ui, reply }) {
    if (!target) throw new UsageError('Tag atau reply anggota yang ingin diperingatkan.');
    if (isAdmin(meta, [target])) throw new UsageError('Tidak bisa memperingatkan admin.');
    const max = cfg.groups.antiLinkMaxWarn;
    const count = repos.groups.warn(msg.from, target);
    const reason = text.replace(/@\d+/g, '').trim();
    const lines = [['Anggota', `@${jidNumber(target)}`], ['Peringatan', `${count}/${max}`], reason ? ['Alasan', ui.truncate(reason, 100)] : null];
    if (count >= max) {
      if (isBotAdmin) {
        repos.groups.resetWarn(msg.from, target);
        await sock.groupParticipantsUpdate(msg.from, [target], 'remove');
        lines.push('🚫 Batas peringatan tercapai: dikeluarkan.');
      } else lines.push('⚠️ Batas tercapai, tetapi bot bukan admin sehingga tidak bisa mengeluarkan.');
    }
    await reply(ui.card('⚠️ Peringatan', lines), { mentions: [target] });
  },
};

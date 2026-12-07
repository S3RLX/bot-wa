import { UsageError } from '../../lib/errors.js';
import { jidNumber } from '../../lib/utils.js';

export default {
  name: 'demote',
  description: 'Cabut status admin (tag / reply)',
  usage: 'demote @user',
  adminOnly: true,
  botAdmin: true,
  async execute({ sock, msg, target, reply }) {
    if (!target) throw new UsageError('Tag atau reply anggota yang dimaksud.');
    await sock.groupParticipantsUpdate(msg.from, [target], 'demote');
    await reply('⬇️ @' + jidNumber(target) + ' berhasil di-demote.', { mentions: [target] });
  },
};

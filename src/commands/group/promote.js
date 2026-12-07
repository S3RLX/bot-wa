import { UsageError } from '../../lib/errors.js';
import { jidNumber } from '../../lib/utils.js';

export default {
  name: 'promote',
  description: 'Jadikan anggota admin (tag / reply)',
  usage: 'promote @user',
  adminOnly: true,
  botAdmin: true,
  async execute({ sock, msg, target, reply }) {
    if (!target) throw new UsageError('Tag atau reply anggota yang dimaksud.');
    await sock.groupParticipantsUpdate(msg.from, [target], 'promote');
    await reply('👑 @' + jidNumber(target) + ' berhasil di-promote.', { mentions: [target] });
  },
};

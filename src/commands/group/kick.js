import { isAdmin } from '../../services/groupCache.js';

export default {
  name: 'kick',
  description: 'Keluarkan anggota (tag / reply)',
  usage: 'kick @user',
  adminOnly: true,
  botAdmin: true,
  async execute({ sock, msg, target, meta, reply }) {
    if (!target) return reply('Tag atau reply pesan anggota yang ingin dikeluarkan.');
    if (isAdmin(meta, [target])) return reply('⚠️ Tidak bisa mengeluarkan sesama admin.');
    await sock.groupParticipantsUpdate(msg.from, [target], 'remove');
    await reply('👢 Anggota dikeluarkan.');
  },
};

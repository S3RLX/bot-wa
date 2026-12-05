import { jidNumber } from '../../lib/utils.js';
import { resolveUserId } from '../../services/identity.js';

export default {
  name: 'transfer',
  aliases: ['tf', 'kirim'],
  description: 'Kirim coins ke user lain',
  usage: 'transfer @user <jumlah>',
  cooldown: 10,
  async execute({ app, args, target, meta, userId, repos, reply }) {
    if (!target) return reply('Tag atau reply user tujuan. Contoh: transfer @user 100');
    const amount = Math.floor(Number(args.find((a) => /^\d+$/.test(a))));
    if (!Number.isFinite(amount) || amount < 1) return reply('Jumlah tidak valid.');
    const to = await resolveUserId(app, target, meta);
    if (to === userId) return reply('Tidak bisa transfer ke diri sendiri.');
    if (!repos.users.get(to)) return reply('Penerima belum terdaftar (belum pernah chat dengan bot).');
    const res = repos.users.transfer(userId, to, amount);
    if (res === 'insufficient') return reply('💸 Saldo tidak cukup.');
    await reply(`✅ ${amount} coins terkirim ke @${jidNumber(to)}`, { mentions: [to] });
  },
};

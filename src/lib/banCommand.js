import { jidNumber } from './utils.js';
import { resolveUserId } from '../services/identity.js';

/** Pabrik command ban/unban agar tidak duplikasi kode. */
export const makeBanCommand = (name, banned, description) => ({
  name,
  description,
  usage: `${name} @user`,
  ownerOnly: true,
  async execute({ app, target, meta, args, repos, reply }) {
    const id = target
      ? await resolveUserId(app, target, meta)
      : args[0] ? `${args[0].replace(/\D/g, '')}@s.whatsapp.net` : null;
    if (!id) return reply('Tag/reply user atau berikan nomor.');
    if (!repos.users.setBanned(id, banned)) return reply('User tidak ada di database.');
    await reply(`${banned ? '🔨' : '✅'} @${jidNumber(id)} ${banned ? 'di-ban' : 'di-unban'}.`, { mentions: [id] });
  },
});

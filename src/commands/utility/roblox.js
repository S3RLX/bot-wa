import { UserError } from '../../lib/errors.js';
import { formatDate } from '../../lib/utils.js';

export default {
  name: 'roblox',
  aliases: ['rbx'],
  description: 'Cari profil pemain Roblox',
  usage: 'roblox <username> | roblox id <userId> | roblox search <kata kunci>',
  cooldown: 8,
  async execute({ app, args, text, cfg, ui, reply, sendImage, prefix }) {
    if (!args.length) {
      return reply(ui.card('🎮 Roblox', [
        `${prefix}roblox <username>`,
        `${prefix}roblox id <userId>`,
        `${prefix}roblox search <kata kunci>`,
      ]));
    }
    const sub = args[0].toLowerCase();

    if (sub === 'search' || sub === 'cari') {
      const keyword = args.slice(1).join(' ');
      const users = await app.roblox.search(keyword, 10);
      if (!users.length) return reply(`🔍 Tidak ada hasil untuk "${keyword}".`);
      return reply(ui.list(`🔍 Hasil "${ui.truncate(keyword, 30)}"`,
        users.map((u) => `*${u.displayName}* (@${u.name})${u.verified ? ' ✔️' : ''} — ID ${u.id}`),
        { footer: `Detail: ${prefix}roblox <username>` }));
    }

    let id;
    if (sub === 'id') {
      id = args[1];
      if (!id) throw new UserError('Sertakan ID. Contoh: roblox id 1');
    } else {
      const found = await app.roblox.findByUsername(text.trim());
      if (!found) throw new UserError(`Username "${text.trim()}" tidak ditemukan di Roblox.`);
      id = found.id;
    }

    const p = await app.roblox.profile(id);
    if (!p) throw new UserError('Pengguna Roblox tidak ditemukan.');

    const caption = ui.card('🎮 Profil Roblox', [
      ['Nama', `*${p.displayName}*${p.verified ? ' ✔️' : ''}`],
      ['Username', `@${p.name}`],
      ['ID', p.id],
      p.banned ? ['Status', '🚫 Banned'] : null,
      p.created ? ['Dibuat', `${formatDate(p.created, cfg.timezone)} (${ui.ago(p.created)})`] : null,
      ['Teman', p.friends !== null ? ui.compact(p.friends) : null],
      ['Followers', p.followers !== null ? ui.compact(p.followers) : null],
      ['Mengikuti', p.followings !== null ? ui.compact(p.followings) : null],
      p.description ? ['Bio', ui.truncate(p.description, 200)] : null,
      '',
      `🔗 ${p.url}`,
    ]);
    await sendImage(p.avatarUrl, caption);
  },
};

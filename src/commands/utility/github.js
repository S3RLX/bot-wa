import { UserError } from '../../lib/errors.js';
import { formatDate } from '../../lib/utils.js';

const repoLine = (r, ui) =>
  `*${r.fullName}* ⭐${ui.compact(r.stars)} 🍴${ui.compact(r.forks)}${r.language ? ` • ${r.language}` : ''}${r.description ? `\n   ${ui.truncate(r.description, 90)}` : ''}`;

export default {
  name: 'github',
  aliases: ['gh'],
  description: 'Cari user & repo GitHub',
  usage: 'github <user> | repos <user> | stats <user> | repo <owner/nama> | search <kata> | find <kata>',
  cooldown: 8,
  async execute({ app, args, cfg, ui, reply, sendImage, prefix }) {
    if (!args.length) {
      return reply(ui.card('🐙 GitHub', [
        `${prefix}github <username>`,
        `${prefix}github repos <username>`,
        `${prefix}github stats <username>`,
        `${prefix}github repo <owner/nama>`,
        `${prefix}github search <kata kunci>  (cari user)`,
        `${prefix}github find <kata kunci>  (cari repo)`,
      ]));
    }
    const sub = args[0].toLowerCase();
    const rest = args.slice(1).join(' ');
    const need = () => { if (!rest) throw new UserError('Argumen kurang. Ketik github tanpa argumen untuk bantuan.'); return rest; };

    switch (sub) {
      case 'repos': {
        const repos = (await app.github.repos(need(), 100)).filter((r) => !r.fork).slice(0, 8);
        if (!repos.length) return reply('📭 Tidak ada repo publik.');
        return reply(ui.list(`📦 Repo ${rest}`, repos.map((r) => repoLine(r, ui))));
      }
      case 'stats': {
        const { computeStats } = await import('../../services/github.js');
        const user = await app.github.user(need());
        const st = computeStats(await app.github.repos(user.login, 100));
        const langs = st.languages.slice(0, 6);
        return reply([
          ui.card(`📊 Statistik ${user.login}`, [
            ['Repo asli', st.repoCount],
            ['Total ⭐', ui.compact(st.stars)],
            ['Total 🍴', ui.compact(st.forks)],
            st.top.length ? ['Teratas', st.top.map((r) => `${r.fullName.split('/')[1]} (${ui.compact(r.stars)}⭐)`).join(', ')] : null,
          ]),
          langs.length ? `\n*Bahasa favorit*\n${ui.code(ui.chart(langs))}` : '',
        ].join('\n'));
      }
      case 'repo': {
        const r = await app.github.repo(need());
        return reply([
          ui.card(`📦 ${r.fullName}`, [
            r.description ? ui.truncate(r.description, 200) : null,
            ['Bintang', `⭐ ${ui.compact(r.stars)}`],
            ['Fork', `🍴 ${ui.compact(r.forks)}`],
            ['Isu terbuka', r.issues],
            ['Bahasa', r.language],
            ['Lisensi', r.license],
            r.topics.length ? ['Topik', r.topics.slice(0, 6).join(', ')] : null,
            r.archived ? ['Status', '🗄️ Diarsipkan'] : null,
            r.created ? ['Dibuat', formatDate(r.created, cfg.timezone)] : null,
            r.pushed ? ['Update terakhir', ui.ago(r.pushed)] : null,
            `🔗 ${r.url}`,
          ]),
          ui.code(`git clone ${r.cloneUrl}`),
        ].join('\n'));
      }
      case 'search': case 'cari': {
        const { total, items } = await app.github.searchUsers(need(), 5);
        if (!items.length) return reply(`🔍 Tidak ada user untuk "${rest}".`);
        return reply(ui.list(`🔍 User "${ui.truncate(rest, 30)}" (${ui.compact(total)} hasil)`,
          items.map((u) => `*${u.login}* (${u.type})`), { footer: `Detail: ${prefix}github <username>` }));
      }
      case 'find': {
        const { total, items } = await app.github.searchRepos(need(), 5);
        if (!items.length) return reply(`🔍 Tidak ada repo untuk "${rest}".`);
        return reply(ui.list(`🔍 Repo "${ui.truncate(rest, 30)}" (${ui.compact(total)} hasil)`, items.map((r) => repoLine(r, ui))));
      }
      default: {
        const u = await app.github.user(args[0]);
        const caption = ui.card('🐙 Profil GitHub', [
          ['Nama', u.name ? `*${u.name}* (@${u.login})` : `@${u.login}`],
          u.bio ? ['Bio', ui.truncate(u.bio, 160)] : null,
          ['Repo', u.repos],
          ['Followers', u.followers !== null ? ui.compact(u.followers) : null],
          ['Following', u.following !== null ? ui.compact(u.following) : null],
          ['Gists', u.gists],
          ['Perusahaan', u.company],
          ['Lokasi', u.location],
          ['Blog', u.blog],
          u.created ? ['Bergabung', `${formatDate(u.created, cfg.timezone)} (${ui.ago(u.created)})`] : null,
          '',
          `🔗 ${u.url}`,
        ]);
        return sendImage(u.avatarUrl, caption);
      }
    }
  },
};

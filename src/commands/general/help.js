import { UserError } from '../../lib/errors.js';

const ICONS = { general: 'ℹ️', economy: '💰', fun: '🎲', utility: '🧰', media: '🎨', tools: '🛠️', group: '👥', owner: '👑' };
const ORDER = Object.keys(ICONS);

const greeting = (tz) => {
  const h = Number(new Date().toLocaleString('en-US', { timeZone: tz, hour: 'numeric', hour12: false }));
  return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
};

export default {
  name: 'help',
  aliases: ['menu', 'h'],
  description: 'Menu, kategori, detail & pencarian perintah',
  usage: 'help [kategori | perintah | search <kata>]',
  examples: ['help', 'help economy', 'help sticker', 'help search stiker'],
  async execute({ commands, prefix, cfg, isOwner, args, msg, ui, reply, app }) {
    const visible = [...new Set(commands.values())].filter((c) => isOwner || !c.ownerOnly);
    const byCat = {};
    for (const c of visible) (byCat[c.category] ??= []).push(c);
    const cats = Object.keys(byCat).sort((a, b) => (ORDER.indexOf(a) + 99) % 99 - (ORDER.indexOf(b) + 99) % 99);
    const q = args[0]?.toLowerCase().replace(/^[^\w]+/, '');

    if (q === 'search' || q === 'cari') {
      const term = args.slice(1).join(' ').toLowerCase();
      if (!term) throw new UserError('Tulis kata kunci. Contoh: help search stiker');
      const hits = visible.filter((c) => [c.name, ...(c.aliases ?? []), c.description ?? ''].join(' ').toLowerCase().includes(term));
      if (!hits.length) return reply(`🔍 Tidak ada perintah untuk "${term}".`);
      return reply(ui.list(`🔍 "${ui.truncate(term, 25)}"`, hits.slice(0, 12).map((c) => `*${prefix}${c.name}* — ${c.description ?? '-'}`)));
    }

    if (q && byCat[q]) {
      return reply(ui.card(`${ICONS[q] ?? '📁'} ${q.toUpperCase()}`, byCat[q].map((c) => `*${prefix}${c.name}* — ${c.description ?? '-'}`)));
    }

    if (q) {
      const c = commands.get(q);
      if (!c || (c.ownerOnly && !isOwner)) throw new UserError(`Perintah/kategori "${q}" tidak ditemukan. Coba: ${prefix}help search ${q}`);
      const need = [c.ownerOnly && 'owner', c.adminOnly && 'admin grup', c.groupOnly && 'grup', c.botAdmin && 'bot harus admin'].filter(Boolean).join(', ');
      const off = cfg.disabledCommands.includes(c.name);
      return reply(ui.card(`${ICONS[c.category] ?? '📁'} ${prefix}${c.name}`, [
        c.description ?? '-',
        ['Format', `${prefix}${c.usage ?? c.name}`],
        c.examples?.length ? ['Contoh', c.examples.map((e) => `${prefix}${e}`).join('\n')] : null,
        ['Alias', c.aliases?.map((a) => prefix + a).join(', ')],
        ['Cooldown', `${c.cooldown ?? cfg.defaultCooldown} detik`],
        ['Syarat', need],
        off ? ['Status', '🚫 dinonaktifkan'] : null,
      ]));
    }

    const header = ui.card(`🤖 ${cfg.botName}`, [
      `${greeting(cfg.timezone)}, ${msg.pushName || 'kak'}! 👋`,
      ['Prefix', cfg.prefixes.join('  ')],
      ['Perintah', visible.length],
      ['Dashboard', cfg.dashboard.enabled ? 'aktif' : null],
    ]);
    const index = ui.card('📚 Kategori', cats.map((c) => `${ICONS[c] ?? '📁'} *${c}* — ${byCat[c].map((x) => x.name).join(', ')}`), { footer: '' });
    await reply([header, index, `_${prefix}help <kategori> • ${prefix}help <perintah> • ${prefix}help search <kata>_`].join('\n\n'));
  },
};

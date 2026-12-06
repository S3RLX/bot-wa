const ICONS = { general: 'ℹ️', economy: '💰', fun: '🎲', utility: '🧰', tools: '🛠️', group: '👥', owner: '👑' };

const greeting = (tz) => {
  const h = Number(new Date().toLocaleString('en-US', { timeZone: tz, hour: 'numeric', hour12: false }));
  return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
};

export default {
  name: 'help',
  aliases: ['menu', 'h'],
  description: 'Daftar perintah',
  usage: 'help [perintah]',
  async execute({ commands, prefix, cfg, isOwner, args, msg, ui, reply }) {
    if (args[0]) {
      const c = commands.get(args[0].toLowerCase().replace(/^[^\w]+/, ''));
      if (!c) return reply('❓ Perintah tidak ditemukan.');
      const need = [c.ownerOnly && 'owner', c.adminOnly && 'admin grup', c.groupOnly && 'grup'].filter(Boolean).join(', ');
      return reply(ui.card(`${prefix}${c.name}`, [
        c.description ?? '-',
        ['Penggunaan', `${prefix}${c.usage ?? c.name}`],
        ['Alias', c.aliases?.join(', ')],
        ['Cooldown', c.cooldown ? `${c.cooldown} detik` : null],
        ['Khusus', need],
      ]));
    }
    const groups = {};
    for (const c of new Set(commands.values())) {
      if (c.ownerOnly && !isOwner) continue;
      (groups[c.category] ??= []).push(c);
    }
    const header = ui.card(`🤖 ${cfg.botName}`, [
      `${greeting(cfg.timezone)}, ${msg.pushName || 'kak'}! 👋`,
      ['Prefix', cfg.prefixes.join('  ')],
      ['Mode', cfg.mode],
    ]);
    const sections = Object.entries(groups).map(([cat, list]) =>
      ui.card(`${ICONS[cat] ?? '📁'} ${cat.toUpperCase()}`, list.map((c) => `${prefix}${c.name} — ${c.description ?? '-'}`), { footer: '' }));
    await reply([header, ...sections, `_Ketik ${prefix}help <perintah> untuk detail._`].join('\n\n'));
  },
};

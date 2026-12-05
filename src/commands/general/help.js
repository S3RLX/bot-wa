const greeting = (tz) => {
  const h = Number(new Date().toLocaleString('en-US', { timeZone: tz, hour: 'numeric', hour12: false }));
  return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam';
};

export default {
  name: 'help',
  aliases: ['menu', 'h'],
  description: 'Daftar perintah',
  usage: 'help [perintah]',
  async execute({ commands, prefix, cfg, isOwner, args, msg, reply }) {
    if (args[0]) {
      const c = commands.get(args[0].toLowerCase().replace(/^[^\w]+/, ''));
      if (!c) return reply('❓ Perintah tidak ditemukan.');
      return reply([
        `*${prefix}${c.name}*`,
        c.description ?? '-',
        `Penggunaan: ${prefix}${c.usage ?? c.name}`,
        c.aliases?.length ? `Alias: ${c.aliases.join(', ')}` : null,
        c.cooldown ? `Cooldown: ${c.cooldown} detik` : null,
        [c.ownerOnly && 'owner', c.adminOnly && 'admin grup', c.groupOnly && 'grup'].filter(Boolean).join(', ') || null,
      ].filter(Boolean).join('\n'));
    }
    const groups = {};
    for (const c of new Set(commands.values())) {
      if (c.ownerOnly && !isOwner) continue;
      (groups[c.category] ??= []).push(c);
    }
    const body = Object.entries(groups)
      .map(([cat, list]) => `*${cat.toUpperCase()}*\n${list.map((c) => `› ${prefix}${c.name} — ${c.description ?? '-'}`).join('\n')}`)
      .join('\n\n');
    await reply(`${greeting(cfg.timezone)}, ${msg.pushName || 'kak'}! 👋\nIni menu *${cfg.botName}*:\n\n${body}\n\nKetik ${prefix}help <perintah> untuk detail.`);
  },
};

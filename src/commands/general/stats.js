export default {
  name: 'stats',
  description: 'Statistik bot dari database',
  cooldown: 10,
  async execute({ repos, reply }) {
    const day = repos.messages.countSince(Date.now() - 86_400_000);
    const top = repos.stats.top(5).map((s, i) => `${i + 1}. ${s.command} — ${s.uses}x`).join('\n') || '-';
    await reply([
      '📊 *Statistik Bot*',
      `👥 User: ${repos.users.count()}`,
      `💬 Total pesan: ${repos.messages.count()} (24 jam: ${day})`,
      '',
      '🔥 *Command terpopuler*',
      top,
    ].join('\n'));
  },
};

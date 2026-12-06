export default {
  name: 'stats',
  description: 'Statistik bot dari database',
  cooldown: 10,
  async execute({ app, repos, ui, reply }) {
    const day = repos.messages.countSince(Date.now() - 86_400_000);
    const top = repos.stats.top(5);
    await reply([
      ui.card('📊 Statistik Bot', [
        ['User', repos.users.count()],
        ['Total pesan', `${repos.messages.count()} (24 jam: ${day})`],
      ]),
      top.length ? ui.table(['Command', 'Dipakai', 'Error'], top.map((s) => [s.command, s.uses, s.errors])) : '',
    ].join('\n'));
  },
};

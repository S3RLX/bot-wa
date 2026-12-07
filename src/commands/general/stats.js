export default {
  name: 'stats',
  aliases: ['status'],
  description: 'Statistik bot & grafik aktivitas 60 menit',
  cooldown: 10,
  async execute({ app, repos, ui, reply }) {
    const m = app.metrics;
    const top = repos.stats.top(5);
    const h = app.health.summary();
    await reply([
      ui.card('📊 Statistik Bot', [
        ['Status', app.connected ? '🟢 terhubung' : '🔴 terputus'],
        ['User / Grup', `${repos.users.count()} / ${repos.groups.count()}`],
        ['Pesan', `${repos.messages.count()} (24 jam: ${repos.messages.countSince(Date.now() - 86_400_000)})`],
        ['Panggilan ditolak', repos.calls.total()],
        ['Kesehatan', h.breakers.some((b) => b.open) ? '⚠️ ada breaker terbuka' : h.errorCount ? `🟡 ${h.errorCount} error tercatat` : '🟢 baik'],
      ]),
      ui.code(`pesan   ${ui.spark(m.series('messages'))}\nperintah ${ui.spark(m.series('commands'))}\n(60 menit terakhir)`),
      top.length ? ui.table(['Command', 'Dipakai', 'Error'], top.map((s) => [s.command, s.uses, s.errors])) : '',
    ].join('\n'));
  },
};

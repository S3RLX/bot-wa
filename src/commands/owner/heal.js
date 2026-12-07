export default {
  name: 'heal',
  aliases: ['pulihkan'],
  description: 'Pemulihan otomatis: reset breaker, bersihkan cache, reload command, cek DB',
  ownerOnly: true,
  cooldown: 30,
  timeout: 60,
  async execute({ app, ui, reply }) {
    const report = await app.health.heal();
    await reply(ui.card('🩹 Hasil Heal', report.map((r) => `${r.ok ? '✅' : '❌'} ${r.step}: ${r.detail}`)));
  },
};

export default {
  name: 'maintenance',
  aliases: ['clean', 'bersihkan'],
  description: 'Jalankan perawatan: cache, memori, file sementara, log, database',
  ownerOnly: true,
  cooldown: 20,
  timeout: 60,
  async execute({ app, ui, reply }) {
    const r = await app.maintenance.run({ reason: 'manual' });
    await reply(ui.card('🧹 Maintenance', r.report.map((x) => `${x.ok ? '✅' : '❌'} ${x.step}: ${x.detail}`)));
  },
};

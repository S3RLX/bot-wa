import { UsageError } from '../../lib/errors.js';

export default {
  name: 'health',
  aliases: ['kesehatan'],
  description: 'Status kesehatan bot (breaker, error, database)',
  usage: 'health | health reset [perintah]',
  ownerOnly: true,
  async execute({ app, args, ui, reply }) {
    if (args[0] === 'reset') {
      app.health.reset(args[1]);
      return reply(`🩹 Breaker ${args[1] ?? 'semua perintah'} direset.`);
    }
    if (args[0]) throw new UsageError('Sub-perintah tidak dikenal.');
    const h = app.health.summary();
    const db = app.db.prepare('PRAGMA quick_check').get().quick_check;
    await reply(ui.card('🩺 Kesehatan Bot', [
      ['WhatsApp', h.connected ? '🟢 terhubung' : `🔴 terputus ${h.disconnectedFor}s`],
      ['Database', db === 'ok' ? '🟢 OK' : `🔴 ${db}`],
      ['Breaker terbuka', h.breakers.filter((b) => b.open).map((b) => `${b.command} (${b.retryIn}s)`).join(', ') || 'tidak ada'],
      ['Error tercatat', h.errorCount],
      ...h.errors.slice(0, 3).map((e) => `• ${e.source}: ${ui.truncate(e.message, 70)}`),
      h.lastHeal ? ['Heal terakhir', `${ui.ago(h.lastHeal.ts)} (${h.lastHeal.ok ? 'OK' : 'ada gagal'})`] : null,
    ]));
  },
};

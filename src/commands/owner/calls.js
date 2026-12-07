import { jidNumber } from '../../lib/utils.js';

export default {
  name: 'calls',
  aliases: ['telepon'],
  description: 'Riwayat panggilan yang ditolak bot',
  ownerOnly: true,
  async execute({ repos, cfg, ui, reply }) {
    const rows = repos.calls.recent(10);
    const head = ['Penolakan', cfg.call.reject ? '🟢 aktif' : '⚪ nonaktif'];
    await reply(ui.card('📵 Panggilan', [
      head,
      ['Total', `${repos.calls.total()} (24 jam: ${repos.calls.totalSince(Date.now() - 86_400_000)})`],
      ...rows.map((c) => `${{ rejected: '📵', blocked: '🚫', allowed: '✅', failed: '⚠️' }[c.action] ?? '•'} ${jidNumber(c.jid)}${c.is_video ? ' 🎥' : ''} — ${ui.ago(c.ts)}`),
    ]));
  },
};

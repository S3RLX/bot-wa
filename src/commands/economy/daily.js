import { formatDuration } from '../../lib/utils.js';

export default {
  name: 'daily',
  aliases: ['harian'],
  description: 'Klaim hadiah harian (bonus streak berturut-turut)',
  async execute({ cfg, repos, userId, ui, reply }) {
    const { dailyReward, dailyCooldownHours } = cfg.economy;
    const r = repos.users.claimDaily(userId, dailyReward, dailyCooldownHours * 3_600_000);
    if (!r.ok) return reply(ui.card('⏳ Belum bisa klaim', [['Coba lagi dalam', formatDuration((r.nextAt - Date.now()) / 1000)]]));
    await reply(ui.card('🎁 Hadiah Harian', [
      ['Hadiah', `+${r.reward} coins`],
      ['Streak', `🔥 ${r.streak} hari${r.streak > 1 ? ` (bonus +${r.reward - dailyReward})` : ''}`],
      ['Saldo', `💰 ${repos.users.get(userId).coins}`],
      r.streak < 8 ? 'Klaim tiap hari agar bonus streak naik!' : null,
    ]));
  },
};

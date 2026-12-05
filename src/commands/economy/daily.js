import { formatDuration } from '../../lib/utils.js';

export default {
  name: 'daily',
  description: 'Klaim hadiah harian',
  async execute({ cfg, repos, userId, reply }) {
    const { dailyReward, dailyCooldownHours } = cfg.economy;
    const cd = dailyCooldownHours * 3_600_000;
    if (!repos.users.claimDaily(userId, dailyReward, cd)) {
      const left = (repos.users.get(userId).last_daily + cd - Date.now()) / 1000;
      return reply(`⏳ Sudah diklaim. Coba lagi dalam ${formatDuration(left)}.`);
    }
    await reply(`🎁 Kamu mendapat *${dailyReward}* coins!\n💰 Saldo: ${repos.users.get(userId).coins}`);
  },
};

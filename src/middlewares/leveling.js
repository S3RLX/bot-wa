import { randInt } from '../lib/utils.js';
import { levelFromXp } from '../lib/leveling.js';

/** XP acak per pesan (dengan cooldown) + naik level + bonus coins. */
export async function leveling(ctx, next) {
  const { cfg, repos, user } = ctx;
  const c = cfg.leveling;
  const now = Date.now();
  if (c.enabled && user && now - user.last_xp >= c.cooldownSec * 1000) {
    const updated = repos.users.addXp(ctx.userId, randInt(c.xpMin, c.xpMax), now);
    const level = levelFromXp(updated.xp);
    if (level > updated.level) {
      const bonus = level * 50;
      repos.users.setLevel(ctx.userId, level);
      repos.users.addCoins(ctx.userId, bonus);
      if (c.announce) {
        await ctx.reply(`🎉 *Level Up!* ${ctx.msg.pushName || 'Kamu'} naik ke level *${level}* (+${bonus} coins)`, { typing: false });
      }
    }
  }
  return next();
}

import { formatDuration, jidNumber } from '../lib/utils.js';
import { resolveUserId } from '../services/identity.js';

/** Sistem AFK: sambut kembali user AFK dan beri tahu bila ada yang me-mention user AFK. */
export async function afk(ctx, next) {
  if (!ctx.cfg.afk.enabled) return next();
  const { repos, msg, user } = ctx;

  if (user?.afk_since && ctx.command?.name !== 'afk') {
    repos.users.setAfk(ctx.userId, null);
    await ctx.reply(
      `👋 Selamat datang kembali, *${msg.pushName || jidNumber(ctx.userId)}*! AFK selama ${formatDuration((Date.now() - user.afk_since) / 1000)}.`,
      { typing: false },
    );
  }

  if (msg.mentions.length) {
    const ids = await Promise.all(msg.mentions.map((j) => resolveUserId(ctx.app, j)));
    const away = repos.users.findAfk(ids.filter((id) => id !== ctx.userId));
    if (away.length) {
      const lines = away.map(
        (u) => `💤 @${jidNumber(u.jid)} sedang AFK (${formatDuration((Date.now() - u.afk_since) / 1000)}): ${u.afk_reason}`,
      );
      await ctx.reply(lines.join('\n'), { mentions: away.map((u) => u.jid), typing: false });
    }
  }
  return next();
}

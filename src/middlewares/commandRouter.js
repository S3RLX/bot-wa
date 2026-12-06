import { logger } from '../lib/logger.js';
import { UserError } from '../lib/errors.js';
import { Cooldowns, SpamGuard } from '../lib/rateLimiter.js';
import { isAdmin, isBotAdmin } from '../services/groupCache.js';

const spam = new SpamGuard();
const cooldowns = new Cooldowns();

/** Validasi izin, anti-spam, cooldown, lalu jalankan command (dengan reaksi & statistik). */
export async function commandRouter(ctx, next) {
  const { command, cfg, msg, repos } = ctx;
  if (!command) return next();
  if (cfg.mode === 'self' && !ctx.isOwner) return;

  if (msg.isGroup) {
    ctx.meta = await ctx.getGroup().catch(() => null);
    if (ctx.meta) {
      ctx.isAdmin = isAdmin(ctx.meta, ctx.senderJids);
      ctx.isBotAdmin = isBotAdmin(ctx.sock, ctx.meta);
    }
    if (ctx.groupRow?.muted && !ctx.isAdmin && !ctx.isOwner) return;
  }

  if (cfg.antiSpam.enabled && !ctx.isOwner) {
    const r = spam.check(ctx.userId, cfg.antiSpam);
    if (r.blocked) {
      if (r.justMuted) await ctx.reply(`🚫 Terlalu banyak perintah. Kamu dimute ${r.retryIn} detik.`, { typing: false });
      return;
    }
  }

  if (command.ownerOnly && !ctx.isOwner) return ctx.reply('⛔ Perintah ini khusus owner.');
  if ((command.groupOnly || command.adminOnly) && !msg.isGroup) return ctx.reply('⚠️ Perintah ini hanya untuk grup.');
  if (command.adminOnly && !ctx.isAdmin && !ctx.isOwner) return ctx.reply('⛔ Perintah ini khusus admin grup.');
  if (command.botAdmin && !ctx.isBotAdmin) return ctx.reply('⚠️ Jadikan bot sebagai admin grup terlebih dahulu.');

  if (!ctx.isOwner) {
    const left = cooldowns.use(`${ctx.userId}:${command.name}`, (command.cooldown ?? cfg.defaultCooldown) * 1000);
    if (left) return ctx.reply(`⏳ Tunggu ${left} detik lagi.`, { typing: false });
  }

  if (cfg.reactOnCommand) await ctx.react('⏳').catch(() => {});
  let ok = true;
  let warned = false;
  try {
    await command.execute(ctx);
  } catch (err) {
    const expected = err instanceof UserError || err?.name === 'HttpError';
    if (expected) {
      warned = true;
      logger.warn(`Command "${command.name}": ${err.userMessage ?? err.message}`);
    } else {
      ok = false;
      logger.error({ err }, `Error pada command "${command.name}"`);
    }
    const text = expected ? `⚠️ ${err.userMessage ?? err.message}` : '❌ Terjadi kesalahan saat menjalankan perintah.';
    await ctx.reply(text, { typing: false }).catch(() => {});
  }
  repos.stats.record(command.name, ok);
  repos.users.incCommands(ctx.userId);
  if (cfg.reactOnCommand) await ctx.react(!ok ? '❌' : warned ? '⚠️' : '✅').catch(() => {});
  logger.info(`[${msg.isGroup ? 'GRUP' : 'PM'}] ${msg.pushName || ctx.userId} -> ${command.name}${ok ? '' : ' (error)'}`);
}

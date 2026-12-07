import { logger } from '../lib/logger.js';
import { UserError } from '../lib/errors.js';
import { jidNumber } from '../lib/utils.js';
import { Cooldowns, SpamGuard } from '../lib/rateLimiter.js';
import { isAdmin, isBotAdmin } from '../services/groupCache.js';

const spam = new SpamGuard();
const cooldowns = new Cooldowns();

/** Batasi waktu eksekusi command. */
function withTimeout(promise, ms, name) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(Object.assign(new Error(`Command ${name} melewati batas ${ms / 1000}s`), { name: 'TimeoutError', userMessage: 'Perintah terlalu lama diproses (timeout). Coba lagi nanti.' })), ms);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

/** Validasi izin, anti-spam, cooldown, lalu jalankan command (dengan reaksi & statistik). */
export async function commandRouter(ctx, next) {
  const { command, cfg, msg, repos, app } = ctx;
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

  if (cfg.disabledCommands.includes(command.name) && !ctx.isOwner) return ctx.reply('🚫 Perintah ini sedang dinonaktifkan oleh owner.', { typing: false });
  const breaker = app.health?.isOpen(command.name);
  if (breaker?.open) return ctx.reply(`🛠️ Perintah *${command.name}* sedang dipulihkan otomatis. Coba lagi ${breaker.retryIn} detik lagi.`, { typing: false });

  if (!ctx.isOwner) {
    const left = cooldowns.use(`${ctx.userId}:${command.name}`, (command.cooldown ?? cfg.defaultCooldown) * 1000);
    if (left) return ctx.reply(`⏳ Tunggu ${left} detik lagi.`, { typing: false });
  }

  if (cfg.reactOnCommand) await ctx.react('⏳').catch(() => {});
  let ok = true;
  let warned = false;
  const started = Date.now();
  try {
    await withTimeout(command.execute(ctx), (command.timeout ?? cfg.commandTimeoutSec) * 1000, command.name);
    app.health?.success(command.name);
  } catch (err) {
    const expected = err instanceof UserError;
    const external = err?.name === 'HttpError' || err?.name === 'TimeoutError';
    if (expected) {
      warned = true;
      logger.warn(`Command "${command.name}": ${err.userMessage}`);
    } else {
      ok = false;
      app.health?.failure(command.name, err);
      if (external) logger.warn(`Command "${command.name}": ${err.userMessage ?? err.message}`);
      else logger.error({ err }, `Error pada command "${command.name}"`);
    }
    let text = expected || external ? `⚠️ ${err.userMessage ?? err.message}` : '❌ Terjadi kesalahan saat menjalankan perintah.';
    if (err.showUsage) {
      text = ctx.ui.card('ℹ️ Cara pakai', [
        err.userMessage,
        ['Format', `${ctx.prefix}${command.usage ?? command.name}`],
        command.examples?.length ? ['Contoh', command.examples.map((e) => `${ctx.prefix}${e}`).join('\n')] : null,
      ]);
    }
    await ctx.reply(text, { typing: false }).catch(() => {});
  }
  const ms = Date.now() - started;
  app.metrics?.inc('commands');
  app.bus?.emit('command', { name: command.name, ok, ms, user: msg.pushName || jidNumber(ctx.userId), chat: msg.from, isGroup: msg.isGroup, ts: Date.now() });
  repos.stats.record(command.name, ok);
  repos.users.incCommands(ctx.userId);
  if (cfg.reactOnCommand) await ctx.react(!ok ? '❌' : warned ? '⚠️' : '✅').catch(() => {});
  logger.info(`[${msg.isGroup ? 'GRUP' : 'PM'}] ${msg.pushName || ctx.userId} -> ${command.name}${ok ? '' : ' (error)'}`);
}

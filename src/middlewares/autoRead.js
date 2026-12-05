import { logger } from '../lib/logger.js';

/** Centang biru. Mode: off | commands (hanya pesan perintah) | all. */
export async function autoRead(ctx, next) {
  const mode = ctx.cfg.autoRead;
  if (mode === 'all' || (mode === 'commands' && ctx.command)) {
    ctx.sock.readMessages([ctx.msg.key]).catch((err) => logger.debug({ err }, 'readMessages gagal'));
  }
  return next();
}

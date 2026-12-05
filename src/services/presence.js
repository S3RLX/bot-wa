import { clamp, sleep } from '../lib/utils.js';
import { logger } from '../lib/logger.js';

/** Animasi "sedang mengetik / merekam" yang durasinya mengikuti panjang teks. Dibaca realtime dari settings. */
export function createPresence(app) {
  const subscribed = new Set();
  return {
    async typing(jid, text = '') {
      const cfg = app.settings.get().typing;
      if (!cfg.enabled || !app.connected) return;
      try {
        if (!subscribed.has(jid)) {
          await app.sock.presenceSubscribe(jid);
          subscribed.add(jid);
        }
        const ms = clamp(String(text).length * cfg.msPerChar, cfg.minMs, cfg.maxMs);
        await app.sock.sendPresenceUpdate(cfg.type, jid);
        await sleep(ms);
        await app.sock.sendPresenceUpdate('paused', jid);
      } catch (err) {
        logger.debug({ err }, 'Presence gagal');
      }
    },
    reset: () => subscribed.clear(),
  };
}

import { jidNumber } from '../lib/utils.js';
import { logger } from '../lib/logger.js';
import { env } from '../config/env.js';

const isOwnerJid = (cfg, jids) => {
  const owners = new Set([...cfg.ownerNumbers, ...env.ownerNumbers]);
  return jids.filter(Boolean).some((j) => owners.has(jidNumber(j)));
};

/**
 * Menolak panggilan masuk: rejectCall + (opsional) pesan pemberitahuan + (opsional) blokir
 * setelah N panggilan dalam 24 jam. Owner dapat dikecualikan. Semua tercatat di database & dashboard.
 */
export async function onCalls(app, calls) {
  for (const call of calls ?? []) {
    const cfg = app.settings.get();
    if (call.status !== 'offer' || !cfg.call.reject) continue;

    const from = call.from;
    const chat = call.chatId ?? from;
    const base = { callId: call.id, jid: from, isVideo: call.isVideo, isGroup: call.isGroup, ts: Date.now() };

    if (cfg.call.allowOwner && isOwnerJid(cfg, [from, call.callerPn])) {
      app.repos.calls.add({ ...base, action: 'allowed' });
      continue;
    }

    let rejected = false;
    try {
      await app.sock.rejectCall(call.id, from);
      rejected = true;
    } catch (err) {
      logger.warn({ err }, 'rejectCall gagal');
      app.health?.record('call', err);
    }
    app.repos.calls.add({ ...base, action: rejected ? 'rejected' : 'failed' });
    app.metrics?.inc('calls');

    const dayCount = app.repos.calls.countSince(from, Date.now() - 86_400_000);
    const minuteCount = app.repos.calls.countSince(from, Date.now() - 60_000);
    let blocked = false;

    if (cfg.call.notify && minuteCount <= 1) {
      await app.sock.sendMessage(chat, { text: cfg.call.message }).catch((err) => logger.debug({ err }, 'Pesan penolakan gagal'));
    }
    if (cfg.call.block && dayCount >= cfg.call.blockAfter) {
      try {
        await app.sock.updateBlockStatus(from, 'block');
        blocked = true;
        app.repos.calls.add({ ...base, action: 'blocked' });
      } catch (err) {
        logger.warn({ err }, 'Blokir penelepon gagal');
      }
    }

    logger.info(`📵 Panggilan ${call.isVideo ? 'video ' : ''}dari ${jidNumber(from)} ditolak${blocked ? ' + diblokir' : ''} (${dayCount}x/24 jam)`);
    app.bus?.emit('call', { jid: from, rejected, blocked, count: dayCount, ts: Date.now() });
    app.workflows?.dispatch({ type: 'call', from, isVideo: Boolean(call.isVideo), count: dayCount }).catch(() => {});
  }
}

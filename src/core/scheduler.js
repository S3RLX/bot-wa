import { logger } from '../lib/logger.js';
import { jidNumber } from '../lib/utils.js';

/** Tugas berkala: kirim pengingat yang jatuh tempo + bersihkan log pesan lama. */
export function createScheduler(app) {
  let reminderTimer;
  let purgeTimer;

  async function tickReminders() {
    if (!app.connected) return;
    for (const r of app.repos.reminders.due()) {
      try {
        await app.sock.sendMessage(r.chat, {
          text: `⏰ *Pengingat* untuk @${jidNumber(r.jid)}\n${r.text}`,
          mentions: [r.jid],
        });
        app.repos.reminders.markDone(r.id);
      } catch (err) {
        logger.warn({ err }, `Pengingat #${r.id} gagal dikirim`);
        app.repos.reminders.markFailed(r.id);
      }
    }
  }

  function purge() {
    const dropped = app.cache?.purgeExpired() ?? 0;
    if (dropped) logger.debug(`${dropped} entri cache kedaluwarsa dihapus`);
    const days = app.settings.get().logging.retentionDays;
    if (days <= 0) return;
    const n = app.repos.messages.purgeOlderThan(Date.now() - days * 86_400_000);
    if (n) logger.info(`${n} log pesan lama dihapus`);
  }

  return {
    start() {
      reminderTimer = setInterval(() => {
        tickReminders().catch((err) => logger.error({ err }, 'Scheduler error'));
        app.workflows?.tickSchedules().catch((err) => logger.error({ err }, 'Jadwal workflow error'));
      }, 15_000);
      purgeTimer = setInterval(purge, 3_600_000);
      purge();
    },
    stop() {
      clearInterval(reminderTimer);
      clearInterval(purgeTimer);
    },
    tickReminders,
  };
}

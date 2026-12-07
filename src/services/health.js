import { createRing } from '../core/bus.js';
import { reloadCommands } from '../core/commandLoader.js';
import { logger } from '../lib/logger.js';

/**
 * Self-healing:
 *  - circuit breaker per command (buka setelah N kegagalan beruntun, half-open setelah cooldown)
 *  - ring buffer error untuk dashboard
 *  - watchdog koneksi (reconnect paksa bila terputus terlalu lama)
 *  - heal(): reset breaker, bersihkan cache, muat ulang command, cek & rawat database, reconnect
 */
export function createHealth(app, { now = Date.now } = {}) {
  const breakers = new Map();
  const errors = createRing(100);
  const cfg = () => app.settings.get().health;
  const emit = (type, data = {}) => app.bus?.emit('health', { type, ts: now(), ...data });
  let disconnectedSince = null;
  let timer = null;
  let lastHeal = null;

  const api = {
    isOpen(name) {
      const b = breakers.get(name);
      if (!b || b.fails < cfg().breakerThreshold) return { open: false };
      const left = b.openUntil - now();
      return left > 0 ? { open: true, retryIn: Math.ceil(left / 1000) } : { open: false, halfOpen: true };
    },
    success(name) {
      const b = breakers.get(name);
      if (!b) return;
      breakers.delete(name);
      if (b.fails >= cfg().breakerThreshold) { logger.info(`🩹 Breaker "${name}" pulih`); emit('breaker-closed', { command: name }); }
    },
    failure(name, err) {
      const b = breakers.get(name) ?? { fails: 0, openUntil: 0 };
      b.fails += 1;
      b.lastError = String(err?.message ?? err).slice(0, 200);
      b.lastAt = now();
      if (b.fails >= cfg().breakerThreshold) {
        b.openUntil = now() + cfg().breakerCooldownSec * 1000;
        logger.warn(`⚡ Breaker "${name}" terbuka ${cfg().breakerCooldownSec}s (${b.fails} gagal beruntun)`);
        emit('breaker-open', { command: name, error: b.lastError });
      }
      breakers.set(name, b);
      api.record(`cmd:${name}`, err);
    },
    record(source, err) {
      errors.push({ ts: now(), source, message: String(err?.message ?? err).slice(0, 300), stack: String(err?.stack ?? '').split('\n').slice(0, 4).join('\n') });
      app.metrics?.inc('errors');
    },
    reset(name) { if (name) breakers.delete(name); else breakers.clear(); },

    summary() {
      return {
        breakers: [...breakers.entries()].map(([command, b]) => ({ command, fails: b.fails, lastError: b.lastError, ...api.isOpen(command) })),
        errors: errors.last(30).reverse(),
        errorCount: errors.size,
        connected: Boolean(app.connected),
        disconnectedFor: disconnectedSince ? Math.round((now() - disconnectedSince) / 1000) : 0,
        lastHeal,
      };
    },

    /** Pemulihan menyeluruh. Mengembalikan laporan langkah demi langkah. */
    async heal({ auto = false } = {}) {
      const report = [];
      const step = async (name, fn) => {
        try { report.push({ step: name, ok: true, detail: String(await fn()) }); }
        catch (err) { report.push({ step: name, ok: false, detail: err.message }); api.record('heal', err); }
      };
      await step('Reset circuit breaker', () => { const n = breakers.size; breakers.clear(); return `${n} breaker direset`; });
      await step('Bersihkan cache', () => `${app.cache?.clear('') ?? 0} entri, metadata grup dibuang`);
      app.groupCache?.clear();
      await step('Muat ulang command', async () => `${await reloadCommands(app)} command`);
      await step('Cek database', () => {
        const r = app.db.prepare('PRAGMA quick_check').get();
        if (r.quick_check !== 'ok') throw new Error(`integritas: ${r.quick_check}`);
        app.db.exec('PRAGMA wal_checkpoint(TRUNCATE)');
        return 'integritas OK, WAL dipadatkan';
      });
      if (!app.connected) await step('Sambungkan ulang WhatsApp', async () => { await app.reconnect?.(); return 'permintaan reconnect dikirim'; });
      lastHeal = { ts: now(), auto, ok: report.every((r) => r.ok), report };
      emit('healed', { auto, ok: lastHeal.ok });
      logger.info(`🩹 Heal ${auto ? 'otomatis ' : ''}selesai: ${report.filter((r) => r.ok).length}/${report.length} langkah OK`);
      return report;
    },

    /** Dipanggil berkala: pantau durasi terputus dan pulihkan bila perlu. */
    tick() {
      if (app.connected) { disconnectedSince = null; return; }
      disconnectedSince ??= now();
      const limit = cfg().watchdogMin * 60_000;
      if (cfg().autoHeal && now() - disconnectedSince > limit) {
        disconnectedSince = now();
        logger.warn('🐕 Watchdog: terputus terlalu lama, menjalankan heal otomatis');
        api.heal({ auto: true }).catch((err) => logger.error({ err }, 'Heal otomatis gagal'));
      }
    },
    start() { timer = setInterval(() => api.tick(), 30_000); },
    stop() { clearInterval(timer); },
  };
  return api;
}

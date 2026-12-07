import fs from 'node:fs/promises';
import path from 'node:path';
import { logger, rotateLogs } from '../lib/logger.js';

/**
 * Perawatan otomatis (interval & ambang dibaca realtime dari settings.maintenance):
 * buang cache kedaluwarsa, tekanan memori, file sementara, rotasi log, rawat database.
 */
export function createMaintenance(app, { now = Date.now } = {}) {
  let lastRun = 0;
  let last = null;
  let timer = null;
  const cfg = () => app.settings.get().maintenance;

  async function sweepTmp(maxAgeMs) {
    let removed = 0;
    let entries = [];
    try { entries = await fs.readdir(app.tmpDir); } catch { return 0; }
    for (const name of entries) {
      const file = path.join(app.tmpDir, name);
      try {
        const st = await fs.stat(file);
        if (now() - st.mtimeMs > maxAgeMs) { await fs.rm(file, { recursive: true, force: true }); removed++; }
      } catch { /* file hilang di tengah proses */ }
    }
    return removed;
  }

  async function run({ reason = 'scheduled' } = {}) {
    const c = cfg();
    const report = [];
    const step = async (name, fn) => {
      try { report.push({ step: name, ok: true, detail: String(await fn()) }); }
      catch (err) { report.push({ step: name, ok: false, detail: err.message }); app.health?.record('maintenance', err); }
    };

    await step('Cache kedaluwarsa', () => `${app.cache.purgeExpired()} dibuang, ${app.cache.trimPersisted(5000)} dipangkas`);
    await step('Tekanan memori', () => {
      const rss = process.memoryUsage().rss / 1048576;
      if (rss <= c.maxRssMb) return `${rss.toFixed(0)} MB (batas ${c.maxRssMb} MB)`;
      const n = app.cache.clear('');
      app.groupCache.clear();
      return `⚠️ ${rss.toFixed(0)} MB > ${c.maxRssMb} MB, ${n} entri cache dibuang`;
    });
    await step('File sementara', async () => `${await sweepTmp(c.tmpMaxAgeMin * 60_000)} dihapus`);
    await step('Rotasi log', () => (rotateLogs({ maxBytes: c.logMaxMb * 1048576, keep: c.logKeep }) ? 'bot.log dirotasi' : 'tidak perlu'));
    await step('Database', () => {
      app.db.exec('PRAGMA wal_checkpoint(PASSIVE); PRAGMA optimize;');
      return 'checkpoint + optimize';
    });

    lastRun = now();
    last = { ts: lastRun, reason, ok: report.every((r) => r.ok), report };
    app.bus?.emit('maintenance', last);
    if (report.some((r) => r.detail.includes('⚠️'))) logger.warn(`🧹 Maintenance: ${report.map((r) => `${r.step}: ${r.detail}`).join(' | ')}`);
    return last;
  }

  return {
    run,
    last: () => last,
    start() {
      timer = setInterval(() => {
        const c = cfg();
        if (c.enabled && now() - lastRun >= c.intervalMin * 60_000) run().catch((err) => logger.error({ err }, 'Maintenance gagal'));
      }, 60_000);
    },
    stop() { clearInterval(timer); },
  };
}

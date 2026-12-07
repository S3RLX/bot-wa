import './lib/checkNode.js'; // harus pertama
import { env } from './config/env.js';
import { settings } from './config/settings.js';
import { openDatabase } from './database/index.js';
import { createApp } from './core/createApp.js';
import { loadCommands, watchCommands } from './core/commandLoader.js';
import { startBot, stopBot } from './core/connection.js';
import { createDashboard } from './dashboard/server.js';
import { closeLogger, logger, setLogSink } from './lib/logger.js';

async function main() {
  settings.load();
  settings.watch();
  settings.on('change', (_n, _p, keys) => logger.info(`⚙️ Pengaturan diperbarui realtime: ${keys.join(', ')}`));

  const app = createApp({ settings, db: openDatabase(env.dbPath) });
  setLogSink((e) => app.bus.emit('log', e));
  app.commands = await loadCommands();
  logger.info(`${new Set(app.commands.values()).size} command dimuat`);

  const watcher = watchCommands(app);
  app.scheduler.start();
  app.health.start();
  app.maintenance.start();

  const dashboard = settings.get().dashboard.enabled ? createDashboard(app, { host: env.dashboardHost, port: env.dashboardPort, token: env.dashboardToken, dataDir: env.dataDir }) : null;
  await dashboard?.start();

  let closing = false;
  const shutdown = async (signal) => {
    if (closing) return;
    closing = true;
    logger.info(`${signal} diterima, menutup bot...`);
    app.scheduler.stop(); app.health.stop(); app.maintenance.stop();
    watcher.close();
    settings.close();
    await app.workflows.idle().catch(() => {});
    await dashboard?.stop();
    stopBot(app);
    try { app.db.close(); } catch { /* sudah tertutup */ }
    closeLogger();
    setTimeout(() => process.exit(0), 200);
  };
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => shutdown(sig));
  process.on('unhandledRejection', (err) => { logger.error({ err }, 'Unhandled rejection'); app.health.record('unhandledRejection', err); });
  process.on('uncaughtException', (err) => { logger.error({ err }, 'Uncaught exception'); app.health.record('uncaughtException', err); });

  await startBot(app);
}

main().catch((err) => {
  logger.fatal({ err }, 'Bot gagal dijalankan');
  process.exit(1);
});

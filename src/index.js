import './lib/checkNode.js'; // harus pertama
import { env } from './config/env.js';
import { settings } from './config/settings.js';
import { openDatabase } from './database/index.js';
import { createRepositories } from './database/repositories/index.js';
import { loadCommands, watchCommands } from './core/commandLoader.js';
import { createScheduler } from './core/scheduler.js';
import { startBot, stopBot } from './core/connection.js';
import { createGroupCache } from './services/groupCache.js';
import { createServices } from './services/index.js';
import { createPresence } from './services/presence.js';
import { closeLogger, logger } from './lib/logger.js';

async function main() {
  settings.load();
  settings.watch();
  settings.on('change', (_next, _prev, keys) => logger.info(`⚙️ Pengaturan diperbarui realtime: ${keys.join(', ')}`));

  const db = openDatabase(env.dbPath);
  const app = {
    sock: null,
    connected: false,
    startedAt: Date.now(),
    settings,
    db,
    repos: createRepositories(db),
    commands: new Map(),
    groupCache: createGroupCache(),
  };
  createServices(app);
  app.presence = createPresence(app);
  app.scheduler = createScheduler(app);
  app.commands = await loadCommands();
  logger.info(`${new Set(app.commands.values()).size} command dimuat`);

  const watcher = watchCommands(app);
  app.scheduler.start();

  let closing = false;
  const shutdown = (signal) => {
    if (closing) return;
    closing = true;
    logger.info(`${signal} diterima, menutup bot...`);
    app.scheduler.stop();
    watcher.close();
    settings.close();
    stopBot(app);
    try { db.close(); } catch { /* sudah tertutup */ }
    closeLogger();
    setTimeout(() => process.exit(0), 200);
  };
  for (const sig of ['SIGINT', 'SIGTERM']) process.on(sig, () => shutdown(sig));
  process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled rejection'));
  process.on('uncaughtException', (err) => logger.error({ err }, 'Uncaught exception'));

  await startBot(app);
}

main().catch((err) => {
  logger.fatal({ err }, 'Bot gagal dijalankan');
  process.exit(1);
});

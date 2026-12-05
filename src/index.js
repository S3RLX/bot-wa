import { startBot, stopBot } from './core/connection.js';
import { logger } from './lib/logger.js';

const major = Number(process.versions.node.split('.')[0]);
if (major < 20) {
  console.error('Baileys v7 membutuhkan Node.js >= 20');
  process.exit(1);
}

process.on('unhandledRejection', (err) => logger.error({ err }, 'Unhandled rejection'));
process.on('uncaughtException', (err) => logger.error({ err }, 'Uncaught exception'));
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    logger.info(`${sig} diterima, menutup bot...`);
    stopBot();
    process.exit(0);
  });
}

startBot().catch((err) => {
  logger.fatal({ err }, 'Bot gagal dijalankan');
  process.exit(1);
});

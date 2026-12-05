import { serialize } from '../lib/serialize.js';
import { logger } from '../lib/logger.js';
import { compose } from './pipeline.js';
import { buildContext } from './context.js';
import { middlewares } from '../middlewares/index.js';

export function createMessageHandler(app) {
  const run = compose(middlewares);
  return async function handle(raw) {
    if (!raw.message || raw.key.fromMe || raw.key.remoteJid === 'status@broadcast') return;
    const msg = serialize(raw);
    if (!msg) return;
    try {
      await run(buildContext(app, msg));
    } catch (err) {
      logger.error({ err }, 'Gagal memproses pesan');
    }
  };
}

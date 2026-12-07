import os from 'node:os';
import path from 'node:path';
import { createBus, createMetrics, createRing } from './bus.js';
import { createScheduler } from './scheduler.js';
import { createRepositories } from '../database/repositories/index.js';
import { createServices } from '../services/index.js';
import { createGroupCache } from '../services/groupCache.js';
import { createPresence } from '../services/presence.js';
import { createHealth } from '../services/health.js';
import { createMaintenance } from '../services/maintenance.js';
import { createWorkflowEngine } from '../services/workflow/engine.js';

/** Rakit seluruh layanan bot menjadi satu objek `app` (dipakai index.js dan pengujian). */
export function createApp({ settings, db, fetchImpl, loadSharp, ffmpeg } = {}) {
  const app = {
    sock: null,
    connected: false,
    startedAt: Date.now(),
    settings,
    db,
    repos: createRepositories(db),
    commands: new Map(),
    groupCache: createGroupCache(),
    bus: createBus(),
    metrics: createMetrics(),
    logs: createRing(500),
    tmpDir: path.join(os.tmpdir(), 'wabot'),
    fetchImpl: fetchImpl ?? globalThis.fetch,
    pairing: { qr: null, code: null },
  };
  createServices(app, { fetchImpl: app.fetchImpl, loadSharp, ffmpeg });
  app.presence = createPresence(app);
  app.health = createHealth(app);
  app.maintenance = createMaintenance(app);
  app.workflows = createWorkflowEngine({ app });
  app.scheduler = createScheduler(app);

  app.bus.on('log', (e) => app.logs.push(e));
  settings.on('change', (_n, _p, keys) => app.bus.emit('settings', { keys, ts: Date.now() }));
  return app;
}

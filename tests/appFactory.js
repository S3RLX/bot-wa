import { fakeSock } from './helpers.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Settings } from '../src/config/settings.js';
import { openDatabase } from '../src/database/index.js';
import { createRepositories } from '../src/database/repositories/index.js';
import { loadCommands } from '../src/core/commandLoader.js';
import { createGroupCache } from '../src/services/groupCache.js';
import { createPresence } from '../src/services/presence.js';
import { createServices } from '../src/services/index.js';
import { fakeFetch } from './fakeApi.js';

export async function makeApp(overrides = {}, fetchImpl = fakeFetch().fetch) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wa-')), 's.json');
  const settings = new Settings(file);
  settings.load();
  settings.set('typing.minMs', '0');
  settings.set('typing.msPerChar', '0');
  settings.set('ownerNumbers', '6289999');
  for (const [k, v] of Object.entries(overrides)) settings.set(k, v);
  const db = openDatabase(':memory:');
  const app = { sock: fakeSock(), connected: true, settings, db, repos: createRepositories(db), groupCache: createGroupCache() };
  createServices(app, { fetchImpl });
  app.presence = createPresence(app);
  app.commands = await loadCommands();
  return app;
}

import { fakeSock } from './helpers.js';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Settings } from '../src/config/settings.js';
import { openDatabase } from '../src/database/index.js';
import { loadCommands } from '../src/core/commandLoader.js';
import { createApp } from '../src/core/createApp.js';
import { fakeFetch } from './fakeApi.js';

/** Bangun app lengkap untuk pengujian: DB memori, socket palsu, fetch palsu, settings sementara. */
export async function makeApp(overrides = {}, fetchImpl = fakeFetch().fetch, opts = {}) {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'wa-')), 's.json');
  const settings = new Settings(file);
  settings.load();
  settings.set('typing.minMs', '0');
  settings.set('typing.msPerChar', '0');
  settings.set('ui.animations', 'off');
  settings.set('ownerNumbers', '6289999');
  for (const [k, v] of Object.entries(overrides)) settings.set(k, v);
  const app = createApp({ settings, db: openDatabase(':memory:'), fetchImpl, ...opts });
  app.sock = fakeSock();
  app.connected = true;
  app.tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'wabot-t-'));
  app.commands = await loadCommands();
  return app;
}

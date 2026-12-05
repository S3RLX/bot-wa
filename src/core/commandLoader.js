import fs from 'node:fs';
import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { logger } from '../lib/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
export const COMMANDS_DIR = path.join(__dirname, '..', 'commands');

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(
    entries.map((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : path.join(dir, e.name))),
  );
  return nested.flat().filter((f) => f.endsWith('.js'));
}

/**
 * Muat semua command. Dengan `bust` + `previous`, file yang error saat reload
 * tetap memakai versi lama sehingga bot tidak kehilangan command.
 */
export async function loadCommands({ bust = false, previous = null } = {}) {
  const commands = new Map();
  for (const file of await walk(COMMANDS_DIR)) {
    try {
      const url = pathToFileURL(file).href + (bust ? `?v=${Date.now()}` : '');
      const cmd = (await import(url)).default;
      if (!cmd?.name || typeof cmd.execute !== 'function') throw new Error('Format command tidak valid');
      cmd.category ??= path.basename(path.dirname(file));
      cmd.file = file;
      for (const key of [cmd.name, ...(cmd.aliases ?? [])]) {
        if (commands.has(key.toLowerCase())) logger.warn(`Nama/alias duplikat: ${key}`);
        commands.set(key.toLowerCase(), cmd);
      }
    } catch (err) {
      logger.error({ err }, `Gagal memuat ${path.relative(COMMANDS_DIR, file)}`);
      if (previous) {
        for (const [key, old] of previous) if (old.file === file) commands.set(key, old);
      }
    }
  }
  return commands;
}

export async function reloadCommands(app) {
  app.commands = await loadCommands({ bust: true, previous: app.commands });
  return new Set(app.commands.values()).size;
}

/** Pantau folder commands; berubah => muat ulang otomatis (jika settings.hotReloadCommands aktif). */
export function watchCommands(app) {
  let timer;
  const watcher = fs.watch(COMMANDS_DIR, { recursive: true }, (_e, name) => {
    if (!app.settings.get().hotReloadCommands || (name && !name.endsWith('.js'))) return;
    clearTimeout(timer);
    timer = setTimeout(async () => {
      try {
        logger.info(`♻️ Command dimuat ulang (${await reloadCommands(app)} command)`);
      } catch (err) {
        logger.error({ err }, 'Reload command gagal');
      }
    }, 400);
  });
  watcher.on('error', (err) => logger.warn({ err }, 'Watcher commands error'));
  return watcher;
}

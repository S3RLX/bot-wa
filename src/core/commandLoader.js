import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { logger } from '../lib/logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const COMMANDS_DIR = path.join(__dirname, '..', 'commands');

async function walk(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const files = await Promise.all(
    entries.map((e) => (e.isDirectory() ? walk(path.join(dir, e.name)) : path.join(dir, e.name))),
  );
  return files.flat().filter((f) => f.endsWith('.js'));
}

/** Memuat semua command dari src/commands/** menjadi Map(nama/alias -> command). */
export async function loadCommands() {
  const commands = new Map();
  const files = await walk(COMMANDS_DIR);

  for (const file of files) {
    try {
      const mod = await import(pathToFileURL(file).href);
      const cmd = mod.default;
      if (!cmd?.name || typeof cmd.execute !== 'function') {
        logger.warn(`Command dilewati (format tidak valid): ${path.relative(COMMANDS_DIR, file)}`);
        continue;
      }
      cmd.category ??= path.basename(path.dirname(file));
      for (const key of [cmd.name, ...(cmd.aliases ?? [])]) {
        if (commands.has(key.toLowerCase())) logger.warn(`Nama/alias duplikat: ${key}`);
        commands.set(key.toLowerCase(), cmd);
      }
    } catch (err) {
      logger.error({ err }, `Gagal memuat command: ${file}`);
    }
  }

  logger.info(`${new Set(commands.values()).size} command dimuat`);
  return commands;
}

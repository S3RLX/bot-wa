import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { migrations } from './migrations.js';
import { transaction } from './tx.js';
import { logger } from '../lib/logger.js';

export function migrate(db) {
  const { user_version: current } = db.prepare('PRAGMA user_version').get();
  migrations.forEach((sql, i) => {
    const version = i + 1;
    if (version <= current) return;
    transaction(db, () => {
      db.exec(sql);
      db.exec(`PRAGMA user_version = ${version}`);
    });
    logger.info(`Database dimigrasi ke versi ${version}`);
  });
}

/** Buka database SQLite (node:sqlite bawaan Node) dengan WAL + migrasi otomatis. */
export function openDatabase(file) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA synchronous = NORMAL; PRAGMA busy_timeout = 5000;');
  migrate(db);
  return db;
}

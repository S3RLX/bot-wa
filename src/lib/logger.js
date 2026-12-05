import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';

const LEVELS = { trace: 10, debug: 20, info: 30, warn: 40, error: 50, fatal: 60, silent: 100 };
const COLORS = { trace: 90, debug: 36, info: 32, warn: 33, error: 31, fatal: 35 };
let stream;

const getStream = () => {
  if (!stream) {
    fs.mkdirSync(env.logDir, { recursive: true });
    stream = fs.createWriteStream(path.join(env.logDir, 'bot.log'), { flags: 'a' });
  }
  return stream;
};

const plain = (obj) => {
  const out = { ...obj };
  if (out.err instanceof Error) out.err = { message: out.err.message, stack: out.err.stack };
  return out;
};

function write(level, a, b) {
  if (LEVELS[level] < (LEVELS[env.logLevel] ?? LEVELS.info)) return;
  const obj = typeof a === 'string' ? {} : (a ?? {});
  const msg = typeof a === 'string' ? a : (b ?? obj.err?.message ?? '');
  const now = new Date();
  let json;
  try {
    json = JSON.stringify({ level, time: now.toISOString(), msg, ...plain(obj) });
  } catch {
    json = JSON.stringify({ level, time: now.toISOString(), msg });
  }
  getStream().write(json + '\n');
  const t = now.toTimeString().slice(0, 8);
  const extra = obj.err?.stack && LEVELS[level] >= LEVELS.error ? `\n${obj.err.stack}` : '';
  console.log(`\x1b[90m${t}\x1b[0m \x1b[${COLORS[level]}m${level.toUpperCase().padEnd(5)}\x1b[0m ${msg}${extra}`);
}

/** Logger ringan dengan signature ala pino: logger.info('teks') / logger.error({ err }, 'teks'). */
export const logger = Object.fromEntries(
  Object.keys(COLORS).map((level) => [level, (a, b) => write(level, a, b)]),
);

export const closeLogger = () => stream?.end();

import fs from 'node:fs';
import path from 'node:path';
import { env } from '../config/env.js';

const LEVELS = { trace: 10, debug: 20, info: 30, warn: 40, error: 50, fatal: 60, silent: 100 };
const COLORS = { trace: 90, debug: 36, info: 32, warn: 33, error: 31, fatal: 35 };
let stream;
let sink = null;

/** Pasang penerima log (dipakai dashboard untuk log realtime). */
export const setLogSink = (fn) => { sink = fn; };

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
  if (sink) { try { sink({ level, time: now.getTime(), msg: String(msg) }); } catch { /* sink tidak boleh merusak logging */ } }
  const t = now.toTimeString().slice(0, 8);
  const extra = obj.err?.stack && LEVELS[level] >= LEVELS.error ? `\n${obj.err.stack}` : '';
  console.log(`\x1b[90m${t}\x1b[0m \x1b[${COLORS[level]}m${level.toUpperCase().padEnd(5)}\x1b[0m ${msg}${extra}`);
}

/** Logger ringan dengan signature ala pino: logger.info('teks') / logger.error({ err }, 'teks'). */
export const logger = Object.fromEntries(
  Object.keys(COLORS).map((level) => [level, (a, b) => write(level, a, b)]),
);

export const closeLogger = () => stream?.end();

/** Rotasi bot.log bila melebihi maxBytes; simpan `keep` file lama (bot.log.1 ... bot.log.N). */
export function rotateLogs({ maxBytes, keep = 3 }) {
  const file = path.join(env.logDir, 'bot.log');
  try {
    if (fs.statSync(file).size < maxBytes) return false;
    stream?.end();
    stream = undefined;
    fs.rmSync(`${file}.${keep}`, { force: true });
    for (let i = keep - 1; i >= 1; i--) if (fs.existsSync(`${file}.${i}`)) fs.renameSync(`${file}.${i}`, `${file}.${i + 1}`);
    fs.renameSync(file, `${file}.1`);
    return true;
  } catch {
    return false;
  }
}

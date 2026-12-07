import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import path from 'node:path';
import { env } from './env.js';
import { logger } from '../lib/logger.js';

/** Semua pengaturan runtime. Bisa diubah lewat config/settings.json atau command !set, tanpa restart. */
export const DEFAULTS = {
  botName: 'MyWABot',
  timezone: 'Asia/Jakarta',
  prefixes: ['!', '.', '/'],
  ownerNumbers: [],
  mode: 'public', // public | self (hanya owner)
  autoRead: 'commands', // off | commands | all  (centang biru)
  reactOnCommand: true,
  hotReloadCommands: true,
  disabledCommands: [],
  commandTimeoutSec: 30,
  call: {
    reject: true,
    notify: true,
    message: '📵 Maaf, bot ini tidak menerima panggilan telepon. Silakan kirim pesan teks ya.',
    allowOwner: true,
    block: false,
    blockAfter: 3,
  },
  defaultCooldown: 3,
  typing: { enabled: true, type: 'composing', msPerChar: 25, minMs: 600, maxMs: 4000 }, // composing | recording
  antiSpam: { enabled: true, maxCommands: 6, windowSec: 10, muteSec: 60 },
  leveling: { enabled: true, xpMin: 5, xpMax: 15, cooldownSec: 60, announce: true },
  economy: { startingCoins: 100, dailyReward: 500, dailyCooldownHours: 24 },
  logging: { messages: true, storeText: true, retentionDays: 30 },
  afk: { enabled: true },
  ui: { theme: 'fancy', footer: '', animations: true }, // fancy | classic | minimal
  cache: { enabled: true, persist: true, maxEntries: 500, staleSec: 600 },
  sticker: { pack: 'MyWABot', author: 'Sticker Bot', maxVideoSec: 8, maxFileMb: 8, quality: 80 },
  maintenance: { enabled: true, intervalMin: 10, maxRssMb: 700, tmpMaxAgeMin: 60, logMaxMb: 10, logKeep: 3 },
  health: { breakerThreshold: 5, breakerCooldownSec: 120, watchdogMin: 10, autoHeal: true },
  workflows: { enabled: true, maxSteps: 40, httpTimeoutMs: 5000, allowHttp: true },
  dashboard: { enabled: true },
  api: { timeoutMs: 8000, retries: 2, robloxTtlSec: 300, githubTtlSec: 600 },
  groups: {
    antiLinkMaxWarn: 3,
    defaultWelcome: 'Selamat datang @user di *@group*! 🎉',
    defaultGoodbye: 'Sampai jumpa @user 👋',
  },
};

export const ENUMS = {
  mode: ['public', 'self'],
  autoRead: ['off', 'commands', 'all'],
  'typing.type': ['composing', 'recording'],
  'ui.theme': ['fancy', 'classic', 'minimal'],
};

const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const clone = (v) => structuredClone(v);

/** Gabungkan `raw` ke DEFAULTS + validasi tipe. Nilai salah dikembalikan ke default dan dicatat di errors. */
export function normalize(raw, defaults = DEFAULTS, prefix = '') {
  const value = {};
  const errors = [];
  for (const [k, def] of Object.entries(defaults)) {
    const p = prefix + k;
    const v = raw?.[k];
    if (v === undefined) { value[k] = clone(def); continue; }
    if (isObj(def)) {
      if (!isObj(v)) { errors.push(`${p} harus berupa object`); value[k] = clone(def); continue; }
      const r = normalize(v, def, `${p}.`);
      value[k] = r.value;
      errors.push(...r.errors);
      continue;
    }
    if (Array.isArray(def)) {
      if (!Array.isArray(v)) { errors.push(`${p} harus berupa array`); value[k] = clone(def); }
      else value[k] = v.map(String);
      continue;
    }
    if (typeof v !== typeof def || (typeof v === 'number' && !Number.isFinite(v))) {
      errors.push(`${p} harus bertipe ${typeof def}`); value[k] = def; continue;
    }
    if (ENUMS[p] && !ENUMS[p].includes(v)) {
      errors.push(`${p} harus salah satu dari: ${ENUMS[p].join(' | ')}`); value[k] = def; continue;
    }
    if (typeof v === 'number' && v < 0) { errors.push(`${p} tidak boleh negatif`); value[k] = def; continue; }
    value[k] = v;
  }
  return { value, errors };
}

export function flatten(obj, prefix = '') {
  return Object.entries(obj).flatMap(([k, v]) =>
    isObj(v) ? flatten(v, `${prefix}${k}.`) : [[`${prefix}${k}`, v]],
  );
}

const lookup = (obj, dotted) => dotted.split('.').reduce((o, k) => (o == null ? undefined : o[k]), obj);

function coerce(def, raw) {
  if (isObj(def)) throw new Error('Pilih key yang lebih spesifik (mis. typing.enabled)');
  if (typeof def === 'boolean') {
    if (['true', 'on', '1', 'ya'].includes(raw.toLowerCase())) return true;
    if (['false', 'off', '0', 'tidak'].includes(raw.toLowerCase())) return false;
    throw new Error('Nilai harus on/off');
  }
  if (typeof def === 'number') {
    const n = Number(raw);
    if (!Number.isFinite(n)) throw new Error('Nilai harus angka');
    return n;
  }
  if (Array.isArray(def)) {
    return raw.trim().startsWith('[') ? JSON.parse(raw) : raw.split(',').map((s) => s.trim()).filter(Boolean);
  }
  return raw;
}

const deepFreeze = (o) => {
  Object.values(o).forEach((v) => v && typeof v === 'object' && deepFreeze(v));
  return Object.freeze(o);
};

export class Settings extends EventEmitter {
  #file;
  #current;
  #watcher = null;
  #timer = null;

  constructor(file) {
    super();
    this.#file = file;
    this.#current = deepFreeze(normalize({}).value);
  }

  get() { return this.#current; }

  load() {
    const bak = `${this.#file}.bak`;
    if (!fs.existsSync(this.#file)) {
      if (fs.existsSync(bak)) { fs.copyFileSync(bak, this.#file); logger.warn('settings.json hilang, dipulihkan dari backup terakhir yang valid'); }
      else { this.#write(this.#current); return this.#current; }
    }
    let raw;
    try { raw = JSON.parse(fs.readFileSync(this.#file, 'utf8')); }
    catch (err) {
      logger.error({ err }, 'settings.json rusak');
      try {
        raw = JSON.parse(fs.readFileSync(bak, 'utf8'));
        fs.copyFileSync(bak, this.#file);
        logger.warn('🩹 settings.json dipulihkan dari backup terakhir yang valid');
      } catch { raw = {}; logger.warn('Tidak ada backup valid, memakai default'); }
    }
    const { value, errors } = normalize(raw);
    if (errors.length) logger.warn(`Pengaturan tidak valid dikembalikan ke default: ${errors.join('; ')}`);
    this.#current = deepFreeze(value);
    this.#backup();
    return this.#current;
  }

  #backup() {
    try { fs.copyFileSync(this.#file, `${this.#file}.bak`); } catch { /* backup bersifat best-effort */ }
  }

  /** Pantau file; setiap perubahan valid langsung diterapkan. */
  watch() {
    const dir = path.dirname(this.#file);
    const base = path.basename(this.#file);
    this.#watcher = fs.watch(dir, (_event, name) => {
      if (name && name !== base) return;
      clearTimeout(this.#timer);
      this.#timer = setTimeout(() => this.#reloadFromDisk(), 250);
    });
    this.#watcher.on('error', (err) => logger.warn({ err }, 'Watcher settings error'));
  }

  close() {
    clearTimeout(this.#timer);
    this.#watcher?.close();
    this.#watcher = null;
  }

  /** Ubah satu key (dot-path), validasi, simpan ke file, dan terapkan langsung. */
  set(dotted, rawValue) {
    const def = lookup(DEFAULTS, dotted);
    if (def === undefined) throw new Error(`Key tidak dikenal: ${dotted}`);
    const value = coerce(def, String(rawValue));
    const draft = clone(this.#current);
    const keys = dotted.split('.');
    const last = keys.pop();
    keys.reduce((o, k) => o[k], draft)[last] = value;
    const { value: next, errors } = normalize(draft);
    if (errors.length) throw new Error(errors.join('; '));
    this.#write(next);
    this.#apply(next);
    return value;
  }

  #reloadFromDisk() {
    let raw;
    try { raw = JSON.parse(fs.readFileSync(this.#file, 'utf8')); }
    catch { logger.warn('settings.json belum valid JSON, perubahan diabaikan'); return; }
    const { value, errors } = normalize(raw);
    if (errors.length) { logger.warn(`Perubahan settings ditolak: ${errors.join('; ')}`); return; }
    this.#apply(value);
  }

  #apply(next) {
    const prev = this.#current;
    if (JSON.stringify(prev) === JSON.stringify(next)) return false;
    const before = new Map(flatten(prev).map(([k, v]) => [k, JSON.stringify(v)]));
    const changed = flatten(next).filter(([k, v]) => before.get(k) !== JSON.stringify(v)).map(([k]) => k);
    this.#current = deepFreeze(next);
    this.#backup();
    this.emit('change', this.#current, prev, changed);
    return true;
  }

  #write(obj) {
    fs.mkdirSync(path.dirname(this.#file), { recursive: true });
    const tmp = `${this.#file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(obj, null, 2) + '\n');
    fs.renameSync(tmp, this.#file);
  }
}

export const settings = new Settings(env.settingsPath);
